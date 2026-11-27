import {useEffect,useRef,useState} from 'react';
import {Database,FileSpreadsheet,FileJson,Images,Download} from 'lucide-react';
import type {Product} from '../types';
import type {CatalogExportFormat} from '../services/catalogExport';
import {createCatalogExport,exportProducts} from '../services/catalogExport';
import {downloadCatalogFile} from '../services/catalogExportBrowser';
import {requireAdministrator} from '../services/adminAuth';
export function CatalogDataExportCard({pieces,ready,loading=false,onRetry,localDemo=false}:{pieces:Product[];ready:boolean;loading?:boolean;onRetry?:()=>void;localDemo?:boolean}){
 const [busy,setBusy]=useState<CatalogExportFormat|null>(null),[notice,setNotice]=useState(''),[error,setError]=useState(''),[progress,setProgress]=useState(0);
 const inFlight=useRef(false),alive=useRef(true);useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const current=useRef({pieces,ready});current.current={pieces,ready};
 const count=ready?exportProducts(pieces).length:0;
 const generate=async(format:CatalogExportFormat)=>{
  if(inFlight.current||!ready||!count)return;
  inFlight.current=true;setBusy(format);setNotice('');setError('');setProgress(0);
  try{
   if(!(import.meta.env.DEV&&localDemo))await requireAdministrator();
   const file=await createCatalogExport(format,pieces,new Date().toISOString(),percent=>{if(alive.current)setProgress(percent);});
   if(!alive.current)return;
   if(!current.current.ready||current.current.pieces!==pieces)throw Error('Os dados mudaram. Tente novamente.');
   downloadCatalogFile(file.bytes,file.type,file.name);
   setNotice(`Arquivo preparado para baixar.${file.skipped?` ${file.skipped} ${file.skipped===1?'fotografia não pôde ser incluída':'fotografias não puderam ser incluídas'}; consulte o LEIAME no ZIP.`:''}`);
  }catch(failure){if(alive.current)setError(failure instanceof Error&&/Nenhuma fotografia/.test(failure.message)?failure.message:'Não foi possível gerar o arquivo. Confira seu acesso e tente novamente.');}
  finally{inFlight.current=false;if(alive.current)setBusy(null);}
 };
 const options=[{format:'csv' as const,Icon:FileSpreadsheet,title:'Baixar planilha (CSV)',description:'Exporte as informações das peças cadastradas para consultar em uma planilha.'},{format:'json' as const,Icon:FileJson,title:'Exportar dados (JSON)',description:'Baixe os dados disponíveis do catálogo em formato de arquivo.'},{format:'zip' as const,Icon:Images,title:'Baixar fotografias (ZIP)',description:'Baixe as fotografias das peças em um único arquivo.'}];
 return <section className="a82-card" aria-labelledby="settings-export-title" aria-busy={Boolean(busy)}><h2 id="settings-export-title"><Database size={21} aria-hidden="true"/>Exportação de dados</h2><p className="a82-description">Baixe os registros e as fotografias do catálogo.</p>
 {!ready?<div className="a3-message" role={loading?'status':'alert'}>{loading?'Carregando as peças para exportação…':'Não foi possível carregar as peças para exportação.'}{!loading&&onRetry&&<button type="button" className="a3-button" onClick={onRetry}>Tentar novamente</button>}</div>:!count?<p className="a3-message" role="status">Ainda não há peças cadastradas para exportar.</p>:<p className="a82-count">{count} {count===1?'peça disponível':'peças disponíveis'} para exportação.</p>}
 <div className="a82-export-list">{options.map(({format,Icon,title,description})=><button key={format} type="button" disabled={Boolean(busy)||!ready||!count} onClick={()=>generate(format)} className="a82-export-action"><span className="a82-export-icon"><Icon size={23} aria-hidden="true"/></span><span><strong>{title}</strong><span>{description}</span></span><Download size={17} aria-hidden="true"/></button>)}</div>
 {busy&&<p className="a3-message" role="status">Preparando seu arquivo…{busy==='zip'?` ${progress}%`:''}</p>}{notice&&<p className="a3-message a3-success" role="status">{notice}</p>}{error&&<p className="a3-message a3-error" role="alert">{error}</p>}
 <p className="a82-export-note">As exportações incluem as peças publicadas. Não incluem a lixeira nem substituem um backup do sistema.</p></section>;
}
