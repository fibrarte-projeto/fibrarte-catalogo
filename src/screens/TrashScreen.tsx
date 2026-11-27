import { useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../services/firebase';
import { advanceServerClock, readTrashClock } from '../services/trashClock';
import type { ServerClock } from '../services/trashClock';
import { permanentlyDeleteTrashedProduct, restoreProductsInGroups, subscribeToTrash, trashError } from '../services/trash';
import type { TrashProduct } from '../services/trash';

import { TrashListScreen } from './TrashListScreen';
import { subscribeToPublicProfiles } from '../services/publicArtisans';
import type { Profiles } from '../services/publicArtisans';
export { recoveryLabel } from './TrashListScreen';

export function TrashScreen({onProducts}: {onProducts?: () => void}) {
  const [profiles,setProfiles] = useState<Profiles>({});
  const [items, setItems] = useState<TrashProduct[]>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Carregando lixeira…');
  const [clock, setClock] = useState<ServerClock | null>(null);
  const [clockError, setClockError] = useState('');
  const [retry, setRetry] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    let active = true, revision = 0;
    const refresh = async () => {
      const current = ++revision; setClock(null); setClockError('');
      if (!isFirebaseConfigured()) {setClockError('Não foi possível verificar o prazo de recuperação neste ambiente.'); return;}
      try {const value = await readTrashClock(); if (active && revision === current) setClock(value);}
      catch (failure) {if (active && revision === current) setClockError(trashError(failure));}
    };
    refresh();
    const interval = setInterval(() => tick(n => n + 1), 30000); // Atualização visual; não apaga nem grava dados.
    window.addEventListener('focus', refresh);
    return () => {active = false; revision++; clearInterval(interval); window.removeEventListener('focus', refresh);};
  }, [retry]);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const fail = (failure: unknown) => {if (active) {clearTimeout(timer); setItems([]); setReady(false); setStatus(trashError(failure));}};
    const wait = () => {if (!active) return; clearTimeout(timer); setItems([]); setReady(false);
      setStatus('Atualizando a lixeira…'); timer = setTimeout(() => fail({code:'unavailable'}), 12000);};
    if (!isFirebaseConfigured()) {setStatus('Não foi possível carregar a lixeira neste ambiente. Tente novamente.'); return;}
    wait();
    const stop = subscribeToTrash(records => {if (!active) return; clearTimeout(timer); setItems(records); setReady(true);
      setStatus(records.length ? '' : 'A lixeira está vazia.');}, fail, wait);
    return () => {active = false; clearTimeout(timer); stop();};
  }, [retry]);
  const now = clock ? advanceServerClock(clock) : null;
  const ids = [...new Set(items.map(item=>item.artisanId).filter(Boolean))].sort().join(',');
  useEffect(()=>subscribeToPublicProfiles(ids ? ids.split(',') : [],setProfiles),[ids,retry]);
  return <TrashListScreen items={items} ready={ready} loading={!ready && /carregando|atualizando/i.test(status)}
    now={now} profiles={profiles} clockError={clockError} onRetry={()=>setRetry(n=>n+1)} onProducts={onProducts}
    onRestore={restoreProductsInGroups} onPermanentDelete={permanentlyDeleteTrashedProduct}/>;
}
