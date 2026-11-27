import {useEffect,useRef,useState} from 'react';
import type {Product,AppScreen,ProductSaveOptions,Artisan} from '../types';
import {parsePrice,formatPrice,validateProduct,createProductId} from '../services/productValidation';
import {PhotoCapture} from '../components/PhotoCapture';
import {ArtisanPicker,ArtisanSelection} from '../components/ArtisanPicker';
import {CategoryPicker} from '../components/CategoryPicker';
import type {Category} from '../services/categories';
import {CatalogProductCard} from '../components/CatalogProductCard';
import {AdminPageHeader} from '../components/AdminPageHeader';
import {ArrowLeft,Check} from 'lucide-react';
import '../admin-form.css';
interface Props {demoData?:{artisans:Artisan[];categories:Category[]};writesDisabled?:boolean;onSavePiece:(piece:Product,options:ProductSaveOptions)=>Promise<void>;onNavigate:(screen:AppScreen)=>void;editingProduct?:Product|null;onCancelEdit?:()=>void}
export function RegisterPieceScreen({writesDisabled=false,onSavePiece,onNavigate,editingProduct,onCancelEdit,demoData}:Props){
 const fixtures=import.meta.env.DEV?demoData:undefined;
 const original=useRef(editingProduct).current,isEditing=Boolean(original);
 const draftId=useRef(createProductId()),createdAt=useRef(Date.now()),savingRef=useRef(false),saved=useRef(false);
 const mutation=useRef({key:'',id:createProductId()});
 const [name,setName]=useState(original?.name||''),[description,setDescription]=useState(original?.description||''),[price,setPrice]=useState(original?.price||(original?.priceCents?formatPrice(original.priceCents):''));
 const [photoData,setPhotoData]=useState<string|null>(original?.photoData||null),[material,setMaterial]=useState(original?.material||''),[measurements,setMeasurements]=useState(original?.measurements||'');
 const [artisan,setArtisan]=useState<ArtisanSelection|null>(original?.artisanId?{id:original.artisanId,name:original.artisanName||'Autoria já cadastrada'}:null);
 const [category,setCategory]=useState<Category|null>(original?.categoryId?{id:original.categoryId,name:original.categoryName||''}:null);
 const [categoryBusy,setCategoryBusy]=useState(false),[categoryDraft,setCategoryDraft]=useState(false);
 const categoryBusyRef=useRef(false);categoryBusyRef.current=categoryBusy;
 const [unresolved,setUnresolved]=useState(false),[processing,setProcessing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[errors,setErrors]=useState<Record<string,string>>({});
 const discard=useRef<HTMLDialogElement>(null),pendingLeave=useRef<(()=>void)|null>(null),previousFocus=useRef<HTMLElement|null>(null);
 const fingerprint=JSON.stringify({name,description,price,photoData,material,measurements,artisan:artisan?.id||'',category:category?.id||''});
 const baseline=useRef(fingerprint);
 const dirty=fingerprint!==baseline.current || unresolved || categoryDraft;
 const dirtyRef=useRef(false);dirtyRef.current=dirty;
 useEffect(()=>{
  const guard=(proceed:()=>void)=>{if(saved.current)return false;if(savingRef.current || categoryBusyRef.current)return true;if(!dirtyRef.current)return false;pendingLeave.current=proceed;previousFocus.current=document.activeElement as HTMLElement;discard.current?.showModal();return true;};
  window.fibrarteLeaveGuard=guard;
  const unload=(event:BeforeUnloadEvent)=>{if(dirtyRef.current&&!saved.current||savingRef.current||categoryBusyRef.current){event.preventDefault();event.returnValue='';}};
  window.addEventListener('beforeunload',unload);
  return()=>{if(window.fibrarteLeaveGuard===guard)delete window.fibrarteLeaveGuard;window.removeEventListener('beforeunload',unload);};
 },[]);
 const back=()=>{const go=()=>{saved.current=true;onCancelEdit?.();onNavigate('manage');};if(!window.fibrarteLeaveGuard?.(go))go();};
 let previewCents:number|undefined;try{previewCents=parsePrice(price);}catch{}
 const preview:Product={id:original?.id||draftId.current,name,description,priceCents:previewCents,photoData:photoData||'',createdAt:original?.createdAt||createdAt.current,...(artisan?{artisanId:artisan.id,artisanName:artisan.name}:{}),...(category?{categoryId:category.id,categoryName:category.name}:{})};
 const save=async()=>{
  if(savingRef.current||writesDisabled||processing||categoryBusy)return;
  setError('');const invalid:Record<string,string>={};
  if(!name.trim()||name.trim().length>120)invalid.name='Informe o nome da peça (até 120 caracteres).';
  if(!photoData)invalid.photo='Adicione uma fotografia da peça.';
  let cents=0;try{cents=parsePrice(price);}catch{invalid.price='Informe um preço válido e maior que zero, como 89,90.';}
  if(description.length>500&&description!==original?.description)invalid.description='Use até 500 caracteres ou mantenha o texto original sem alterações.';
  if(unresolved)invalid.artisan='Escolha uma artesã na lista ou cancele a busca.';
  setErrors(invalid);if(Object.keys(invalid).length){setError('Confira os campos indicados.');document.getElementById('piece-'+Object.keys(invalid)[0])?.focus();return;}
  const product:Product={...preview,name:name.trim(),description:description===original?.description?description:description.trim(),priceCents:cents,...(material.trim() || original?.material !== undefined ? {material:material.trim()} : {}),...(measurements.trim() || original?.measurements !== undefined ? {measurements:measurements.trim()} : {})};
  if(artisan && original?.artisanId===artisan.id && !original.artisanName){delete product.artisanId;delete product.artisanName;}
  try{validateProduct(product,original?.photoData,original?.description);}catch(failure){setError((failure as Error).message);return;}
  const options={mode:isEditing?'update' as const:'create' as const,expectedUpdatedAt:original?.updatedAt||0,clearArtisan:Boolean(original?.artisanId&&!artisan),clearCategory:Boolean(original?.categoryId&&!category)};
  const key=JSON.stringify({product,options});if(mutation.current.key!==key)mutation.current={key,id:createProductId()};
  savingRef.current=true;setBusy(true);
  try{await onSavePiece(product,{...options,mutationId:mutation.current.id});saved.current=true;onCancelEdit?.();onNavigate('manage');}
  catch(failure){setError(failure instanceof Error?failure.message:'Não foi possível salvar. Seus dados foram mantidos. Tente novamente.');}
  finally{savingRef.current=false;setBusy(false);}
 };
 const fieldError=(key:string)=>errors[key]&&<p id={`piece-${key}-error`} className="d5-field-error" role="alert">{errors[key]}</p>;
 const photo=<section className="d5-card d5-photo admin-photo-card"><h2>Fotografia da peça <span aria-hidden="true">*</span></h2><p>Adicione uma fotografia que mostre a peça inteira.</p><div id="piece-photo" tabIndex={-1} aria-describedby={errors.photo?'piece-photo-error':undefined}><PhotoCapture photoData={photoData} disabled={busy||categoryBusy} onProcessingChange={setProcessing} onPhotoSelected={setPhotoData} onResetPhoto={()=>setPhotoData(null)}/></div>{fieldError('photo')}</section>;
 return <section className="d5-page d5-piece-page" aria-busy={busy}><button type="button" className="d5-back" disabled={busy||categoryBusy} onClick={back}><ArrowLeft size={16}/>Voltar</button>
 <AdminPageHeader title={isEditing?'Editar peça':'Cadastrar peça'} subtitle={isEditing?'Altere as informações da peça no catálogo.':'Inclua uma nova peça no catálogo.'}/><p className="d5-required">* Campos obrigatórios</p>
 <form noValidate onSubmit={event=>{event.preventDefault();void save();}}><div className="d5-grid">
 <div className="d5-basic"><section className="d5-card"><h2>Informações básicas</h2><div className="d5-field"><label htmlFor="piece-name">Nome da peça <span aria-hidden="true">*</span></label><input id="piece-name" className="brand-input" value={name} required maxLength={120} disabled={busy||categoryBusy} onChange={e=>setName(e.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name?'piece-name-error':undefined} placeholder="Ex.: Cesto organizador trançado"/>{fieldError('name')}</div>
 <div className="d5-pair"><div className="d5-field"><ArtisanPicker demoItems={fixtures?.artisans} value={artisan} onChange={setArtisan} onUnresolvedChange={setUnresolved} disabled={busy||categoryBusy}/>{fieldError('artisan')}</div><CategoryPicker demoItems={fixtures?.categories} onBusyChange={setCategoryBusy} onDraftChange={setCategoryDraft} value={category} onChange={setCategory} disabled={busy||categoryBusy||writesDisabled&&!fixtures}/></div>
 <div className="d5-field"><label htmlFor="piece-description">Descrição <span>(opcional)</span></label><textarea id="piece-description" className="brand-input" rows={4} value={description} disabled={busy||categoryBusy} onChange={e=>setDescription(e.target.value)} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description?"piece-description-hint piece-description-error":"piece-description-hint"} placeholder="Descreva a peça, suas características ou como ela foi produzida."/><p id="piece-description-hint" className="d5-counter">{description.length}/500 caracteres{description.length>500?' · Texto antigo: mantenha sem alterações ou ajuste para até 500 caracteres.':''}</p>{fieldError('description')}</div></section>
 <section className="d5-card"><h2>Detalhes opcionais</h2><div className="d5-pair"><div className="d5-field"><label htmlFor="piece-material">Material</label><input id="piece-material" className="brand-input" maxLength={200} value={material} disabled={busy||categoryBusy} onChange={e=>setMaterial(e.target.value)} placeholder="Ex.: Fibra de bananeira"/></div><div className="d5-field"><label htmlFor="piece-measurements">Medidas</label><input id="piece-measurements" className="brand-input" maxLength={200} value={measurements} disabled={busy||categoryBusy} onChange={e=>setMeasurements(e.target.value)} placeholder="Ex.: 30 cm de diâmetro × 15 cm de altura"/></div></div></section>
 <section className="d5-card"><h2>Preço</h2><div className="d5-field"><label htmlFor="piece-price">Preço (R$) <span aria-hidden="true">*</span></label><input id="piece-price" className="brand-input" inputMode="decimal" required value={price} disabled={busy||categoryBusy} onChange={e=>setPrice(e.target.value)} aria-invalid={Boolean(errors.price)} aria-describedby={errors.price?'piece-price-error':'piece-price-hint'} placeholder="0,00"/>{fieldError('price')}<p id="piece-price-hint">Digite o valor em reais. Ex.: 89,90.</p></div></section></div>
 <aside className="d5-visual">{photo}<section className="d5-card d5-preview"><h2>Prévia no catálogo</h2><div aria-label="Prévia da peça" {...({inert:""} as any)}><CatalogProductCard piece={preview} profiles={{}} onDetails={()=>{}}/></div><p>Confira como as informações aparecem no catálogo.</p></section></aside></div>
 {writesDisabled&&<p role="status" className="a3-message">O salvamento está desabilitado nesta prévia.</p>}{error&&<p role="alert" className="a3-message a3-error">{error}</p>}
 <footer className="d5-actions"><button type="button" className="a3-button" disabled={busy||categoryBusy} onClick={back}>Cancelar</button><button type="submit" onClick={event=>{event?.preventDefault();return save();}} className="a3-button a3-primary" disabled={busy||categoryBusy||processing||writesDisabled} aria-label={isEditing?'Salvar alterações do produto':'Salvar produto no catálogo'}><Check size={18}/>{busy?'Salvando…':isEditing?'Salvar alterações':'Cadastrar peça'}</button></footer></form>
 <dialog ref={discard} className="a3-confirmation" aria-labelledby="discard-title" onClose={()=>previousFocus.current?.focus()}><h2 id="discard-title">Descartar alterações?</h2><p>As informações que você alterou ainda não foram salvas.</p><div className="d5-actions"><button type="button" autoFocus className="a3-button" onClick={()=>{pendingLeave.current=null;discard.current?.close();}}>Continuar editando</button><button type="button" className="a3-button a3-danger" onClick={()=>{discard.current?.close();const proceed=pendingLeave.current;pendingLeave.current=null;proceed?.();}}>Descartar alterações</button></div></dialog>
 </section>;
}
