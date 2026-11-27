import {useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import './development-preview.css';

/** Comparador opt-in solicitado para a revisão; nunca aparece nos builds. */
export function DevelopmentPreview({children}: {children:ReactNode;administrative?:boolean}) {
 const [address,setAddress]=useState(()=>window.location.pathname+window.location.search);
 useEffect(()=>{const update=()=>setAddress(window.location.pathname+window.location.search);window.addEventListener('popstate',update);window.addEventListener('fibrarte:navigate',update);return()=>{window.removeEventListener('popstate',update);window.removeEventListener('fibrarte:navigate',update);};},[]);
 const [path,query='']=address.split('?'),params=new URLSearchParams(query),mode=params.get('preview');
 if(!import.meta.env.DEV||params.get('avaliacao')!=='1'||path==='/admin'||mode==='conteudo')return <>{children}</>;
 const href=(mobile:boolean)=>{const next=new URLSearchParams(params);next.set('avaliacao','1');if(mobile)next.set('preview','celular');else next.delete('preview');return path+'?'+next;};
 const inner=new URLSearchParams(params);inner.set('preview','conteudo');
 return <><nav className="development-preview-toolbar" aria-label="Comparar visualização"><span>Visualização</span><a href={href(false)} aria-current={mode!=='celular'?'page':undefined}>Web</a><a href={href(true)} aria-current={mode==='celular'?'page':undefined}>Celular / app</a></nav>{mode==='celular'?<div className="development-preview-stage"><iframe className="development-preview-phone" src={path+'?'+inner} title="Fibrarte — visualização em celular, 390 pixels"/></div>:children}</>;
}
