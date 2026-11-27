import type { Product } from '../types';
import type { Profiles } from './publicArtisans';
import { authorName, normalizeSearch } from './catalogView';
export const UNIDENTIFIED_AUTHOR = '@unknown';
export function selectAdminProducts(pieces: Product[], profiles: Profiles, search: string, artisan: string, category = ''): Product[] {
  const query = normalizeSearch(search);
  return pieces.filter(piece => (!query || normalizeSearch([piece.name,piece.description,authorName(piece,profiles)].join(' ')).includes(query))
    && (!category || piece.categoryId === category)
    && (!artisan || (artisan === UNIDENTIFIED_AUTHOR ? !piece.artisanId : piece.artisanId === artisan)));
}
export function archiveErrorMessage(error: unknown): string {
  const code = (error as {code?:string})?.code || '';
  if (['permission-denied','unauthenticated','admin/not-authorized'].includes(code)) return 'Sua sessão não permite esta ação. Entre novamente e confira seu acesso.';
  const message = error instanceof Error ? error.message : '';
  if (/mudou|restaurado|não foi encontrada|arquivamento.*verificado/i.test(message)) return message;
  if (/autoriz|permiss|sessão/i.test(message)) return 'Sua sessão não permite esta ação. Entre novamente e confira seu acesso.';
  return 'Não foi possível concluir a exclusão. Verifique sua conexão e tente novamente.';
}

export interface AdminListViewState {
  search: string; artisan: string; category?: string; filtersOpen: boolean; page: number; mobileLimit: number;
}
export const initialAdminListView: AdminListViewState = {search:'', artisan:'', filtersOpen:false, page:1, mobileLimit:20};
