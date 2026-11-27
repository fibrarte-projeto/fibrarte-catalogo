import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { requireDatabase } from './firebase';

export interface PublicArtisan {id: string; name: string; photoData: string; presentation: string; active: boolean}
export interface ProfileResult {status: 'loading' | 'ready' | 'missing' | 'error'; profile?: PublicArtisan; message?: string}
export type Profiles = Record<string, ProfileResult>;
export const validArtisanId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id);
export const portfolioPath = (id: string) => '/artesas/' + encodeURIComponent(id);
function readProfile(record: {id: string; data: () => any}): PublicArtisan {
  const data = record.data();
  // Projeção explícita: o modelo público não transporta auditoria ou campos desconhecidos.
  return {id: record.id, name: typeof data.name === 'string' ? data.name : '',
    photoData: typeof data.photoData === 'string' ? data.photoData : '',
    presentation: typeof data.presentation === 'string' ? data.presentation : '', active: data.active === true};
}
export function publicArtisanError(error: unknown): string {
  const code = (error as {code?: string})?.code || '';
  return ['permission-denied','unauthenticated'].includes(code)
    ? 'Não foi possível acessar este perfil. As permissões de leitura precisam ser verificadas.'
    : 'Não foi possível confirmar os dados da artesã. Verifique a conexão e tente novamente.';
}
export function subscribeToActiveArtisans(next: (profiles: PublicArtisan[]) => void, fail: (error: unknown) => void,
  cache: () => void): () => void {
  try {
    return onSnapshot(query(collection(requireDatabase(), 'artisans'), where('active', '==', true)),
      {includeMetadataChanges: true}, snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {cache(); return;}
        next(snapshot.docs.map(readProfile).filter(profile => profile.active).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR')));
      }, fail);
  } catch (error) {fail(error); return () => {};}
}
// Uma assinatura por ID distinto nesta página, compartilhada entre cartões e detalhes.
// Portfólio consulta somente seu ID; não enumera perfis desativados.
export function subscribeToPublicProfiles(ids: string[], next: (profiles: Profiles) => void): () => void {
  const unique = [...new Set(ids.filter(validArtisanId))];
  const results: Profiles = {};
  const cleanups: (() => void)[] = [];
  let active = true;
  const publish = () => {if (active) next({...results});};
  unique.forEach(id => {results[id] = {status:'loading'};}); publish();
  for (const id of unique) {
    let timer: ReturnType<typeof setTimeout>;
    const fail = (error: unknown) => {if (!active) return; clearTimeout(timer);
      results[id] = {status:'error', message:publicArtisanError(error)}; publish();};
    const waiting = () => {if (!active) return; clearTimeout(timer); results[id] = {status:'loading'}; publish();
      timer = setTimeout(() => fail({code:'unavailable'}), 12000);};
    waiting();
    try {
      const stop = onSnapshot(doc(requireDatabase(), 'artisans', id), {includeMetadataChanges:true}, snapshot => {
        if (!active) return;
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {waiting(); return;}
        clearTimeout(timer);
        results[id] = snapshot.exists() ? {status:'ready', profile:readProfile(snapshot)} : {status:'missing'};
        publish();
      }, fail);
      cleanups.push(() => {clearTimeout(timer); stop();});
    } catch (error) {fail(error); cleanups.push(() => clearTimeout(timer));}
  }
  return () => {active = false; cleanups.forEach(stop => stop());};
}
