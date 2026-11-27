import type {StoreSettings} from '../types';
import {normalizeBrazilPhone,phoneInput,whatsappContact} from './institutionalPhone';
export const INSTITUTION_FIELDS=['storeName','contactPhone','instagram','email','address'] as const;
export type InstitutionField=typeof INSTITUTION_FIELDS[number];
export function normalizeInstitutionField(key:InstitutionField,value:string):string {
 const input=value.trim();
 if(key==='storeName'){const name=input.replace(/\s+/g,' ');if(!name||name.length>100||/[\x00-\x1F\x7F]/.test(name))throw Error('Informe o nome institucional, com até 100 caracteres.');return name;}
 if(key==='contactPhone')return normalizeBrazilPhone(input);
 if(!input)return '';
 if(key==='instagram'){
  let username=input.replace(/^@/,'');
  if(/^https:\/\/(www\.)?instagram\.com\//i.test(input)){const url=new URL(input);if(url.search||url.hash||url.username||url.password)throw Error('Informe somente o nome de usuário do Instagram.');username=url.pathname.replace(/^\/|\/$/g,'');}
  if(!/^[A-Za-z0-9_][A-Za-z0-9_.]{0,29}$/.test(username)||username.endsWith('.')||username.includes('..'))throw Error('Confira o usuário do Instagram. Use até 30 letras, números, pontos ou sublinhados.');
  return username.toLowerCase();
 }
 if(key==='email'){if(input.length>254||input.split('@')[0].length>64||input.split('@').slice(1).join('@').split('.').some(label=>label.length>63)||! /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(input)||input.split('@')[0].startsWith('.')||input.split('@')[0].endsWith('.')||input.split('@')[0].includes('..'))throw Error('Informe um e-mail válido.');const at=input.lastIndexOf('@');return input.slice(0,at)+'@'+input.slice(at+1).toLowerCase();}
 if(input.length>500||/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(input))throw Error('Informe o endereço com até 500 caracteres.');
 return input;
}
export function settingsValues(settings:Partial<StoreSettings>):StoreSettings{
 return{storeName:settings.storeName||'Fibrarte',contactPhone:settings.contactPhone||'',instagram:settings.instagram||'',email:settings.email||'',address:settings.address||''};
}
export function publicInstitution(settings:Partial<StoreSettings>={}){
 const safe=(key:InstitutionField)=>{try{return normalizeInstitutionField(key,settings[key]||'');}catch{return '';}};
 const number=safe('contactPhone'),instagram=safe('instagram'),email=safe('email'),address=safe('address');
 return{name:safe('storeName')||'Fibrarte',whatsapp:number?{text:'+55 '+phoneInput(number),href:whatsappContact(number)!}:undefined,
 instagram:instagram?{text:'@'+instagram,href:'https://www.instagram.com/'+instagram+'/'}:undefined,
 email:email?{text:email,href:'mailto:'+encodeURIComponent(email)}:undefined,address};
}
