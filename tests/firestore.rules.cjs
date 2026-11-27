const {test,before,after,beforeEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const runtime=createRequire(path.resolve('.tools/test-runtime/package.json'));
const {initializeTestEnvironment,assertFails,assertSucceeds}=runtime('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocFromServer,getDocs,collection,updateDoc,deleteDoc,runTransaction,serverTimestamp,disableNetwork,setLogLevel}=runtime('firebase/firestore');
setLogLevel('silent');
let env,admin,visitor,other;
const photo='data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const product=()=>({name:'Teste isolado',description:'',priceCents:4590,photoData:photo,createdAt:serverTimestamp(),createdBy:'admin',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'test-attempt'});
before(async()=>{
  env=await initializeTestEnvironment({projectId:'demo-fibrarte-tests',firestore:{host:'127.0.0.1',port:8085,rules:fs.readFileSync(process.env.FIBRARTE_RULES_FILE||'firestore.development.rules','utf8')}});
});
after(async()=>{await env?.cleanup();});
beforeEach(async()=>{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'administrators','admin'),{active:true});});
  admin=env.authenticatedContext('admin').firestore();visitor=env.unauthenticatedContext().firestore();other=env.authenticatedContext('other').firestore();
});
test('Regras: administradora autorizada cadastra e visitante consulta',async()=>{
  await assertSucceeds(setDoc(doc(admin,'products','piece'),product()));
  assert.equal((await getDoc(doc(visitor,'products','piece'))).data().priceCents,4590);
});
for(const role of ['visitor','other'])test('Regras: cadastro negado para '+role,async()=>{
  const db=role==='visitor'?visitor:other;
  await assertFails(setDoc(doc(db,'products','piece'),product()));
});
for(const [label,patch] of [['sem nome',{name:''}],['nome só espaços',{name:'   '}],['sem preço',{priceCents:null}],['preço fracionário',{priceCents:1.2}],['preço negativo',{priceCents:-1}],['sem foto',{photoData:''}],['foto inválida',{photoData:'data:image/svg+xml;base64,AAAA'}],['foto enorme',{photoData:'data:image/jpeg;base64,/9j/'+'A'.repeat(500001)}],['metadado de criação falso',{createdBy:'other'}],['campo extra',{admin:true}]]){
  test('Regras: rejeita '+label,async()=>{await assertFails(setDoc(doc(admin,'products','piece'),{...product(),...patch}));});
}
test('Regras: edição parcial preserva criação, autoria, preço legado e campos futuros',async()=>{
  await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'products','legacy'),{name:'Antiga',description:'Antiga',price:'R$ 45,90',photoData:photo,createdAt:7,artisanId:'autora',future:{preserve:true}});});
  await assertSucceeds(updateDoc(doc(admin,'products','legacy'),{name:'Editada',description:'',priceCents:5000,updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'edit'}));
  const saved=(await getDoc(doc(admin,'products','legacy'))).data();assert.equal(saved.createdAt,7);assert.equal(saved.artisanId,'autora');assert.equal(saved.future.preserve,true);assert.equal(saved.price,'R$ 45,90');
  await assertFails(updateDoc(doc(admin,'products','legacy'),{createdAt:8,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(doc(admin,'products','legacy'),{artisanId:'outra',updatedAt:serverTimestamp()}));
});
test('Regras: exclusão direta é proibida até para administradora',async()=>{
  await setDoc(doc(admin,'products','piece'),product());await assertFails(deleteDoc(doc(admin,'products','piece')));
});
test('Regras: arquivamento atômico preserva foto, oculta produto e impede recriação',async()=>{
  await setDoc(doc(admin,'products','piece'),product());
  await assertSucceeds(runTransaction(admin,async tx=>{
    const ref=doc(admin,'products','piece'),source=await tx.get(ref);
    tx.set(doc(admin,'deletedProducts','piece'),{product:source.data(),deletedAt:serverTimestamp(),deletedBy:'admin'});tx.delete(ref);
  }));
  assert.equal((await getDoc(doc(visitor,'products','piece'))).exists(),false);
  assert.equal((await getDoc(doc(admin,'deletedProducts','piece'))).data().product.photoData,photo);
  await assertFails(getDoc(doc(visitor,'deletedProducts','piece')));await assertFails(getDocs(collection(other,'deletedProducts')));
  await assertFails(setDoc(doc(admin,'products','piece'),product()));
  await assertFails(deleteDoc(doc(other,'deletedProducts','piece')));
});
test('Regras: arquivo incompleto não permite exclusão e não deixa estado parcial',async()=>{
  await setDoc(doc(admin,'products','piece'),product());
  await assertFails(runTransaction(admin,async tx=>{
    const ref=doc(admin,'products','piece');await tx.get(ref);
    tx.set(doc(admin,'deletedProducts','piece'),{product:{name:'incompleta'},deletedAt:serverTimestamp(),deletedBy:'admin'});tx.delete(ref);
  }));
  assert.equal((await getDoc(doc(visitor,'products','piece'))).exists(),true);
  assert.equal((await getDoc(doc(admin,'deletedProducts','piece'))).exists(),false);
});
test('Regras: ninguém promove contas, nem altera lista pelo cliente',async()=>{
  await assertFails(setDoc(doc(other,'administrators','other'),{active:true}));
  await assertFails(updateDoc(doc(admin,'administrators','admin'),{active:false}));
  await assertFails(getDocs(collection(admin,'administrators')));
  await assertFails(getDoc(doc(visitor,'administrators','admin')));
  await assertFails(getDoc(doc(other,'administrators','admin')));
  await assertSucceeds(getDoc(doc(admin,'administrators','admin')));
});
test('Regras: revogação nega cadastro e configurações permanecem protegidas',async()=>{
  await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'administrators','admin'),{active:false});});
  await assertFails(setDoc(doc(admin,'products','piece'),product()));
  await assertFails(setDoc(doc(admin,'settings','store'),{contactPhone:'test'}));
});
test('Servidor: outra instância pública lê cadastro confirmado após reinicialização',async()=>{
  await setDoc(doc(admin,'products','piece'),product());
  const second=env.unauthenticatedContext().firestore();const records=await getDocs(collection(second,'products'));
  assert.equal(records.size,1);assert.equal(records.docs[0].id,'piece');
});
test('Servidor: corte real de conexão durante commit não enfileira escrita',async()=>{
  const net=require('node:net');const sockets=new Set();let blocked=false;
  const proxy=net.createServer(incoming=>{
    if(blocked){incoming.destroy();return;}
    const outgoing=net.connect(8085,'127.0.0.1');sockets.add(incoming);sockets.add(outgoing);
    incoming.pipe(outgoing);outgoing.pipe(incoming);
    incoming.on('error',()=>{});outgoing.on('error',()=>{});
    incoming.on('close',()=>{sockets.delete(incoming);outgoing.destroy();});outgoing.on('close',()=>sockets.delete(outgoing));
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  const {initializeApp,deleteApp}=runtime('firebase/app');
  const {getFirestore,connectFirestoreEmulator}=runtime('firebase/firestore');
  const isolatedApp=initializeApp({projectId:'demo-fibrarte-tests'},'network-test');
  const db=getFirestore(isolatedApp);connectFirestoreEmulator(db,'127.0.0.1',proxy.address().port,{mockUserToken:{sub:'admin'}});
  try{
    await assert.rejects(runTransaction(db,async tx=>{
      const ref=doc(db,'products','offline');await tx.get(ref);
      blocked=true;for(const socket of sockets)socket.destroy();
      tx.set(ref,product());
    },{maxAttempts:1}), error=>['cancelled','unavailable','deadline-exceeded'].includes(error.code));
    assert.equal((await getDoc(doc(visitor,'products','offline'))).exists(),false);
    blocked=false;
    assert.equal((await getDocFromServer(doc(db,'products','offline'))).exists(),false);
  }finally{
    for(const socket of sockets)socket.destroy();await deleteApp(isolatedApp);await new Promise(resolve=>proxy.close(resolve));
  }
});
test('Serviço real + emulador: criar, editar, repetir e arquivar sem perder campos',async()=>{
  const {load}=require('./helpers.cjs');
  const ts=require('typescript');
  const loadHost=(file,mocks)=>{const output={};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','exports',code)(name=>{if(!(name in mocks))throw Error(name);return mocks[name];},output);return output;};
  const operations=loadHost('src/services/products.ts',{
    'firebase/firestore':runtime('firebase/firestore'), './firebase':{requireDatabase:()=>admin},
    './adminAuth':{requireAdministrator:async()=>({uid:'admin'})}, './productValidation':load('src/services/productValidation.ts',{})
  });
  const input={id:'integrated',name:'Integração isolada',description:'',priceCents:4590,photoData:photo,createdAt:1};
  const options={mode:'create',mutationId:'integration-create',expectedUpdatedAt:0};
  await operations.saveProductToCloud(input,options);await operations.saveProductToCloud(input,options);
  const first=(await getDoc(doc(admin,'products','integrated'))).data();
  await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'products','integrated'),{artisanId:'autora-antiga',future:{keep:true}});});
  await operations.saveProductToCloud({...input,name:'Editada'}, {mode:'update',mutationId:'integration-edit',expectedUpdatedAt:first.updatedAt.toMillis()});
  const edited=(await getDoc(doc(admin,'products','integrated'))).data();assert.equal(edited.artisanId,'autora-antiga');assert.equal(edited.future.keep,true);assert.ok(edited.createdAt.isEqual(first.createdAt));
  await operations.deleteProductFromCloud('integrated');await operations.deleteProductFromCloud('integrated');
  assert.equal((await getDoc(doc(visitor,'products','integrated'))).exists(),false);
  assert.equal((await getDoc(doc(admin,'deletedProducts','integrated'))).data().product.future.keep,true);
});

const artisan=()=>({name:'Maria da Silva',presentation:'Apresentação pública',photoData:'',active:true,createdAt:serverTimestamp(),createdBy:'admin',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'artisan-create'});
test('Artesãs/regras: cadastro sem foto, nomes iguais e lista administrativa',async()=>{
 await assertSucceeds(setDoc(doc(admin,'artisans','one'),artisan()));await assertSucceeds(setDoc(doc(admin,'artisans','two'),artisan()));
 assert.equal((await getDocs(collection(admin,'artisans'))).size,2);assert.equal((await getDoc(doc(visitor,'artisans','one'))).data().active,true);
});
for(const role of ['visitor','other'])test('Artesãs/regras: todas as escritas negadas para '+role,async()=>{
 const db=role==='visitor'?visitor:other;await setDoc(doc(admin,'artisans','one'),artisan());
 await assertFails(setDoc(doc(db,'artisans','two'),artisan()));await assertFails(updateDoc(doc(db,'artisans','one'),{name:'Alterado',updatedAt:serverTimestamp(),updatedBy:role,lastMutationId:'bad-edit'}));
 await assertFails(updateDoc(doc(db,'artisans','one'),{active:false,updatedAt:serverTimestamp(),updatedBy:role,lastMutationId:'bad-off'}));await assertFails(deleteDoc(doc(db,'artisans','one')));
});
for(const [label,patch] of [['nome vazio',{name:''}],['espaços',{name:'   '}],['espaços duplicados',{name:'Maria  Silva'}],['espaços nas pontas',{name:' Maria'}],['nome longo',{name:'a'.repeat(121)}],['apresentação longa',{presentation:'a'.repeat(1001)}],['situação falsa',{active:'true'}],['criação desativada',{active:false}],['foto inválida',{photoData:'data:image/svg+xml;base64,AAAA'}],['contato privado',{email:'private@example.invalid'}],['permissão injetada',{admin:true}],['criação forjada',{createdAt:1}]])test('Artesãs/regras: rejeita '+label,async()=>{await assertFails(setDoc(doc(admin,'artisans','invalid'),{...artisan(),...patch}));});
test('Artesãs/regras: foto válida, edição preserva campos desconhecidos, criação e identificador',async()=>{
 await setDoc(doc(admin,'artisans','one'),{...artisan(),photoData:photo});const initial=(await getDoc(doc(admin,'artisans','one'))).data();
 await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'artisans','one'),{future:{preserve:true}})});
 await assertSucceeds(updateDoc(doc(admin,'artisans','one'),{name:'Nome corrigido',presentation:'Nova apresentação',photoData:'',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'edit'}));
 const saved=(await getDoc(doc(admin,'artisans','one'))).data();assert.equal(saved.future.preserve,true);assert.ok(saved.createdAt.isEqual(initial.createdAt));assert.equal(saved.photoData,'');
 await assertFails(updateDoc(doc(admin,'artisans','one'),{createdAt:serverTimestamp(),updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'bad'}));
 await assertFails(updateDoc(doc(admin,'artisans','one'),{future:{preserve:false},updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'bad'}));await assertFails(deleteDoc(doc(admin,'artisans','one')));
});
test('Artesãs/regras: desativação privada e reativação, sem alterar produtos; consulta pública filtrada',async()=>{
 const {query,where}=runtime('firebase/firestore');await setDoc(doc(admin,'products','piece'),product());await setDoc(doc(admin,'artisans','one'),artisan());
 const change=active=>updateDoc(doc(admin,'artisans','one'),{active,updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:active?'on':'off'});
 await assertSucceeds(change(false));await assertSucceeds(getDoc(doc(visitor,'artisans','one')));await assertSucceeds(getDoc(doc(admin,'artisans','one')));
 await assertFails(getDocs(collection(visitor,'artisans')));assert.equal((await getDocs(query(collection(visitor,'artisans'),where('active','==',true)))).size,0);
 assert.equal((await getDoc(doc(visitor,'products','piece'))).exists(),true);await assertSucceeds(change(true));assert.equal((await getDocs(query(collection(visitor,'artisans'),where('active','==',true)))).size,1);
});
test('Artesãs/regras: revogação e autopromoção não liberam artesãs',async()=>{
 await setDoc(doc(admin,'artisans','one'),artisan());await env.withSecurityRulesDisabled(async ctx=>{await updateDoc(doc(ctx.firestore(),'administrators','admin'),{active:false})});
 await assertFails(updateDoc(doc(admin,'artisans','one'),{active:false,updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'off'}));
 await assertFails(setDoc(doc(other,'administrators','other'),{active:true}));await assertFails(setDoc(doc(other,'artisans','other'),artisan()));
});
test('Artesãs/serviço real: ciclo completo, idempotência, nova sessão e produtos intactos',async()=>{
 const {load}=require('./helpers.cjs');const ts=require('typescript');const output={};const code=ts.transpileModule(fs.readFileSync('src/services/artisans.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mocks={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>admin},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./productValidation':load('src/services/productValidation.ts',{})};
 new Function('require','exports',code)(name=>{if(!(name in mocks))throw Error(name);return mocks[name]},output);
 const input={id:'integration-artisan',name:' Maria   Silva ',presentation:'Texto',photoData:'',active:true,createdAt:0,updatedAt:0,version:''};
 await setDoc(doc(admin,'products','piece'),product());const before=(await getDoc(doc(admin,'products','piece'))).data();
 await output.saveArtisanToCloud(input,{mode:'create',mutationId:'create',expectedVersion:''});await output.saveArtisanToCloud(input,{mode:'create',mutationId:'create',expectedVersion:''});
 const initial=(await getDoc(doc(admin,'artisans',input.id))).data();assert.equal(initial.name,'Maria Silva');
 await output.saveArtisanToCloud({...input,name:'Nome corrigido',presentation:'Texto editado',photoData:photo},{mode:'update',mutationId:'edit',expectedVersion:output.artisanVersion(initial.updatedAt)});
 let current=(await getDoc(doc(admin,'artisans',input.id))).data();assert.ok(current.createdAt.isEqual(initial.createdAt));
 await output.saveArtisanToCloud({...input,active:false},{mode:'status',mutationId:'off',expectedVersion:output.artisanVersion(current.updatedAt)});
 current=(await getDoc(doc(admin,'artisans',input.id))).data();assert.equal(current.active,false);
 await output.saveArtisanToCloud(input,{mode:'status',mutationId:'on',expectedVersion:output.artisanVersion(current.updatedAt)});
 const second=env.authenticatedContext('admin').firestore();assert.equal((await getDocFromServer(doc(second,'artisans',input.id))).data().active,true);
 assert.equal((await getDocs(collection(second,'artisans'))).size,1);assert.deepEqual((await getDocFromServer(doc(second,'products','piece'))).data(),before);
});

test('Autoria/regras: vínculo só para cadastro ativo, nome confirmado e sem alterar produtos antigos automaticamente',async()=>{
 await setDoc(doc(admin,'artisans','author'),artisan());await assertSucceeds(setDoc(doc(admin,'products','linked'),{...product(),artisanId:'author',artisanName:'Maria da Silva'}));
 await assertFails(setDoc(doc(admin,'products','missing'),{...product(),artisanId:'missing',artisanName:'Outro'}));
 await assertFails(setDoc(doc(admin,'products','forged'),{...product(),artisanId:'author',artisanName:'Nome forjado'}));
 await assertFails(setDoc(doc(admin,'products','incomplete'),{...product(),artisanId:'author'}));
 await updateDoc(doc(admin,'artisans','author'),{active:false,updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'off'});
 await assertSucceeds(updateDoc(doc(admin,'products','linked'),{name:'Produto permanece',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'edit'}));
 await assertFails(setDoc(doc(admin,'products','inactive'),{...product(),artisanId:'author',artisanName:'Maria da Silva'}));
 assert.equal((await getDoc(doc(visitor,'products','linked'))).data().artisanId,'author');
 await assertFails(updateDoc(doc(admin,'products','linked'),{artisanId:'missing',artisanName:'Outro',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'forge'}));
 await setDoc(doc(admin,'products','legacy-no-author'),product());assert.equal((await getDoc(doc(admin,'products','legacy-no-author'))).data().artisanId,undefined);
});

test('Portfólios/regras: visitante consulta desativada por ID, mas não enumera a coleção completa',async()=>{
 const {query,where}=runtime('firebase/firestore');await setDoc(doc(admin,'artisans','author'),artisan());
 await setDoc(doc(admin,'products','linked'),{...product(),artisanId:'author',artisanName:'Maria da Silva'});
 await updateDoc(doc(admin,'artisans','author'),{name:'Nome corrigido',active:false,updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'off'});
 const profile=(await getDocFromServer(doc(visitor,'artisans','author'))).data();assert.equal(profile.name,'Nome corrigido');assert.equal(profile.active,false);
 await assertFails(getDocs(collection(visitor,'artisans')));assert.equal((await getDocs(query(collection(visitor,'artisans'),where('active','==',true)))).size,0);
 const linked=(await getDocs(query(collection(visitor,'products'),where('artisanId','==','author')))).docs;assert.equal(linked.length,1);assert.equal(linked[0].data().artisanName,'Maria da Silva');
 await runTransaction(admin,async tx=>{const ref=doc(admin,'products','linked');const source=await tx.get(ref);tx.set(doc(admin,'deletedProducts','linked'),{product:source.data(),deletedAt:serverTimestamp(),deletedBy:'admin'});tx.delete(ref)});
 assert.equal((await getDocs(query(collection(visitor,'products'),where('artisanId','==','author')))).size,0);await assertFails(getDoc(doc(visitor,'deletedProducts','linked')));
 await assertFails(updateDoc(doc(visitor,'artisans','author'),{active:true}));await assertFails(updateDoc(doc(other,'products','linked'),{artisanId:'other'}));
});

const RESTORE_FIELDS=()=>({updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'restore-one',restoredAt:serverTimestamp(),restoredBy:'admin'});
async function archivePiece(db=admin,id='trash-piece') {
 await setDoc(doc(db,'products',id),product());
 await runTransaction(db,async tx=>{const ref=doc(db,'products',id),source=await tx.get(ref);tx.set(doc(db,'deletedProducts',id),{product:source.data(),deletedAt:serverTimestamp(),deletedBy:'admin'});tx.delete(ref);});
 return (await getDoc(doc(db,'deletedProducts',id))).data();
}
async function restorePiece(db=admin,id='trash-piece',patch={}) {
 return runTransaction(db,async tx=>{const ref=doc(db,'deletedProducts',id),source=await tx.get(ref);tx.set(doc(db,'products',id),{...source.data().product,...RESTORE_FIELDS(),...patch});tx.delete(ref);},{maxAttempts:1});
}
test('Lixeira/regras: lista privada e foto invisível a visitantes e conta sem permissão',async()=>{
 await archivePiece();assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,1);for(const db of [visitor,other]){await assertFails(getDocs(collection(db,'deletedProducts')));await assertFails(getDoc(doc(db,'deletedProducts','trash-piece')));}
 assert.equal((await getDoc(doc(visitor,'products','trash-piece'))).exists(),false);
});
test('Restauração/regras: atômica preserva ID, foto, autoria desativada, data original e campos desconhecidos',async()=>{
 const {query,where}=runtime('firebase/firestore');
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'deletedProducts','legacy'),{product:{name:'Legada',description:'Desc',price:'R$ 45,90',photoData:photo,createdAt:7,artisanId:'inactive-author',artisanName:'Autora original',future:{keep:true}},deletedAt:serverTimestamp(),deletedBy:'admin'});});
 const before=(await getDoc(doc(admin,'deletedProducts','legacy'))).data();await assertSucceeds(restorePiece(admin,'legacy'));
 const saved=(await getDocFromServer(doc(visitor,'products','legacy'))).data();assert.equal(saved.photoData,photo);assert.equal(saved.artisanId,'inactive-author');assert.equal(saved.createdAt,7);assert.equal(saved.future.keep,true);assert.equal(saved.price,'R$ 45,90');assert.equal(saved.restoredBy,'admin');assert.equal((await getDoc(doc(admin,'deletedProducts','legacy'))).exists(),false);
 assert.equal((await getDocs(query(collection(visitor,'products'),where('artisanId','==','inactive-author')))).size,1);assert.equal(before.product.name,saved.name);
});
for(const [label,patch] of [['nome',{name:'Forjado'}],['foto',{photoData:'alterada'}],['preço',{priceCents:1}],['autoria',{artisanId:'forged'}],['criação',{createdAt:1}],['metadado de restauração',{restoredBy:'other'}],['data de restauração',{restoredAt:1}],['atualização antiga',{updatedAt:1}],['campo extra',{extra:'indevido'}]])test('Restauração/regras: não altera '+label,async()=>{
 await archivePiece();await assertFails(restorePiece(admin,'trash-piece',patch));assert.equal((await getDoc(doc(admin,'deletedProducts','trash-piece'))).exists(),true);assert.equal((await getDoc(doc(visitor,'products','trash-piece'))).exists(),false);
});
test('Restauração/regras: sem retirar arquivo, sem metadados, criação falsa ou exclusão sem autorização são negadas',async()=>{
 const saved=await archivePiece();await assertFails(setDoc(doc(admin,'products','trash-piece'),{...saved.product,...RESTORE_FIELDS()}));await assertFails(deleteDoc(doc(other,'deletedProducts','trash-piece')));
 await assertFails(runTransaction(admin,async tx=>{const ref=doc(admin,'deletedProducts','trash-piece');await tx.get(ref);tx.set(doc(admin,'products','trash-piece'),saved.product);tx.delete(ref);}));
 await assertFails(setDoc(doc(admin,'products','no-archive'),{...product(),...RESTORE_FIELDS()}));
});
for(const age of [30*86400000,31*86400000,-60000])test('Restauração/regras: horário do servidor impede restauração com idade '+age,async()=>{
 const {Timestamp}=runtime('firebase/firestore');await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'deletedProducts','trash-piece'),{product:{name:'Histórico',photoData:photo,createdAt:7},deletedAt:Timestamp.fromMillis(Date.now()-age),deletedBy:'admin'});});
 await assertFails(restorePiece());await assertFails(deleteDoc(doc(other,'deletedProducts','trash-piece')));assert.equal((await getDoc(doc(admin,'deletedProducts','trash-piece'))).exists(),true);
});
test('Restauração/regras: dentro de 30 dias é permitido e vencimento não depende da data enviada pelo cliente',async()=>{
 const {Timestamp}=runtime('firebase/firestore');await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'deletedProducts','trash-piece'),{product:{name:'Histórico',photoData:photo,createdAt:7},deletedAt:Timestamp.fromMillis(Date.now()-30*86400000+120000),deletedBy:'admin'});});await assertSucceeds(restorePiece());
});
test('Restauração/regras: visitantes e não administradoras não restauram nem trocam estado',async()=>{
 const saved=await archivePiece();for(const db of [visitor,other]){
 await assertFails(runTransaction(db,async tx=>{const publicRef=doc(db,'products','trash-piece');await tx.get(publicRef);tx.set(publicRef,{...saved.product,...RESTORE_FIELDS()});tx.delete(doc(db,'deletedProducts','trash-piece'));}));
 await assertFails(updateDoc(doc(db,'deletedProducts','trash-piece'),{deletedAt:serverTimestamp()}));}
});
test('Restauração/regras: não sobrescreve produto existente, não muda exclusão e não amplia permissões',async()=>{
 const saved=await archivePiece();await assertFails(updateDoc(doc(admin,'deletedProducts','trash-piece'),{deletedAt:serverTimestamp()}));await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'products','trash-piece'),saved.product);});await assertFails(restorePiece());
 await assertFails(updateDoc(doc(admin,'administrators','admin'),{active:false}));await assertFails(setDoc(doc(admin,'settings','store'),{contactPhone:'test'}));
});
test('Restauração/serviço real: ida e volta, repetição, reinicialização, foto/autoria e nova exclusão',async()=>{
 const ts=require('typescript');const {load}=require('./helpers.cjs');const loadHost=(file,mocks)=>{const output={};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','exports',code)(name=>{if(!(name in mocks))throw Error(name);return mocks[name]},output);return output;};
 const validation=load('src/services/productValidation.ts',{});const base={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>admin},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./productValidation':validation};
 const products=loadHost('src/services/products.ts',base);const trash=loadHost('src/services/trash.ts',{...base,'./trashClock':{readTrashClock:async()=>({serverMillis:Date.now()}),advanceServerClock:c=>c.serverMillis}});
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),'products','roundtrip'),{name:'Legada',description:'',price:'R$ 10,00',photoData:photo,createdAt:5,artisanId:'inactive',artisanName:'Autora',future:{preserve:true}});});
 await products.deleteProductFromCloud('roundtrip',0);const archived=(await getDoc(doc(admin,'deletedProducts','roundtrip'))).data();
 const options={mutationId:'roundtrip',deletedVersion:trash.deletionVersion(archived.deletedAt)};await trash.restoreProductFromTrash('roundtrip',options);await trash.restoreProductFromTrash('roundtrip',options);
 const publicDb=env.unauthenticatedContext().firestore();const restored=(await getDocFromServer(doc(publicDb,'products','roundtrip'))).data();assert.equal(restored.photoData,photo);assert.equal(restored.artisanId,'inactive');assert.equal(restored.createdAt,5);assert.equal(restored.future.preserve,true);
 await assert.rejects(products.deleteProductFromCloud('roundtrip',0),/restaurado em outro acesso/);
 await products.deleteProductFromCloud('roundtrip',restored.updatedAt.toMillis());await assert.rejects(trash.restoreProductFromTrash('roundtrip',options),/mudou/);assert.equal((await getDoc(doc(publicDb,'products','roundtrip'))).exists(),false);
});
test('Relógio REST/emulador: batchGet fornece readTime sem escrever e respeita conta administradora',async()=>{
 const jwt=user=>Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:user,user_id:user,aud:'demo-fibrarte-tests',iss:'https://securetoken.google.com/demo-fibrarte-tests',iat:0,exp:4102444800,firebase:{sign_in_provider:'custom',identities:{}}})).toString('base64url')+'.';
 const target='projects/demo-fibrarte-tests/databases/(default)';const request=user=>fetch('http://127.0.0.1:8085/v1/'+target+'/documents:batchGet',{method:'POST',headers:{Authorization:'Bearer '+jwt(user),'Content-Type':'application/json'},body:JSON.stringify({documents:[target+'/documents/administrators/admin'],mask:{fieldPaths:['active']}})});
 const response=await request('admin');assert.equal(response.ok,true);const body=await response.json();assert.ok(Array.isArray(body));assert.ok(Number.isFinite(Date.parse(body[0].readTime)));assert.equal(body[0].found.fields.active.booleanValue,true);
 const denied=await request('other');assert.equal(denied.ok,false);assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,0);
});

test('Restauração/servidor: corte físico da conexão antes do commit mantém o arquivo e não restaura depois',async()=>{
 await archivePiece();const net=require('node:net'),sockets=new Set();let blocked=false;
 const proxy=net.createServer(incoming=>{if(blocked){incoming.destroy();return}const outgoing=net.connect(8085,'127.0.0.1');sockets.add(incoming);sockets.add(outgoing);incoming.pipe(outgoing);outgoing.pipe(incoming);incoming.on('error',()=>{});outgoing.on('error',()=>{});incoming.on('close',()=>{sockets.delete(incoming);outgoing.destroy()});outgoing.on('close',()=>sockets.delete(outgoing));});
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));const {initializeApp,deleteApp}=runtime('firebase/app');const {getFirestore,connectFirestoreEmulator}=runtime('firebase/firestore');const isolated=initializeApp({projectId:'demo-fibrarte-tests'},'restore-network');const db=getFirestore(isolated);connectFirestoreEmulator(db,'127.0.0.1',proxy.address().port,{mockUserToken:{sub:'admin'}});
 try{await assert.rejects(runTransaction(db,async tx=>{const ref=doc(db,'deletedProducts','trash-piece');const saved=await tx.get(ref);await tx.get(doc(db,'products','trash-piece'));blocked=true;for(const socket of sockets)socket.destroy();tx.set(doc(db,'products','trash-piece'),{...saved.data().product,...RESTORE_FIELDS()});tx.delete(ref);},{maxAttempts:1}),error=>['cancelled','unavailable','deadline-exceeded'].includes(error.code));
 assert.equal((await getDoc(doc(visitor,'products','trash-piece'))).exists(),false);assert.equal((await getDoc(doc(admin,'deletedProducts','trash-piece'))).exists(),true);blocked=false;assert.equal((await getDocFromServer(doc(db,'products','trash-piece'))).exists(),false);
 }finally{for(const socket of sockets)socket.destroy();await deleteApp(isolated);await new Promise(resolve=>proxy.close(resolve));}
});

function bulkServiceFor(db){
 const ts=require('typescript'),{load}=require('./helpers.cjs'),output={};
 const code=ts.transpileModule(fs.readFileSync('src/services/bulkArchive.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mocks={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>db},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./productValidation':load('src/services/productValidation.ts',{})};
 new Function('require','exports',code)(name=>{if(!(name in mocks))throw Error(name);return mocks[name]},output);return output;
}
async function seedBulk(){const targets=[],originals=[];for(let i=0;i<3;i++){const id='bulk-'+i;await setDoc(doc(admin,'products',id),product());const record=await getDocFromServer(doc(admin,'products',id));targets.push({id,expectedUpdatedAt:record.data().updatedAt.toMillis()});originals.push(record.data());}return{targets,originals};}
test('Lote/regras: três arquivos completos são atômicos, privados e recuperáveis com os mesmos IDs',async()=>{
 const {targets,originals}=await seedBulk();const result=await bulkServiceFor(admin).archiveProductsInGroups(targets);assert.equal(result.archived.length,3);assert.equal(result.unknown.length,0);
 for(let i=0;i<targets.length;i++){const id=targets[i].id;assert.equal((await getDocFromServer(doc(visitor,'products',id))).exists(),false);const saved=(await getDocFromServer(doc(admin,'deletedProducts',id))).data();assert.deepEqual(saved.product,originals[i]);await assertFails(getDocFromServer(doc(visitor,'deletedProducts',id)));await restorePiece(admin,id);const restored=await getDocFromServer(doc(admin,'products',id));assert.equal(restored.id,id);assert.equal(restored.data().photoData,originals[i].photoData);assert.equal(restored.data().priceCents,originals[i].priceCents);}
});
test('Lote/regras: conta sem autorização não arquiva mesmo com cliente modificado',async()=>{const {targets}=await seedBulk();for(const db of [visitor,other]){const result=await bulkServiceFor(db).archiveProductsInGroups(targets);assert.equal(result.archived.length,0);for(const target of targets)assert.equal((await getDocFromServer(doc(admin,'products',target.id))).exists(),true);}assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,0);});
test('Lote/regras: uma versão divergente impede o grupo inteiro, sem perda parcial',async()=>{const {targets}=await seedBulk();targets[1].expectedUpdatedAt=0;const result=await bulkServiceFor(admin).archiveProductsInGroups(targets);assert.equal(result.archived.length,0);assert.equal(result.remaining.length,3);assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,0);});
// D5: optional fields, referential validation and category permissions.
const categoryData=()=>({name:'Cestaria',key:'cestaria',createdAt:serverTimestamp(),createdBy:'admin'});
test('D5/regras: categoria pública, criação administrativa e nomes válidos',async()=>{
 await assertSucceeds(setDoc(doc(admin,'categories','cestaria'),categoryData()));
 assert.equal((await getDoc(doc(visitor,'categories','cestaria'))).data().name,'Cestaria');
 for(const db of [visitor,other])await assertFails(setDoc(doc(db,'categories','outra'),{...categoryData(),key:'outra'}));
 for(const patch of [{name:''},{name:'  Cestaria'},{name:'Cestaria  natural'},{key:'outro'},{name:'x'.repeat(61)},{admin:true}])await assertFails(setDoc(doc(admin,'categories','invalid'),{...categoryData(),key:'invalid',...patch}));
 await assertFails(updateDoc(doc(admin,'categories','cestaria'),{name:'Outro nome'}));
 await assertFails(deleteDoc(doc(admin,'categories','cestaria')));
});
test('D5/regras: complementos opcionais aceitos, categoria inexistente ou nome falsificado negados',async()=>{
 await setDoc(doc(admin,'categories','cestaria'),categoryData());
 const extra={categoryId:'cestaria',categoryName:'Cestaria',material:'Fibra de bananeira',measurements:'30 × 20 cm'};
 await assertSucceeds(setDoc(doc(admin,'products','full'),{...product(),...extra}));
 assert.equal((await getDoc(doc(visitor,'products','full'))).data().material,'Fibra de bananeira');
 for(const patch of [{categoryId:'unknown'},{categoryName:'Falsa'},{categoryId:null},{material:5},{material:'x'.repeat(201)},{measurements:'x'.repeat(201)},{description:'x'.repeat(501)}])await assertFails(setDoc(doc(admin,'products','invalid'),{...product(),...extra,...patch}));
 for(const db of [visitor,other])await assertFails(updateDoc(doc(db,'products','full'),{material:'Indevido',updatedAt:serverTimestamp(),updatedBy:'other',lastMutationId:'unauthorized'}));
});
test('D5/regras: descrição antiga longa pode ser preservada, não ampliada nem truncada automaticamente',async()=>{
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'products','legacy-long'),{...product(),description:'á'.repeat(800)}));
 const patch={name:'Nome corrigido',updatedAt:serverTimestamp(),updatedBy:'admin',lastMutationId:'long-edit'};
 await assertSucceeds(updateDoc(doc(admin,'products','legacy-long'),patch));
 assert.equal((await getDoc(doc(admin,'products','legacy-long'))).data().description.length,800);
 await assertFails(updateDoc(doc(admin,'products','legacy-long'),{...patch,description:'b'.repeat(501)}));
 await assertSucceeds(updateDoc(doc(admin,'products','legacy-long'),{...patch,description:'Descrição breve'}));
});
function hostService(file,db){const ts=require('typescript'),{load}=require('./helpers.cjs'),exports={};const mocks={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>db},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./productValidation':load('src/services/productValidation.ts',{})};new Function('require','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(key=>{if(!(key in mocks))throw Error(key);return mocks[key];},exports);return exports;}
test('D5/serviço real: concorrência de categorias reutiliza identificador único',async()=>{
 const service=hostService('src/services/categories.ts',admin);
 const [one,two]=await Promise.all([service.createCategory('Cestaria'),service.createCategory(' CESTÁRIA ')]);
 assert.equal(one.id,two.id);assert.equal((await getDocs(collection(admin,'categories'))).size,1);
});
test('D5/serviço real: novos campos sobrevivem a edição, lote, restauração e exportação pública',async()=>{
 const service=hostService('src/services/products.ts',admin);const categories=hostService('src/services/categories.ts',admin);await categories.createCategory('Cestaria');
 const data={id:'full-roundtrip',name:'Completa',description:'Descrição',priceCents:8990,photoData:photo,createdAt:1,categoryId:'cestaria',categoryName:'Cestaria',material:'Fibra',measurements:'30 cm'};
 await service.saveProductToCloud(data,{mode:'create',mutationId:'new-fields',expectedUpdatedAt:0});
 let saved=(await getDocFromServer(doc(admin,'products',data.id))).data();
 await service.saveProductToCloud({...data,material:'Fibra natural'},{mode:'update',mutationId:'edit-fields',expectedUpdatedAt:saved.updatedAt.toMillis()});
 saved=(await getDocFromServer(doc(admin,'products',data.id))).data();
 const result=await bulkServiceFor(admin).archiveProductsInGroups([{id:data.id,expectedUpdatedAt:saved.updatedAt.toMillis()}]);assert.equal(result.archived.length,1);
 const archived=(await getDocFromServer(doc(admin,'deletedProducts',data.id))).data();assert.equal(archived.product.categoryName,'Cestaria');assert.equal(archived.product.material,'Fibra natural');
 await restorePiece(admin,data.id);const restored=(await getDocFromServer(doc(visitor,'products',data.id))).data();assert.equal(restored.measurements,'30 cm');assert.equal(restored.categoryId,'cestaria');assert.equal(restored.photoData,photo);assert.equal(restored.priceCents,8990);
});
// D8.1 — restauração coletiva com as regras existentes, somente emulador.
function restoreServiceFor(db) {
 const ts=require('typescript'),{load}=require('./helpers.cjs'),output={};
 const code=ts.transpileModule(fs.readFileSync('src/services/trash.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mocks={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>db},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./productValidation':load('src/services/productValidation.ts',{}),'./trashClock':{readTrashClock:async()=>({serverMillis:Date.now()}),advanceServerClock:()=>Date.now()}};
 new Function('require','exports',code)(name=>{if(!(name in mocks))throw Error(name);return mocks[name]},output);return output;
}
async function seedRestoration(count=7) {
 const {Timestamp}=runtime('firebase/firestore'),targets=[],originals=[];const date=Timestamp.fromMillis(Date.now()-86400000);
 await env.withSecurityRulesDisabled(async ctx=>{for(let i=0;i<count;i++){
  const original={name:'Peça '+i,description:'Descrição original',priceCents:8990,photoData:photo,createdAt:7,artisanId:'inactive',artisanName:'Autora original',categoryId:'cestaria',categoryName:'Cestaria',material:'Fibra',measurements:'30 cm',future:{keep:true}};
  await setDoc(doc(ctx.firestore(),'deletedProducts','restore-'+i),{product:original,deletedAt:date,deletedBy:'admin'});originals.push(original);targets.push({id:'restore-'+i,mutationId:'restore-'+i,deletedVersion:`${date.seconds}:${date.nanoseconds}`});
 }});return{targets,originals};
}
test('D8.1/regras: sete peças em grupos de três preservam campos D5 e retornam ao catálogo e portfólio com os IDs originais',async()=>{
 const {targets,originals}=await seedRestoration();const service=restoreServiceFor(admin);const result=await service.restoreProductsInGroups(targets);assert.equal(result.restored.length,7);assert.equal(result.unknown.length,0);
 for(let i=0;i<7;i++){const saved=(await getDocFromServer(doc(visitor,'products',targets[i].id))).data();for(const key of Object.keys(originals[i]))assert.deepEqual(saved[key],originals[i][key]);assert.equal(saved.restoredBy,'admin');}
 const {query,where}=runtime('firebase/firestore');assert.equal((await getDocs(query(collection(visitor,'products'),where('artisanId','==','inactive')))).size,7);assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,0);
 const repeat=await service.restoreProductsInGroups(targets);assert.equal(repeat.restored.length,7);
});
test('D8.1/regras: peça vencida no segundo grupo impede o grupo inteiro e mantém registros guardados',async()=>{
 const {targets}=await seedRestoration();const {Timestamp}=runtime('firebase/firestore'),date=Timestamp.fromMillis(Date.now()-30*86400000);
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),'deletedProducts','restore-4'),{deletedAt:date}));targets[4].deletedVersion=`${date.seconds}:${date.nanoseconds}`;
 const result=await restoreServiceFor(admin).restoreProductsInGroups(targets);assert.equal(result.restored.length,3);assert.equal(result.remaining.length,4);assert.equal(result.unknown.length,0);assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,4);
 await assertFails(deleteDoc(doc(other,'deletedProducts','restore-4')));
});
test('D8.1/regras: conflito ativo não sobrescreve peça nem restaura as demais do mesmo grupo',async()=>{
 const {targets}=await seedRestoration(3);await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'products','restore-1'),{name:'Preservar'}));
 const result=await restoreServiceFor(admin).restoreProductsInGroups(targets);assert.equal(result.restored.length,0);assert.equal(result.remaining.length,3);assert.equal((await getDocFromServer(doc(visitor,'products','restore-1'))).data().name,'Preservar');assert.equal((await getDocFromServer(doc(visitor,'products','restore-0'))).exists(),false);
});
test('D8.1/regras: visitante e conta não autorizada não restauram nem leem os arquivos',async()=>{
 const {targets}=await seedRestoration(3);for(const db of [visitor,other]){const result=await restoreServiceFor(db).restoreProductsInGroups(targets);assert.equal(result.restored.length,0);assert.equal(result.unknown.length,3);}
 assert.equal((await getDocs(collection(admin,'deletedProducts'))).size,3);assert.equal((await getDocs(collection(visitor,'products'))).size,0);
});
// Exclusão definitiva manual solicitada após D8.1. Somente emulador.
for(const days of [1,31])test('Exclusão definitiva/regras: administradora pode apagar arquivo de '+days+' dias sem criar produto',async()=>{
 const {Timestamp}=runtime('firebase/firestore');await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'deletedProducts','permanent'),{product:{name:'Peça',photoData:photo},deletedAt:Timestamp.fromMillis(Date.now()-days*86400000),deletedBy:'admin'}));
 await assertSucceeds(deleteDoc(doc(admin,'deletedProducts','permanent')));assert.equal((await getDocFromServer(doc(admin,'deletedProducts','permanent'))).exists(),false);assert.equal((await getDocFromServer(doc(visitor,'products','permanent'))).exists(),false);
});
test('Exclusão definitiva/regras: visitante, conta sem permissão e conflito com peça ativa são bloqueados',async()=>{
 await seedRestoration(1);for(const db of [visitor,other])await assertFails(deleteDoc(doc(db,'deletedProducts','restore-0')));
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'products','restore-0'),{name:'Ativa'}));await assertFails(deleteDoc(doc(admin,'deletedProducts','restore-0')));assert.equal((await getDocFromServer(doc(admin,'deletedProducts','restore-0'))).exists(),true);assert.equal((await getDocFromServer(doc(visitor,'products','restore-0'))).data().name,'Ativa');
});
test('Exclusão definitiva/regras: serviço real exclui arquivo e não altera outra peça',async()=>{
 const {targets}=await seedRestoration(2);const result=await restoreServiceFor(admin).permanentlyDeleteTrashedProduct(targets[0].id,targets[0].deletedVersion);assert.equal(result,'deleted');assert.equal((await getDocFromServer(doc(admin,'deletedProducts',targets[0].id))).exists(),false);assert.equal((await getDocFromServer(doc(admin,'deletedProducts',targets[1].id))).exists(),true);
});
// D8.2 — contato institucional: somente ambiente isolado do emulador.
test('D8.2/regras: primeiro WhatsApp é público para leitura e somente administradora pode gravar',async()=>{
 await assertSucceeds(setDoc(doc(admin,'settings','store'),{contactPhone:'5585912345678'}));
 assert.equal((await getDocFromServer(doc(visitor,'settings','store'))).data().contactPhone,'5585912345678');
 for(const db of[visitor,other])await assertFails(updateDoc(doc(db,'settings','store'),{contactPhone:'551123456789'}));
 await assertFails(deleteDoc(doc(admin,'settings','store')));
});
test('D8.2/regras: atualização preserva campos existentes e bloqueia remoção ou alteração de outros dados',async()=>{
 await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'settings','store'),{contactPhone:'5585912345678',storeName:'Fibrarte',future:{keep:true}}));
 await assertSucceeds(updateDoc(doc(admin,'settings','store'),{contactPhone:'551123456789'}));
 const saved=(await getDocFromServer(doc(visitor,'settings','store'))).data();assert.equal(saved.storeName,'Fibrarte');assert.equal(saved.future.keep,true);
 await assertSucceeds(updateDoc(doc(admin,'settings','store'),{storeName:'Outra marca'}));await assertFails(setDoc(doc(admin,'settings','store'),{contactPhone:'5585912345678'}));await assertFails(updateDoc(doc(admin,'settings','store'),{adminToken:'indevido'}));
 await assertSucceeds(updateDoc(doc(admin,'settings','store'),{contactPhone:''}));
});
for(const phone of ['123','5520912345678','5585812345678','558511234567','14155551234','+5585912345678','5585912345678abc'])test('D8.2/regras: rejeita número inválido ou não normalizado '+phone,async()=>{
 await assertFails(setDoc(doc(admin,'settings','store'),{contactPhone:phone}));assert.equal((await getDocFromServer(doc(visitor,'settings','store'))).exists(),false);
});
test('D8.2/regras: serviço transacional confirma gravação e preserva alterações não relacionadas',async()=>{
 const {load}=require('./helpers.cjs'),ts=require('typescript'),output={};
 const mocks={'firebase/firestore':runtime('firebase/firestore'),'./firebase':{requireDatabase:()=>admin},'./adminAuth':{requireAdministrator:async()=>({uid:'admin'})},'./institutionalPhone':load('src/services/institutionalPhone.ts',{}),'./institutionalInfo':load('src/services/institutionalInfo.ts',{'./institutionalPhone':load('src/services/institutionalPhone.ts',{})})};
 new Function('require','exports',ts.transpileModule(fs.readFileSync('src/services/institutionalSettings.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>mocks[name],output);
 await output.saveInstitutionalSettings({contactPhone:'(85) 91234-5678'},'');assert.equal((await getDocFromServer(doc(visitor,'settings','store'))).data().contactPhone,'5585912345678');
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),'settings','store'),{storeName:'Fibrarte',unknown:'preservar'}));
 await output.saveInstitutionalSettings({contactPhone:'(11) 2345-6789'},'5585912345678');const saved=(await getDocFromServer(doc(visitor,'settings','store'))).data();assert.equal(saved.storeName,'Fibrarte');assert.equal(saved.unknown,'preservar');
 await assert.rejects(output.saveInstitutionalSettings({contactPhone:'(85) 91234-5678'},'5585912345678'),/outro acesso/);assert.equal((await getDocFromServer(doc(visitor,'settings','store'))).data().contactPhone,'551123456789');
});
test('D8.2/complemento: nome e canais institucionais editáveis, opcionais removíveis, dados desconhecidos preservados',async()=>{
 await assertSucceeds(setDoc(doc(admin,'settings','store'),{storeName:'Fibrarte Associação',contactPhone:'5585912345678',instagram:'fibrarte.demo',email:'contato@example.invalid',address:'Rua de demonstração, 10\nCentro - Missão Velha/CE'}));
 await assertSucceeds(updateDoc(doc(admin,'settings','store'),{storeName:'Nome atualizado',instagram:'',email:'',address:''}));const data=(await getDocFromServer(doc(visitor,'settings','store'))).data();assert.equal(data.storeName,'Nome atualizado');assert.equal(data.instagram,'');assert.equal(data.email,'');assert.equal(data.address,'');
 for(const patch of[{storeName:''},{instagram:'bad/username'},{instagram:'double..dot'},{email:'not-email'},{address:'A'.repeat(501)},{token:'private'}])await assertFails(updateDoc(doc(admin,'settings','store'),patch));
 for(const db of[visitor,other])await assertFails(updateDoc(doc(db,'settings','store'),{storeName:'Indevido',instagram:'invalid'}));
});
