import {useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {X,ZoomIn,ImageOff,Pencil,ExternalLink,Trash2} from 'lucide-react';
import type {Product} from '../types';
import type {Profiles} from '../services/publicArtisans';
import {authorName,productCents} from '../services/catalogView';
import {formatPrice} from '../services/productValidation';
import {productPath} from '../services/productDetails';
import '../admin-piece-details.css';
export function AdminPieceDetailModal({piece,profiles={},ready=true,busy=false,previewOnly=false,onClose,onEdit,onArchive,actions}:{
 piece:Product;profiles?:Profiles;ready?:boolean;busy?:boolean;previewOnly?:boolean;actions?:ReactNode;
 onClose:()=>void;onEdit:(piece:Product)=>void;onArchive:(piece:Product)=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null),zoom=useRef<HTMLDialogElement>(null),photoTrigger=useRef<HTMLButtonElement>(null);
 const [failed,setFailed]=useState('');
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';dialog.current?.showModal();
  return()=>{dialog.current?.close();document.body.style.overflow=overflow;previous?.focus();};
 },[]);
 const cents=productCents(piece),author=authorName(piece,profiles);
 const date=piece.createdAt>0&&Number.isFinite(piece.createdAt)?new Date(piece.createdAt).toLocaleDateString('pt-BR'):'';
 const photoAvailable=Boolean(piece.photoData&&failed!==piece.photoData);
 return <>
 <dialog ref={dialog} className="a51-dialog" aria-labelledby="admin-piece-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <header className="a51-heading"><h2 id="admin-piece-title">{piece.name}</h2><button type="button" autoFocus className="a3-button a51-close" aria-label="Fechar visualização da peça" disabled={busy} onClick={onClose}><X size={21} aria-hidden="true"/></button></header>
  <div className="a51-body">
   {!ready&&<p role="alert" className="a3-message">Não foi possível atualizar esta peça. Confira a conexão antes de realizar alterações.</p>}
   {previewOnly&&<p role="status" className="a51-preview-note">Demonstração local: edição e exclusão estão desabilitadas.</p>}
   <div className="a51-grid"><div className="a51-photo-column"><button ref={photoTrigger} type="button" className="a51-photo" disabled={!photoAvailable||busy} aria-label="Ampliar fotografia da peça" aria-haspopup="dialog" onClick={()=>zoom.current?.showModal()}>
    {photoAvailable?<img src={piece.photoData} alt={`Fotografia de ${piece.name}`} onError={()=>setFailed(piece.photoData)}/>:<span className="a51-photo-missing"><ImageOff size={28} aria-hidden="true"/>Fotografia indisponível</span>}
    {photoAvailable&&<span className="a51-zoom-label"><ZoomIn size={16} aria-hidden="true"/>Ampliar fotografia</span>}
   </button></div>
   <div className="a51-information">
    {piece.categoryName?.trim()&&<p className="a51-category">{piece.categoryName}</p>}
    <p className="a51-price">{cents!==null?formatPrice(cents):piece.price||'Preço não informado'}</p>
    {piece.artisanId&&author&&<div className="a51-author"><span>Modelo criado por</span><strong>{author}</strong></div>}
    {piece.description?.trim()&&<section className="a51-description"><h3>Descrição</h3><p>{piece.description}</p></section>}
    {(piece.material?.trim()||piece.measurements?.trim())&&<dl className="a51-specifications">{piece.material?.trim()&&<div><dt>Material</dt><dd>{piece.material}</dd></div>}{piece.measurements?.trim()&&<div><dt>Medidas</dt><dd>{piece.measurements}</dd></div>}</dl>}
    {date&&<p className="a51-date">Cadastrada em {date}</p>}
   </div></div>
   <footer className="a51-actions">{actions ?? <><button type="button" className="a3-button a3-primary" disabled={busy||!ready||previewOnly} onClick={()=>onEdit(piece)}><Pencil size={17} aria-hidden="true"/>Editar peça</button>
    {!previewOnly&&!piece.id.startsWith('visual-demo-')&&ready&&<a className="a3-button" href={productPath(piece.id)} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden="true"/>Ver no catálogo<span className="a3-sr-only"> (abre em outra aba)</span></a>}
    <button type="button" className="a3-button a51-delete" disabled={busy||!ready||previewOnly} onClick={()=>onArchive(piece)}><Trash2 size={16} aria-hidden="true"/>Excluir peça</button></>}</footer>
  </div>
 </dialog>
 <dialog ref={zoom} className="a51-zoom" aria-label="Fotografia ampliada da peça" onClose={()=>photoTrigger.current?.focus()}><div className="a51-zoom-top"><span>Fotografia ampliada</span><button type="button" autoFocus className="a3-button a51-close" aria-label="Fechar fotografia ampliada" onClick={()=>zoom.current?.close()}><X size={21} aria-hidden="true"/></button></div>{photoAvailable&&<img src={piece.photoData} alt="Fotografia ampliada da peça"/>}<p>No celular, use o gesto de ampliar para observar os detalhes.</p></dialog>
 </>;
}
