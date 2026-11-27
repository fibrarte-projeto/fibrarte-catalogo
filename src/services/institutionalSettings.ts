import {doc,runTransaction} from 'firebase/firestore';
import {requireDatabase} from './firebase';
import {requireAdministrator} from './adminAuth';
import {INSTITUTION_FIELDS,normalizeInstitutionField} from './institutionalInfo';
import type {InstitutionField} from './institutionalInfo';
import type {StoreSettings} from '../types';
let saving=false;
const comparable=(key:InstitutionField,value:unknown)=>{const text=typeof value==='string'?value:key==='storeName'?'Fibrarte':'';try{return normalizeInstitutionField(key,text);}catch{return text;}};
/** Altera somente os campos enviados e preserva campos legados/desconhecidos. */
export async function saveInstitutionalSettings(settings:Partial<StoreSettings>,expected?:string|StoreSettings):Promise<void>{
 const patch:Partial<Record<InstitutionField,string>>={};
 for(const key of INSTITUTION_FIELDS)if(Object.prototype.hasOwnProperty.call(settings,key))patch[key]=normalizeInstitutionField(key,settings[key]||'');
 if(saving)throw Error('As informações estão sendo salvas. Aguarde.');
 saving=true;
 try {
  await requireAdministrator();
  const db=requireDatabase(),ref=doc(db,'settings','store');
  await runTransaction(db,async transaction=>{
   const current=await transaction.get(ref),data=current.exists()?current.data():{};
   if(!current.exists()&&Object.entries(patch).every(([key,value])=>!value||key==='storeName'&&value==='Fibrarte'))return;
   const changes:Record<string,string>={};
   for(const key of INSTITUTION_FIELDS){
    if(patch[key]===undefined||data[key]===patch[key])continue;
    const hasExpected=typeof expected==='string'?key==='contactPhone':expected!==undefined;
    const baseline=typeof expected==='string'?expected:expected?.[key];
    if(hasExpected&&comparable(key,data[key])!==comparable(key,baseline))throw Error('As informações foram alteradas em outro acesso. Atualize as configurações antes de salvar.');
    changes[key]=patch[key]!;
   }
   if(!current.exists()&&Object.keys(changes).length){if(changes.storeName===undefined)changes.storeName='Fibrarte';if(changes.contactPhone===undefined)changes.contactPhone='';}
   if(Object.keys(changes).length)transaction.set(ref,changes,{merge:true});
  },{maxAttempts:1});
 } catch(error){
  const code=(error as {code?:string})?.code;
  if(['permission-denied','unauthenticated','admin/not-authorized'].includes(code||''))throw Error('Não foi possível salvar as informações. A gravação não está autorizada neste ambiente.');
  if(error instanceof Error&&/outro acesso/.test(error.message))throw error;
  throw Error('Não foi possível salvar as informações. Tente novamente. Se os dados já tiverem sido atualizados, a próxima tentativa verificará a alteração.');
 } finally {saving=false;}
}
