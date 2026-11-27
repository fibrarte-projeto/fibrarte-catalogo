import { useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ImageOff, ZoomIn, X, WifiOff } from 'lucide-react';
import type { Product } from '../types';
import type { Profiles } from '../services/publicArtisans';
import { validArtisanId, portfolioPath } from '../services/publicArtisans';
import { authorName, productCents, catalogProductById, groupCatalogProducts } from '../services/catalogView';
import { formatPrice } from '../services/productValidation';
import { relatedProducts, productWhatsApp } from '../services/productDetails';
import { PublicLink } from '../components/PublicLink';
import { CatalogProductCard } from '../components/CatalogProductCard';
import { BananaLeafDecoration } from '../components/BananaLeafDecoration';
import '../product-details.css';

export function PublicProductScreen({piece, pieces, ready, status, profiles, contactPhone, navigate, onOpen, onReturn, catalogHref = '/', onRetry}: {
  piece?: Product; pieces: Product[]; ready: boolean; status: string; profiles: Profiles; contactPhone: string;
  navigate: (path: string) => void; onOpen: (piece: Product) => void; onReturn: () => void; catalogHref?: string; onRetry: () => void;
}) {
  if(piece&&!piece.sizeOptions?.length&&/ — [PMG]$/.test(piece.name))piece=catalogProductById(pieces,piece.id)||piece;
  const zoom = useRef<HTMLDialogElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const [failedPhoto, setFailedPhoto] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState(false);
  const planning = Boolean(import.meta.env.DEV);
  const loading = !ready && /carregando|aguardando|sem confirmação/i.test(status);
  const name = piece ? authorName(piece,profiles) : '';
  const author = piece?.artisanId ? profiles[piece.artisanId] : undefined;
  const authorLink = piece?.artisanId && validArtisanId(piece.artisanId) && author?.status !== 'missing' ? portfolioPath(piece.artisanId) : null;
  const price = piece ? productCents(piece) : null;
  const related = piece ? relatedProducts(groupCatalogProducts(pieces),piece) : [];
  const contact = piece && ready ? productWhatsApp(contactPhone,piece,window.location.origin) : null;
  const returnLink = <PublicLink href={catalogHref} navigate={onReturn} className="d2-return"><ArrowLeft size={16} aria-hidden="true" />Voltar ao catálogo</PublicLink>;
  return <div className="d1-container d2-page" id="product-content">
    <nav className="d2-breadcrumb" aria-label="Navegação de contexto">{returnLink}{ready && piece && <><span aria-hidden="true">›</span><span aria-current="page">{piece.name}</span></>}</nav>
    {loading ? <section className="d2-loading" aria-label="Carregando peça" aria-busy="true"><div className="d2-loading-photo" /><div><p role="status">Carregando os detalhes da peça…</p><span /><span /><span /></div></section>
      : !ready ? <section className="d1-empty" role="alert"><WifiOff size={28} aria-hidden="true" /><h1>Não foi possível carregar esta peça</h1><p>{/permissão/i.test(status) ? 'O acesso está temporariamente indisponível. Tente novamente mais tarde.' : 'Verifique sua conexão e tente novamente.'}</p><button type="button" className="d1-button d1-button-primary" onClick={onRetry}>Tentar novamente</button></section>
      : !piece ? <section className="d1-empty" role="status"><h1>Esta peça não está disponível</h1><p>Ela pode ter sido retirada do catálogo ou o endereço pode estar incorreto.</p>{returnLink}</section>
      : <>
        <section className="d2-main" aria-labelledby="product-title">
          <div className="d2-photo-column">
            <button ref={photoButton} type="button" className="d2-photo-button" disabled={failedPhoto || !piece.photoData} aria-label={`Ampliar fotografia de ${piece.name}`} aria-haspopup="dialog" onClick={() => zoom.current?.showModal()}>
              {piece.photoData && !failedPhoto ? <img className="d2-main-photo" src={piece.photoData} alt={piece.name} onError={() => setFailedPhoto(true)} /> : <span className="d1-photo-fallback"><ImageOff size={32} aria-hidden="true" />Fotografia indisponível</span>}
              {piece.photoData && !failedPhoto && <span className="d2-zoom-label"><ZoomIn size={16} aria-hidden="true" />Ampliar fotografia</span>}
            </button>
          </div>
          <div className="d2-info">
            {piece.categoryName && <p className="d2-category-plan">{piece.categoryName}</p>}
            <h1 id="product-title" tabIndex={-1}>{piece.name}</h1>
            {piece.artisanId && name && <div className="d2-author">
              {author?.profile?.photoData && !failedAvatar && <img src={author.profile.photoData} alt="" width="48" height="48" onError={() => setFailedAvatar(true)} />}
              <div><p>Modelo criado por {authorLink ? <PublicLink href={authorLink} navigate={navigate}>{name}</PublicLink> : <span>{name}</span>}</p>{authorLink && <PublicLink className="d2-portfolio-link" href={authorLink} navigate={navigate}>Conheça outras criações <ArrowUpRight size={14} aria-hidden="true" /></PublicLink>}</div>
            </div>}
            {piece.sizeOptions?.length?<section className="d2-size-options" aria-labelledby="size-price-title"><h2 id="size-price-title">Tamanhos e preços</h2><dl>{piece.sizeOptions.map(size=><div key={size.id}><dt>Tamanho {size.label}</dt><dd><strong>{formatPrice(size.priceCents)}</strong><span>{size.measurements}</span></dd></div>)}</dl></section>:<p className="d2-price">{price !== null ? formatPrice(price) : piece.price || 'Preço não informado'}</p>}
            {piece.description?.trim() && <div className="d2-description"><h2>Sobre esta peça</h2><p>{piece.description}</p></div>}
            {(piece.material || piece.measurements&&!piece.sizeOptions?.length) && <section className="d2-specifications" aria-labelledby="specifications-title"><h2 id="specifications-title">Detalhes</h2><dl>{piece.material && <div><dt>Material</dt><dd>{piece.material}</dd></div>}{piece.measurements&&!piece.sizeOptions?.length && <div><dt>Medidas</dt><dd>{piece.measurements}</dd></div>}</dl></section>}
            <div className="d2-contact"><h2>Quer saber mais sobre esta peça?</h2>{contact ? <><p>Este catálogo apresenta nossas criações. Converse diretamente com a Fibrarte pelo WhatsApp para saber mais sobre a peça.</p><a className="d1-button d1-button-primary" href={contact} target="_blank" rel="noopener noreferrer">Consultar pelo WhatsApp <ArrowUpRight size={18} aria-hidden="true" /></a></> : <p>{piece.id.startsWith('visual-demo-') ? 'Peça de demonstração visual. O contato comercial não está disponível nesta prévia.' : 'O contato para esta peça ainda não foi informado.'}</p>}{planning && !contact && <button className="d1-button d1-button-primary d2-planned" type="button" disabled title="Disponível quando houver contato configurado e uma peça cadastrada">Consultar pelo WhatsApp</button>}</div>
          </div>
        </section>
        {related.length > 0 && <section className="d2-related" aria-labelledby="related-title"><div className="d2-related-heading"><h2 id="related-title">Outras criações de {name || 'sua artesã'}</h2>{authorLink && <PublicLink href={authorLink} navigate={navigate}>Ver portfólio <ArrowUpRight size={15} aria-hidden="true" /></PublicLink>}</div><div className="d1-product-grid">{related.map(other => <CatalogProductCard key={other.id} piece={other} profiles={profiles} navigate={navigate} onDetails={() => onOpen(other)} />)}</div></section>}
        {planning && !related.length && <section className="d2-planned d2-related-plan"><h2>Outras criações da artesã</h2><p>Esta área receberá peças da mesma criadora quando houver autoria e outros produtos associados. Nenhum produto aleatório será exibido.</p></section>}
        <dialog ref={zoom} className="d2-zoom" aria-label={`Fotografia ampliada de ${piece.name}`} onClose={() => photoButton.current?.focus()}>
          <div className="d2-zoom-top"><p>{piece.name}</p><button type="button" autoFocus className="d1-icon-button" aria-label="Fechar fotografia ampliada" onClick={() => zoom.current?.close()}><X aria-hidden="true" /></button></div>
          <div className="d2-zoom-image">{piece.photoData && !failedPhoto && <img src={piece.photoData} alt={`Fotografia ampliada de ${piece.name}`} />}</div>
          <p className="d2-zoom-hint">No celular, use o gesto de ampliar para observar os detalhes.</p>
        </dialog>
      </>}
    <BananaLeafDecoration variant="corner" />
  </div>;
}
