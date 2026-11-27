import {renderPromotionPlate} from './promotionPlate';
import QRCode from 'qrcode';
import type {PromotionSource,PromotionPiece,CatalogLayout} from './promotionModel';
import {catalogPages} from './promotionModel';
export const PROMOTION_THEME={paper:'#FFFBE7',surface:'#F8F0D9',card:'#FFF8E8',ink:'#151A14',green:'#3C5C2D',wine:'#BD0239',yellow:'#FAB011',line:'#E5D8B8',muted:'#555D48'} as const;
export const PAGE_WIDTH=1240,PAGE_HEIGHT=1754,MAX_OUTPUT_BYTES=60*1024*1024;
export interface RenderEnvironment {canvas:()=>HTMLCanvasElement;image:(src:string)=>Promise<CanvasImageSource&{width:number;height:number}>;fonts:()=>Promise<void>;assets:{symbol:string;wordmark:string;leaf:string;fiber?:string}}
export interface PromotionLink {x:number;y:number;width:number;height:number;href:string}
export interface PromotionPage {png:Uint8Array;jpeg:Uint8Array;links?:PromotionLink[];qrRect?:{x:number;y:number;width:number;height:number}}
export type MaterialKind='qr'|'plate'|'catalog';
type Picture=CanvasImageSource&{width:number;height:number};
const MARGIN=48,GAP=22;
function lines(c:CanvasRenderingContext2D,value:string,width:number):string[]{
 const result:string[]=[];
 for(const paragraph of value.split('\n')){let row='';for(const word of paragraph.trim().split(/\s+/)){
  if(!word)continue;const candidate=row?row+' '+word:word;
  if(row&&c.measureText(candidate).width>width){result.push(row);row='';}
  if(c.measureText(word).width>width){for(const char of word){if(row&&c.measureText(row+char).width>width){result.push(row);row='';}row+=char;}}else row=row?row+' '+word:word;
 }if(row)result.push(row);}
 return result;
}
function text(c:CanvasRenderingContext2D,value:string,x:number,y:number,width:number,font:string,leading:number,color:string=PROMOTION_THEME.ink){
 c.font=font;c.fillStyle=color;for(const row of lines(c,value,width)){c.fillText(row,x,y);y+=leading;}return y;
}
function round(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){c.beginPath();c.roundRect(x,y,w,h,r);}
function contain(c:CanvasRenderingContext2D,image:Picture,x:number,y:number,w:number,h:number){if(!image.width||!image.height)throw Error('Fotografia inválida.');const scale=Math.min(w/image.width,h/image.height);c.drawImage(image,x+(w-image.width*scale)/2,y+(h-image.height*scale)/2,image.width*scale,image.height*scale);}
function encode(canvas:HTMLCanvasElement):PromotionPage{const bytes=(data:string)=>Uint8Array.from(atob(data.split(',')[1]),char=>char.charCodeAt(0));return{png:bytes(canvas.toDataURL('image/png')),jpeg:bytes(canvas.toDataURL('image/jpeg',.95))};}
function setup(env:RenderEnvironment){const canvas=env.canvas();canvas.width=PAGE_WIDTH;canvas.height=PAGE_HEIGHT;const c=canvas.getContext('2d');if(!c)throw Error('Não foi possível preparar a imagem.');c.fillStyle=PROMOTION_THEME.paper;c.fillRect(0,0,PAGE_WIDTH,PAGE_HEIGHT);c.textBaseline='top';
 // Deterministic, barely visible paper grain; no image processing of product photographs.
 c.fillStyle='#8F784008';for(let y=0;y<PAGE_HEIGHT;y+=7)for(let x=(y%11);x<PAGE_WIDTH;x+=13)c.fillRect(x,y,1,1);
 return{canvas,c};
}
async function branding(env:RenderEnvironment){const[symbol,wordmark,leaf,fiber]=await Promise.all([env.image(env.assets.symbol),env.image(env.assets.wordmark),env.image(env.assets.leaf),env.assets.fiber?env.image(env.assets.fiber):undefined]);return{symbol,wordmark,leaf,fiber};}
type Brand=Awaited<ReturnType<typeof branding>>;
function logo(c:CanvasRenderingContext2D,a:Brand,x:number,y:number,w:number){contain(c,a.symbol,x-22,y,w*.17,94);const height=64; c.drawImage(a.wordmark,125,y+14,height*a.wordmark.width/a.wordmark.height,height);}
function demo(c:CanvasRenderingContext2D){text(c,'DEMONSTRAÇÃO LOCAL',48,14,800,'16px "Courier Prime"',20,PROMOTION_THEME.wine);}
function institutionRows(s:PromotionSource){const i=s.institution;return[i?.whatsapp?{kind:'w',label:i.whatsapp.text,href:i.whatsapp.href}:s.contact?{kind:'w',label:s.contact}:null,i?.instagram?{kind:'@',label:i.instagram.text,href:i.instagram.href}:null,i?.email?{kind:'m',label:i.email.text,href:i.email.href}:null,i?.address?{kind:'a',label:i.address}:null].filter((r):r is{kind:string;label:string;href?:string}=>Boolean(r));}
function icon(c:CanvasRenderingContext2D,kind:string,x:number,y:number,color='#FFFBE7'){
 c.save();c.translate(x,y);c.strokeStyle=color;c.lineWidth=1.8;c.lineCap='round';c.lineJoin='round';c.beginPath();
 if(kind==='@'){c.roundRect(0,0,21,21,5);c.moveTo(16,10);c.arc(10.5,10.5,5,0,Math.PI*2);c.moveTo(17,4);c.lineTo(17.1,4);}
 else if(kind==='m'){c.rect(0,2,22,16);c.moveTo(0,2);c.lineTo(11,11);c.lineTo(22,2);}
 else if(kind==='a'){c.arc(10,8,8,Math.PI*.1,Math.PI*2.9);c.lineTo(10,24);c.closePath();c.moveTo(13,8);c.arc(10,8,3,0,Math.PI*2);}
 else {c.arc(11,10,10,Math.PI*.2,Math.PI*1.95);c.lineTo(0,23);c.lineTo(8,20);c.moveTo(7,5);c.bezierCurveTo(5,11,10,16,16,14);c.lineTo(14,11);}
 c.stroke();c.restore();
}
function footerHeight(c:CanvasRenderingContext2D,s:PromotionSource,showQr=true){c.font='19px Arial';const contact=institutionRows(s).reduce((h,r)=>h+lines(c,r.label,showQr?478:850).length*24+7,0);return Math.max(showQr?260:190,contact+(showQr?150:90));}
function footer(c:CanvasRenderingContext2D,s:PromotionSource,qr:Picture,a:Brand,page:number,total:number,y:number,showQr=true){
 const links:PromotionLink[]=[];c.fillStyle=PROMOTION_THEME.green;c.beginPath();c.moveTo(0,y+38);c.bezierCurveTo(250,y-32,755,y+26,PAGE_WIDTH,y);c.lineTo(PAGE_WIDTH,PAGE_HEIGHT);c.lineTo(0,PAGE_HEIGHT);c.closePath();c.fill();
 // Decoration stays outside contacts, QR quiet zone and page label.
 if(a.fiber)contain(c,a.fiber,1010,y+20,230,100);
 const contacts=institutionRows(s),hasContacts=contacts.length>0;
 if(!showQr){let cursor=y+55;for(const row of contacts){icon(c,row.kind,58,cursor+1);const start=cursor;cursor=text(c,row.label,95,cursor,850,'19px Arial',24,'#FFFBE7')+7;if(row.href)links.push({x:58,y:start,width:890,height:cursor-start,href:row.href});}if(cursor>PAGE_HEIGHT-36)throw Error('As informações institucionais não cabem na placa.');return{links,qrRect:{x:0,y:0,width:0,height:0}};}

 const qrRect={x:hasContacts?275:560,y:y+58,width:158,height:158};
 const call=s.url.includes('/artesas/')?'Conheça o portfólio completo':'Conheça o catálogo completo da Fibrarte';
 text(c,call,48,y+66,hasContacts?210:410,'bold 31px "Crimson Pro"',33,'#FFFBE7');
 if(showQr){contain(c,qr,qrRect.x,qrRect.y,qrRect.width,qrRect.height);links.push({...qrRect,href:s.url});}
 links.push({x:48,y:y+60,width:hasContacts?210:410,height:145,href:s.url});
 if(hasContacts){c.strokeStyle='#FFFBE780';c.lineWidth=1;c.beginPath();c.moveTo(458,y+58);c.lineTo(458,PAGE_HEIGHT-44);c.stroke();}
 let cursor=y+61;for(const row of contacts){icon(c,row.kind,487,cursor+1);const start=cursor;cursor=text(c,row.label,524,cursor,478,'19px Arial',24,'#FFFBE7')+7;if(row.href)links.push({x:486,y:start,width:518,height:cursor-start,href:row.href});}
 c.fillStyle=PROMOTION_THEME.paper;round(c,1020,PAGE_HEIGHT-79,174,42,21);c.fill();text(c,`Pág. ${page} de ${total}`,1036,PAGE_HEIGHT-69,150,'bold 20px Arial',24,PROMOTION_THEME.green);
 if(cursor>PAGE_HEIGHT-36)throw Error('As informações institucionais não cabem na página.');
 return{links,qrRect};
}
function header(c:CanvasRenderingContext2D,s:PromotionSource,a:Brand,layout:CatalogLayout){
 const top=layout==='compact'?200:230;logo(c,a,75,36,394);
 text(c,'Feito à mão, feito com história.',125,126,360,'19px Arial',24,PROMOTION_THEME.green);c.fillStyle=PROMOTION_THEME.yellow;round(c,125,160,292,4,2);c.fill();
 c.strokeStyle=PROMOTION_THEME.green;c.lineWidth=1;c.beginPath();c.moveTo(523,38);c.lineTo(523,170);c.stroke();
 const title=s.title.replace(/^Catálogo geral da /,'Catálogo Geral da ');let size=43;c.font=`bold ${size}px "Crimson Pro"`;while(lines(c,title,474).length>3&&size>32){size-=2;c.font=`bold ${size}px "Crimson Pro"`;}
 const titleEnd=text(c,title,562,39,474,`bold ${size}px "Crimson Pro"`,size,PROMOTION_THEME.green);
 const count=`${s.pieces.length} ${s.pieces.length===1?'peça':'peças'}`;c.font='bold 21px Arial';const badgeWidth=c.measureText(count).width+40;c.fillStyle='#F9E7B8';round(c,562,titleEnd+10,badgeWidth,34,17);c.fill();text(c,count,582,titleEnd+17,badgeWidth,'bold 21px Arial',25,PROMOTION_THEME.green);
 contain(c,a.leaf,1035,5,205,142);
 return Math.max(top,titleEnd+58);
}
interface CardPlan {name:string[];prices:{label:string;width:number;x:number;y:number}[];priceHeight:number;author:string[];details:string[];material:string[];category:string[];desc:string[];nameSize:number;bodySize:number;fixedHeight:number;}
function cardPlan(c:CanvasRenderingContext2D,p:PromotionPiece,width:number,layout:CatalogLayout):CardPlan{
 const inner=width-36,nameSize=layout==='compact'?31:35,bodySize=layout==='compact'?19:20;
 c.font=`bold ${nameSize}px "Crimson Pro"`;const name=lines(c,p.name,inner);
 c.font='bold 27px "Crimson Pro"';let px=0,py=0;const prices=p.price.split(' · ').map(label=>{const width=c.measureText(label).width+26;if(width>inner)throw Error('Um preço é extenso demais para o cartão.');if(px&&px+width>inner){px=0;py+=40;}const item={label,width,x:px,y:py};px+=width+9;return item;});
 c.font=`${bodySize}px Arial`;const author=p.author?lines(c,'Modelo criado por '+p.author,inner):[];
 const measure=p.measurements?.replace(/^Tamanho (?:Único|Unico|[PMG]|Conjunto)\s*·\s*/i,'').trim();
 const details=measure?lines(c,measure,inner-30):[];
 const material=p.material&&!p.description?.toLocaleLowerCase().includes(p.material.toLocaleLowerCase())?lines(c,p.material,inner):[];
 c.font='16px "Courier Prime"';const category=p.category&&!p.description?.toLocaleLowerCase().includes(p.category.toLocaleLowerCase())?lines(c,p.category,inner):[];
 c.font=`${bodySize}px Arial`;const desc=p.description?lines(c,p.description,inner):[];
 const priceHeight=prices.length?py+34:0;
 const fixedHeight=18+14+name.length*(nameSize+1)+8+priceHeight+10+(author.length?author.length*23+8:0)+(details.length?details.length*23+12:0)+(material.length?material.length*23+7:0)+(category.length?category.length*19+6:0)+18;
 return{name,prices,priceHeight,author,details,material,category,desc,nameSize,bodySize,fixedHeight};
}
function ruler(c:CanvasRenderingContext2D,x:number,y:number){c.save();c.translate(x,y+5);c.rotate(-Math.PI/4);c.strokeStyle=PROMOTION_THEME.green;c.lineWidth=1.5;c.strokeRect(0,0,26,10);for(let i=4;i<26;i+=5){c.beginPath();c.moveTo(i,0);c.lineTo(i,i%2?4:6);c.stroke();}c.restore();}
export function catalogDescription(c:CanvasRenderingContext2D,value:string,width:number,rows:number,font:string){
 if(rows<1)return[];c.font=font;const normalized=value.trim().replace(/\nTamanho [PMG]\.$/,'');const all=lines(c,normalized,width);if(all.length<=rows)return all;
 // Only complete original sentences: no generated summaries or unfinished fragments.
 let complete='';for(const match of normalized.matchAll(/[.!?](?=\s|$)/g)){const candidate=normalized.slice(0,match.index!+1);if(lines(c,candidate,width).length>rows)break;complete=candidate;}
 return complete?lines(c,complete,width):[];
}
async function card(c:CanvasRenderingContext2D,p:PromotionPiece,x:number,y:number,w:number,h:number,env:RenderEnvironment,layout:CatalogLayout){
 const plan=cardPlan(c,p,w,layout),inner=w-36,minPhoto=layout==='compact'?225:290;
 const descBudget=Math.max(0,Math.floor((h-plan.fixedHeight-minPhoto)/23));const desc=catalogDescription(c,p.description||'',inner,Math.max(0,Math.min(descBudget-1,layout==='compact'?3:8)),`${plan.bodySize}px Arial`);
 const photoHeight=Math.min(layout==='compact'?315:395,h-plan.fixedHeight-desc.length*23-(desc.length?8:0));
 if(photoHeight<minPhoto-2)throw Error('Esta peça precisa de uma página com mais espaço.');
 c.fillStyle=PROMOTION_THEME.card;round(c,x,y,w,h,27);c.fill();c.strokeStyle=PROMOTION_THEME.line;c.lineWidth=1;round(c,x+.5,y+.5,w-1,h-1,27);c.stroke();
 const image=await env.image(p.photoData);c.save();round(c,x+6,y+6,w-12,photoHeight,23);c.clip();c.fillStyle='#EEE6D8';c.fillRect(x+6,y+6,w-12,photoHeight);contain(c,image,x+6,y+6,w-12,photoHeight);c.restore();
 let cursor=y+photoHeight+17;const write=(rows:string[],font:string,leading:number,color:string=PROMOTION_THEME.ink,indent=0)=>{for(const row of rows){c.font=font;c.fillStyle=color;c.fillText(row,x+18+indent,cursor);cursor+=leading;}};
 write(plan.name,`bold ${plan.nameSize}px "Crimson Pro"`,plan.nameSize+1,PROMOTION_THEME.green);cursor+=8;
 for(const price of plan.prices){c.fillStyle='#EDE2A2';round(c,x+18+price.x,cursor+price.y,price.width,34,14);c.fill();text(c,price.label,x+31+price.x,cursor+price.y+3,price.width,'bold 27px "Crimson Pro"',31,PROMOTION_THEME.green);}cursor+=plan.priceHeight+10;
 if(plan.author.length){write(plan.author,`${plan.bodySize}px Arial`,23,PROMOTION_THEME.muted);cursor+=8;}
 if(desc.length){write(desc,`${plan.bodySize}px Arial`,23);cursor+=8;}
 if(plan.details.length){ruler(c,x+18,cursor+3);write(plan.details,`${plan.bodySize}px Arial`,23,PROMOTION_THEME.ink,30);cursor+=12;}
 if(plan.material.length){write(plan.material,`${plan.bodySize}px Arial`,23,PROMOTION_THEME.muted);cursor+=7;}
 if(plan.category.length){write(plan.category,'16px "Courier Prime"',19,PROMOTION_THEME.muted);cursor+=6;}
 if(cursor>y+h-8)throw Error('As informações da peça ultrapassaram o cartão.');
}
export interface CatalogPagePlan {pieces:PromotionPiece[];columns:number;rows:number;}
/** Fixed 6/4 slots as approved; each size is a whole card and the final page contains no empty cards. */
export function planCatalog(_c:CanvasRenderingContext2D,pieces:PromotionPiece[],layout:CatalogLayout,_height:number):CatalogPagePlan[]{
 return catalogPages(pieces,layout).map(group=>({pieces:group,columns:layout==='compact'?(group.length===1?2:3):2,rows:group.length>(layout==='compact'?3:2)?2:1}));
}
export async function renderMaterial(kind:MaterialKind,source:PromotionSource,env:RenderEnvironment,onProgress?:(page:number,total:number)=>void,layout:CatalogLayout='compact'):Promise<PromotionPage[]>{
 if(!/^https:\/\/(?:fibrartecatalogo|fibrarte-desenvolvimento)\.web\.app\/(?:artesas\/[A-Za-z0-9_-]{1,128})?$/.test(source.url))throw Error('Use um endereço público autorizado da Fibrarte.');
 await env.fonts();const qrData=await QRCode.toDataURL(source.url,{width:1000,margin:4,errorCorrectionLevel:'M',color:{dark:kind==='plate'?'#000000':'#151A14',light:'#FFFFFF'}}),qr=await env.image(qrData);
 if(kind==='qr'){const canvas=env.canvas();canvas.width=1000;canvas.height=1000;const c=canvas.getContext('2d')!;c.fillStyle='#FFFFFF';c.fillRect(0,0,1000,1000);contain(c,qr,0,0,1000,1000);return[{...encode(canvas),qrRect:{x:0,y:0,width:1000,height:1000},links:[{x:0,y:0,width:1000,height:1000,href:source.url}]}];}
 if(kind==='plate')return [await renderPromotionPlate(source,env,qr)];
 const assets=await branding(env),measurement=setup(env),footerY=PAGE_HEIGHT-footerHeight(measurement.c,source),headerY=header(measurement.c,source,assets,layout),available=footerY-headerY-30;
 if(available<600)throw Error('As informações institucionais são extensas demais para este material.');

 const groups=planCatalog(measurement.c,source.pieces,layout,available);measurement.canvas.width=1;measurement.canvas.height=1;const result:PromotionPage[]=[];let totalBytes=0;
 for(let i=0;i<groups.length;i++){const{canvas,c}=setup(env);if(source.demonstration)demo(c);header(c,source,assets,layout);const group=groups[i],width=(PAGE_WIDTH-MARGIN*2-GAP*(group.columns-1))/group.columns,height=group.rows===1?Math.min(available,Math.max(...group.pieces.map(p=>{const plan=cardPlan(c,p,width,layout);return plan.fixedHeight+(layout==='compact'?315:395)+Math.min(plan.desc.length,layout==='compact'?3:8)*23+8;}))):(available-GAP)/2;
 for(let j=0;j<group.pieces.length;j++){const row=Math.floor(j/group.columns),rowCount=Math.min(group.columns,group.pieces.length-row*group.columns),rowWidth=rowCount*width+(rowCount-1)*GAP,x=(PAGE_WIDTH-rowWidth)/2+(j%group.columns)*(width+GAP);await card(c,group.pieces[j],x,headerY+row*(height+GAP),width,height,env,layout);}
 const f=footer(c,source,qr,assets,i+1,groups.length,footerY),page={...encode(canvas),...f};totalBytes+=page.png.length+page.jpeg.length;if(totalBytes>MAX_OUTPUT_BYTES)throw Error('O material ficou grande demais para este dispositivo. Gere um portfólio menor.');result.push(page);canvas.width=1;canvas.height=1;onProgress?.(i+1,groups.length);
 }return result;
}
export async function pagesPdf(pages:PromotionPage[]):Promise<Uint8Array>{
 const{PDFDocument,PDFString}=await import('pdf-lib');const pdf=await PDFDocument.create();pdf.setTitle('Fibrarte — Material de divulgação');pdf.setProducer('Fibrarte · geração local');
 for(const item of pages){const image=await pdf.embedJpg(item.jpeg),page=pdf.addPage([595.28,841.89]);page.drawImage(image,{x:0,y:0,width:595.28,height:841.89});for(const link of item.links||[]){const sx=595.28/PAGE_WIDTH,sy=841.89/PAGE_HEIGHT;const annotation=pdf.context.obj({Type:'Annot',Subtype:'Link',Rect:[link.x*sx,841.89-(link.y+link.height)*sy,(link.x+link.width)*sx,841.89-link.y*sy],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFString.of(link.href)}});page.node.addAnnot(pdf.context.register(annotation));}}
 return pdf.save();
}
export async function pagesZip(pages:PromotionPage[]):Promise<Uint8Array>{const{default:JSZip}=await import('jszip');const zip=new JSZip();pages.forEach((page,i)=>zip.file(`fibrarte-pagina-${String(i+1).padStart(3,'0')}.png`,page.png));return zip.generateAsync({type:'uint8array',compression:'STORE'});}

