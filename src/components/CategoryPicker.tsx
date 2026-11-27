import {useEffect,useRef,useState} from 'react';
import {Category,categoryKey,createCategory,subscribeCategories} from '../services/categories';
export function CategoryPicker({value,onChange,disabled,onBusyChange,onDraftChange,demoItems}:{demoItems?:Category[];value:Category|null;onChange:(value:Category|null)=>void;disabled:boolean;onBusyChange?:(busy:boolean)=>void;onDraftChange?:(dirty:boolean)=>void}){
 const [items,setItems]=useState<Category[]>([]),[status,setStatus]=useState('Carregando categorias…'),[retry,setRetry]=useState(0);
 const [creating,setCreating]=useState(false),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=useRef(false);
 useEffect(()=>{onBusyChange?.(busy);},[busy]);
 useEffect(()=>{onDraftChange?.(creating && Boolean(name.trim()));},[creating,name]);
 useEffect(()=>{if(import.meta.env.DEV&&demoItems){setItems(demoItems);setStatus('');return;}let alive=true;let timer:ReturnType<typeof setTimeout>;
 const fail=()=>{if(alive){clearTimeout(timer);setStatus('Não foi possível carregar as categorias. Tente novamente.');}};
 const waiting=()=>{if(alive){setStatus('Carregando categorias…');clearTimeout(timer);timer=setTimeout(fail,12000);}};
 waiting();const stop=subscribeCategories(records=>{if(alive){clearTimeout(timer);setItems(records);setStatus('');}},fail,waiting);
 return()=>{alive=false;clearTimeout(timer);stop();};},[retry]);
 const create=async()=>{if(active.current||disabled)return;active.current=true;setBusy(true);setError('');try{const category=import.meta.env.DEV&&demoItems ? items.find(item=>item.id===categoryKey(name)) || {id:categoryKey(name),name:name.trim().replace(/\s+/g,' ')} : await createCategory(name);setItems(current=>[...current.filter(c=>c.id!==category.id),category]);onChange(category);setCreating(false);setName('');}catch{setError('Não foi possível criar a categoria. Confira o nome, sua conexão e seu acesso. Seus dados foram mantidos.');}finally{active.current=false;setBusy(false);}};
 return <div className="d5-field"><label htmlFor="piece-category">Categoria <span>(opcional)</span></label><select id="piece-category" className="brand-input" value={value?.id||''} disabled={disabled||busy||Boolean(status)} onChange={e=>onChange(items.find(c=>c.id===e.target.value)||null)}><option value="">Sem categoria</option>{value&&!items.some(c=>c.id===value.id)&&<option value={value.id}>{value.name}</option>}{items.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
 {status&&<p role="status">{status} <button type="button" disabled={disabled||busy} className="d5-text-button" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></p>}
 <button type="button" className="d5-text-button" disabled={disabled||busy} onClick={()=>setCreating(!creating)}>+ Criar nova categoria</button>
 {creating&&<div className="d5-category-create"><label htmlFor="new-category">Nome da categoria</label><input id="new-category" maxLength={60} className="brand-input" value={name} disabled={busy||disabled} onChange={e=>setName(e.target.value)}/><div><button type="button" className="a3-button" disabled={busy||disabled} onClick={()=>setCreating(false)}>Cancelar</button><button type="button" className="a3-button a3-primary" disabled={!name.trim()||busy||disabled} onClick={create}>{busy?'Criando…':'Criar categoria'}</button></div>{error&&<p role="alert">{error}</p>}</div>}</div>;
}
