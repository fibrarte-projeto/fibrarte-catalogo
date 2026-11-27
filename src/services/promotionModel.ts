import type {Artisan,Product,StoreSettings} from '../types';
import {productCents} from './catalogView';
import {formatPrice} from './productValidation';
import {publicInstitution} from './institutionalInfo';
export const DEVELOPMENT_PUBLIC_ORIGIN='https://fibrartecatalogo.web.app';
export type CatalogLayout = 'compact' | 'detailed';
export const MAX_PROMOTION_PRODUCTS=200,PRODUCTS_PER_PAGE=6;
export interface PromotionPiece {name:string;photoData:string;price:string;author?:string;category?:string;description?:string;material?:string;measurements?:string}
export interface PromotionSource {title:string;url:string;contact:string;generatedAt:string;demonstration:boolean;pieces:PromotionPiece[];institution?:ReturnType<typeof publicInstitution>}
export function promotionUrl(origin:string,projectId:string,artisanId?:string):string{
 if(projectId!=='fibrarte-desenvolvimento')throw Error('Ambiente não autorizado para gerar materiais.');
 const url=new URL(origin);
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)||/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname);
 if(url.username||url.password||!['http:','https:'].includes(url.protocol)||!local&&!['fibrartecatalogo.web.app','fibrartecatalogo.firebaseapp.com','fibrarte-desenvolvimento.web.app','fibrarte-desenvolvimento.firebaseapp.com'].includes(url.hostname))throw Error('Endereço não autorizado para este ambiente.');
 if(artisanId!==undefined&&!/^[A-Za-z0-9_-]{1,128}$/.test(artisanId))throw Error('Selecione uma artesã cadastrada.');
 return DEVELOPMENT_PUBLIC_ORIGIN+(artisanId?'/artesas/'+encodeURIComponent(artisanId):'/');
}
export function promotionSource(pieces:Product[],artisans:Artisan[],url:string,selectedId?:string,contact='',generatedAt=new Date().toISOString(),settings?:Partial<StoreSettings>):PromotionSource{
 const institution=publicInstitution({contactPhone:contact,...settings});
 const selected=selectedId?artisans.find(item=>item.id===selectedId):undefined;
 if(selectedId&&!selected)throw Error('Selecione uma artesã cadastrada.');
 const chosen=pieces.filter(piece=>(!selectedId||piece.artisanId===selectedId)&&!(piece as Product&{deletedAt?:unknown;archived?:boolean}).deletedAt&&(piece as Product&{archived?:boolean}).archived!==true);
 const expanded=chosen.flatMap(piece=>piece.sizeOptions?.length?piece.sizeOptions.map(size=>({...piece,id:size.id,name:piece.name+' — '+size.label,priceCents:size.priceCents,measurements:'Tamanho '+size.label+' · '+size.measurements,sizeOptions:undefined})): [piece]);
 const entries=expanded.map(piece=>{const cents=productCents(piece);if(!piece.name.trim()||cents===null||!piece.photoData)throw Error('Uma peça está sem nome, preço ou fotografia. Confira o cadastro antes de gerar o catálogo.');
 return {name:piece.name,photoData:piece.photoData,price:(piece.name.match(/ — ([PMG])$/)?.[1]?piece.name.match(/ — ([PMG])$/)![1]+': ':'')+formatPrice(cents),...(piece.artisanId&& (artisans.find(a=>a.id===piece.artisanId)?.name||piece.artisanName)?{author:artisans.find(a=>a.id===piece.artisanId)?.name||piece.artisanName}:{}),...(piece.categoryName?.trim()?{category:piece.categoryName}:{}),...(piece.description?.trim()?{description:piece.description}:{}),...(piece.material?.trim()?{material:piece.material}:{}),...(piece.measurements?.trim()?{measurements:piece.measurements}:{})};});
 return {title:selected?'Portfólio de '+selected.name:'Catálogo geral da '+institution.name,url,contact:institution.whatsapp?.text||'',institution,generatedAt,demonstration:false,pieces:entries};
}
export function catalogPages<T>(pieces:T[],layout:CatalogLayout='compact'):T[][]{
 if(!pieces.length)throw Error('Este catálogo ainda não tem peças.');
 if(pieces.length>MAX_PROMOTION_PRODUCTS)throw Error('Este material admite até 200 peças por geração. Selecione um portfólio menor.');
 const capacity=layout==='detailed'?4:6;
 return Array.from({length:Math.ceil(pieces.length/capacity)},(_,i)=>pieces.slice(i*capacity,(i+1)*capacity));
}
export function promotionWhatsApp(title:string,url:string):string{return 'https://wa.me/?text='+encodeURIComponent(`Conheça ${title}:\n${url}`);}

/** Base de compartilhamento configurável; builds recusam endereços privados. */
export function sharingUrl(origin:string, artisanId?:string):string {
 const configured=import.meta.env.VITE_PUBLIC_BASE_URL || (import.meta.env.DEV?'http://127.0.0.1:3100':origin);
 const base=new URL(configured);
 const local=['localhost','127.0.0.1','[::1]'].includes(base.hostname)||/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(base.hostname);
 if(base.username||base.password||!['http:','https:'].includes(base.protocol)||(!import.meta.env.DEV&&(local||base.protocol!=='https:')))throw Error('Configure um endereço público HTTPS para compartilhar o catálogo.');
 if(artisanId!==undefined&&!/^[A-Za-z0-9_-]{1,128}$/.test(artisanId))throw Error('Selecione uma artesã cadastrada.');
 return new URL(artisanId?'/artesas/'+encodeURIComponent(artisanId):'/',base.origin).href;
}
