import { portfolioPath, validArtisanId } from './publicArtisans';

export function publicPortfolioUrl(origin: string, artisanId?: string): string {
  const base = new URL(origin);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password)
    throw new Error('Endereço do catálogo inválido.');
  if (artisanId !== undefined && !validArtisanId(artisanId)) throw new Error('Cadastro de artesã inválido.');
  return new URL(artisanId === undefined ? '/' : portfolioPath(artisanId), base.origin).href;
}
export function linkAvailability(origin: string): string {
  const host = new URL(origin).hostname;
  if (['localhost','127.0.0.1','[::1]'].includes(host))
    return 'Este endereço funciona neste computador. Para compartilhar com o celular, abra o painel pelo endereço do computador na rede Wi-Fi.';
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
    return 'Este link funciona em aparelhos na mesma rede Wi-Fi, enquanto o computador e o catálogo local estiverem ligados.';
  return '';
}
export async function copyPortfolioLink(url: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {await navigator.clipboard.writeText(url); return;} catch { /* Tenta cópia compatível com HTTP local. */ }
  }
  const previous = document.activeElement as HTMLElement | null;
  const input = document.createElement('textarea');
  input.value = url; input.readOnly = true;
  input.style.position = 'fixed'; input.style.left = '-9999px'; input.style.top = '0';
  document.body.appendChild(input);
  try {
    input.select(); input.setSelectionRange(0, url.length);
    if (!document.execCommand('copy')) throw new Error('copy failed');
  } catch {throw new Error('Não foi possível copiar automaticamente. Use o link selecionável abaixo.');}
  finally {input.remove(); previous?.focus?.({preventScroll:true});}
}
export function supportsPortfolioShare(url: string): boolean {
  try {return typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({url}));}
  catch {return false;}
}
export async function sharePortfolioLink(url: string, title: string): Promise<'shared' | 'cancelled' | 'copied'> {
  if (!supportsPortfolioShare(url)) {await copyPortfolioLink(url); return 'copied';}
  try {await navigator.share({title, url}); return 'shared';}
  catch (error) {
    if ((error as {name?: string})?.name === 'AbortError') return 'cancelled';
    throw new Error('Não foi possível compartilhar. Tente novamente ou use Copiar link.');
  }
}
