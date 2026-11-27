import { useEffect, useState } from 'react';
import type { Artisan } from '../types';
import { artisanError, subscribeToArtisans } from '../services/artisans';
export interface ArtisanSelection { id: string; name: string }
export function ArtisanPicker({value, onChange, onUnresolvedChange, disabled, demoItems}: {
  demoItems?: Artisan[];
  value: ArtisanSelection | null; onChange: (value: ArtisanSelection | null) => void;
  onUnresolvedChange: (unresolved: boolean) => void; disabled: boolean;
}) {
  const [artisans, setArtisans] = useState<Artisan[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(!value);
  const [status, setStatus] = useState('Carregando artesãs…');
  const [inactive, setInactive] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if(import.meta.env.DEV && demoItems){setArtisans(demoItems.filter(item=>item.active));setInactive(demoItems.filter(item=>!item.active).map(item=>item.id));setStatus('');return;}
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const fail = (error: unknown) => {if (active) {clearTimeout(timer); setArtisans([]); setStatus(artisanError(error));}};
    const waiting = () => {if (!active) return; setArtisans([]); setStatus('Carregando artesãs…'); clearTimeout(timer); timer = setTimeout(() => fail({code:'unavailable'}), 12000);};
    waiting();
    const stop = subscribeToArtisans(records => {if (!active) return; clearTimeout(timer); const available = records.filter(record => record.active);
      setInactive(records.filter(record=>!record.active).map(record=>record.id));
      setArtisans(available); setStatus(available.length ? '' : 'Nenhuma artesã ativa cadastrada.');}, fail, waiting);
    return () => {active = false; clearTimeout(timer); stop();};
  }, [retry]);
  const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const matches = search.trim() ? artisans.filter(record => normalize(record.name).includes(normalize(search.trim()))) : [];
  return <div>
    <p className="font-bold">Artesã responsável <span className="text-sm font-normal">(opcional)</span></p>
    <p className="my-2 text-sm">Selecione quem criou originalmente este modelo. Se não souber, deixe sem seleção. Digitar um nome não cria um cadastro.</p>
    {value && <p role="status" className="mb-2">Selecionada: <strong>{value.name}</strong>{inactive.includes(value.id) && <span> · Desativada (vínculo preservado)</span>}</p>}
    <button type="button" disabled={disabled} className="d5-text-button" onClick={() => {onChange(null);setSearch('');setEditing(true);onUnresolvedChange(false);}}>Não informada</button>
    {!editing ? <button type="button" disabled={disabled} className="brand-button brand-button-outline" onClick={() => {setEditing(true); setSearch('');}}>Trocar artesã</button> : <>
      <label htmlFor="piece-artisan-search" className="text-sm">Digite o nome e escolha na lista</label>
      <input id="piece-artisan-search" type="search" autoComplete="off" className="brand-input mt-2" disabled={disabled} value={search}
        onChange={event => {setSearch(event.target.value); onUnresolvedChange(Boolean(event.target.value.trim()));}} />
      {status && <p role="status" className="mt-2 text-sm">{status}</p>}
      {status && <button type="button" disabled={disabled} className="brand-button brand-button-outline mt-2" onClick={() => setRetry(n => n + 1)}>Atualizar nomes</button>}
      {matches.length > 0 && <ul aria-label="Artesãs encontradas" className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-[#DAD8C5]">
        {matches.map(artisan => <li key={artisan.id}><button type="button" disabled={disabled} className="min-h-12 w-full border-b border-[#DAD8C5] p-3 text-left hover:bg-[#FFFBE7]"
          onClick={() => {onChange({id:artisan.id, name:artisan.name}); setSearch(''); setEditing(false); onUnresolvedChange(false);}}>
          <strong className="block break-words">{artisan.name}</strong>{artisan.presentation && <span className="block break-words text-sm">{artisan.presentation}</span>}
          {matches.filter(item => item.name === artisan.name).length > 1 && <span className="text-xs">Referência do cadastro: {artisan.id.slice(-6)}</span>}
        </button></li>)}
      </ul>}
      {search.trim() && !matches.length && !status && <p role="status" className="mt-2 text-sm">Nenhuma artesã ativa com esse nome. Cadastre-a na seção Artesãs, se necessário.</p>}
      {(value || search) && <button type="button" disabled={disabled} className="brand-button brand-button-outline mt-2"
        onClick={() => {setSearch(''); setEditing(!value); onUnresolvedChange(false);}}>Cancelar busca</button>}
    </>}
  </div>;
}
