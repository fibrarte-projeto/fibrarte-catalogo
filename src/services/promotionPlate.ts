import type {PromotionSource} from './promotionModel';
import type {PromotionPage,RenderEnvironment,PromotionLink} from './promotionRenderer';

export const PLATE_WIDTH=2480,PLATE_HEIGHT=3508,PLATE_DPI=300;
const W=1240,H=1754,SAFE=60,GREEN='#3C5C2D',CREAM='#FFFBE7',YELLOW='#FAB011';
type Picture=CanvasImageSource&{width:number;height:number};
function wrap(c:CanvasRenderingContext2D,value:string,width:number){const rows:string[]=[];for(const paragraph of value.split('\n')){let row='';for(const word of paragraph.trim().split(/\s+/)){if(!word)continue;if(row&&c.measureText(row+' '+word).width>width){rows.push(row);row='';}if(c.measureText(word).width>width){for(const ch of word){if(row&&c.measureText(row+ch).width>width){rows.push(row);row='';}row+=ch;}}else row=row?row+' '+word:word;}if(row)rows.push(row);}return rows;}
function contain(c:CanvasRenderingContext2D,p:Picture,x:number,y:number,w:number,h:number){const scale=Math.min(w/p.width,h/p.height);c.drawImage(p,x+(w-p.width*scale)/2,y+(h-p.height*scale)/2,p.width*scale,p.height*scale);}
function box(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
function centered(c:CanvasRenderingContext2D,value:string,y:number,width:number,font:string,leading:number,color=GREEN){c.font=font;c.fillStyle=color;for(const row of wrap(c,value,width)){c.fillText(row,(W-c.measureText(row).width)/2,y);y+=leading;}return y;}
function contacts(s:PromotionSource){const i=s.institution;return[i?.whatsapp?{kind:'whatsapp',text:i.whatsapp.text,href:i.whatsapp.href}:s.contact?{kind:'whatsapp',text:s.contact}:null,i?.instagram?{kind:'instagram',text:i.instagram.text,href:i.instagram.href}:null,i?.email?{kind:'email',text:i.email.text,href:i.email.href}:null,i?.address?{kind:'address',text:i.address}:null].filter((v):v is{kind:string;text:string;href?:string}=>Boolean(v));}
function contactIcon(c:CanvasRenderingContext2D,kind:string,x:number,y:number){c.save();c.translate(x,y);c.strokeStyle=CREAM;c.lineWidth=2;c.lineCap='round';c.lineJoin='round';c.beginPath();if(kind==='instagram'){c.roundRect(0,0,25,25,6);c.moveTo(18,12.5);c.arc(12.5,12.5,5.5,0,Math.PI*2);c.moveTo(20,5);c.lineTo(20.1,5);}else if(kind==='email'){c.rect(0,3,27,20);c.moveTo(0,3);c.lineTo(13.5,15);c.lineTo(27,3);}else if(kind==='address'){c.moveTo(13,29);c.bezierCurveTo(1,15,-1,11,3,5);c.bezierCurveTo(10,-5,27,0,24,12);c.closePath();c.moveTo(17,10);c.arc(13,10,4,0,Math.PI*2);}else{c.arc(13,12,12,Math.PI*.15,Math.PI*1.95);c.lineTo(0,28);c.lineTo(10,24);c.moveTo(8,6);c.bezierCurveTo(6,14,12,19,20,17);c.lineTo(17,13);}c.stroke();c.restore();}
function density(png:Uint8Array):Uint8Array{
 const chunk=new Uint8Array(21),view=new DataView(chunk.buffer);view.setUint32(0,9);chunk.set([112,72,89,115],4);view.setUint32(8,11811);view.setUint32(12,11811);chunk[16]=1;
 let crc=0xffffffff;for(const byte of chunk.slice(4,17)){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}view.setUint32(17,(crc^0xffffffff)>>>0);
 const parts:Uint8Array[]=[png.slice(0,8)];for(let at=8;at<png.length;){const n=new DataView(png.buffer,png.byteOffset+at,4).getUint32(0),type=String.fromCharCode(...png.slice(at+4,at+8));if(type!=='pHYs')parts.push(png.slice(at,at+n+12));if(type==='IHDR')parts.push(chunk);at+=n+12;}
 const result=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){result.set(p,at);at+=p.length;}return result;
}
function encoded(canvas:HTMLCanvasElement){const bytes=(value:string)=>Uint8Array.from(atob(value.split(',')[1]),v=>v.charCodeAt(0));return{png:density(bytes(canvas.toDataURL('image/png'))),jpeg:bytes(canvas.toDataURL('image/jpeg',.97))};}
/** Dedicated A4 sign, independent of catalog cards, grid and pagination. Coordinates are 150-DPI logical units, drawn at 2×. */
export async function renderPromotionPlate(source:PromotionSource,env:RenderEnvironment,qr:Picture):Promise<PromotionPage>{
 const canvas=env.canvas();canvas.width=PLATE_WIDTH;canvas.height=PLATE_HEIGHT;const c=canvas.getContext('2d');if(!c)throw Error('Não foi possível preparar a placa.');c.scale(2,2);c.textBaseline='top';c.fillStyle=CREAM;c.fillRect(0,0,W,H);
 const[symbol,wordmark,leaf,fiber]=await Promise.all([env.image(env.assets.symbol),env.image(env.assets.wordmark),env.image(env.assets.leaf),env.assets.fiber?env.image(env.assets.fiber):undefined]);
 contain(c,leaf,990,0,250,230);c.save();c.translate(250,0);c.scale(-1,1);contain(c,leaf,0,0,250,230);c.restore();
 contain(c,symbol,310,47,108,151);contain(c,wordmark,444,71,486,112);
 centered(c,'Feito à mão, feito com história.',211,760,'bold 27px "Crimson Pro"',32);box(c,440,258,360,5,2.5,YELLOW);
 const individual=source.url.includes('/artesas/'),name=individual?source.title.replace(/^Portfólio de /,''):'';
 const title=individual?'Conheça as criações de '+name:'Conheça nossas\ncriações';
 let titleSize=individual?70:86;c.font=`bold ${titleSize}px "Crimson Pro"`;while(wrap(c,title,1030).length>3&&titleSize>46){titleSize-=2;c.font=`bold ${titleSize}px "Crimson Pro"`;}
 const titleY=302,titleEnd=centered(c,title,titleY,1030,`bold ${titleSize}px "Crimson Pro"`,titleSize+2);
 c.font=`bold ${titleSize}px "Crimson Pro"`;const titleLines=wrap(c,title,1030),lastTitleLine=titleLines[titleLines.length-1]||'',detailSpread=Math.min(550,c.measureText(lastTitleLine).width/2+48);c.fillStyle=YELLOW;for(const side of[-1,1]){c.save();c.translate(620+side*detailSpread,titleEnd-46);for(const angle of[-.45,0,.45]){c.save();c.rotate(angle);c.beginPath();c.ellipse(side*13,0,14,4,0,0,Math.PI*2);c.fill();c.restore();}c.restore();}
 const subtitleEnd=centered(c,'Descubra a beleza do artesanato\nem fibra de bananeira.',titleEnd+22,1040,'32px "Crimson Pro"',38);
 const rows=contacts(source);c.font='26px Arial';const rowWidth=960,contactLines=rows.map(r=>wrap(c,r.text,rowWidth)),contactHeight=contactLines.reduce((n,r)=>n+r.length*32+9,0);
 const footerHeight=Math.max(rows.length?245:165,contactHeight+105),footerY=H-footerHeight,contactsY=H-SAFE-contactHeight;
 const qrSize=80/210*W,qrY=subtitleEnd+28,qrX=(W-qrSize)/2,frame=16;
 const instructionY=qrY+qrSize+28,instructionH=112,instructionEnd=instructionY+instructionH;
 if(instructionEnd+48>contactsY)throw Error('O nome ou os contatos são extensos demais para esta placa. Reduza os campos ou use um título menor.');
 box(c,qrX-frame,qrY-frame,qrSize+frame*2,qrSize+frame*2,38,YELLOW);box(c,qrX-frame+6,qrY-frame+6,qrSize+frame*2-12,qrSize+frame*2-12,32,'#FFFFFF');c.save();c.imageSmoothingEnabled=false;contain(c,qr,qrX,qrY,qrSize,qrSize);c.restore();
 box(c,qrX-frame,instructionY,qrSize+frame*2,instructionH,32,'#E7EAC6');
 c.save();c.translate(qrX-frame+19,instructionY+31);c.rotate(-.06);c.strokeStyle=GREEN;c.lineWidth=3;c.beginPath();c.roundRect(0,0,27,50,5);c.stroke();c.beginPath();c.moveTo(8,6);c.lineTo(19,6);c.moveTo(13,43);c.lineTo(14,43);c.stroke();c.restore();
 const instruction=individual?'Aponte a câmera do seu celular\ne explore este portfólio.':'Aponte a câmera do seu celular\ne explore nosso catálogo.';
 c.font='bold 26px "Crimson Pro"';c.fillStyle=GREEN;let instructionTextY=instructionY+26;for(const line of instruction.split('\n')){c.fillText(line,(W-c.measureText(line).width)/2,instructionTextY);instructionTextY+=31;}
 c.fillStyle=GREEN;c.beginPath();c.moveTo(0,footerY+22);c.bezierCurveTo(330,footerY-27,825,footerY+51,W,footerY);c.lineTo(W,H);c.lineTo(0,H);c.closePath();c.fill();
 if(fiber){const top=instructionEnd+12,bottom=rows.length?contactsY-22:H-SAFE;contain(c,fiber,0,top,W,Math.max(1,bottom-top));}
 c.font='26px Arial';const actualWidth=Math.max(0,...contactLines.flat().map(line=>c.measureText(line).width)),blockX=Math.max(SAFE,(W-actualWidth-47)/2);
 const links:PromotionLink[]=[{x:qrX,y:qrY,width:qrSize,height:qrSize,href:source.url}];let y=contactsY;
 rows.forEach((row,index)=>{contactIcon(c,row.kind,blockX,y+2);const start=y;c.font='26px Arial';c.fillStyle=CREAM;for(const line of contactLines[index]){c.fillText(line,blockX+47,y);y+=32;}y+=9;if(row.href)links.push({x:blockX,y:start,width:actualWidth+47,height:y-start,href:row.href});});
 if(source.demonstration)centered(c,'DEMONSTRAÇÃO LOCAL',278,1080,'16px "Courier Prime"',20,'#FFFBE7');
 const result={...encoded(canvas),links,qrRect:{x:Math.round(qrX*2),y:Math.round(qrY*2),width:Math.round(qrSize*2),height:Math.round(qrSize*2)}};canvas.width=1;canvas.height=1;return result;
}
