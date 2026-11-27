import React, { useState, useEffect, useRef } from 'react';
import type { Product, AppScreen, StoreSettings } from '../types';
import type { ArchiveTarget, BulkArchiveResult } from '../services/bulkArchive';
import type { Profiles } from '../services/publicArtisans';
import { AdminPieceDetailModal } from '../components/AdminPieceDetailModal';
import { AdminProductThumbnail } from '../components/AdminProductThumbnail';
import { authorName, productCents } from '../services/catalogView';
import { formatPrice } from '../services/productValidation';
import { selectAdminProducts, UNIDENTIFIED_AUTHOR, archiveErrorMessage, initialAdminListView } from '../services/adminProductView';
import type { AdminListViewState } from '../services/adminProductView';
import { AdminPageHeader } from '../components/AdminPageHeader';
import '../admin-products.css';
import { Plus, Search, SlidersHorizontal, X, Trash2, ArrowLeft, ArrowRight } from 'lucide-react';

interface ManageScreenProps {
  pieces: Product[]; storeSettings: StoreSettings; onUpdateStoreSettings: (settings: StoreSettings) => Promise<void>;
  onNavigate: (screen: AppScreen) => void; onDeletePiece: (id: string, expectedUpdatedAt?: number) => Promise<void>;
  onArchiveSelected?: (targets: ArchiveTarget[]) => Promise<BulkArchiveResult>;
  onEditPiece: (piece: Product) => void; onCreatePiece: () => void;
  previewOnly?: boolean; previewConfirmation?: boolean;
  viewState?: AdminListViewState; onViewStateChange?: (view: AdminListViewState) => void;
  profiles?: Profiles; ready?: boolean; status?: string; onRetry?: () => void;
}
const PAGE_SIZE = 20;
export const ManageScreen: React.FC<ManageScreenProps> = ({pieces,storeSettings,onDeletePiece,onEditPiece,onCreatePiece,profiles={},ready=true,status='',onRetry,previewOnly=false,previewConfirmation=false,viewState,onViewStateChange,onArchiveSelected}) => {
  const [localView,setLocalView]=useState<AdminListViewState>({...initialAdminListView});
  const view=viewState || localView;
  const {search,artisan,category='',filtersOpen,page,mobileLimit}=view;
  const updateView=(patch:Partial<AdminListViewState>)=>{
    if (['search','artisan','category','page','mobileLimit'].some(key=>key in patch)) {setSelection([]);setSelecting(false);}
    const next={...view,...patch};
    if(onViewStateChange) onViewStateChange(next); else setLocalView(next);
  };
  const filterView=(patch:Partial<AdminListViewState>)=>updateView({...patch,page:1,mobileLimit:PAGE_SIZE});
  const [selection,setSelection]=useState<Product[]>([]);
  const [selecting,setSelecting]=useState(false);
  const [bulkPending,setBulkPending]=useState<Product[]|null>(null);
  const [bulkReport,setBulkReport]=useState<{targets:Product[];result:BulkArchiveResult}|null>(null);
  const bulkConfirmation=useRef<HTMLDialogElement>(null);
  const [selectedPiece,setSelectedPiece]=useState<Product|null>(null);
  const [pending,setPending]=useState<Product|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const inFlight=useRef(false);
  const confirmation=useRef<HTMLDialogElement>(null);
  const archiveTrigger=useRef<HTMLElement|null>(null);
  useEffect(()=>setSelectedPiece(current=>current&&ready?pieces.find(piece=>piece.id===current.id)||null:current),[pieces,ready]);
  const visible=selectAdminProducts(pieces,profiles,search,artisan,category);
  const pages=Math.max(1,Math.ceil(visible.length/PAGE_SIZE));
  const currentPage=Math.min(page,pages);
  const paginated=visible.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
  const mobilePieces=visible.slice(0,mobileLimit);
  const authors=Array.from(new Set(pieces.map(piece=>piece.artisanId).filter((id):id is string=>Boolean(id))))
    .map(id=>({id,name:authorName(pieces.find(piece=>piece.artisanId===id)!,profiles)||'Nome não informado'})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const clear=()=>filterView({search:'',artisan:'',category:''});
  const loading=!ready&&/carregando|aguardando|sem confirmação/i.test(status);
  const requestArchive=(piece:Product)=>{archiveTrigger.current=document.activeElement as HTMLElement;setPending(piece);setError('');confirmation.current?.showModal();};
  const closeConfirmation=()=>{if(inFlight.current)return;confirmation.current?.close();setPending(null);archiveTrigger.current?.focus();};
  const archive=async()=>{
    if(!pending||inFlight.current||!ready||previewOnly)return;
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try {await onDeletePiece(pending.id,pending.updatedAt||0);setSelectedPiece(null);confirmation.current?.close();setPending(null);setNotice('Peça movida para a lixeira.');archiveTrigger.current?.focus();}
    catch(failure){setError(archiveErrorMessage(failure));}
    finally {inFlight.current=false;setBusy(false);}
  };
  useEffect(()=>{
    if(!inFlight.current&&ready) setSelection(current=>current.filter(item=>pieces.some(piece=>piece.id===item.id&&(piece.updatedAt||0)===(item.updatedAt||0))));
  },[pieces,ready,busy]);
  useEffect(()=>{
    if(typeof window==='undefined'||!window.matchMedia)return;
    const media=window.matchMedia('(max-width:1000px)');
    const clear=()=>{setSelection([]);setSelecting(false);};
    media.addEventListener('change',clear);return()=>media.removeEventListener('change',clear);
  },[]);
  const clearSelection=()=>{if(inFlight.current)return;setSelection([]);setSelecting(false);};
  const toggleSelection=(piece:Product)=>{if(inFlight.current)return;setSelection(current=>current.some(item=>item.id===piece.id)?current.filter(item=>item.id!==piece.id):[...current,piece]);};
  const selectScope=(scope:Product[])=>{
    if(inFlight.current)return;
    const all=scope.every(piece=>selection.some(item=>item.id===piece.id));
    setSelection(current=>all?current.filter(item=>!scope.some(piece=>piece.id===item.id)):[...current,...scope.filter(piece=>!current.some(item=>item.id===piece.id))]);
  };
  const scopeCheckbox=(scope:Product[],label:string)=>{
    const count=scope.filter(piece=>selection.some(item=>item.id===piece.id)).length;
    return <input type="checkbox" aria-label={label} checked={scope.length>0&&count===scope.length} aria-checked={count>0&&count<scope.length?'mixed':count===scope.length&&scope.length>0} ref={node=>{if(node)node.indeterminate=count>0&&count<scope.length;}} disabled={busy||!ready||!scope.length} onChange={()=>selectScope(scope)}/>;
  };
  const checkbox=(piece:Product)=><label className="a4-checkbox-target"><input type="checkbox" aria-label={`Selecionar ${piece.name}`} checked={selection.some(item=>item.id===piece.id)} disabled={busy||!ready} onChange={()=>toggleSelection(piece)}/></label>;
  const requestBulk=()=>{if(!selection.length||inFlight.current)return;setError('');setBulkPending([...selection]);archiveTrigger.current=document.activeElement as HTMLElement;bulkConfirmation.current?.showModal();};
  const archiveSelected=async()=>{
    if(!bulkPending||inFlight.current||previewOnly||!ready||!onArchiveSelected)return;
    inFlight.current=true;setBusy(true);setError('');setNotice('');setBulkReport(null);
    const targets=bulkPending;
    try {
      const result=await onArchiveSelected(targets.map(piece=>({id:piece.id,expectedUpdatedAt:piece.updatedAt||0})));
      setBulkReport({targets,result});setSelection(current=>current.filter(piece=>!result.archived.includes(piece.id)));
      setBulkPending(null);bulkConfirmation.current?.close();
      if(result.archived.length===targets.length) {setNotice(`${result.archived.length} ${result.archived.length===1?'peça movida':'peças movidas'} para a lixeira.`);setSelecting(false);}
    } catch(failure){setError(archiveErrorMessage(failure));}
    finally {inFlight.current=false;setBusy(false);}
  };
  const actions=(piece:Product)=><div className="a3-row-actions"><button type="button" className="a3-button a3-edit" disabled={busy||!ready||previewOnly} onClick={()=>onEditPiece(piece)} aria-label={`Editar ${piece.name}`}>Editar</button><button type="button" className="a3-archive" disabled={busy||!ready||previewOnly&&!previewConfirmation} onClick={()=>requestArchive(piece)} aria-label={`Excluir ${piece.name}`}><Trash2 size={15} aria-hidden="true"/><span>Excluir</span></button></div>;
  const price=(piece:Product)=>{const cents=productCents(piece);return cents!==null?formatPrice(cents):piece.price||'Preço não informado';};
  return <section className="a3-products" aria-labelledby="admin-products-title">
    <AdminPageHeader title="Produtos" subtitle="Gerencie as peças do catálogo Fibrarte." id="admin-products-title" meta={<p className="a3-total" role="status">{ready?`${pieces.length} ${pieces.length===1?'peça cadastrada':'peças cadastradas'}`:loading?'Carregando peças…':'Peças indisponíveis'}</p>}><button type="button" className="a3-button a3-primary" disabled={busy||previewOnly} onClick={onCreatePiece}><Plus size={18} aria-hidden="true"/>Cadastrar peça</button></AdminPageHeader>
    {notice&&<p className="a3-message a3-success" role="status">{notice}</p>}
    {bulkReport&&<section className="a3-message a4-bulk-report" role="status" aria-label="Resultado da exclusão em lote">{(['archived','remaining','unknown'] as const).map(kind=>bulkReport.result[kind].length>0&&<div key={kind}><strong>{kind==='archived'?'Movidas para a lixeira':kind==='remaining'?'Permaneceram no catálogo':'Não foi possível confirmar'}: {bulkReport.result[kind].length}</strong><ul>{bulkReport.targets.filter(piece=>bulkReport.result[kind].includes(piece.id)).map(piece=><li key={piece.id}>{piece.name}</li>)}</ul></div>)}{bulkReport.result.unknown.length>0&&<p>Atualize a lista para conferir estas peças antes de tentar novamente.</p>}{onRetry&&(bulkReport.result.remaining.length>0||bulkReport.result.unknown.length>0)&&<button type="button" className="a3-button" onClick={onRetry}>Atualizar lista</button>}</section>}
    <div className="a3-list-toolbar"><label className="a3-search"><Search size={18} aria-hidden="true"/><span className="a3-sr-only">Buscar peça ou artesã</span><input disabled={busy} type="search" placeholder="Buscar peça ou artesã" value={search} onChange={event=>filterView({search:event.target.value})}/></label><button type="button" className="a3-button a3-filter-toggle" aria-expanded={filtersOpen} aria-controls="admin-product-filters" onClick={()=>updateView({filtersOpen:!filtersOpen})}><SlidersHorizontal size={17} aria-hidden="true"/>Filtros{artisan||category?` (${Number(Boolean(artisan))+Number(Boolean(category))})`:''}</button><div id="admin-product-filters" className={`a3-list-filters${filtersOpen?' is-open':''}`}><label><span className="a3-sr-only">Filtrar por artesã</span><select disabled={busy} value={artisan} onChange={event=>filterView({artisan:event.target.value})}><option value="">Todas as artesãs</option><option value={UNIDENTIFIED_AUTHOR}>Sem autoria identificada</option>{authors.map(author=><option value={author.id} key={author.id}>{author.name}</option>)}</select></label>{pieces.some(piece=>piece.categoryId&&piece.categoryName)&&<label><span className="a3-sr-only">Filtrar por categoria</span><select disabled={busy} value={category} onChange={event=>filterView({category:event.target.value})}><option value="">Todas as categorias</option>{Array.from(new Map(pieces.filter(piece=>piece.categoryId&&piece.categoryName).map(piece=>[piece.categoryId!,piece.categoryName!])).entries()).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}</div><button type="button" className="a3-button a4-select-mode-trigger" disabled={busy||!ready} aria-pressed={selecting} onClick={()=>{if(selecting)clearSelection();else setSelecting(true);}}>{selecting?'Cancelar seleção':'Selecionar'}</button></div>
    {(search||artisan||category)&&<div className="a3-filter-chips" aria-label="Filtros ativos">{search&&<button type="button" onClick={()=>filterView({search:''})} aria-label="Remover busca">Busca: {search}<X size={13} aria-hidden="true"/></button>}{artisan&&<button type="button" onClick={()=>filterView({artisan:''})} aria-label="Remover filtro de artesã">{artisan===UNIDENTIFIED_AUTHOR?'Sem autoria identificada':authors.find(author=>author.id===artisan)?.name||'Artesã selecionada'}<X size={13} aria-hidden="true"/></button>}{category&&<button type="button" onClick={()=>filterView({category:''})} aria-label="Remover filtro de categoria">{pieces.find(piece=>piece.categoryId===category)?.categoryName}<X size={13}/></button>}<button type="button" className="a3-clear" onClick={clear}>Limpar todos</button></div>}
    {selection.length>0&&<div className="a4-selection-bar" role="region" aria-label="Ações das peças selecionadas"><strong>{selection.length} {selection.length===1?'peça selecionada':'peças selecionadas'}</strong><div><button type="button" className="a3-button a3-primary" disabled={busy||!ready||previewOnly&&!previewConfirmation||!onArchiveSelected&&!previewOnly} onClick={requestBulk}>Excluir selecionadas</button><button type="button" className="a3-button a4-clear-desktop" disabled={busy} onClick={clearSelection}>Limpar seleção</button><button type="button" className="a3-button a4-clear-mobile" disabled={busy} onClick={clearSelection}>Cancelar</button></div>{busy&&<p role="status">Excluindo peças. Aguarde a confirmação.</p>}</div>}
    {selecting&&ready&&mobilePieces.length>0&&<label className="a4-mobile-select-all">{scopeCheckbox(mobilePieces,'Selecionar todas as peças exibidas')}Selecionar todas as peças exibidas</label>}
    {loading?<div className="a3-list-skeleton" role="status" aria-label="Carregando peças">{Array.from({length:6},(_,i)=><div key={i} aria-hidden="true"><span/><span/><span/></div>)}</div>
      :!ready?<div className="a3-empty" role="alert"><h2>Não foi possível carregar as peças.</h2><p>{/permissão/i.test(status)?'Confira seu acesso e tente entrar novamente.':'Verifique sua conexão e tente novamente.'}</p>{onRetry&&<button type="button" className="a3-button" onClick={onRetry}>Tentar novamente</button>}</div>
      :!visible.length?<div className="a3-empty" role="status"><h2>{pieces.length?'Nenhuma peça encontrada.':'Nenhuma peça cadastrada ainda.'}</h2><p>{pieces.length?'Tente buscar por outro nome ou alterar os filtros.':'Cadastre sua primeira peça para começar a montar o catálogo.'}</p><button type="button" className="a3-button a3-primary" disabled={previewOnly&&!pieces.length} onClick={pieces.length?clear:onCreatePiece}>{pieces.length?'Limpar filtros':'Cadastrar peça'}</button></div>
      :<>
        <div className="a3-table-wrap"><table className="a3-table"><caption className="a3-sr-only">Produtos do catálogo e ações de gerenciamento</caption><thead><tr><th scope="col" className="a4-selection-cell"><label className="a4-checkbox-target">{scopeCheckbox(paginated,'Selecionar todas as peças desta página')}</label></th><th scope="col">Foto</th><th scope="col">Peça</th><th scope="col">Artesã</th><th scope="col">Categoria</th><th scope="col">Preço</th><th scope="col">Ações</th></tr></thead><tbody>{paginated.map(piece=><tr key={piece.id}><td className="a4-selection-cell">{checkbox(piece)}</td><td><AdminProductThumbnail src={piece.photoData} name={piece.name}/></td><td><button type="button" className="a3-product-name" disabled={!ready} aria-label={`Ver detalhes de ${piece.name}`} onClick={()=>setSelectedPiece(piece)}>{piece.name}</button></td><td className="a3-author">{authorName(piece,profiles)||'Não informada'}</td><td className="a3-category">{piece.categoryName?.trim()||<span className="a3-category-empty">Sem categoria</span>}</td><td className="a3-price">{price(piece)}</td><td>{actions(piece)}</td></tr>)}</tbody></table></div>
        <ul className={`a3-mobile-products${selecting?' is-selecting':''}`}>{mobilePieces.map(piece=><li key={piece.id}>{selecting&&<span className="a4-mobile-checkbox">{checkbox(piece)}</span>}<AdminProductThumbnail src={piece.photoData} name={piece.name}/><div className="a3-mobile-product-info"><button type="button" className="a3-product-name" disabled={!ready} aria-label={`Ver detalhes de ${piece.name}`} onClick={()=>setSelectedPiece(piece)}>{piece.name}</button><p className="a3-author">{authorName(piece,profiles)||'Não informada'}</p>{piece.categoryName?.trim()&&<p className="a3-category">{piece.categoryName}</p>}<p className="a3-price">{price(piece)}</p></div>{actions(piece)}</li>)}</ul>
        <nav className="a3-pagination a4-desktop-pagination" aria-label="Páginas de produtos"><p>Mostrando {(currentPage-1)*PAGE_SIZE+1}–{Math.min(currentPage*PAGE_SIZE,visible.length)} de {visible.length}</p>{pages>1&&<div><button type="button" className="a3-button" disabled={currentPage===1||busy} onClick={()=>updateView({page:currentPage-1})} aria-label="Página anterior"><ArrowLeft size={16}/></button><span>Página {currentPage} de {pages}</span><button type="button" className="a3-button" disabled={currentPage===pages||busy} onClick={()=>updateView({page:currentPage+1})} aria-label="Próxima página"><ArrowRight size={16}/></button></div>}</nav>
        <div className="a4-mobile-pagination"><p role="status">Mostrando {Math.min(mobileLimit,visible.length)} de {visible.length} peças</p>{mobileLimit<visible.length&&<button type="button" className="a3-button" disabled={busy} onClick={()=>updateView({mobileLimit:Math.min(mobileLimit+PAGE_SIZE,visible.length)})}>Ver mais peças</button>}</div>
      </>}
    <dialog ref={confirmation} className="a3-confirmation" aria-labelledby="archive-title" onCancel={event=>{if(inFlight.current)event.preventDefault();}} onClose={()=>{if(!inFlight.current){setPending(null);archiveTrigger.current?.focus();}}}><h2 id="archive-title">Excluir esta peça?</h2><p className="a3-confirmation-name">{pending?.name}</p>{previewOnly&&<p>Prévia visual: nenhuma peça será excluída.</p>}<p>A peça será retirada do catálogo público e poderá ser recuperada na lixeira em até 30 dias.</p>{!ready&&<p role="alert">Não foi possível confirmar os produtos. Feche esta janela e confira sua conexão.</p>}{error&&<p className="a3-message a3-error" role="alert">{error}</p>}<div><button type="button" className="a3-button" disabled={busy} onClick={closeConfirmation}>Cancelar</button><button type="button" className="a3-button a3-primary" disabled={busy||!ready||previewOnly} onClick={archive}>{busy?'Excluindo…':'Excluir peça'}</button></div></dialog>
    <dialog ref={bulkConfirmation} className="a3-confirmation" aria-labelledby="bulk-archive-title" onCancel={event=>{if(inFlight.current)event.preventDefault();}} onClose={()=>{if(!inFlight.current){setBulkPending(null);archiveTrigger.current?.focus();}}}><h2 id="bulk-archive-title">Excluir {bulkPending?.length||0} {bulkPending?.length===1?'peça':'peças'}?</h2><p>As peças selecionadas serão retiradas do catálogo público e movidas para a lixeira, onde poderão ser recuperadas conforme a política de retenção.</p>{previewOnly&&<p>Prévia visual: nenhuma peça será excluída.</p>}{error&&<p role="alert" className="a3-message a3-error">{error}</p>}<div><button type="button" className="a3-button" disabled={busy} onClick={()=>{bulkConfirmation.current?.close();setBulkPending(null);archiveTrigger.current?.focus();}}>Cancelar</button><button type="button" className="a3-button a3-primary" disabled={busy||!ready||previewOnly||!onArchiveSelected} onClick={archiveSelected}>{busy?'Excluindo…':`Excluir ${bulkPending?.length||0} ${bulkPending?.length===1?'peça':'peças'}`}</button></div></dialog>
    {selectedPiece&&<AdminPieceDetailModal piece={selectedPiece} profiles={profiles} ready={ready} busy={busy} previewOnly={previewOnly} onClose={()=>setSelectedPiece(null)} onArchive={requestArchive} onEdit={piece=>{setSelectedPiece(null);onEditPiece(piece);}}/>}
  </section>;
};
