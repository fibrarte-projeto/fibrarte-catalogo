import {useEffect,useRef,useState} from 'react';
import type {Artisan,ArtisanSaveOptions,Product} from '../types';
import {PhotoCapture} from '../components/PhotoCapture';
import {AdminPageHeader} from '../components/AdminPageHeader';
import {ArtisanAvatar} from '../components/ArtisanAvatar';
import {Plus,Search,Pencil,UserCheck,UserMinus,ArrowLeft} from 'lucide-react';
import {artisanError,createArtisanId,normalizeArtisanName,saveArtisanToCloud,subscribeToArtisans,validateArtisan} from '../services/artisans';
import {isFirebaseConfigured} from '../services/firebase';
import '../admin-artisans.css';
import '../admin-form.css';

export function filterArtisans(artisans:Artisan[],search:string,situation='all'):Artisan[]{
 const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 const query=normalize(search.trim());
 return artisans.filter(artisan=>normalize(artisan.name).includes(query)&&(situation==='all'||artisan.active===(situation==='active')));
}
export function ArtisanForm({initial,onSaved,onCancel,writesDisabled=false,onBusyChange}:{initial:Artisan|null;onSaved:()=>void;onCancel:()=>void;writesDisabled?:boolean;onBusyChange?:(busy:boolean)=>void}){
 const [name,setName]=useState(initial?.name||''),[presentation,setPresentation]=useState(initial?.presentation||''),[photoData,setPhotoData]=useState(initial?.photoData||'');
 const [busy,setBusy]=useState(false),[processing,setProcessing]=useState(false),[error,setError]=useState(''),[nameError,setNameError]=useState('');
 useEffect(()=>{onBusyChange?.(busy||processing);},[busy,processing]);
 const saving=useRef(false),saved=useRef(false),processingRef=useRef(false);processingRef.current=processing;
 const id=useRef(initial?.id||createArtisanId()),attempt=useRef({payload:'',id:''}),baseline=useRef(initial);
 const discard=useRef<HTMLDialogElement>(null),pendingLeave=useRef<(()=>void)|null>(null),lastFocus=useRef<HTMLElement|null>(null);
 const fingerprint=JSON.stringify([name,presentation,photoData]),original=useRef(fingerprint),dirty=useRef(false);dirty.current=fingerprint!==original.current;
 useEffect(()=>{
  const previous=window.fibrarteLeaveGuard;
  const guard=(proceed:()=>void)=>{if(saved.current)return false;if(saving.current||processingRef.current)return true;if(!dirty.current)return false;lastFocus.current=document.activeElement as HTMLElement;pendingLeave.current=proceed;discard.current?.showModal();return true;};
  window.fibrarteLeaveGuard=guard;
  const unload=(event:BeforeUnloadEvent)=>{if(!saved.current&&(dirty.current||saving.current||processingRef.current)){event.preventDefault();event.returnValue='';}};
  window.addEventListener('beforeunload',unload);
  return()=>{if(window.fibrarteLeaveGuard===guard)window.fibrarteLeaveGuard=previous;window.removeEventListener('beforeunload',unload);};
 },[]);
 const cancel=()=>{const go=()=>{saved.current=true;onCancel();};if(!window.fibrarteLeaveGuard?.(go))go();};
 const submit=async(event:React.FormEvent)=>{
  event.preventDefault();if(saving.current||processing||writesDisabled)return;
  setError('');setNameError('');
  const artisan:Artisan={...(baseline.current||{createdAt:0,updatedAt:0,version:'',active:true}),id:id.current,name:normalizeArtisanName(name),presentation:presentation.trim(),photoData};
  if(!artisan.name||artisan.name.length>120){setNameError('Informe o nome da artesã com até 120 caracteres.');document.getElementById('artisan-name')?.focus();return;}
  try{
   validateArtisan(artisan);
   const payload=JSON.stringify([artisan.name,artisan.presentation,artisan.photoData]);
   if(attempt.current.payload!==payload)attempt.current={payload,id:createArtisanId()};
   const options:ArtisanSaveOptions={mode:baseline.current?'update':'create',mutationId:attempt.current.id,expectedVersion:baseline.current?.version||''};
   saving.current=true;setBusy(true);await saveArtisanToCloud(artisan,options);saved.current=true;onSaved();
  }catch(failure){setError(artisanError(failure));}finally{saving.current=false;setBusy(false);}
 };
 return <><form onSubmit={submit} className="a6-form a6-dedicated-form" aria-busy={busy} noValidate>
  <p className="a6-form-intro">Informe somente dados destinados à divulgação pública.</p>
  {initial&&!initial.active&&<p className="a6-muted">Artesã desativada. A edição mantém essa situação.</p>}
  <div className="d5-grid a6-form-grid"><section className="d5-card a6-basic-card"><h2>Informações básicas</h2>
  <div className="a6-field"><label htmlFor="artisan-name">Nome da artesã <span aria-hidden="true">*</span></label><input id="artisan-name" className="brand-input" autoComplete="name" required maxLength={120} value={name} disabled={busy} onChange={event=>setName(event.target.value)} aria-invalid={Boolean(nameError)} aria-describedby={nameError?'artisan-name-error':undefined} placeholder="Nome da artesã"/>{nameError&&<p id="artisan-name-error" role="alert" className="a6-field-error">{nameError}</p>}</div>
  <div className="a6-field"><label htmlFor="artisan-presentation">Breve apresentação <span>(opcional)</span></label><textarea id="artisan-presentation" className="brand-input" rows={4} maxLength={1000} value={presentation} disabled={busy} onChange={event=>setPresentation(event.target.value)} aria-describedby="artisan-presentation-help" placeholder="Conte um pouco sobre a artesã e seu trabalho."/><p id="artisan-presentation-help" className="a6-counter">{presentation.length}/1.000 caracteres</p></div>
  <p className="a6-required">* Campo obrigatório</p></section>
  <section className="d5-card a6-photo-card admin-photo-card"><h2>Fotografia <span className="a6-muted">(opcional)</span></h2><div className="a6-photo-field"><PhotoCapture guidance="Escolha uma foto da galeria ou tire uma pelo celular." photoAlt="Fotografia da artesã" photoData={photoData||null} onPhotoSelected={setPhotoData} onResetPhoto={()=>setPhotoData('')} disabled={busy} onProcessingChange={setProcessing}/>{photoData&&<button type="button" disabled={busy||processing} className="a6-text-button" onClick={()=>setPhotoData('')}>Remover fotografia</button>}</div></section></div>
  {writesDisabled&&<p role="status" className="a3-message">Demonstração local: o salvamento está desabilitado.</p>}{error&&<p role="alert" className="a3-message a3-error">{error}</p>}
  <div className="d5-actions a6-form-actions"><button type="button" disabled={busy||processing} className="a3-button" onClick={cancel}>Cancelar</button><button type="submit" disabled={busy||processing||writesDisabled} className="a3-button a3-primary">{busy?'Salvando…':initial?'Salvar alterações':'Cadastrar artesã'}</button></div>
 </form><dialog ref={discard} className="a3-confirmation a6-discard" aria-labelledby="artisan-discard-title" onClose={()=>lastFocus.current?.focus()}><h2 id="artisan-discard-title">Descartar alterações?</h2><p>As informações que você alterou ainda não foram salvas.</p><div><button type="button" autoFocus className="a3-button" onClick={()=>{discard.current?.close();pendingLeave.current=null;}}>Continuar editando</button><button type="button" className="a3-button a6-danger" onClick={()=>{discard.current?.close();saved.current=true;const go=pendingLeave.current;pendingLeave.current=null;go?.();}}>Descartar alterações</button></div></dialog></>;
}
interface Props{pieces?:Product[];countsReady?:boolean;demoArtisans?:Artisan[];demoState?:'loading'|'error';previewOnly?:boolean;formAction?:'create'|'edit';editingId?:string;onOpenForm?:(id?:string)=>void;onReturnToList?:()=>void}
export function ArtisansScreen({pieces=[],countsReady=false,demoArtisans,demoState,previewOnly=false,formAction,editingId,onOpenForm,onReturnToList}:Props={}){
 const demonstration=Boolean(import.meta.env.DEV&&demoArtisans!==undefined),writesDisabled=previewOnly||demonstration;
 const [artisans,setArtisans]=useState<Artisan[]>([]),[search,setSearch]=useState(''),[situation,setSituation]=useState('all');
 const [status,setStatus]=useState('Carregando artesãs…'),[ready,setReady]=useState(false),[retry,setRetry]=useState(0);
 const [editor,setEditor]=useState<{initial:Artisan|null}|null>(null),[confirmation,setConfirmation]=useState<{artisan:Artisan;mutationId:string}|null>(null);
 const [editorBusy,setEditorBusy]=useState(false);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const changing=useRef(false),confirmDialog=useRef<HTMLDialogElement>(null),lastFocus=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(demonstration){setArtisans(demoArtisans!);setReady(!demoState);setStatus(demoState==='error'?'Não foi possível carregar as artesãs. Tente novamente.':demoState==='loading'?'Carregando artesãs…':'');return;}
  let active=true;let timer:ReturnType<typeof setTimeout>;setArtisans([]);setReady(false);
  const fail=(failure:unknown)=>{if(!active)return;clearTimeout(timer);setArtisans([]);setReady(false);setStatus('Não foi possível carregar as artesãs. Tente novamente. '+artisanError(failure));};
  const waiting=()=>{if(!active)return;setArtisans([]);setReady(false);setStatus('Carregando artesãs…');clearTimeout(timer);timer=setTimeout(()=>fail({code:'unavailable'}),12000);};
  if(!isFirebaseConfigured()){setStatus('Não foi possível carregar as artesãs neste ambiente. Tente novamente.');return;}
  waiting();const stop=subscribeToArtisans(records=>{if(!active)return;clearTimeout(timer);setArtisans(records);setReady(true);setStatus('');},fail,waiting);
  return()=>{active=false;clearTimeout(timer);stop();};
 },[retry,demonstration,demoState]);
 const listScroll=useRef(0),previousForm=useRef(false);
 useEffect(()=>{
  if(!onOpenForm)return;
  if(!formAction){setEditor(null);return;}
  if(formAction==='create'){setEditor(current=>current&&!current.initial?current:{initial:null});return;}
  if(!ready)return;
  setEditor(current=>current?.initial?.id===editingId?current:(artisans.find(item=>item.id===editingId)?{initial:artisans.find(item=>item.id===editingId)!}:null));
 },[formAction,editingId,ready,artisans]);
 const formVisible=Boolean(editor||formAction);
 useEffect(()=>{if(formVisible&&!previousForm.current)window.requestAnimationFrame?.(()=>window.scrollTo(0,0));else if(!formVisible&&previousForm.current)window.requestAnimationFrame?.(()=>window.scrollTo(0,listScroll.current));previousForm.current=formVisible;},[formVisible]);
 useEffect(()=>{if(!confirmation)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';confirmDialog.current?.showModal();return()=>{confirmDialog.current?.close();document.body.style.overflow=previous;lastFocus.current?.focus();};},[Boolean(confirmation)]);
 const requestEditor=(initial:Artisan|null)=>{listScroll.current=window.scrollY||0;setEditorBusy(false);setEditor({initial});setConfirmation(null);setNotice('');setError('');onOpenForm?.(initial?.id);};
 const finishEditor=()=>{setEditor(null);setEditorBusy(false);onReturnToList?.();};
 const closeEditor=()=>{if(!window.fibrarteLeaveGuard?.(finishEditor))finishEditor();};
 const closeConfirmation=()=>{if(changing.current)return;setConfirmation(null);setError('');};
 const changeStatus=async()=>{
  if(!confirmation||changing.current||writesDisabled||!ready)return;changing.current=true;setBusy(true);setError('');setNotice('');
  try{const artisan=confirmation.artisan;await saveArtisanToCloud({...artisan,active:!artisan.active},{mode:'status',mutationId:confirmation.mutationId,expectedVersion:artisan.version});setConfirmation(null);setNotice(artisan.active?'Artesã desativada. As peças e a autoria foram preservadas.':'Artesã reativada com sucesso.');}
  catch(failure){setError(artisanError(failure));}finally{changing.current=false;setBusy(false);}
 };
 const visible=filterArtisans(artisans,search,situation),loading=!ready&&status==='Carregando artesãs…';
 const counts=new Map<string,number>();if(countsReady)for(const piece of pieces)if(piece.artisanId)counts.set(piece.artisanId,(counts.get(piece.artisanId)||0)+1);
 const clear=()=>{setSearch('');setSituation('all');};
 if(formVisible)return <section className="d5-page a6-form-page"><button type="button" className="d5-back" disabled={editorBusy} onClick={closeEditor}><ArrowLeft size={16} aria-hidden="true"/>Voltar</button><AdminPageHeader title={editor?.initial||formAction==='edit'?'Editar artesã':'Cadastrar artesã'} subtitle={editor?.initial||formAction==='edit'?'Altere as informações da artesã.':'Inclua uma nova artesã na Fibrarte.'}/>{editor?<ArtisanForm key={editor.initial?.id||'new'} initial={editor.initial} onBusyChange={setEditorBusy} writesDisabled={writesDisabled} onCancel={finishEditor} onSaved={()=>{setNotice(editor.initial?'Alterações salvas com sucesso.':'Artesã cadastrada com sucesso.');finishEditor();}}/>:<section className="a3-empty" role={ready?'status':'alert'}><h2>{ready?'Esta artesã não foi encontrada.':status}</h2>{!ready&&<button type="button" className="a3-button" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button>}</section>}</section>;
 return <section className="a6-page" aria-labelledby="artisans-title"><AdminPageHeader title="Artesãs" subtitle="Gerencie as artesãs que fazem parte da Fibrarte." id="artisans-title" meta={ready?<p className="a3-total">{artisans.length} {artisans.length===1?'artesã cadastrada':'artesãs cadastradas'}</p>:undefined}><button type="button" className="a3-button a3-primary" disabled={busy} onClick={()=>requestEditor(null)}><Plus size={18} aria-hidden="true"/>Cadastrar artesã</button></AdminPageHeader>
  {notice&&<p role="status" className="a3-message a3-success">{notice}</p>}
  <div className="a6-toolbar"><label className="a3-search" htmlFor="artisan-search"><Search size={18} aria-hidden="true"/><span className="a3-sr-only">Buscar artesã pelo nome</span><input id="artisan-search" type="search" placeholder="Buscar artesã pelo nome" value={search} onChange={event=>setSearch(event.target.value)}/></label><label className="a6-filter" htmlFor="artisan-status"><span className="a3-sr-only">Filtrar por situação</span><select id="artisan-status" value={situation} onChange={event=>setSituation(event.target.value)}><option value="all">Todas</option><option value="active">Ativas</option><option value="inactive">Desativadas</option></select></label>{(search||situation!=='all')&&<button type="button" className="a6-text-button" onClick={clear}>Limpar filtros</button>}</div>
  {loading?<div className="a6-loading" role="status" aria-busy="true">Carregando artesãs…<div aria-hidden="true"/><div aria-hidden="true"/><div aria-hidden="true"/></div>:!ready?<div role="alert" className="a3-empty"><h2>Não foi possível carregar as artesãs. Tente novamente.</h2><p>{status}</p><button type="button" className="a3-button" onClick={()=>setRetry(value=>value+1)}>Tentar novamente</button></div>:!visible.length?<div className="a3-empty" role="status"><h2>{artisans.length?'Nenhuma artesã encontrada.':'Nenhuma artesã cadastrada ainda.'}</h2><p>{artisans.length?'Tente buscar por outro nome ou alterar os filtros.':'Cadastre uma artesã para começar a organizar as peças por autoria.'}</p><button type="button" className="a3-button a3-primary" onClick={artisans.length?clear:()=>requestEditor(null)}>{artisans.length?'Limpar filtros':'Cadastrar artesã'}</button></div>:<ul className="a6-list">{visible.map(artisan=><li key={artisan.id} className="a6-card"><div className="a6-card-heading"><ArtisanAvatar name={artisan.name} photoData={artisan.photoData}/><div><h2>{artisan.name}</h2><span className={`a6-badge${artisan.active?'':' a6-inactive'}`}>{artisan.active?'Ativa':'Desativada'}</span></div></div>{artisan.presentation?.trim()&&<p className="a6-presentation">{artisan.presentation}</p>}{countsReady&&<p className="a6-count">{(counts.get(artisan.id)||0)===0?'Nenhuma peça cadastrada':`${counts.get(artisan.id)} ${counts.get(artisan.id)===1?'peça cadastrada':'peças cadastradas'}`}</p>}<div className="a6-card-actions"><button type="button" className="a3-button" disabled={busy} aria-label={`Editar ${artisan.name}`} onClick={()=>requestEditor(artisan)}><Pencil size={15} aria-hidden="true"/>Editar</button><button type="button" className={`a6-status-action${artisan.active?'':' a6-reactivate'}`} disabled={busy||!ready} aria-label={`${artisan.active?'Desativar':'Reativar'} ${artisan.name}`} onClick={()=>{lastFocus.current=document.activeElement as HTMLElement;setConfirmation({artisan,mutationId:createArtisanId()});setError('');setNotice('');}}>{artisan.active?<UserMinus size={16} aria-hidden="true"/>:<UserCheck size={16} aria-hidden="true"/>}{artisan.active?'Desativar':'Reativar'}</button></div></li>)}</ul>}

  {confirmation&&<dialog ref={confirmDialog} className="a3-confirmation a6-confirmation" aria-labelledby="artisan-confirm-title" onCancel={event=>{event.preventDefault();closeConfirmation();}}><h2 id="artisan-confirm-title">{confirmation.artisan.active?'Desativar esta artesã?':'Reativar esta artesã?'}</h2><p className="a6-confirm-name">{confirmation.artisan.name}</p><p>{confirmation.artisan.active?'A artesã deixará de aparecer na lista pública de artesãs. As peças cadastradas em seu nome continuarão no catálogo e sua autoria será preservada.':'A artesã voltará a aparecer na lista pública. Seus dados, peças e links serão preservados.'}</p>{writesDisabled&&<p>Demonstração local: nenhuma situação será alterada.</p>}{!ready&&<p role="alert">Confira a conexão e atualize a lista antes de alterar a situação.</p>}{error&&<p role="alert" className="a3-message a3-error">{error}</p>}<div><button type="button" autoFocus className="a3-button" disabled={busy} onClick={closeConfirmation}>Cancelar</button><button type="button" className="a3-button a3-primary" disabled={busy||!ready||writesDisabled} onClick={changeStatus}>{busy?'Confirmando…':confirmation.artisan.active?'Desativar artesã':'Reativar artesã'}</button></div></dialog>}
 </section>;
}
