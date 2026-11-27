/** Download local compartilhado pelas exportações técnicas; não consulta ou grava dados remotos. */
export function downloadCatalogFile(bytes:Uint8Array,type:string,name:string){
 const url=URL.createObjectURL(new Blob([bytes.slice().buffer],{type})),link=document.createElement('a');
 link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
