const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./helpers.cjs');
const validation=load('src/services/productValidation.ts',{});
const NOW=1800000000000,DAY=86400000;
const stamp=ms=>({seconds:Math.floor(ms/1000),nanoseconds:ms%1000*1e6,toMillis:()=>ms});
function storage(){
 const records=new Map();let commits=0,writes=0,failAt=0,lostAt=0,offline=false,delay,denied=false,disconnect=false;
 const originals=Array.from({length:7},(_,i)=>({name:'Peça '+i,description:'Descrição',priceCents:4590,photoData:'data:foto-'+i,createdAt:7,artisanId:'inactive',artisanName:'Autora',categoryId:'cestaria',categoryName:'Cestaria',material:'Fibra',measurements:'30 cm',future:{keep:true}}));
 originals.forEach((product,i)=>records.set('deletedProducts/p'+i,{product,deletedAt:stamp(NOW-DAY),deletedBy:'admin'}));
 const sdk={doc:(_db,...parts)=>parts.join('/'),serverTimestamp:()=>stamp(NOW),runTransaction:async(_db,callback,options)=>{
  assert.equal(options.maxAttempts,1);if(offline)throw{code:'unavailable'};
  let writing=false;const changes=[];
  const value=await callback({get:async ref=>{assert.equal(writing,false,'reads before writes');return{exists:()=>records.has(ref),data:()=>records.get(ref)}},set:(ref,value)=>{writing=true;changes.push(()=>records.set(ref,value));},delete:ref=>{writing=true;changes.push(()=>records.delete(ref));}});
  if(changes.length){commits++;if(delay)await delay;if(commits===failAt){if(disconnect)offline=true;throw{code:'unavailable'}}changes.forEach(fn=>fn());writes+=changes.length;if(commits===lostAt)throw{code:'unavailable'}}return value;
 }};
 const service=load('src/services/trash.ts',{'firebase/firestore':sdk,'./firebase':{requireDatabase:()=>({})},'./adminAuth':{requireAdministrator:async()=>{if(denied)throw{code:'admin/not-authorized'};return{uid:'admin'}}},'./productValidation':validation,'./trashClock':{readTrashClock:async()=>({serverMillis:NOW}),advanceServerClock:clock=>clock.serverMillis}});
 const targets=originals.map((_,i)=>({id:'p'+i,mutationId:'restore-p'+i,deletedVersion:`${(NOW-DAY)/1000}:0`}));
 return{service,records,originals,targets,fail:(at,network=false)=>{failAt=at;disconnect=network},lose:at=>lostAt=at,deny:()=>denied=true,delay:promise=>delay=promise,get writes(){return writes},get commits(){return commits}};
}
test('Restauração em lote: grupos atômicos preservam todos os campos D5, autoria, IDs e URLs sem duplicar',async()=>{
 const s=storage(),progress=[];const result=await s.service.restoreProductsInGroups(s.targets,(count,total)=>progress.push([count,total]));
 assert.equal(result.restored.length,7);assert.equal(s.commits,3);assert.equal(s.writes,14);assert.deepEqual(progress,[[3,7],[6,7],[7,7]]);
 for(let i=0;i<7;i++){const saved=s.records.get('products/p'+i);for(const key of Object.keys(s.originals[i]))assert.deepEqual(saved[key],s.originals[i][key]);assert.equal(saved.lastMutationId,s.targets[i].mutationId);assert.equal(saved.restoredBy,'admin');assert.equal(s.records.has('deletedProducts/p'+i),false);}
 const again=await s.service.restoreProductsInGroups(s.targets);assert.equal(again.restored.length,7);assert.equal(s.writes,14);
});
test('Restauração em lote: falha parcial distingue restauradas e mantidas, interrompendo escritas',async()=>{
 const s=storage();s.fail(2);const result=await s.service.restoreProductsInGroups(s.targets);assert.equal(result.restored.join(','),'p0,p1,p2');assert.equal(result.remaining.join(','),'p3,p4,p5,p6');assert.equal(result.unknown.length,0);assert.equal(s.writes,6);
});
test('Restauração em lote: queda de conexão não assume que todas permaneceram ou foram restauradas',async()=>{
 const s=storage();s.fail(2,true);const result=await s.service.restoreProductsInGroups(s.targets);assert.equal(result.restored.length,3);assert.equal(result.remaining.length,0);assert.equal(result.unknown.join(','),'p3,p4,p5,p6');
});
test('Restauração em lote: resposta perdida é reconciliada no servidor sem nova escrita',async()=>{
 const s=storage();s.lose(1);const result=await s.service.restoreProductsInGroups(s.targets);assert.equal(result.restored.join(','),'p0,p1,p2');assert.equal(result.remaining.length,4);assert.equal(s.writes,6);
});
for(const reason of ['conflict','expired','unknown','version','budget'])test('Restauração em lote: grupo inteiro protegido em '+reason,async()=>{
 const s=storage(),archive=s.records.get('deletedProducts/p1');
 if(reason==='conflict')s.records.set('products/p1',{name:'Não sobrescrever'});
 if(reason==='expired') {archive.deletedAt=stamp(NOW-30*DAY);s.targets[1].deletedVersion=`${(NOW-30*DAY)/1000}:0`;}
 if(reason==='unknown')archive.deletedAt=stamp(NOW+DAY);
 if(reason==='version')s.targets[1].deletedVersion='1:0';
 if(reason==='budget')archive.product.future='á'.repeat(460000);
 const result=await s.service.restoreProductsInGroups(s.targets.slice(0,3));assert.equal(result.restored.length,0);assert.equal(result.remaining.length,3);assert.equal(s.writes,0);assert.equal(s.records.has('deletedProducts/p0'),true);if(reason==='conflict')assert.equal(s.records.get('products/p1').name,'Não sobrescrever');
});
test('Restauração em lote: seleção inválida e falta de autorização não escrevem',async()=>{
 const s=storage();await assert.rejects(s.service.restoreProductsInGroups([s.targets[0],s.targets[0]]),/seleção/);await assert.rejects(s.service.restoreProductsInGroups([{...s.targets[0],id:'../x'}]),/seleção/);s.deny();await assert.rejects(s.service.restoreProductsInGroups(s.targets),/autorizou/);assert.equal(s.writes,0);
});
test('Restauração em lote: trava compartilhada com operação individual e aguarda commit',async()=>{
 const s=storage();let release;s.delay(new Promise(done=>release=done));const pending=s.service.restoreProductsInGroups(s.targets.slice(0,3));await new Promise(done=>setImmediate(done));assert.equal(s.writes,0);await assert.rejects(s.service.restoreProductsInGroups(s.targets),/andamento/);await assert.rejects(s.service.restoreProductFromTrash('p4',s.targets[4]),/andamento/);release();await pending;assert.equal(s.writes,6);
});
test('Restauração em lote: outra restauração não é atribuída à tentativa atual e observador não repete commits',async()=>{
 const s=storage();s.records.set('products/p0',{lastMutationId:'another',restoredBy:'admin'});s.records.delete('deletedProducts/p0');const result=await s.service.restoreProductsInGroups(s.targets.slice(0,3));assert.equal(result.unknown.join(','),'p0');assert.equal(s.writes,0);
 const clean=storage();const complete=await clean.service.restoreProductsInGroups(clean.targets,()=>{throw Error('UI')});assert.equal(complete.restored.length,7);assert.equal(clean.writes,14);
});
test('Restauração em lote: cinquenta peças usam dezessete grupos sem leituras de coleções ou duplicidade',async()=>{
 const s=storage(),targets=[];for(let i=0;i<50;i++){const id='many-'+i;s.records.set('deletedProducts/'+id,{product:{...s.originals[i%7]},deletedAt:stamp(NOW-DAY),deletedBy:'admin'});targets.push({id,mutationId:'attempt-'+i,deletedVersion:`${(NOW-DAY)/1000}:0`});}
 const result=await s.service.restoreProductsInGroups(targets);assert.equal(result.restored.length,50);assert.equal(s.commits,17);assert.equal(s.writes,100);assert.equal(result.remaining.length,0);assert.equal(result.unknown.length,0);
});
