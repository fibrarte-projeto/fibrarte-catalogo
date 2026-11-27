import type { Product } from '../types';
import type { Profiles } from '../services/publicArtisans';
import { portfolioPath, validArtisanId } from '../services/publicArtisans';
import { PublicLink } from './PublicLink';
export function ProductAuthorship({piece, profiles = {}, navigate}: {
  piece: Product; profiles?: Profiles; navigate?: (path: string) => void;
}) {
  if (!piece.artisanId) return null;
  const result = profiles[piece.artisanId];
  // Usa o nome atual do cadastro, sem regravar o produto quando a artesã é renomeada.
  const name = result?.profile?.name || piece.artisanName;
  if (!name) return result?.status === 'loading' ? <p className="text-sm" role="status">Carregando autoria…</p> : null;
  return <p className="break-words text-sm text-[#3C5C2D]">Criado por: {validArtisanId(piece.artisanId) && result?.status !== 'missing'
    ? <PublicLink href={portfolioPath(piece.artisanId)} navigate={navigate} className="inline-block min-h-11 py-2 font-bold underline underline-offset-4">{name}</PublicLink>
    : <span>{name}</span>}</p>;
}
