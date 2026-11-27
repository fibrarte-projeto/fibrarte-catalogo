import {useEffect,useRef,useState} from 'react';
import {Store,MessageCircle,Save} from 'lucide-react';
import type {AppScreen,Product,StoreSettings} from '../types';
import {AdminPageHeader} from '../components/AdminPageHeader';
import {CatalogDataExportCard} from '../components/CatalogDataExportCard';
import {phoneInput,whatsappContact} from '../services/institutionalPhone';
import {INSTITUTION_FIELDS,normalizeInstitutionField,settingsValues} from '../services/institutionalInfo';
import type {InstitutionField} from '../services/institutionalInfo';
import '../admin-settings.css';
interface Props{storeSettings:StoreSettings;onUpdateStoreSettings:(settings:Partial<StoreSettings>,expectedPhone?:string|StoreSettings)=>Promise<void>;onNavigate?:(screen:AppScreen)=>void;pieces?:Product[];piecesReady?:boolean;piecesLoading?:boolean;ready?:boolean;loading?:boolean;onRetry?:()=>void;localDemo?:boolean}
export function AdminSettingsScreen({storeSettings,onUpdateStoreSettings,pieces=[],piecesReady=false,piecesLoading=false,ready=true,loading=false,onRetry,localDemo=false}:Props){
 const asForm=(settings:StoreSettings)=>({...settingsValues(settings),contactPhone:phoneInput(settings.contactPhone||'')});
 const incomingKey=JSON.stringify(storeSettings),lastApplied=useRef(incomingKey),latestIncoming=useRef(incomingKey);latestIncoming.current=incomingKey;
 const baseline=useRef(asForm(storeSettings));
 const [draft,setDraft]=useState(asForm(storeSettings)),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[touched,setTouched]=useState<Record<string,boolean>>({});
 const inFlight=useRef(false),alive=useRef(true),dirtyRef=useRef(false),discard=useRef<HTMLDialogElement>(null),leave=useRef<(()=>void)|null>(null);
 const dirty=JSON.stringify(draft)!==JSON.stringify(baseline.current);dirtyRef.current=dirty;
 const values:Partial<StoreSettings>={},validation:Record<string,string>={};
 for(const key of INSTITUTION_FIELDS)try{values[key]=normalizeInstitutionField(key,draft[key]||'');}catch(failure){validation[key]=(failure as Error).message;}
 const testContact=whatsappContact(draft.contactPhone);
 useEffect(()=>{if(ready&&!inFlight.current&&!dirtyRef.current&&incomingKey!==lastApplied.current){lastApplied.current=incomingKey;baseline.current=asForm(storeSettings);setDraft(asForm(storeSettings));}},[incomingKey,ready,dirty]);
 useEffect(()=>{alive.current=true;const guard=(proceed:()=>void)=>{if(inFlight.current)return true;if(!dirtyRef.current)return false;leave.current=proceed;discard.current?.showModal();return true;};
  window.fibrarteLeaveGuard=guard;
  const unload=(event:BeforeUnloadEvent)=>{if(dirtyRef.current||inFlight.current){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',unload);
  return()=>{alive.current=false;if(window.fibrarteLeaveGuard===guard)delete window.fibrarteLeaveGuard;window.removeEventListener('beforeunload',unload);};
 },[]);
 const save=async(event:{preventDefault:()=>void})=>{
  event.preventDefault();if(inFlight.current||!ready||!dirty)return;setTouched(Object.fromEntries(INSTITUTION_FIELDS.map(key=>[key,true])));setError('');setNotice('');if(Object.keys(validation).length)return;
  inFlight.current=true;setBusy(true);const target={...values} as StoreSettings;
  const patch:Partial<StoreSettings>={};for(const key of INSTITUTION_FIELDS)if(draft[key]!==baseline.current[key])patch[key]=values[key];
  try {await onUpdateStoreSettings(patch,baseline.current);if(!alive.current)return;lastApplied.current=latestIncoming.current;baseline.current=asForm(target);setDraft(asForm(target));setNotice('Informações atualizadas com sucesso.');setTouched({});}
  catch(failure){if(alive.current)setError(failure instanceof Error?failure.message:'Não foi possível salvar as informações. Tente novamente.');}
  finally{inFlight.current=false;if(alive.current)setBusy(false);}
 };
 const update=(key:InstitutionField,value:string)=>{setDraft(current=>({...current,[key]:key==='contactPhone'?phoneInput(value):value}));setNotice('');setError('');};
 const field=(key:InstitutionField,label:string,placeholder:string,maxLength:number)=> <div className="a82-field"><label htmlFor={'institution-'+key}>{label}{key==='storeName'?' *':' (opcional)'}</label><input id={'institution-'+key} className="brand-input" value={draft[key]||''} required={key==='storeName'} autoComplete="off" maxLength={maxLength} placeholder={placeholder} disabled={busy||!ready} aria-invalid={Boolean(touched[key]&&validation[key])} aria-describedby={'validation-'+key} onBlur={()=>setTouched(current=>({...current,[key]:true}))} onChange={event=>update(key,event.target.value)}/><p id={'validation-'+key} className="a82-validation" role={touched[key]&&validation[key]?'alert':undefined}>{touched[key]?validation[key]:''}</p></div>;

 return <section className="a82-settings" aria-labelledby="settings-title"><AdminPageHeader title="Configurações" subtitle="Gerencie as informações da Fibrarte e exporte os dados do catálogo." id="settings-title"/>
 <div className="a82-grid"><section className="a82-card" aria-labelledby="institution-title" aria-busy={busy}><h2 id="institution-title"><Store size={21} aria-hidden="true"/>Informações da Fibrarte</h2><p className="a82-description">Estas informações serão exibidas no catálogo público e nos materiais de divulgação da Fibrarte.</p>
 {!ready&&<div className="a3-message" role={loading?'status':'alert'}>{loading?'Carregando informações…':'Não foi possível carregar as informações. Confira sua conexão e seu acesso.'}{!loading&&onRetry&&<button type="button" className="a3-button" onClick={onRetry}>Tentar novamente</button>}</div>}
 <form onSubmit={save} noValidate>{field('storeName','Nome institucional','',100)}
 <div className="a82-field"><label htmlFor="contact-phone">WhatsApp institucional (opcional)</label><input id="contact-phone" className="brand-input" type="tel" inputMode="tel" autoComplete="off" placeholder="(85) 99999-9999" value={draft.contactPhone} disabled={busy||!ready} aria-invalid={Boolean(touched.contactPhone&&validation.contactPhone)} aria-describedby="phone-help phone-validation" onBlur={()=>setTouched(current=>({...current,contactPhone:true}))} onChange={event=>update('contactPhone',event.target.value)}/><p id="phone-help">Informe o DDD e o número usado para falar com os clientes.</p><p id="phone-validation" className="a82-validation" role={touched.contactPhone&&validation.contactPhone?'alert':undefined}>{touched.contactPhone?validation.contactPhone:''}</p></div>
 {ready&&!draft.contactPhone&&!dirty&&<p className="a82-empty-contact">O WhatsApp ainda não foi informado. Os links de contato aparecerão após o cadastro.</p>}
 {testContact&&ready&&<a className="a3-button a82-test-contact" href={testContact} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden="true"/>Testar contato<span className="a3-sr-only"> (abre em outra aba, sem enviar mensagem)</span></a>}
 {field('instagram','Instagram','@usuario',100)}{field('email','E-mail institucional','',254)}
 <div className="a82-field"><label htmlFor="institution-address">Endereço da loja física (opcional)</label><textarea id="institution-address" className="brand-input" rows={4} autoComplete="off" maxLength={500} placeholder="Rua, número, complemento, bairro, município e estado" value={draft.address||''} disabled={busy||!ready} aria-invalid={Boolean(touched.address&&validation.address)} aria-describedby="validation-address" onBlur={()=>setTouched(current=>({...current,address:true}))} onChange={event=>update('address',event.target.value)}/><p id="validation-address" className="a82-validation" role={touched.address&&validation.address?'alert':undefined}>{touched.address?validation.address:''}</p></div>
 {dirty&&!busy&&<p role="status" className="a82-pending">Você tem alterações não salvas.</p>}
 {notice&&<p className="a3-message a3-success" role="status">{notice}</p>}{error&&<p className="a3-message a3-error" role="alert">{error}</p>}
 <div className="a82-save"><button type="submit" className="a3-button a3-primary" disabled={busy||!ready||!dirty||Object.keys(validation).length>0}><Save size={17} aria-hidden="true"/>{busy?'Salvando…':'Salvar alterações'}</button></div></form>
 </section><CatalogDataExportCard pieces={pieces} ready={piecesReady} loading={piecesLoading} onRetry={onRetry} localDemo={localDemo}/></div>
 <dialog ref={discard} className="a3-confirmation" aria-labelledby="settings-discard-title" onClose={()=>{leave.current=null;}}><h2 id="settings-discard-title">Descartar alterações?</h2><p>As informações que você alterou ainda não foram salvas.</p><div><button type="button" className="a3-button" onClick={()=>discard.current?.close()}>Continuar editando</button><button type="button" className="a3-button a3-primary" onClick={()=>{const proceed=leave.current;dirtyRef.current=false;discard.current?.close();proceed?.();}}>Descartar alterações</button></div></dialog>
 </section>;
}
