import type { Product } from '../types';
import type { Profiles } from './publicArtisans';
import { parsePrice } from './productValidation';

export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
export function authorName(piece: Product, profiles: Profiles = {}): string {
  return piece.artisanId ? profiles[piece.artisanId]?.profile?.name || piece.artisanName || '' : '';
}
export function productCents(piece: Product): number | null {
  if (Number.isSafeInteger(piece.priceCents) && piece.priceCents! > 0) return piece.priceCents!;
  try { return parsePrice(piece.price || ''); } catch { return null; }
}
export interface CatalogFilters {search: string; category?: string; categories?: string[]; artisans: string[]; minimum: string; maximum: string; sort: string}
export const emptyFilters: CatalogFilters = {search:'', artisans:[], minimum:'', maximum:'', sort:'recent'};
export function priceBound(value: string): number | null {
  if (!value.trim()) return null;
  if (/^0([,.]0{1,2})?$/.test(value.trim())) return 0;
  try {return parsePrice(value);} catch {return NaN;}
}
export function priceFilterError(filters: CatalogFilters): string {
  const min = priceBound(filters.minimum), max = priceBound(filters.maximum);
  if (Number.isNaN(min) || Number.isNaN(max)) return 'Informe um preço válido, como 45,90.';
  return min !== null && max !== null && min > max ? 'O preço mínimo deve ser menor ou igual ao máximo.' : '';
}
export function selectCatalog(pieces: Product[], profiles: Profiles, filters: CatalogFilters): Product[] {
  const term = normalizeSearch(filters.search), min = priceBound(filters.minimum), max = priceBound(filters.maximum);
  if (priceFilterError(filters)) return [];
  return pieces.filter(piece => {
    const price = productCents(piece);
    const prices=piece.sizeOptions?.map(size=>size.priceCents)||[price];
    return (!term || normalizeSearch([piece.name, piece.description, authorName(piece, profiles)].join(' ')).includes(term))
      && (!filters.category || piece.categoryId === filters.category)
      && (!filters.categories?.length || filters.categories.includes(piece.categoryId || '__none__'))
      && (!filters.artisans.length || filters.artisans.includes(piece.artisanId || '__none__'))
      && prices.some(value=>(min===null||value!==null&&value>=min)&&(max===null||value!==null&&value<=max));
  }).sort((a,b) => {
    const ap = productCents(a), bp = productCents(b);
    if (filters.sort === 'price-asc' || filters.sort === 'price-desc') {
      if (ap === null || bp === null) return ap === bp ? a.id.localeCompare(b.id) : ap === null ? 1 : -1;
      return (filters.sort === 'price-asc' ? ap - bp : bp - ap) || a.id.localeCompare(b.id);
    }
    if (filters.sort === 'name') return a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id);
    return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
  });
}

/** Reúne variações explícitas P/M/G sem alterar IDs ou o armazenamento existente.
 * Nome, descrição, foto e autoria devem concordar; nomes semelhantes não bastam. */
export function groupCatalogProducts(pieces: Product[]): Product[] {
  const groups = new Map<string, {base: string; description: string; members: {piece: Product; label: string; measurements: string}[]}>();
  const keys = new Map<string,string>();
  for (const piece of pieces) {
    if (piece.sizeOptions?.length) continue;
    const name = /^(.*) — ([PMG])$/.exec(piece.name);
    if (!name || !piece.photoData || !Number.isSafeInteger(piece.priceCents) || piece.priceCents! <= 0) continue;
    const suffix = '\nTamanho ' + name[2] + '.';
    const prefix = 'Tamanho ' + name[2] + ' · ';
    if (!piece.description.endsWith(suffix) || !piece.measurements?.startsWith(prefix)) continue;
    const description = piece.description.slice(0,-suffix.length);
    const key = JSON.stringify([name[1],description,piece.photoData,piece.artisanId||'',piece.artisanName||'',piece.categoryId||'',piece.categoryName||'',piece.material||'']);
    const group = groups.get(key) || {base:name[1],description,members:[]};
    group.members.push({piece,label:name[2],measurements:piece.measurements.slice(prefix.length)});
    groups.set(key,group);keys.set(piece.id,key);
  }
  if(!keys.size)return pieces;
  const used = new Set<string>();
  return pieces.flatMap(piece => {
    const key=keys.get(piece.id);if(!key)return [piece];
    const group=groups.get(key)!;
    // Duplicidade de um mesmo tamanho precisa de revisão, não de fusão silenciosa.
    if(new Set(group.members.map(m=>m.label)).size!==group.members.length)return [piece];
    if(used.has(key))return [];used.add(key);
    const members=group.members.slice().sort((a,b)=>'PMG'.indexOf(a.label)-'PMG'.indexOf(b.label));
    const first=members[0].piece;
    return [{...first,name:group.base,description:group.description,priceCents:Math.min(...members.map(m=>m.piece.priceCents!)),
      createdAt:Math.max(...members.map(m=>m.piece.createdAt)),updatedAt:Math.max(...members.map(m=>m.piece.updatedAt||0)),
      measurements:members.map(m=>m.label+': '+m.measurements).join('\n'),
      sizeOptions:members.map(m=>({id:m.piece.id,label:m.label,priceCents:m.piece.priceCents!,measurements:m.measurements}))}];
  });
}
export function catalogProductById(pieces: Product[],id:string): Product|undefined {
  if(!pieces.some(piece=>piece.id===id))return undefined;
  const group=groupCatalogProducts(pieces).find(piece=>piece.id===id||piece.sizeOptions?.some(size=>size.id===id));
  return group?{...group,id}:undefined;
}
