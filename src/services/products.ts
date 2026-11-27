import { doc, runTransaction, serverTimestamp, deleteField } from 'firebase/firestore';
import type { Product, ProductSaveOptions } from '../types';
import { requireDatabase } from './firebase';
import { requireAdministrator } from './adminAuth';
import { assertDocumentBudget, timestampMillis, validateProduct } from './productValidation';

export function productWriteError(error: unknown): string {
  const code = (error as {code?: string})?.code || '';
  if (code === 'permission-denied' || code === 'unauthenticated' || code === 'admin/not-authorized')
    return 'Operação não autorizada. Verifique sua sessão e as regras do ambiente de desenvolvimento.';
  if (['unavailable', 'deadline-exceeded', 'cancelled', 'aborted', 'auth/network-request-failed'].includes(code))
    return 'Não foi possível confirmar a operação com o servidor. Confira a conexão e tente novamente; a tentativa será verificada sem duplicar a peça.';
  return error instanceof Error ? error.message : 'Não foi possível concluir. Seus dados foram preservados; tente novamente.';
}
export async function saveProductToCloud(product: Product, options: ProductSaveOptions): Promise<void> {
  try {
    if (!options || !/^[A-Za-z0-9_-]{1,128}$/.test(options.mutationId)) throw new Error('Identificador da tentativa inválido.');
    if (options.clearArtisan && product.artisanId || options.clearCategory && product.categoryId) throw new Error('Seleção inconsistente. Confira o formulário.');
    const {uid} = await requireAdministrator();
    const db = requireDatabase();
    const ref = doc(db, 'products', product.id), archiveRef = doc(db, 'deletedProducts', product.id);
    await runTransaction(db, async transaction => {
      const current = await transaction.get(ref);
      const archive = await transaction.get(archiveRef);
      if (archive.exists()) throw new Error('Esta peça foi retirada do catálogo e não pode ser recriada.');
      const data = current.exists() ? current.data() : undefined;
      validateProduct(product, data?.photoData, data?.description);
      let authorship: {artisanId?: string; artisanName?: string} = {};
      if (product.artisanId !== undefined) {
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(product.artisanId) || !product.artisanName?.trim() || product.artisanName.length > 120)
          throw new Error('Selecione uma artesã cadastrada na lista.');
        if (data?.artisanId !== product.artisanId || data?.artisanName !== product.artisanName) {
          const author = await transaction.get(doc(db, 'artisans', product.artisanId));
          if (!author.exists() || author.data().active !== true) throw new Error('Esta artesã não está ativa. Selecione outra na lista.');
          if (author.data().name !== product.artisanName) throw new Error('O nome da artesã mudou. Atualize os nomes e selecione novamente.');
        }
        authorship = {artisanId: product.artisanId, artisanName: product.artisanName};
      } else if (product.artisanName !== undefined) throw new Error('Selecione uma artesã pelo cadastro.');
      let category: {categoryId?: string; categoryName?: string} = {};
      if (product.categoryId !== undefined) {
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.categoryId) || product.categoryId.length > 80 || !product.categoryName)
          throw new Error('Selecione uma categoria cadastrada.');
        if (data?.categoryId !== product.categoryId || data?.categoryName !== product.categoryName) {
          const selected = await transaction.get(doc(db,'categories',product.categoryId));
          if (!selected.exists() || selected.data().name !== product.categoryName) throw new Error('A categoria mudou. Selecione novamente.');
        }
        category = {categoryId:product.categoryId,categoryName:product.categoryName};
      } else if (product.categoryName !== undefined) throw new Error('Selecione uma categoria cadastrada.');
      const details = Object.fromEntries((['material','measurements'] as const).filter(key=>product[key] !== undefined).map(key=>[key,product[key]!.trim()]));
      const patch = {name: product.name.trim(), description: product.description === data?.description ? product.description : product.description.trim(), priceCents: product.priceCents!,
        photoData: product.photoData, ...authorship, ...category, ...details, updatedAt: serverTimestamp(), updatedBy: uid, lastMutationId: options.mutationId};
      if (data?.lastMutationId === options.mutationId) {
        if (data.updatedBy === uid && data.name === patch.name && data.description === patch.description
          && data.priceCents === patch.priceCents && data.photoData === patch.photoData
          && Object.entries({...authorship,...category,...details}).every(([key, value]) => data[key] === value)
          && (!options.clearArtisan || !data.artisanId && !data.artisanName)
          && (!options.clearCategory || !data.categoryId && !data.categoryName)) return;
        throw new Error('Esta tentativa já foi usada com outros dados. Confira a peça no painel.');
      }
      if (options.mode === 'create') {
        if (current.exists()) throw new Error('Uma peça com este identificador já existe. Volte ao painel para conferi-la.');
        const created = {...patch, createdAt: serverTimestamp(), createdBy: uid};
        assertDocumentBudget(created);
        transaction.set(ref, created);
      } else {
        if (!data) throw new Error('A peça não existe mais no catálogo.');
        if (timestampMillis(data.updatedAt) !== options.expectedUpdatedAt)
          throw new Error('Esta peça foi alterada em outro acesso. Seus dados foram mantidos; confira a versão atual antes de editar novamente.');
        assertDocumentBudget({...data, ...patch});
        // update parcial preserva autoria, data de criação e campos futuros desconhecidos.
        transaction.update(ref, {...patch,
          ...(options.clearArtisan ? {artisanId:deleteField(),artisanName:deleteField()} : {}),
          ...(options.clearCategory ? {categoryId:deleteField(),categoryName:deleteField()} : {})});
      }
    }, {maxAttempts: 1});
  } catch (error) { throw new Error(productWriteError(error)); }
}
export async function deleteProductFromCloud(id: string, expectedUpdatedAt?: number): Promise<void> {
  try {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('Identificador de produto inválido.');
    const {uid} = await requireAdministrator();
    const db = requireDatabase();
    const ref = doc(db, 'products', id), archiveRef = doc(db, 'deletedProducts', id);
    await runTransaction(db, async transaction => {
      const current = await transaction.get(ref), archive = await transaction.get(archiveRef);
      if (archive.exists() && !current.exists()) return; // Repetição após confirmação perdida.
      if (archive.exists()) throw new Error('O arquivamento desta peça precisa ser verificado. Nada foi alterado.');
      if (!current.exists()) throw new Error('A peça não foi encontrada no catálogo.');
      if (expectedUpdatedAt !== undefined && timestampMillis(current.data().updatedAt) !== expectedUpdatedAt)
        throw new Error('Este produto mudou ou foi restaurado em outro acesso. Confira o catálogo antes de excluir novamente.');
      const archived = {product: current.data(), deletedAt: serverTimestamp(), deletedBy: uid};
      assertDocumentBudget(archived);
      transaction.set(archiveRef, archived);
      transaction.delete(ref);
    }, {maxAttempts: 1});
  } catch (error) { throw new Error(productWriteError(error)); }
}
