import {doc, runTransaction, serverTimestamp} from 'firebase/firestore';
import {requireDatabase} from './firebase';
import {requireAdministrator} from './adminAuth';
import {assertDocumentBudget, timestampMillis} from './productValidation';

export interface ArchiveTarget {id: string; expectedUpdatedAt: number}
export interface BulkArchiveResult {archived: string[]; remaining: string[]; unknown: string[]}
// Limite conservador para acessos das regras e documentos com fotografias embutidas.
export const ARCHIVE_GROUP_SIZE = 3;

let bulkActive=false;
export async function archiveProductsInGroups(targets: ArchiveTarget[]): Promise<BulkArchiveResult> {
  const result: BulkArchiveResult = {archived:[], remaining:[], unknown:[]};
  if (new Set(targets.map(item => item.id)).size !== targets.length || targets.some(item =>
    !/^[A-Za-z0-9_-]{1,128}$/.test(item.id) || !Number.isFinite(item.expectedUpdatedAt) || item.expectedUpdatedAt < 0))
    throw Error('A seleção precisa ser atualizada. Confira as peças antes de tentar novamente.');
  if (!targets.length) return result;
  if(bulkActive) throw Error('Há uma exclusão em andamento. Aguarde a confirmação.');
  bulkActive=true;
  try {
  const {uid} = await requireAdministrator();
  const db = requireDatabase();
  for (let offset=0; offset<targets.length; offset+=ARCHIVE_GROUP_SIZE) {
    const group=targets.slice(offset,offset+ARCHIVE_GROUP_SIZE);
    try {
      await runTransaction(db,async transaction => {
        const records=[];
        for (const target of group) {
          const ref=doc(db,'products',target.id), archiveRef=doc(db,'deletedProducts',target.id);
          const current=await transaction.get(ref), archive=await transaction.get(archiveRef);
          if (archive.exists() && !current.exists() && timestampMillis(archive.data().product?.updatedAt)===target.expectedUpdatedAt) continue;
          if (!current.exists() || archive.exists() || timestampMillis(current.data().updatedAt)!==target.expectedUpdatedAt)
            throw Error('Uma peça mudou. Confira a seleção.');
          const data={product:current.data(),deletedAt:serverTimestamp(),deletedBy:uid};
          assertDocumentBudget(data);
          records.push({ref,archiveRef,data});
        }
        // Todas as leituras e validações precedem qualquer escrita.
        for (const record of records) {transaction.set(record.archiveRef,record.data);transaction.delete(record.ref);}
      },{maxAttempts:1});
      result.archived.push(...group.map(item=>item.id));
    } catch {
      // Não assume que uma resposta perdida significa que o commit falhou.
      // Interrompe novas gravações e reconcilia os IDs restantes por leitura do servidor.
      for (const target of targets.slice(offset)) {
        try {
          const state=await runTransaction(db,async transaction=>{
            const current=await transaction.get(doc(db,'products',target.id));
            const archive=await transaction.get(doc(db,'deletedProducts',target.id));
            if (current.exists() && !archive.exists()) return 'remaining' as const;
            if (!current.exists() && archive.exists() && timestampMillis(archive.data().product?.updatedAt)===target.expectedUpdatedAt) return 'archived' as const;
            return 'unknown' as const;
          },{maxAttempts:1});
          result[state].push(target.id);
        } catch {result.unknown.push(target.id);}
      }
      break;
    }
  }
  return result;
  } finally {bulkActive=false;}
}
