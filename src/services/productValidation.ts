import type { Product } from '../types';
export const MAX_PHOTO_DATA_LENGTH = 500000;
export const MAX_DOCUMENT_BYTES = 900000;
export const MAX_SOURCE_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PRICE_CENTS = 100000000;
export function formatPrice(cents: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}
export function parsePrice(input: string): number {
  let value = input.trim().replace(/^R\$\s*/, '').replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)) value = value.replace(/\./g, '');
  if (!/^\d{1,9}([,.]\d{1,2})?$/.test(value)) throw new Error('Informe um preço válido, como 45,90.');
  const [whole, fraction = ''] = value.replace('.', ',').split(',');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > MAX_PRICE_CENTS)
    throw new Error('O preço deve ser maior que zero e no máximo R$ 1.000.000,00.');
  return cents;
}
export function timestampMillis(value: unknown): number {
  if (typeof value === 'number') return value;
  if (value && typeof (value as {toMillis?: unknown}).toMillis === 'function') return (value as {toMillis: () => number}).toMillis();
  return 0;
}
export function validatePhotoData(value: string): void {
  if (!value || value.length > MAX_PHOTO_DATA_LENGTH || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
    throw new Error('Escolha uma foto JPEG, PNG ou WebP válida. A foto processada deve ter até 500 mil caracteres.');
  const [prefix, payload] = value.split(',');
  if (payload.length % 4 !== 0 ||
    (prefix.includes('jpeg') && !payload.startsWith('/9j/')) ||
    (prefix.includes('png') && !payload.startsWith('iVBORw0KGgo')) ||
    (prefix.includes('webp') && !payload.startsWith('UklGR')))
    throw new Error('O conteúdo da fotografia não corresponde ao formato informado.');
}
export function validateProduct(product: Product, unchangedPhoto?: string, unchangedDescription?: string): void {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(product.id)) throw new Error('Identificador de produto inválido.');
  if (!product.name.trim() || product.name.trim().length > 120) throw new Error('Informe um nome com até 120 caracteres.');
  if (product.description.length > 500 && product.description !== unchangedDescription) throw new Error('A descrição deve ter até 500 caracteres. O texto antigo pode ser mantido sem alterações.');
  for (const field of ['material','measurements'] as const) if (product[field] !== undefined && (typeof product[field] !== 'string' || product[field]!.length > 200)) throw new Error('Material e medidas devem ter até 200 caracteres.');
  if (!Number.isSafeInteger(product.priceCents) || product.priceCents! < 1 || product.priceCents! > MAX_PRICE_CENTS)
    throw new Error('Informe um preço válido e maior que zero.');
  if (!product.photoData) throw new Error('Adicione uma fotografia.');
  // Fotografias legadas inalteradas são preservadas. Substituições exigem formato seguro.
  if (product.photoData !== unchangedPhoto) validatePhotoData(product.photoData);
}
// Estimativa conservadora, incluindo campos desconhecidos preservados, caminho e margem.
export function assertDocumentBudget(value: unknown): void {
  const encoder = new TextEncoder();
  const size = (item: unknown): number => {
    if (typeof item === 'string') return encoder.encode(item).length + 1;
    if (typeof item === 'number' || typeof item === 'boolean' || item == null) return 16;
    if (Array.isArray(item)) return 32 + item.reduce((sum, part) => sum + size(part), 0);
    if (typeof item === 'object') {
      if (typeof (item as {toMillis?: unknown}).toMillis === 'function') return 16;
      if (typeof (item as {toUint8Array?: unknown}).toUint8Array === 'function') return (item as {toUint8Array: () => Uint8Array}).toUint8Array().length + 32;
      if ('path' in item! && 'firestore' in item!) return encoder.encode(String((item as {path: string}).path)).length + 512;
      return 64 + Object.entries(item!).reduce((sum, [key, part]) => sum + encoder.encode(key).length + 1 + size(part), 0);
    }
    throw new Error('Campo desconhecido não pôde ser validado com segurança.');
  };
  if (size(value) + 20000 > MAX_DOCUMENT_BYTES)
    throw new Error('Os dados e a fotografia ultrapassam o limite seguro do registro. Use uma fotografia menor. Nada foi alterado.');
}

/** UUID v4 com fonte criptográfica disponível também no HTTP da rede local. */
export function createProductId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
