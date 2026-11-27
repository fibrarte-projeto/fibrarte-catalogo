import { useEffect, useState, useRef } from 'react';
import type { AppScreen } from './types';

declare global { interface Window { fibrarteLeaveGuard?: (proceed:()=>void)=>boolean } }
export interface AppRoute {
  page: 'catalog' | 'product' | 'artisans' | 'portfolio' | 'login' | 'panel' | 'not-found';
  artisanId?: string;
  productId?: string;
  screen: AppScreen;
  editId: string | null;
}
export function resolveRoute(pathname: string, search = ''): AppRoute {
  const path = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  if (path === '/') return { page: 'catalog', screen: 'showcase', editId: null };
  const product = /^\/produtos\/([A-Za-z0-9_-]{1,128})$/.exec(path);
  if (product) return {page:'product', screen:'showcase', editId:null, productId:product[1]};
  if (path === '/artesas') return {page: 'artisans', screen: 'showcase', editId: null};
  const portfolio = /^\/artesas\/([A-Za-z0-9_-]{1,128})$/.exec(path);
  if (portfolio) return {page: 'portfolio', screen: 'showcase', editId: null, artisanId: portfolio[1]};
  if (path === '/admin') return { page: 'login', screen: 'showcase', editId: null };
  if (path === '/admin/painel') {
    const view = params.get('tela');
    return { page: 'panel', screen: view === 'inicio' ? 'home' : view === 'configuracoes' ? 'settings' : view === 'lixeira' ? 'trash' : view === 'portfolios' ? 'portfolios' : view === 'artesas' ? 'artisans' : view === 'cadastro' ? 'register' : view === 'relatorios' ? 'admin' : 'manage',
      editId: view === 'cadastro' ? params.get('editar') : null };
  }
  return { page: 'not-found', screen: 'showcase', editId: null };
}
export function screenPath(screen: AppScreen, editId?: string): string {
  if (screen === 'showcase') return '/';
  if (screen === 'home') return '/admin/painel?tela=inicio';
  if (screen === 'settings') return '/admin/painel?tela=configuracoes';
  if (screen === 'register') return '/admin/painel?tela=cadastro' + (editId ? '&editar=' + encodeURIComponent(editId) : '');
  if (screen === 'admin') return '/admin/painel?tela=relatorios';
  if (screen === 'artisans') return '/admin/painel?tela=artesas';
  if (screen === 'portfolios') return '/admin/painel?tela=portfolios';
  if (screen === 'trash') return '/admin/painel?tela=lixeira';
  return '/admin/painel';
}
export function useAppRoute() {
  const read = () => resolveRoute(window.location.pathname, window.location.search);
  const [route, setRoute] = useState<AppRoute>(read);
  const position = useRef(0), bypassPop = useRef(false), reverting = useRef(false);
  useEffect(() => {
    if (window.history.state?.fibrarteIndex === undefined) window.history.replaceState({fibrarteIndex:0},'',window.location.pathname+window.location.search);
    else position.current = window.history.state.fibrarteIndex;
    const update = () => {
      const next = window.history.state?.fibrarteIndex ?? position.current;
      if (reverting.current) {reverting.current=false; return;}
      if (!bypassPop.current && window.fibrarteLeaveGuard && next !== position.current) {
        const delta=next-position.current;
        if (window.fibrarteLeaveGuard(()=>{bypassPop.current=true;window.history.go(delta);})) {
          reverting.current=true;window.history.go(-delta);return;
        }
      }
      bypassPop.current=false;position.current=next;setRoute(read());
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const navigate = (path: string, replace = false, bypass = false) => {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Destino de navegação inválido.');
    if(import.meta.env.DEV&&new URLSearchParams(window.location.search).get('avaliacao')==='1'){const destination=new URL(path,'http://local.invalid');destination.searchParams.set('avaliacao','1');if(new URLSearchParams(window.location.search).get('preview')==='conteudo')destination.searchParams.set('preview','conteudo');path=destination.pathname+destination.search;}
    if (window.location.pathname + window.location.search !== path) {
      if (!replace && !bypass && window.fibrarteLeaveGuard?.(()=>navigate(path,replace,true))) return;
      if (replace) window.history.replaceState({fibrarteIndex:position.current}, '', path);
      else {position.current++;window.history.pushState({fibrarteIndex:position.current}, '', path);}
    }
    setRoute(read());
    window.dispatchEvent?.(new Event('fibrarte:navigate'));
  };
  return { route, navigate };
}
