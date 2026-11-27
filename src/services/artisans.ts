import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { Artisan, ArtisanSaveOptions } from '../types';
import { requireDatabase } from './firebase';
import { requireAdministrator } from './adminAuth';
import { assertDocumentBudget, timestampMillis, validatePhotoData } from './productValidation';

export const normalizeArtisanName = (name: string) => name.trim().replace(/\s+/gu, ' ');
// getRandomValues também funciona no acesso HTTP pela rede local do celular.
export function createArtisanId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function artisanVersion(value: unknown): string {
  const timestamp = value as {seconds?: number; nanoseconds?: number} | null;
  return timestamp && typeof timestamp.seconds === 'number' && typeof timestamp.nanoseconds === 'number'
    ? `${timestamp.seconds}:${timestamp.nanoseconds}` : String(timestampMillis(value));
}
export function validateArtisan(artisan: Artisan): void {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(artisan.id)) throw new Error('Identificador da artesã inválido.');
  const name = normalizeArtisanName(artisan.name);
  if (!name || name.length > 120) throw new Error('Informe o nome da artesã com até 120 caracteres.');
  if (artisan.presentation.length > 1000) throw new Error('A apresentação deve ter até 1.000 caracteres.');
  if (typeof artisan.active !== 'boolean') throw new Error('Situação da artesã inválida.');
  if (artisan.photoData) validatePhotoData(artisan.photoData);
}
export function artisanError(error: unknown): string {
  const code = (error as {code?: string})?.code || '';
  if (['permission-denied', 'unauthenticated', 'admin/not-authorized'].includes(code))
    return 'Sem autorização para esta operação. Confira sua sessão e as permissões do desenvolvimento.';
  if (['unavailable', 'deadline-exceeded', 'cancelled', 'aborted', 'auth/network-request-failed'].includes(code))
    return 'Não foi possível confirmar com o servidor. Confira a conexão e tente novamente; a tentativa será verificada sem duplicar o cadastro.';
  return error instanceof Error ? error.message : 'Não foi possível concluir. Seus dados foram preservados; tente novamente.';
}
export function subscribeToArtisans(next: (artisans: Artisan[]) => void, fail: (error: unknown) => void,
  cache: () => void): () => void {
  try {
    return onSnapshot(collection(requireDatabase(), 'artisans'), {includeMetadataChanges: true}, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) { cache(); return; }
      next(snapshot.docs.map(record => {
        const data = record.data();
        return {id: record.id, name: data.name || '', presentation: data.presentation || '', photoData: data.photoData || '',
          active: data.active === true, createdAt: timestampMillis(data.createdAt), updatedAt: timestampMillis(data.updatedAt),
          version: artisanVersion(data.updatedAt)};
      }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
    }, fail);
  } catch (error) { fail(error); return () => {}; }
}
export async function saveArtisanToCloud(artisan: Artisan, options: ArtisanSaveOptions): Promise<void> {
  try {
    validateArtisan(artisan);
    if (!options || !['create','update','status'].includes(options.mode)
      || !/^[A-Za-z0-9_-]{1,128}$/.test(options.mutationId)) throw new Error('Tentativa de gravação inválida.');
    const {uid} = await requireAdministrator();
    const db = requireDatabase(), ref = doc(db, 'artisans', artisan.id);
    await runTransaction(db, async transaction => {
      const current = await transaction.get(ref), data = current.exists() ? current.data() : undefined;
      const content = options.mode === 'status' ? {active: artisan.active}
        : {name: normalizeArtisanName(artisan.name), presentation: artisan.presentation.trim(), photoData: artisan.photoData};
      if (data?.lastMutationId === options.mutationId) {
        if (data.updatedBy === uid && Object.entries(content).every(([key, value]) => data[key] === value)) return;
        throw new Error('Esta tentativa já foi usada com outros dados. Confira o cadastro na lista.');
      }
      const patch = {...content, updatedAt: serverTimestamp(), updatedBy: uid, lastMutationId: options.mutationId};
      if (options.mode === 'create') {
        if (current.exists()) throw new Error('Este cadastro já existe. Confira a lista antes de tentar novamente.');
        const created = {...patch, active: true, createdAt: serverTimestamp(), createdBy: uid};
        assertDocumentBudget(created);
        transaction.set(ref, created);
      } else {
        if (!data) throw new Error('A artesã não foi encontrada. Seus dados foram mantidos.');
        if (artisanVersion(data.updatedAt) !== options.expectedVersion)
          throw new Error('Este cadastro mudou em outro acesso. Seus dados foram mantidos; confira a versão atual na lista antes de editar novamente.');
        assertDocumentBudget({...data, ...patch});
        transaction.update(ref, patch);
      }
    }, {maxAttempts: 1});
  } catch (error) { throw new Error(artisanError(error)); }
}
