import {useState} from 'react';
export function artisanInitials(name:string):string{
 const parts=name.trim().split(/\s+/).filter(Boolean);
 return parts.length?[Array.from(parts[0])[0],...(parts.length>1?[Array.from(parts[parts.length-1])[0]]:[])].join('').toLocaleUpperCase('pt-BR'):'?';
}
export function ArtisanAvatar({name,photoData,className="a6-avatar",initialsClassName="a6-initials"}:{name:string;photoData:string;className?:string;initialsClassName?:string}){
 const [failed,setFailed]=useState('');
 return photoData&&failed!==photoData?<img className={className} src={photoData} alt="" width="60" height="60" loading="lazy" onError={()=>setFailed(photoData)}/>:<span className={className+' '+initialsClassName} aria-hidden="true">{artisanInitials(name)}</span>;
}
