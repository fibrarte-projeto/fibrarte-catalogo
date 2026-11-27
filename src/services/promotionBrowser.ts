import type {PromotionPage,RenderEnvironment} from './promotionRenderer';
import symbol from '../assets/fibrarte-symbol-transparent.png';
import wordmark from '../assets/fibrarte-wordmark.svg';
import leaf from '../assets/promotion-botanical-corner.png';
import fiber from '../assets/promotion-fiber-banner.png';
import '@fontsource/crimson-pro/latin-700.css';
import '@fontsource/crimson-pro/latin-400.css';
import '@fontsource/courier-prime/latin-400.css';
export function browserEnvironment():RenderEnvironment{return{canvas:()=>document.createElement('canvas'),assets:{symbol,wordmark,leaf,fiber},fonts:async()=>{await Promise.all([document.fonts.load('700 32px "Crimson Pro"'),document.fonts.load('400 32px "Crimson Pro"'),document.fonts.load('400 20px "Courier Prime"')]);},image:src=>new Promise((resolve,reject)=>{
 if(!/^data:image\/(png|jpeg|webp);base64,/.test(src)){let url:URL;try{url=new URL(src,window.location.origin);}catch{reject(Error('Fotografia inválida.'));return;}if(url.origin!==window.location.origin){reject(Error('Uma fotografia externa não pode ser incluída com segurança. Substitua-a no cadastro.'));return;}}
 const image=new Image(),timer=setTimeout(()=>{image.src='';reject(Error('Não foi possível carregar uma fotografia. Tente novamente.'));},15000);image.onload=()=>{clearTimeout(timer);if(!image.naturalWidth||!image.naturalHeight){reject(Error('Fotografia inválida.'));return;}resolve(image);};image.onerror=()=>{clearTimeout(timer);reject(Error('Não foi possível carregar uma fotografia. Confira o cadastro e tente novamente.'));};image.src=src;
 })};}
export function fileDownload(bytes:Uint8Array,type:string,name:string){const url=URL.createObjectURL(new Blob([bytes.slice().buffer],{type})),link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
export function pageObjectUrl(page:PromotionPage){return URL.createObjectURL(new Blob([page.png.slice().buffer],{type:'image/png'}));}
export function printPromotion(url:string,title:string){const popup=window.open('','_blank');if(!popup)throw Error('Permita abrir a janela de impressão e tente novamente.');popup.opener=null;popup.document.title=title;const style=popup.document.createElement('style');style.textContent='@page{size:A4 portrait;margin:0}html,body{margin:0;background:white}body{display:flex;align-items:center;justify-content:center;min-height:297mm}img{display:block;width:210mm;height:297mm;object-fit:contain}@media screen{body{min-height:100vh}img{width:auto;max-width:100%;height:95vh}}';popup.document.head.appendChild(style);const image=popup.document.createElement('img');image.alt=title;image.onload=()=>{popup.focus();popup.print();};image.src=url;popup.document.body.appendChild(image);}
