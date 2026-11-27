import { useState } from 'react';
import { ArrowUpRight, ImageOff } from 'lucide-react';
import type { Product } from '../types';
import type { Profiles } from '../services/publicArtisans';
import { formatPrice } from '../services/productValidation';
import { productCents } from '../services/catalogView';
import { ProductAuthorship } from './ProductAuthorship';

export function CatalogProductCard({piece, profiles, navigate, onDetails, headingLevel = 2}: {
  piece: Product; profiles: Profiles; navigate?: (path: string) => void; onDetails: () => void; headingLevel?: 2|3;
}) {
  const [failedPhoto, setFailedPhoto] = useState('');
  const price = productCents(piece);
  const Heading=headingLevel===3?'h3':'h2';
  return <article className="d1-product-card">
    <button type="button" className="d1-product-photo" onClick={onDetails} aria-label={`Ver detalhes de ${piece.name}`}>
      {piece.photoData && failedPhoto !== piece.photoData
        ? <img src={piece.photoData} alt={piece.name} width="600" height="600" loading="lazy" decoding="async" onError={() => setFailedPhoto(piece.photoData)} />
        : <span className="d1-photo-fallback"><ImageOff size={28} aria-hidden="true" />Fotografia indisponível</span>}
      <span className="d1-photo-open" aria-hidden="true"><ArrowUpRight size={18} /></span>
    </button>
    <div className="d1-product-info">
      {piece.categoryName && <p className="d1-eyebrow">{piece.categoryName}</p>}
      <Heading><button type="button" onClick={onDetails} title={piece.name}>{piece.name || 'Peça artesanal'}</button></Heading>
      <ProductAuthorship piece={piece} profiles={profiles} navigate={navigate} />
      {piece.sizeOptions?.length?<ul className="d1-size-prices" aria-label="Preços por tamanho">{piece.sizeOptions.map(size=><li key={size.id}><strong>{size.label}</strong><span>{formatPrice(size.priceCents)}</span></li>)}</ul>:<p className="d1-product-price">{price !== null ? formatPrice(price) : piece.price || 'Preço não informado'}</p>}
    </div>
  </article>;
}
