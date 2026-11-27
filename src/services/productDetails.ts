import type { Product } from '../types';
import { whatsappContact } from './institutionalPhone';

export const validProductId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id);
export function productPath(id: string): string {
  if (!validProductId(id)) throw Error('Identificador de peça inválido.');
  return '/produtos/' + encodeURIComponent(id);
}
export function relatedProducts(pieces: Product[], piece: Product): Product[] {
  return piece.artisanId ? pieces.filter(other => other.id !== piece.id && !other.sizeOptions?.some(size=>size.id===piece.id) && other.artisanId === piece.artisanId).slice(0,4) : [];
}
export function productWhatsApp(phone: string, piece: Product, origin: string): string | null {
  const contact = whatsappContact(phone);
  if (!contact || piece.id.startsWith('visual-demo-')) return null;
  const base = new URL(origin);
  if (!['https:','http:'].includes(base.protocol) || base.username || base.password) return null;
  const url = new URL(productPath(piece.id),base.origin).href;
  return `${contact}?text=${encodeURIComponent(`Olá! Vi a peça ${piece.name} no catálogo da Fibrarte e gostaria de saber mais sobre ela. Vocês podem me passar mais informações?\n\n${url}`)}`;
}
