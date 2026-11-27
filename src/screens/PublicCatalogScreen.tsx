import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X, ArrowUpRight, WifiOff } from 'lucide-react';
import type { Product } from '../types';
import type { Profiles } from '../services/publicArtisans';
import { authorName, groupCatalogProducts, emptyFilters, priceFilterError, selectCatalog } from '../services/catalogView';
import type { CatalogFilters } from '../services/catalogView';
import { CatalogProductCard } from '../components/CatalogProductCard';
import { PieceDetailModal } from '../components/PieceDetailModal';
import { PortfolioProductGrid } from './PortfolioProductGrid';
import '../catalog.css';
import brandSymbol from '../assets/fibrarte-symbol-flat.png';
import { PublicIntro } from '../components/PublicIntro';
import { BananaLeafDecoration } from '../components/BananaLeafDecoration';

interface PublicCatalogScreenProps {
  pieces: Product[]; contactPhone: string; profiles?: Profiles; navigate?: (path: string) => void;
  onOpenProduct?: (piece: Product) => void;
  embedded?: boolean; ready?: boolean; status?: string; onRetry?: () => void;
}

export function PublicCatalogScreen(props: PublicCatalogScreenProps) {
  // O portfólio mantém sua apresentação anterior até a etapa específica do redesign.
  return props.embedded ? <PortfolioProductGrid {...props} /> : <CatalogPage {...props} />;
}

export function CatalogPage({pieces, contactPhone, profiles = {}, navigate, ready = true, status = '', onRetry, onOpenProduct}: PublicCatalogScreenProps) {
  pieces=groupCatalogProducts(pieces);
  const [filters, setFilters] = useState<CatalogFilters>({...emptyFilters});
  const [activePiece, setActivePiece] = useState<Product | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const detailsTrigger = useRef<HTMLElement | null>(null);
  const sortInput = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    setActivePiece(current => {const next=current&&ready?pieces.find(piece=>piece.id===current.id)||null:null;
      return current?.sizeOptions&&next&&current.id===next.id&&current.updatedAt===next.updatedAt&&JSON.stringify(current.sizeOptions)===JSON.stringify(next.sizeOptions)?current:next;});
  }, [pieces, ready]);
  const update = (key: Exclude<keyof CatalogFilters, 'artisans'|'categories'>, value: string) => setFilters(current => ({...current, [key]:value}));
  const toggleArtisan = (id: string) => setFilters(current => ({...current, artisans:current.artisans.includes(id) ? current.artisans.filter(value => value !== id) : [...current.artisans,id]}));
  const toggleCategory = (id: string) => setFilters(current => ({...current, categories:current.categories?.includes(id) ? current.categories.filter(value=>value!==id) : [...current.categories||[],id]}));
  const reset = () => setFilters({...emptyFilters, sort:filters.sort});
  const filtered = selectCatalog(pieces, profiles, filters);
  const error = priceFilterError(filters);
  const authors = Array.from(new Set(pieces.map(piece => piece.artisanId).filter((id): id is string => Boolean(id))))
    .map(id => ({id, name:authorName(pieces.find(piece => piece.artisanId === id)!, profiles)}))
    .filter(author => author.name).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
  if(pieces.some(piece=>!piece.artisanId)) authors.push({id:'__none__',name:'Sem autoria informada'});
  const categories = Array.from(new Map(pieces.filter(piece=>piece.categoryId && piece.categoryName).map(piece=>[piece.categoryId!,{id:piece.categoryId!,name:piece.categoryName!}])).values()).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  if(pieces.some(piece=>!piece.categoryId)) categories.push({id:'__none__',name:'Sem categoria'});
  const activeFilters = [Boolean(filters.search.trim()), Boolean(filters.minimum), Boolean(filters.category), Boolean(filters.maximum)].filter(Boolean).length + filters.artisans.length + (filters.categories?.length || 0);
  const loading = !ready && /carregando|aguardando|sem confirmação/i.test(status);
  const unavailableMessage = /permissão/i.test(status) ? 'O acesso ao catálogo está temporariamente indisponível. Tente novamente mais tarde.' : /não configurado/i.test(status) ? 'O catálogo ainda não está disponível neste ambiente. Tente novamente mais tarde.' : 'Verifique sua conexão e tente novamente. Nenhuma peça foi carregada nesta tentativa.';
  const stateText = !ready ? 'Não foi possível carregar o catálogo' : !pieces.length ? 'Novas histórias estão a caminho' : 'Nenhuma peça encontrada';
  const openDetails = (piece: Product) => {if (onOpenProduct) {onOpenProduct(piece); return;} detailsTrigger.current = document.activeElement as HTMLElement; setActivePiece(piece);};
  const closeDetails = () => {setActivePiece(null); detailsTrigger.current?.focus();};
  function filterFields(prefix: string) {
    return <>
      <div className="d1-filter-heading"><h2>Filtrar peças</h2><SlidersHorizontal size={17} aria-hidden="true" /></div>
      {categories.length>0&&<fieldset><legend>Categorias</legend><FilterSelectAll options={categories} selected={filters.categories||[]} onChange={ids=>setFilters(current=>({...current,categories:ids}))}/>{categories.map(category=><label className="d1-radio" key={category.id}><input type="checkbox" checked={Boolean(filters.categories?.includes(category.id))} onChange={()=>toggleCategory(category.id)}/><span>{category.name}</span></label>)}</fieldset>}
      {authors.length > 0 && <fieldset><legend>Artesãs</legend><FilterSelectAll options={authors} selected={filters.artisans} onChange={ids=>setFilters(current=>({...current,artisans:ids}))}/>
        {authors.map(author => <label className="d1-radio" key={author.id}><input type="checkbox" checked={filters.artisans.includes(author.id)} onChange={() => toggleArtisan(author.id)} /><span>{author.name}</span></label>)}
      </fieldset>}
      <fieldset><legend>Faixa de preço</legend><div className="d1-price-fields">
        <label htmlFor={`${prefix}-minimum`}>Mínimo (R$)<input id={`${prefix}-minimum`} inputMode="decimal" placeholder="0,00" value={filters.minimum} onChange={event => update('minimum',event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${prefix}-price-error` : undefined} /></label>
        <label htmlFor={`${prefix}-maximum`}>Máximo (R$)<input id={`${prefix}-maximum`} inputMode="decimal" placeholder="Sem limite" value={filters.maximum} onChange={event => update('maximum',event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${prefix}-price-error` : undefined} /></label>
      </div>{error && <p id={`${prefix}-price-error`} role="alert" className="d1-error-text">{error}</p>}</fieldset>
      <button type="button" className="d1-text-button" onClick={reset} disabled={!activeFilters}>Limpar filtros</button>
    </>;
  }
  return <div className="d1-catalog d1-container" id="catalog-content">
    <PublicIntro id="catalog-title" title="Nosso catálogo" eyebrow="Fibrarte · Feito à mão, feito com história" description="Conheça peças que transformam a fibra da bananeira em arte, valorizando o trabalho e a criatividade das nossas artesãs."/>
    <div className="d1-catalog-layout">
      <aside className="d1-filter-sidebar" aria-label="Filtros do catálogo">{filterFields('desktop')}</aside>
      <section className="d1-results" aria-label="Peças do catálogo" aria-busy={loading}>
        <div className="d1-toolbar"><label className="d1-search" htmlFor="catalog-search"><Search size={19} aria-hidden="true" /><span className="d1-sr-only">Buscar por produto ou artesã</span><input id="catalog-search" type="search" placeholder="Busque uma peça ou artesã" value={filters.search} onChange={event => update('search',event.target.value)} /></label>
          <label className="d1-sort" htmlFor="catalog-sort"><span className="d1-sr-only">Ordenar produtos</span><select ref={sortInput} id="catalog-sort" value={filters.sort} onChange={event => update('sort',event.target.value)}><option value="recent">Mais recentes</option><option value="price-asc">Menor preço</option><option value="price-desc">Maior preço</option><option value="name">Nome: A a Z</option></select></label>
          <button ref={filterTrigger} type="button" className="d1-button d1-filter-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}><SlidersHorizontal size={17} />Filtros{activeFilters > 0 && <span className="d1-filter-count">{activeFilters}</span>}</button>
        </div>
        <div className="d1-results-summary"><p role="status" aria-live="polite">{!ready ? loading ? 'Carregando peças…' : 'Catálogo indisponível' : `${filtered.length} ${filtered.length === 1 ? 'peça encontrada' : 'peças encontradas'}`}</p><span className="d1-summary-note">Da natureza, pelas mãos de quem cria.</span></div>
        {activeFilters > 0 && <div className="d1-filter-chips" aria-label="Filtros ativos">
          {filters.artisans.map(id => {const name = authors.find(author => author.id === id)?.name || 'selecionada'; return <button key={id} type="button" onClick={() => toggleArtisan(id)} aria-label={`Remover filtro Artesã: ${name}`}>Artesã: {name}<X size={13} aria-hidden="true" /></button>;})}
          {filters.categories?.map(id=><button key={'category-'+id} type="button" onClick={()=>toggleCategory(id)}>Categoria: {categories.find(item=>item.id===id)?.name}<X size={13} aria-hidden="true"/></button>)}
          {filters.category && <button type="button" onClick={()=>update('category','')} aria-label="Remover filtro de categoria">Categoria: {pieces.find(piece=>piece.categoryId===filters.category)?.categoryName}<X size={13}/></button>}
          {([['search', filters.search.trim() && `Busca: ${filters.search.trim()}`], ['minimum', filters.minimum && `A partir de R$ ${filters.minimum}`], ['maximum', filters.maximum && `Até R$ ${filters.maximum}`]] as const).map(([key,label]) => label && <button key={key} type="button" onClick={() => update(key,'')} aria-label={`Remover filtro ${label}`}>{label}<X size={13} aria-hidden="true" /></button>)}
          <button type="button" className="d1-clear-all" onClick={reset}>Limpar todos</button>
        </div>}
        {loading ? <div className="d1-product-grid" aria-label="Carregando catálogo">{Array.from({length:6},(_,index) => <div className="d1-skeleton" key={index} aria-hidden="true"><div /><span /><span /><span /></div>)}</div>
          : !ready || !filtered.length ? <div className="d1-empty" role={!ready ? 'alert' : 'status'}>{!ready ? <WifiOff size={28} aria-hidden="true" /> : <img className="d1-empty-symbol" src={brandSymbol} alt="" width="480" height="855" />}<h2>{stateText}</h2><p>{!ready ? unavailableMessage : !pieces.length ? 'As peças aparecerão aqui quando forem publicadas. Volte em breve para conhecer nosso artesanato.' : error || 'Experimente outra busca ou remova alguns filtros para encontrar mais peças.'}</p>
            {!ready && onRetry && <button type="button" className="d1-button d1-button-primary" onClick={onRetry}>Tentar novamente</button>}{ready && activeFilters > 0 && <button type="button" className="d1-button" onClick={reset}>Limpar busca e filtros</button>}
          </div>
          : <div className="d1-product-grid">{filtered.map(piece => <CatalogProductCard key={piece.id} piece={piece} profiles={profiles} navigate={navigate} onDetails={() => openDetails(piece)} />)}</div>}
        {ready && filtered.length > 0 && <p className="d1-catalog-end">Cada peça carrega um jeito único de criar. <img src={brandSymbol} alt="" width="480" height="855" /></p>}
      </section>
    </div>
    <BananaLeafDecoration variant="corner" />
    <dialog ref={dialog} className="d1-filter-dialog" aria-labelledby="mobile-filter-title" onClose={() => filterTrigger.current?.focus()}>
      <div className="d1-dialog-top"><h2 id="mobile-filter-title">Encontre sua peça</h2><button type="button" autoFocus className="d1-icon-button" aria-label="Fechar filtros" onClick={() => dialog.current?.close()}><X /></button></div>
      <div className="d1-dialog-fields">{filterFields('mobile')}</div><div className="d1-dialog-bottom"><button type="button" className="d1-button d1-button-primary" onClick={() => dialog.current?.close()}>Ver {ready ? filtered.length : ''} {filtered.length === 1 ? 'peça' : 'peças'}<ArrowUpRight size={17} /></button></div>
    </dialog>
    {activePiece && <PieceDetailModal piece={activePiece} profiles={profiles} navigate={navigate} contactPhone={contactPhone} onClose={closeDetails} />}
  </div>;
}

function FilterSelectAll({options,selected,onChange}:{options:{id:string}[];selected:string[];onChange:(ids:string[])=>void}) {
 const input=useRef<HTMLInputElement>(null);
 const count=options.filter(option=>selected.includes(option.id)).length;
 useEffect(()=>{if(input.current)input.current.indeterminate=count>0&&count<options.length;},[count,options.length]);
 return <label className="d1-radio d9-select-all"><input ref={input} type="checkbox" checked={count===options.length&&count>0} onChange={()=>onChange(count===options.length?[]:options.map(option=>option.id))}/><span>Selecionar todas</span></label>;
}
