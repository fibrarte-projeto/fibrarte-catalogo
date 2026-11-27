import JSZip from 'jszip';
import type {Product} from '../types';
import {productCents} from './catalogView';
export type CatalogExportFormat='csv'|'json'|'zip';
export interface CatalogExportFile {bytes:Uint8Array;type:string;name:string;skipped:number;count:number}
const text=(value:unknown)=>typeof value==='string'?value:'';
export function exportProducts(pieces:Product[]):Product[]{
 return pieces.filter(piece=>!(piece as Product&{deletedAt?:unknown}).deletedAt && (piece as Product&{archived?:boolean}).archived!==true).map(piece=>({
  id:text(piece.id),name:text(piece.name),description:text(piece.description),photoData:text(piece.photoData),
  createdAt:Number.isFinite(piece.createdAt)?piece.createdAt:0,
  ...(Number.isFinite(piece.updatedAt)?{updatedAt:piece.updatedAt}:{}),
  ...(productCents(piece)!==null?{priceCents:productCents(piece)!}:{}),...(piece.price?{price:text(piece.price)}:{}),
  ...Object.fromEntries(['artisanId','artisanName','categoryId','categoryName','material','measurements'].filter(key=>typeof (piece as unknown as Record<string,unknown>)[key]==='string').map(key=>[key,(piece as unknown as Record<string,unknown>)[key]]))
 }));
}
function csvCell(value:unknown):string {
 let content=String(value??'');
 // Evita executar fórmulas de planilha presentes em nomes, descrições ou campos livres.
 if(/^[\s]*[=+@-]|^[\t\r]/.test(content))content="'"+content;
 return '"'+content.replace(/"/g,'""')+'"';
}
const date=(value:number)=>value>0?new Date(value).toISOString():'';
export function catalogCsv(pieces:Product[]):string{
 const headers=['ID','Nome','Preço (R$)','Artesã','ID da artesã','Categoria','ID da categoria','Descrição','Material','Medidas','Cadastrada em','Atualizada em'];
 const rows=exportProducts(pieces).map(piece=>[piece.id,piece.name,piece.priceCents!==undefined?(piece.priceCents/100).toFixed(2).replace('.',','):piece.price||'',piece.artisanName||'',piece.artisanId||'',piece.categoryName||'',piece.categoryId||'',piece.description,piece.material||'',piece.measurements||'',date(piece.createdAt),date(piece.updatedAt||0)]);
 return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(';')).join('\r\n');
}
export function catalogJson(pieces:Product[],generatedAt=new Date().toISOString()):string{
 return JSON.stringify({format:'fibrarte-catalog-data',version:1,exportedAt:generatedAt,scope:'Peças publicadas do catálogo; fotografias embutidas e campos públicos disponíveis.',excluded:['artisans (cadastros completos)','deletedProducts','settings','administrators','authentication','securityRules','unknownFields'],products:exportProducts(pieces)},null,2);
}
const slug=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70)||'peca';
export async function createCatalogExport(format:CatalogExportFormat,pieces:Product[],generatedAt=new Date().toISOString(),onProgress?:(percent:number)=>void):Promise<CatalogExportFile>{
 const products=exportProducts(pieces),suffix=generatedAt.slice(0,10),encode=(content:string)=>new TextEncoder().encode(content);
 if(format==='csv')return{bytes:encode(catalogCsv(products)),type:'text/csv;charset=utf-8',name:`fibrarte-pecas-${suffix}.csv`,skipped:0,count:products.length};
 if(format==='json')return{bytes:encode(catalogJson(products,generatedAt)),type:'application/json;charset=utf-8',name:`fibrarte-dados-catalogo-${suffix}.json`,skipped:0,count:products.length};
 const zip=new JSZip(),manifest:string[]=[],skipped:string[]=[];let photos=0;
 for(let i=0;i<products.length;i++){
  const piece=products[i],match=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/\r\n]+={0,2})$/.exec(piece.photoData);
  if(!match){skipped.push(`${piece.id}: ${piece.name} — fotografia ausente ou incompatível.`);continue;}
  const filename=`fotos/${String(i+1).padStart(4,'0')}-${slug(piece.id)}-${slug(piece.name)}.${match[1]==='jpeg'?'jpg':match[1]}`;
  zip.file(filename,match[2].replace(/[\r\n]/g,''),{base64:true});photos++;manifest.push(`${piece.id}: ${piece.name} -> ${filename}`);
 }
 if(!photos)throw Error('Nenhuma fotografia disponível para baixar. Confira os cadastros.');
 zip.file('LEIAME.txt',`Fibrarte — Fotografias das peças publicadas\r\nGerado em: ${generatedAt}\r\nFotografias incluídas: ${photos}\r\nNão incluídas: ${skipped.length}\r\nOs arquivos mantêm os bytes das imagens armazenadas, sem nova compressão de fotografia. Este pacote não é um backup do sistema.\r\n\r\n${manifest.join('\r\n')}\r\n\r\n${skipped.join('\r\n')}`);
 const bytes=await zip.generateAsync({type:'uint8array',compression:'STORE',streamFiles:true},state=>onProgress?.(Math.round(state.percent)));
 return{bytes,type:'application/zip',name:`fibrarte-fotografias-${suffix}.zip`,skipped:skipped.length,count:photos};
}
