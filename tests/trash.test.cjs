const test=require('node:test');const assert=require('node:assert/strict');const {load,hooks,jsx,nodes,text,fakeBrowser}=require('./helpers.cjs');
const validation=load('src/services/productValidation.ts',{});
const NOW=1800000000000;const stamp=ms=>({seconds:Math.floor(ms/1000),nanoseconds:ms%1000*1e6,toMillis:()=>ms});
const original={name:'Peça arquivada',description:'Legada',price:'R$ 45,90',photoData:'data:foto-legada',createdAt:7,artisanId:'desativada',artisanName:'Autora',future:{keep:true}};
const archive=()=>({product:original,deletedAt:stamp(NOW-1000),deletedBy:'admin'});
function storage(initial={'deletedProducts/piece':archive()}){
 const records=new Map(Object.entries(initial));let fail,denied,lost=false,delay,listener,stopped=false,writes=0,now=NOW;
 const sdk={doc:(_db,...parts)=>parts.join('/'),collection:(_db,name)=>name,serverTimestamp:()=>stamp(now),onSnapshot:(ref,options,next,error)=>{assert.equal(ref,'deletedProducts');listener={next,error};return()=>stopped=true},
 runTransaction:async(_db,callback,options)=>{assert.equal(options.maxAttempts,1);if(fail)throw fail;const changes=[];const value=await callback({get:async ref=>({exists:()=>records.has(ref),data:()=>records.get(ref)}),set:(ref,value)=>changes.push(()=>records.set(ref,value)),delete:ref=>changes.push(()=>records.delete(ref))});if(delay)await delay;if(fail)throw fail;for(const change of changes){change();writes++}if(lost){lost=false;throw{code:'unavailable'}}return value;}};
 const service=load('src/services/trash.ts',{'firebase/firestore':sdk,'./firebase':{requireDatabase:()=>({})},'./adminAuth':{requireAdministrator:async()=>{if(denied)throw denied;return{uid:'admin'}}},'./productValidation':validation,'./trashClock':{readTrashClock:async()=>({serverMillis:now,monotonicMillis:0}),advanceServerClock:clock=>clock.serverMillis}});
 return{service,records,get writes(){return writes},fail:value=>fail=value,deny:value=>denied=value,lose:()=>lost=true,delay:value=>delay=value,now:value=>now=value,
 emit:(values,cache=false,pending=false)=>listener.next({metadata:{fromCache:cache,hasPendingWrites:pending},docs:values.map(([id,data])=>({id,data:()=>data}))}),error:error=>listener.error(error),get stopped(){return stopped}};
}
const options={mutationId:'restore-attempt',deletedVersion:`${Math.floor((NOW-1000)/1000)}:0`};
test('Lixeira: lista remota inclui foto, preço legado, data e versão, sem aceitar cache',()=>{
 const s=storage();let items,caches=0;const stop=s.service.subscribeToTrash(x=>items=x,()=>{},()=>caches++);s.emit([['piece',archive()]],true);assert.equal(items,undefined);s.emit([['piece',archive()]],false,true);assert.equal(caches,2);s.emit([['piece',archive()]]);assert.equal(items[0].price,'R$ 45,90');assert.equal(items[0].photoData,original.photoData);assert.equal(items[0].deletedVersion,options.deletedVersion);assert.equal(s.writes,0);stop();assert.equal(s.stopped,true);
});
test('Prazo: antes, no instante exato e depois de 30 dias; data desconhecida não autoriza',()=>{
 const s=storage().service;const item={id:'piece',deletedAt:NOW,deletedVersion:'valid'};const deadline=NOW+s.RETENTION_MILLIS;
 assert.equal(s.recoveryState(item,deadline-1).kind,'available');assert.equal(s.recoveryState(item,deadline).kind,'expired');assert.equal(s.recoveryState(item,deadline+1).kind,'expired');assert.equal(s.recoveryState(item,null).kind,'unknown');assert.equal(s.recoveryState({...item,deletedVersion:''},NOW).kind,'unknown');assert.equal(s.recoveryState(item,NOW-1).kind,'unknown');
});
test('Restaurar: mesmo ID, foto, autoria desativada, criação e campos futuros; remove somente arquivo',async()=>{
 const s=storage();s.records.set('products/other',{name:'Outro'});await s.service.restoreProductFromTrash('piece',options);const result=s.records.get('products/piece');assert.equal(result.name,original.name);assert.equal(result.photoData,original.photoData);assert.equal(result.artisanId,original.artisanId);assert.equal(result.createdAt,7);assert.equal(result.future.keep,true);assert.equal(result.restoredBy,'admin');assert.equal(result.updatedAt.toMillis(),NOW);assert.equal(s.records.has('deletedProducts/piece'),false);assert.equal(s.records.get('products/other').name,'Outro');
});
test('Restaurar: confirmação só depois do commit e repetição após resposta perdida não duplica',async()=>{
 const s=storage();let resolve;s.delay(new Promise(done=>resolve=done));let completed=false;const pending=s.service.restoreProductFromTrash('piece',options).then(()=>completed=true);await new Promise(done=>setImmediate(done));assert.equal(completed,false);assert.equal(s.records.has('products/piece'),false);resolve();await pending;await s.service.restoreProductFromTrash('piece',options);assert.equal(s.writes,2);
 const lost=storage();lost.lose();await assert.rejects(lost.service.restoreProductFromTrash('piece',options),/confirmar/);await lost.service.restoreProductFromTrash('piece',options);assert.equal(lost.writes,2);
});
for(const code of ['unavailable','permission-denied','admin/not-authorized'])test('Restaurar: falha segura e possibilidade de retry '+code,async()=>{
 const s=storage();if(code==='admin/not-authorized')s.deny({code});else s.fail({code});await assert.rejects(s.service.restoreProductFromTrash('piece',options));assert.equal(s.records.has('deletedProducts/piece'),true);assert.equal(s.records.has('products/piece'),false);s.deny(null);s.fail(null);await s.service.restoreProductFromTrash('piece',options);assert.equal(s.records.has('products/piece'),true);
});
test('Restaurar: vencido, data futura, versão divergente ou produto existente não são sobrescritos',async()=>{
 const expired=storage({'deletedProducts/piece':{...archive(),deletedAt:stamp(NOW-30*86400000)}});await assert.rejects(expired.service.restoreProductFromTrash('piece',{...options,deletedVersion:`${Math.floor((NOW-30*86400000)/1000)}:0`}),/prazo de recuperação/);
 const future=storage({'deletedProducts/piece':{...archive(),deletedAt:stamp(NOW+1000)}});await assert.rejects(future.service.restoreProductFromTrash('piece',{...options,deletedVersion:`${Math.floor((NOW+1000)/1000)}:0`}),/revisada/);
 const changed=storage();await assert.rejects(changed.service.restoreProductFromTrash('piece',{...options,deletedVersion:'1:0'}),/mudou/);
 const conflict=storage();conflict.records.set('products/piece',{name:'Preservar'});await assert.rejects(conflict.service.restoreProductFromTrash('piece',options),/sobrescrito/);assert.equal(conflict.records.get('products/piece').name,'Preservar');
});
test('Restaurar: tentativa antiga não restaura uma segunda exclusão; arquivo grande não é truncado',async()=>{
 const s=storage();await s.service.restoreProductFromTrash('piece',options);s.records.delete('products/piece');s.records.set('deletedProducts/piece',{...archive(),deletedAt:stamp(NOW)});await assert.rejects(s.service.restoreProductFromTrash('piece',options),/mudou/);
 const large=storage({'deletedProducts/piece':{...archive(),product:{...original,future:'á'.repeat(460000)}}});await assert.rejects(large.service.restoreProductFromTrash('piece',options),/limite seguro/);assert.equal(large.records.has('deletedProducts/piece'),true);
});
function clockService(fetch,project='fibrarte-desenvolvimento'){
 return load('src/services/trashClock.ts',{'./firebase':{getDevelopmentApp:()=>({options:{projectId:project}})},'./adminAuth':{administratorReadCredentials:async()=>({uid:'admin',token:'synthetic-test-token'})}},{fetch,AbortController,performance:{now:()=>500},setTimeout:()=>1,clearTimeout(){}});
}
test('Relógio: readTime oficial via leitura privada e token restrito ao endpoint de desenvolvimento',async()=>{
 let requested;const date='2026-11-21T12:00:00.123456789Z';const service=clockService(async(url,request)=>{requested={url,request};return{ok:true,json:async()=>[{readTime:date,found:{name:'projects/fibrarte-desenvolvimento/databases/(default)/documents/administrators/admin',fields:{active:{booleanValue:true}}}}]}});
 const clock=await service.readTrashClock();assert.equal(clock.serverMillis,Date.parse(date));assert.equal(service.advanceServerClock(clock),Date.parse(date));assert.match(requested.url,/projects\/fibrarte-desenvolvimento\//);assert.equal(requested.request.method,'POST');assert.equal(JSON.parse(requested.request.body).readTime,undefined);assert.equal(requested.request.headers.Authorization,'Bearer synthetic-test-token');
});
test('Relógio: projeto incorreto, leitura sem permissão e resposta sem readTime bloqueiam restauração',async()=>{
 let calls=0;const wrong=clockService(async()=>{calls++},'other-project');await assert.rejects(wrong.readTrashClock(),/não autorizado/);assert.equal(calls,0);
 await assert.rejects(clockService(async()=>({ok:false,status:403})).readTrashClock(),error=>error.code==='permission-denied');
 await assert.rejects(clockService(async()=>({ok:true,json:async()=>[]})).readTrashClock(),/horário confiável/);
});
test('Exclusão definitiva: remove só o arquivo selecionado antes ou depois dos 30 dias',async()=>{
 for(const age of [1000,31*86400000]){const s=storage({'deletedProducts/piece':{...archive(),deletedAt:stamp(NOW-age)}});s.records.set('products/other',{name:'Preservar'});const version=`${Math.floor((NOW-age)/1000)}:0`;assert.equal(await s.service.permanentlyDeleteTrashedProduct('piece',version),'deleted');assert.equal(s.records.has('deletedProducts/piece'),false);assert.equal(s.records.has('products/piece'),false);assert.equal(s.records.get('products/other').name,'Preservar');assert.equal(s.writes,1);}
});
test('Exclusão definitiva: conflito ativo e exclusão mais recente não apagam dados',async()=>{
 const conflict=storage();conflict.records.set('products/piece',{name:'Ativa'});assert.equal(await conflict.service.permanentlyDeleteTrashedProduct('piece',options.deletedVersion),'conflict');assert.equal(conflict.records.has('deletedProducts/piece'),true);assert.equal(conflict.records.get('products/piece').name,'Ativa');assert.equal(conflict.writes,0);
 const changed=storage();assert.equal(await changed.service.permanentlyDeleteTrashedProduct('piece','1:0'),'remaining');assert.equal(changed.writes,0);
});
test('Exclusão definitiva: resposta perdida é conferida sem repetir a escrita e rede ausente não simula sucesso',async()=>{
 const lost=storage();lost.lose();assert.equal(await lost.service.permanentlyDeleteTrashedProduct('piece',options.deletedVersion),'deleted');assert.equal(lost.writes,1);
 const offline=storage();offline.fail({code:'unavailable'});assert.equal(await offline.service.permanentlyDeleteTrashedProduct('piece',options.deletedVersion),'unknown');assert.equal(offline.records.has('deletedProducts/piece'),true);assert.equal(offline.writes,0);
});
test('Exclusão definitiva: exige administradora, rejeita ID inválido e protege operação simultânea',async()=>{
 const denied=storage();denied.deny({code:'admin/not-authorized'});await assert.rejects(denied.service.permanentlyDeleteTrashedProduct('piece',options.deletedVersion),/sessão/);assert.equal(denied.writes,0);await assert.rejects(denied.service.permanentlyDeleteTrashedProduct('../piece',options.deletedVersion),/Atualize/);
 const slow=storage();let release;slow.delay(new Promise(done=>release=done));const request=slow.service.permanentlyDeleteTrashedProduct('piece',options.deletedVersion);await new Promise(done=>setImmediate(done));await assert.rejects(slow.service.restoreProductFromTrash('piece',options),/andamento/);assert.equal(slow.writes,0);release();await request;assert.equal(slow.writes,1);
});
test('Lixeira: detalhes projetam descrição, categoria, material e medidas do arquivo, sem campos privados',()=>{
 const s=storage();let items;s.service.subscribeToTrash(value=>items=value,()=>{},()=>{});s.emit([['piece',{...archive(),product:{...original,categoryName:'Cestaria',categoryId:'cestaria',material:'Fibra',measurements:'30 cm',updatedBy:'private'}}]]);assert.equal(items[0].description,'Legada');assert.equal(items[0].categoryName,'Cestaria');assert.equal(items[0].material,'Fibra');assert.equal(items[0].measurements,'30 cm');assert.equal(items[0].updatedBy,undefined);
});
