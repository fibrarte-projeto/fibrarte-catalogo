import { useEffect, useRef, useState } from 'react';
import { Search, RotateCcw, Trash2, ArrowLeft, ArrowRight, X } from 'lucide-react';
import { AdminPageHeader } from '../components/AdminPageHeader';
import { AdminProductThumbnail } from '../components/AdminProductThumbnail';
import { AdminPieceDetailModal } from '../components/AdminPieceDetailModal';
import { normalizeSearch } from '../services/catalogView';
import type { Profiles } from '../services/publicArtisans';
import { createRestoreAttemptId, recoveryState } from '../services/trash';
import type { BulkRestoreResult, RestoreTarget, TrashProduct, PermanentDeleteResult } from '../services/trash';
import '../admin-products.css';
import '../admin-trash.css';

const DAY = 86400000, PAGE_SIZE = 20;
export function recoveryLabel(item: TrashProduct, now: number | null): string {
  const state = recoveryState(item,now);
  if(state.kind==='unknown') return 'Prazo de recuperação não confirmado';
  if(state.kind==='expired') return 'Prazo de recuperação encerrado';
  if(state.remaining<=DAY) return 'Último dia do prazo';
  return `Restam ${Math.ceil(state.remaining/DAY)} dias`;
}
const dateLabel = (item:TrashProduct) => item.deletedVersion && item.deletedAt>0
  ? new Date(item.deletedAt).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}) : 'Data não confirmada';
export function trashAuthor(item:TrashProduct,profiles:Profiles): string {
  return item.artisanId ? profiles[item.artisanId]?.profile?.name || item.artisanName || 'Não informada' : 'Não informada';
}
export function selectTrash(items:TrashProduct[],profiles:Profiles,search:string) {
  const term=normalizeSearch(search);
  return items.filter(item=>!term || normalizeSearch(`${item.name} ${trashAuthor(item,profiles)}`).includes(term))
    .sort((a,b)=>b.deletedAt-a.deletedAt || a.id.localeCompare(b.id));
}
interface Props {
  items:TrashProduct[]; ready:boolean; loading?:boolean; now:number|null; clockError?:string; profiles?:Profiles;
  onRetry:()=>void; onProducts?:()=>void;
  onPermanentDelete?:(id:string,deletedVersion:string)=>Promise<PermanentDeleteResult>;
  onRestore:(targets:RestoreTarget[],onProgress:(confirmed:number,total:number)=>void)=>Promise<BulkRestoreResult>;
}
export function TrashListScreen({items,ready,loading=false,now,clockError='',profiles={},onRetry,onProducts,onRestore,onPermanentDelete}:Props) {
  const [selectedItem,setSelectedItem]=useState<TrashProduct|null>(null);
  const [deleting,setDeleting]=useState<TrashProduct|null>(null);
  const deleteDialog=useRef<HTMLDialogElement>(null);
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[limit,setLimit]=useState(PAGE_SIZE);
  const [selection,setSelection]=useState<TrashProduct[]>([]),[selecting,setSelecting]=useState(false);
  const [pending,setPending]=useState<{items:TrashProduct[];targets:RestoreTarget[];bulk:boolean}|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [progress,setProgress]=useState(0);
  const [report,setReport]=useState<{items:TrashProduct[];result:BulkRestoreResult}|null>(null);
  const inFlight=useRef(false), mounted=useRef(true), dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLElement|null>(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const clearSelection=()=>{if(!inFlight.current){setSelection([]);setSelecting(false);}};
  const changeScope=(nextPage=1,nextLimit=PAGE_SIZE)=>{clearSelection();setPage(nextPage);setLimit(nextLimit);};
  useEffect(()=>{
    if(!inFlight.current) setSelection(current=>ready?current.filter(item=>items.some(record=>record.id===item.id && record.deletedVersion===item.deletedVersion && recoveryState(record,now).kind==='available')):[]);
  },[items,ready,now,busy]);
  useEffect(()=>{
    if(!window.matchMedia)return;
    const media=window.matchMedia('(max-width:1000px)');media.addEventListener('change',clearSelection);
    return()=>media.removeEventListener('change',clearSelection);
  },[]);
  useEffect(()=>{
    if(!inFlight.current) setSelectedItem(current=>current&&ready?items.find(item=>item.id===current.id && item.deletedVersion===current.deletedVersion)||null:null);
  },[items,ready,busy]);
  const visible=selectTrash(items,profiles,search),pages=Math.max(1,Math.ceil(visible.length/PAGE_SIZE)),currentPage=Math.min(page,pages);
  const desktop=visible.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE),mobile=visible.slice(0,limit);
  const eligible=(item:TrashProduct)=>ready && recoveryState(item,now).kind==='available';
  const toggle=(item:TrashProduct)=>{if(inFlight.current||!eligible(item))return;setSelection(current=>current.some(record=>record.id===item.id)?current.filter(record=>record.id!==item.id):[...current,item]);};
  const scopeCheckbox=(scope:TrashProduct[],label:string)=>{
    const available=scope.filter(eligible),count=available.filter(item=>selection.some(record=>record.id===item.id)).length;
    return <input type="checkbox" aria-label={label} checked={available.length>0&&count===available.length} aria-checked={count>0&&count<available.length?'mixed':count===available.length&&available.length>0} ref={node=>{if(node)node.indeterminate=count>0&&count<available.length;}} disabled={busy||!available.length} onChange={()=>{
      if(inFlight.current)return;
      setSelection(current=>count===available.length?current.filter(item=>!available.some(record=>record.id===item.id)):[...current,...available.filter(item=>!current.some(record=>record.id===item.id))]);
    }}/>;
  };
  const checkbox=(item:TrashProduct)=><label className="a4-checkbox-target"><input type="checkbox" aria-label={`Selecionar ${item.name}`} checked={selection.some(record=>record.id===item.id)} disabled={busy||!eligible(item)} onChange={()=>toggle(item)}/></label>;
  const request=(records:TrashProduct[],bulk=false)=>{
    if(inFlight.current||!records.length||records.some(item=>!eligible(item)))return;
    trigger.current=document.activeElement as HTMLElement;
    setPending({items:[...records],targets:records.map(item=>({id:item.id,deletedVersion:item.deletedVersion,mutationId:createRestoreAttemptId()})),bulk});setError('');setNotice('');dialog.current?.showModal();
  };
  const close=()=>{if(inFlight.current)return;dialog.current?.close();setPending(null);setError('');trigger.current?.focus();};
  const restore=async()=>{
    if(!pending||inFlight.current||!ready||pending.items.some(item=>!eligible(item)))return;
    inFlight.current=true;setBusy(true);setProgress(0);setError('');setNotice('');setReport(null);
    try {
      const result=await onRestore(pending.targets,(confirmed)=>{if(mounted.current)setProgress(confirmed);});
      if(!mounted.current)return;
      setReport({items:pending.items,result});setSelection(current=>current.filter(item=>!result.restored.includes(item.id)));
      if(result.restored.length===pending.items.length) {setNotice(pending.bulk?`${result.restored.length} ${result.restored.length===1?'peça restaurada':'peças restauradas'} com sucesso.`:'Peça restaurada com sucesso.');setSelecting(false);}
      setSelectedItem(null);dialog.current?.close();setPending(null);trigger.current?.focus();
    } catch(failure){if(mounted.current)setError(`Não foi possível restaurar ${pending.items.length===1?'a peça. Ela permanece':'as peças. Elas permanecem'} na lixeira. ${failure instanceof Error?failure.message:'Tente novamente.'}`);}
    finally {inFlight.current=false;if(mounted.current)setBusy(false);}
  };
  const requestDelete=(item:TrashProduct)=>{
    if(inFlight.current||!ready||!onPermanentDelete||!/^\d+:\d+$/.test(item.deletedVersion))return;
    trigger.current=document.activeElement as HTMLElement;setDeleting(item);setError('');setNotice('');deleteDialog.current?.showModal();
  };
  const closeDelete=()=>{if(inFlight.current)return;deleteDialog.current?.close();setDeleting(null);setError('');trigger.current?.focus();};
  const deletePermanently=async()=>{
    if(!deleting||inFlight.current||!ready||!onPermanentDelete)return;
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try {
      const result=await onPermanentDelete(deleting.id,deleting.deletedVersion);
      if(!mounted.current)return;
      if(result==='deleted') {
        setSelectedItem(null);setSelection(current=>current.filter(item=>item.id!==deleting.id));setReport(null);
        deleteDialog.current?.close();setDeleting(null);setNotice('Peça excluída definitivamente.');trigger.current?.focus();
      } else setError(result==='remaining'?'Não foi possível excluir a peça. Ela permanece na lixeira. Atualize a lista e tente novamente.':result==='conflict'?'Esta peça está no catálogo e não foi excluída. Cancele e atualize a lixeira.':'Não foi possível confirmar se a exclusão foi concluída. Atualize a lixeira antes de tentar novamente.');
    } catch(failure){if(mounted.current)setError(failure instanceof Error?failure.message:'Não foi possível confirmar a exclusão. Atualize a lixeira.');}
    finally {inFlight.current=false;if(mounted.current)setBusy(false);}
  };
  const deadline=(item:TrashProduct)=>{const state=recoveryState(item,now);return <span className={`a81-deadline ${state.kind==='expired'?'is-expired':state.kind==='available'&&state.remaining<=7*DAY?'is-urgent':''}`}>{recoveryLabel(item,now)}</span>;};
  const restoreAction=(item:TrashProduct)=><button type="button" className="a3-button a81-restore" aria-label={`Restaurar ${item.name}`} disabled={busy||!eligible(item)} onClick={()=>request([item])}><RotateCcw size={14} aria-hidden="true"/><span>Restaurar</span></button>;
  const deleteAction=(item:TrashProduct)=><button type="button" className="a81-delete-action" title={!onPermanentDelete?'A exclusão definitiva ainda não está habilitada neste ambiente.':undefined} disabled={!onPermanentDelete||busy||!ready||!/^\d+:\d+$/.test(item.deletedVersion)} aria-label={`Excluir definitivamente ${item.name}`} onClick={()=>requestDelete(item)}><Trash2 size={16} aria-hidden="true"/>Excluir definitivamente</button>;
  const action=(item:TrashProduct)=><div className="a81-row-actions">{restoreAction(item)}{deleteAction(item)}</div>;
  const photo=(item:TrashProduct)=><button type="button" className="a81-photo-trigger" aria-label={`Ver detalhes de ${item.name}`} disabled={busy||!ready} onClick={()=>setSelectedItem(item)}><AdminProductThumbnail src={item.photoData} name={item.name}/></button>;
  const name=(item:TrashProduct)=><button type="button" className="a81-name a3-product-name" aria-label={`Ver detalhes de ${item.name}`} disabled={busy||!ready} onClick={()=>setSelectedItem(item)}>{item.name}</button>;
  return <section className="a81-trash" aria-labelledby="trash-title" aria-busy={busy}>
    <AdminPageHeader title="Lixeira" subtitle="Consulte e recupere as peças excluídas do catálogo." id="trash-title" meta={<p className="a3-total" role="status">{ready?`${items.length} ${items.length===1?'peça na lixeira':'peças na lixeira'}`:loading?'Carregando peças…':'Lixeira indisponível'}</p>}/>
    <p className="a81-retention">As peças podem ser recuperadas em até 30 dias após a exclusão.</p>
    {notice&&<p className="a3-message a3-success" role="status">{notice}</p>}
    {report&&(report.result.remaining.length>0||report.result.unknown.length>0)&&<section className="a3-message a4-bulk-report" role="status" aria-label="Resultado da restauração"><p>{report.result.restored.length?'A restauração foi concluída parcialmente. Confira o resultado de cada peça.':'Não foi possível confirmar a restauração das peças selecionadas. Confira o resultado abaixo.'}</p>{(['restored','remaining','unknown'] as const).map(kind=>report.result[kind].length>0&&<div key={kind}><strong>{kind==='restored'?'Restauradas':kind==='remaining'?'Permaneceram na lixeira':'Sem confirmação'}: {report.result[kind].length}</strong><ul>{report.items.filter(item=>report.result[kind].includes(item.id)).map(item=><li key={item.id}>{item.name}</li>)}</ul></div>)}{report.result.unknown.length>0&&<p>Não foi possível confirmar o resultado de todas as peças. Atualize a lixeira antes de tentar novamente.</p>}<button type="button" className="a3-button" disabled={busy} onClick={onRetry}>Atualizar lixeira</button></section>}
    {ready&&(clockError||now===null)&&<p className="a3-message" role={clockError?'alert':'status'}>{clockError?'Não foi possível verificar o prazo de recuperação.':'Verificando o prazo de recuperação…'} A restauração será liberada após essa verificação. {clockError&&<button type="button" className="a3-button" disabled={busy} onClick={onRetry}>Tentar novamente</button>}</p>}
    <div className="a3-list-toolbar"><label className="a3-search"><Search size={18} aria-hidden="true"/><span className="a3-sr-only">Buscar peça ou artesã</span><input type="search" placeholder="Buscar peça ou artesã" value={search} disabled={busy} onChange={event=>{setSearch(event.target.value);changeScope();}}/></label><button type="button" className="a3-button a4-select-mode-trigger" disabled={busy||!ready||!visible.some(eligible)} aria-pressed={selecting} onClick={()=>selecting?clearSelection():setSelecting(true)}>{selecting?'Cancelar seleção':'Selecionar'}</button></div>
    {search&&<div className="a3-filter-chips"><button type="button" disabled={busy} onClick={()=>{setSearch('');changeScope();}}>Limpar busca<X size={14} aria-hidden="true"/></button></div>}
    {selection.length>0&&<div className="a4-selection-bar" role="region" aria-label="Ações das peças selecionadas"><strong>{selection.length} {selection.length===1?'peça selecionada':'peças selecionadas'}</strong><div><button type="button" className="a3-button a3-primary" disabled={busy||!ready} onClick={()=>request(selection,true)}>Restaurar selecionadas</button><button type="button" className="a3-button a4-clear-desktop" disabled={busy} onClick={clearSelection}>Limpar seleção</button><button type="button" className="a3-button a4-clear-mobile" disabled={busy} onClick={clearSelection}>Cancelar</button></div>{busy&&<p role="status">Restaurando peças… {progress} de {pending?.items.length||0} confirmadas.</p>}</div>}
    {selecting&&ready&&<label className="a4-mobile-select-all">{scopeCheckbox(mobile,'Selecionar todas as peças elegíveis exibidas')}Selecionar todas as peças elegíveis exibidas</label>}
    {loading?<div className="a3-list-skeleton" role="status" aria-label="Carregando lixeira">{Array.from({length:5},(_,i)=><div key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>
      :!ready?<div className="a3-empty" role="alert"><h2>Não foi possível carregar a lixeira.</h2><p>Tente novamente. Se o problema continuar, confira sua conexão e seu acesso.</p><button type="button" className="a3-button" onClick={onRetry}>Tentar novamente</button></div>
      :!visible.length?<div className="a3-empty" role="status">{!items.length&&<Trash2 size={27} aria-hidden="true"/>}<h2>{items.length?'Nenhuma peça encontrada.':'Sua lixeira está vazia.'}</h2><p>{items.length?'Tente buscar por outro nome.':'As peças excluídas do catálogo aparecerão aqui.'}</p>{items.length?<button type="button" className="a3-button" onClick={()=>{setSearch('');changeScope();}}>Limpar busca</button>:onProducts&&<button type="button" className="a3-button" onClick={onProducts}>Ver produtos</button>}</div>
      :<>
        <div className="a3-table-wrap"><table className="a3-table"><caption className="a3-sr-only">Peças excluídas e prazos de recuperação. Datas no horário de Brasília.</caption><thead><tr><th scope="col" className="a4-selection-cell"><label className="a4-checkbox-target">{scopeCheckbox(desktop,'Selecionar todas as peças elegíveis desta página')}</label></th><th scope="col">Foto</th><th scope="col">Peça</th><th scope="col">Artesã</th><th scope="col">Preço</th><th scope="col">Excluída em</th><th scope="col">Prazo de recuperação</th><th scope="col">Ações</th></tr></thead><tbody>{desktop.map(item=><tr key={item.id}><td className="a4-selection-cell">{checkbox(item)}</td><td>{photo(item)}</td><td>{name(item)}</td><td className="a3-author">{trashAuthor(item,profiles)}</td><td className="a3-price">{item.price||'Preço não informado'}</td><td className="a81-date">{dateLabel(item)}</td><td>{deadline(item)}</td><td>{action(item)}</td></tr>)}</tbody></table></div>
        <ul className={`a3-mobile-products${selecting?' is-selecting':''}`}>{mobile.map(item=><li key={item.id}>{selecting&&<span className="a4-mobile-checkbox">{checkbox(item)}</span>}{photo(item)}<div className="a3-mobile-product-info">{name(item)}<p className="a3-author">{trashAuthor(item,profiles)}</p><p className="a3-price">{item.price||'Preço não informado'}</p></div><div className="a81-mobile-deadline"><p className="a81-date">Excluída em {dateLabel(item)}</p>{deadline(item)}</div>{action(item)}</li>)}</ul>
        <nav className="a3-pagination a4-desktop-pagination" aria-label="Páginas da lixeira"><p>Mostrando {(currentPage-1)*PAGE_SIZE+1}–{Math.min(currentPage*PAGE_SIZE,visible.length)} de {visible.length}</p>{pages>1&&<div><button type="button" className="a3-button" aria-label="Página anterior" disabled={currentPage===1||busy} onClick={()=>changeScope(currentPage-1,limit)}><ArrowLeft size={16}/></button><span>Página {currentPage} de {pages}</span><button type="button" className="a3-button" aria-label="Próxima página" disabled={currentPage===pages||busy} onClick={()=>changeScope(currentPage+1,limit)}><ArrowRight size={16}/></button></div>}</nav>
        <div className="a4-mobile-pagination"><p role="status">Mostrando {Math.min(limit,visible.length)} de {visible.length} peças</p>{limit<visible.length&&<button type="button" className="a3-button" disabled={busy} onClick={()=>changeScope(1,Math.min(limit+PAGE_SIZE,visible.length))}>Ver mais peças</button>}</div>
      </>}
    <dialog ref={dialog} className="a3-confirmation" aria-labelledby="restore-confirm-title" onCancel={event=>{if(inFlight.current)event.preventDefault();}} onClose={()=>{if(!inFlight.current){setPending(null);setError('');trigger.current?.focus();}}}>
      <h2 id="restore-confirm-title">{pending?.bulk?`Restaurar ${pending.items.length} ${pending.items.length===1?'peça':'peças'}?`:'Restaurar esta peça?'}</h2>
      {!pending?.bulk&&<p className="a3-confirmation-name">{pending?.items[0]?.name}</p>}
      <p>{pending?.bulk?'As peças selecionadas voltarão a aparecer no catálogo público com suas informações originais.':'A peça voltará a aparecer no catálogo público com suas informações originais.'}</p>
      {pending&&(!ready||pending.items.some(item=>!eligible(item)))&&<p className="a3-message" role="alert">O prazo ou a lista mudou. Cancele e atualize a lixeira.</p>}
      {error&&<p className="a3-message a3-error" role="alert">{error}</p>}{busy&&<p role="status">Restaurando… {progress} de {pending?.items.length||0} confirmadas. Aguarde.</p>}
      <div><button type="button" className="a3-button" disabled={busy} onClick={close}>Cancelar</button><button type="button" className="a3-button a3-primary" disabled={busy||!ready||!pending||pending.items.some(item=>!eligible(item))} onClick={restore}>{busy?'Restaurando…':pending?.bulk?`Restaurar ${pending.items.length} ${pending.items.length===1?'peça':'peças'}`:'Restaurar peça'}</button></div>
    </dialog>
    <dialog ref={deleteDialog} className="a3-confirmation" aria-labelledby="permanent-delete-title" onCancel={event=>{if(inFlight.current)event.preventDefault();}} onClose={()=>{if(!inFlight.current){setDeleting(null);setError('');trigger.current?.focus();}}}>
      <h2 id="permanent-delete-title">Excluir definitivamente esta peça?</h2><p className="a3-confirmation-name">{deleting?.name}</p>
      <p>A peça, sua fotografia e suas informações serão apagadas da lixeira. Esta ação não poderá ser desfeita e a peça não poderá ser recuperada.</p>
      {error&&<p className="a3-message a3-error" role="alert">{error}</p>}
      <div><button type="button" autoFocus className="a3-button" disabled={busy} onClick={closeDelete}>Cancelar</button><button type="button" className="a3-button a81-danger" disabled={busy||!ready||!deleting} onClick={deletePermanently}>{busy?'Excluindo…':'Excluir definitivamente'}</button></div>
    </dialog>
    {selectedItem&&<AdminPieceDetailModal piece={{...selectedItem,description:selectedItem.description||'',createdAt:selectedItem.createdAt||0}} profiles={profiles} ready={ready} busy={busy} onClose={()=>{if(!inFlight.current)setSelectedItem(null);}} onEdit={()=>{}} onArchive={()=>{}} actions={<>{restoreAction(selectedItem)}{deleteAction(selectedItem)}</>}/>}
  </section>;
}
