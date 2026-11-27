import {collection, doc, onSnapshot, runTransaction, serverTimestamp} from 'firebase/firestore';
import {requireDatabase} from './firebase';
import {requireAdministrator} from './adminAuth';
export interface Category {id:string; name:string}
export function categoryKey(value:string):string {
  const name=value.trim().replace(/\s+/g,' ');
  if(!name || name.length>60) throw Error('Informe uma categoria com até 60 caracteres.');
  const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if(!key || key.length>80) throw Error('Use letras e números no nome da categoria.');
  return key;
}
export function subscribeCategories(next:(items:Category[])=>void, fail:(error:unknown)=>void, waiting:()=>void):()=>void {
  try {return onSnapshot(collection(requireDatabase(),'categories'),{includeMetadataChanges:true},snapshot=>{
    if(snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites){waiting();return;}
    next(snapshot.docs.map(item=>({id:item.id,name:item.data().name})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')));
  },fail);}catch(error){fail(error);return()=>{};}
}
export async function createCategory(input:string):Promise<Category>{
  const id=categoryKey(input), name=input.trim().replace(/\s+/g,' ');
  const {uid}=await requireAdministrator(), db=requireDatabase();
  return runTransaction(db,async tx=>{
    const ref=doc(db,'categories',id), current=await tx.get(ref);
    if(current.exists()) return {id,name:current.data().name};
    tx.set(ref,{name,key:id,createdAt:serverTimestamp(),createdBy:uid});
    return {id,name};
  });
}
