import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { requireDatabase } from './firebase';
import { requireAdministrator } from './adminAuth';
import { assertDocumentBudget, formatPrice, timestampMillis } from './productValidation';
import { advanceServerClock, readTrashClock } from './trashClock';
import type { Product } from '../types';
export const RETENTION_MILLIS = 30 * 24 * 60 * 60 * 1000;
export interface TrashProduct extends Partial<Omit<Product,'id'|'name'|'price'|'photoData'>> {
  id: string; name: string; price: string; photoData: string; deletedAt: number; deletedVersion: string; artisanId?: string; artisanName?: string;
}
export interface RestoreOptions {mutationId: string; deletedVersion: string}
export function deletionVersion(value: unknown): string {
  const stamp = value as {seconds?: number; nanoseconds?: number} | null;
  return stamp && typeof stamp.seconds === 'number' && typeof stamp.nanoseconds === 'number'
    ? `${stamp.seconds}:${stamp.nanoseconds}` : '';
}
export function recoveryState(item: TrashProduct, serverNow: number | null): {kind:'available'|'expired'|'unknown'; remaining:number} {
  if (!item.deletedVersion || !Number.isFinite(item.deletedAt) || item.deletedAt <= 0 || serverNow === null || !Number.isFinite(serverNow))
    return {kind:'unknown', remaining:0};
  const remaining = item.deletedAt + RETENTION_MILLIS - serverNow;
  if (item.deletedAt > serverNow) return {kind:'unknown', remaining:0};
  return {kind:remaining > 0 ? 'available' : 'expired', remaining:Math.max(0,remaining)};
}
export function trashError(error: unknown): string {
  const code = (error as {code?: string})?.code || '';
  if (['permission-denied','unauthenticated','admin/not-authorized'].includes(code))
    return 'O servidor não autorizou a restauração ou consulta. Confira sua sessão e o prazo de 30 dias; a peça permanece protegida.';
  if (['unavailable','deadline-exceeded','cancelled','aborted','auth/network-request-failed'].includes(code))
    return 'Não foi possível confirmar com o servidor. Confira a conexão e tente novamente; a tentativa será verificada sem duplicar o produto.';
  return error instanceof Error ? error.message : 'Não foi possível concluir. O produto foi preservado; tente novamente.';
}
export const createRestoreAttemptId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
export function subscribeToTrash(next: (items: TrashProduct[]) => void, fail: (error: unknown) => void, cache: () => void): () => void {
  try {
    return onSnapshot(collection(requireDatabase(), 'deletedProducts'), {includeMetadataChanges:true}, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {cache(); return;}
      next(snapshot.docs.map(record => {
        const data = record.data(), product = data.product || {};
        return {id:record.id, name:typeof product.name === 'string' ? product.name : 'Produto sem nome',
          price:Number.isSafeInteger(product.priceCents) ? formatPrice(product.priceCents) : typeof product.price === 'string' ? product.price : '',
          photoData:typeof product.photoData === 'string' ? product.photoData : '',
          description:typeof product.description === 'string' ? product.description : '',
          priceCents:Number.isSafeInteger(product.priceCents) ? product.priceCents : undefined, createdAt:timestampMillis(product.createdAt),
          ...Object.fromEntries(['categoryId','categoryName','material','measurements'].filter(key=>typeof product[key]==='string').map(key=>[key,product[key]])),
          artisanId:typeof product.artisanId === 'string' ? product.artisanId : undefined,
          artisanName:typeof product.artisanName === 'string' ? product.artisanName : undefined,
          deletedAt:timestampMillis(data.deletedAt), deletedVersion:deletionVersion(data.deletedAt)};
      }).sort((a,b) => b.deletedAt - a.deletedAt));
    }, fail);
  } catch (error) {fail(error); return () => {};}
}
export interface RestoreTarget extends RestoreOptions {id: string}
export interface BulkRestoreResult {restored: string[]; remaining: string[]; unknown: string[]}
export const RESTORE_GROUP_SIZE = 3;
let restoring = false;
function validateTargets(targets: RestoreTarget[]) {
  if (new Set(targets.map(item => item.id)).size !== targets.length || targets.some(item =>
    !/^[A-Za-z0-9_-]{1,128}$/.test(item.id) || !/^[A-Za-z0-9_-]{1,128}$/.test(item.mutationId)
    || !/^\d+:\d+$/.test(item.deletedVersion)))
    throw new Error('A seleção precisa ser atualizada. Confira as peças antes de tentar novamente.');
}
async function restoreGroup(targets: RestoreTarget[], uid: string, clock: Awaited<ReturnType<typeof readTrashClock>>) {
  const db = requireDatabase();
  await runTransaction(db, async transaction => {
    const writes = [];
    for (const target of targets) {
      const ref = doc(db, 'products', target.id), archiveRef = doc(db, 'deletedProducts', target.id);
      const current = await transaction.get(ref), archived = await transaction.get(archiveRef);
      if (!archived.exists()) {
        if (current.exists() && current.data().lastMutationId === target.mutationId && current.data().restoredBy === uid) continue;
        throw new Error('Esta peça não está mais na lixeira. Atualize a lista antes de tentar novamente.');
      }
      if (current.exists()) throw new Error('Já existe uma peça com este identificador no catálogo. Nada foi sobrescrito.');
      const data = archived.data();
      if (deletionVersion(data.deletedAt) !== target.deletedVersion) throw new Error('A exclusão desta peça mudou em outro acesso. Atualize a lixeira.');
      const state = recoveryState({id:target.id, name:'', price:'', photoData:'', deletedAt:timestampMillis(data.deletedAt), deletedVersion:target.deletedVersion}, advanceServerClock(clock));
      if (state.kind !== 'available') throw new Error(state.kind === 'expired' ? 'O prazo de recuperação de 30 dias terminou. A peça continua guardada, aguardando revisão.' : 'A data de exclusão precisa ser revisada antes da restauração.');
      if (!data.product || typeof data.product !== 'object' || Array.isArray(data.product)) throw new Error('O arquivo desta peça precisa ser revisado. Nada foi alterado.');
      // Copia o registro integral, incluindo campos legados e futuros. Não reconstrói a peça a partir da projeção da tela.
      const restored = {...data.product, updatedAt:serverTimestamp(), updatedBy:uid, lastMutationId:target.mutationId,
        restoredAt:serverTimestamp(), restoredBy:uid};
      assertDocumentBudget(restored);
      writes.push({ref,archiveRef,restored});
    }
    // Todas as leituras e validações precedem qualquer escrita.
    for (const item of writes) {transaction.set(item.ref,item.restored);transaction.delete(item.archiveRef);}
  }, {maxAttempts:1});
}
export async function restoreProductFromTrash(id: string, options: RestoreOptions): Promise<void> {
  if (restoring) throw new Error('Há uma restauração em andamento. Aguarde a confirmação.');
  restoring = true;
  try {
    validateTargets([{id,...options}]);
    const {uid} = await requireAdministrator();
    await restoreGroup([{id,...options}], uid, await readTrashClock());
  } catch (error) {throw new Error(trashError(error));}
  finally {restoring = false;}
}
export async function restoreProductsInGroups(targets: RestoreTarget[], onProgress?: (confirmed: number, total: number) => void): Promise<BulkRestoreResult> {
  validateTargets(targets);
  const result: BulkRestoreResult = {restored:[], remaining:[], unknown:[]};
  if (!targets.length) return result;
  if (restoring) throw new Error('Há uma restauração em andamento. Aguarde a confirmação.');
  restoring = true;
  try {
    const {uid} = await requireAdministrator();
    const clock = await readTrashClock(), db = requireDatabase();
    for (let offset = 0; offset < targets.length; offset += RESTORE_GROUP_SIZE) {
      const group = targets.slice(offset, offset + RESTORE_GROUP_SIZE);
      try {
        await restoreGroup(group, uid, clock);
        result.restored.push(...group.map(item => item.id));
      } catch {
        // Não repete escritas após resposta perdida. Reconcilia cada ID por leitura do servidor e interrompe novos grupos.
        for (const target of targets.slice(offset)) {
          try {
            const state = await runTransaction(db, async transaction => {
              const current = await transaction.get(doc(db,'products',target.id));
              const archived = await transaction.get(doc(db,'deletedProducts',target.id));
              if (!archived.exists() && current.exists() && current.data().lastMutationId === target.mutationId && current.data().restoredBy === uid) return 'restored' as const;
              if (archived.exists()) return 'remaining' as const;
              return 'unknown' as const;
            }, {maxAttempts:1});
            result[state].push(target.id);
          } catch {result.unknown.push(target.id);}
        }
        break;
      }
      // Erros de apresentação nunca devem disparar novas escritas ou interferir na classificação dos commits.
      try {onProgress?.(result.restored.length, targets.length);} catch { /* observador apenas */ }
    }
    return result;
  } catch (error) {throw new Error(trashError(error));}
  finally {restoring = false;}
}

export type PermanentDeleteResult = 'deleted' | 'remaining' | 'unknown' | 'conflict';
/** Exclusão manual de um único arquivo. Não é limpeza automática nem exclusão de produto ativo. */
export async function permanentlyDeleteTrashedProduct(id: string, deletedVersion: string): Promise<PermanentDeleteResult> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !/^\d+:\d+$/.test(deletedVersion))
    throw new Error('Atualize a lixeira antes de excluir esta peça.');
  if (restoring) throw new Error('Há uma operação em andamento. Aguarde a confirmação.');
  restoring = true;
  try {
    await requireAdministrator();
    const db=requireDatabase(), archiveRef=doc(db,'deletedProducts',id), activeRef=doc(db,'products',id);
    try {
      await runTransaction(db,async transaction=>{
        const active=await transaction.get(activeRef),archive=await transaction.get(archiveRef);
        if(active.exists()) throw new Error('A peça voltou ao catálogo. Atualize a lixeira.');
        if(!archive.exists()) return;
        if(deletionVersion(archive.data().deletedAt)!==deletedVersion) throw new Error('A peça mudou. Atualize a lixeira.');
        transaction.delete(archiveRef);
      },{maxAttempts:1});
      return 'deleted';
    } catch {
      // Uma resposta perdida não significa exclusão concluída ou falha: confere sem repetir a escrita.
      try {
        return await runTransaction(db,async transaction=>{
          const active=await transaction.get(activeRef),archive=await transaction.get(archiveRef);
          if(active.exists()) return 'conflict' as const;
          return archive.exists() ? 'remaining' as const : 'deleted' as const;
        },{maxAttempts:1});
      } catch {return 'unknown';}
    }
  } catch(error) {
    const code=(error as {code?:string})?.code;
    if(['permission-denied','unauthenticated','admin/not-authorized'].includes(code||''))
      throw new Error('Sua sessão não permite excluir esta peça. Entre novamente e confira seu acesso.');
    throw new Error('Não foi possível confirmar a exclusão. Atualize a lixeira antes de tentar novamente.');
  } finally {restoring=false;}
}
