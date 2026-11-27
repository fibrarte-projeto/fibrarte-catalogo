const test=require('node:test');
const assert=require('node:assert/strict');
const {load,hooks,jsx,nodes,text}=require('./helpers.cjs');
const validation=load('src/services/productValidation.ts',{});
const photo='data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const sample={id:'permanent-id',name:'  Maria   da Silva  ',presentation:' Apresentação ',photoData:'',active:true,createdAt:0,updatedAt:0,version:''};
const options={mode:'create',mutationId:'attempt-one',expectedVersion:''};
function cloud(initial={}) {
 const records=new Map(Object.entries(initial)); let failure,denied,lost=false,delay,listener,stopped=false,writes=0;
 const sdk={doc:(_db,...p)=>p.join('/'),collection:(_db,name)=>name,serverTimestamp:()=>({seconds:100,nanoseconds:17,toMillis:()=>100000}),
 onSnapshot:(ref,opts,next,error)=>{assert.equal(ref,'artisans');listener={next,error};return()=>{stopped=true;}},
 runTransaction:async(_db,callback,config)=>{assert.equal(config.maxAttempts,1);if(failure)throw failure;let changes=[];
 await callback({get:async ref=>({exists:()=>records.has(ref),data:()=>records.get(ref)}),
 set:(ref,value)=>changes.push(()=>records.set(ref,value)),update:(ref,value)=>changes.push(()=>records.set(ref,{...records.get(ref),...value}))});
 if(delay)await delay;if(failure)throw failure;for(const change of changes){change();writes++;}if(lost){lost=false;throw {code:'unavailable'};}}
 };
 const service=load('src/services/artisans.ts',{'firebase/firestore':sdk,'./firebase':{requireDatabase:()=>({})},
 './adminAuth':{requireAdministrator:async()=>{if(denied)throw denied;return{uid:'admin'}}},'./productValidation':validation});
 return{service,records,get writes(){return writes},fail:e=>{failure=e},deny:e=>{denied=e},delay:p=>{delay=p},lose:()=>{lost=true},
 emit:(data,fromCache=false,pending=false)=>listener.next({metadata:{fromCache,hasPendingWrites:pending},docs:data.map(x=>({id:x.id,data:()=>x}))}),
 get stopped(){return stopped},error:e=>listener.error(e)};
}
test('Artesãs: cadastro normaliza espaços, aceita sem foto e mantém nomes iguais com IDs diferentes',async()=>{
 const c=cloud();await c.service.saveArtisanToCloud(sample,options);await c.service.saveArtisanToCloud({...sample,id:'another'},options);
 assert.equal(c.records.size,2);const saved=c.records.get('artisans/permanent-id');assert.equal(saved.name,'Maria da Silva');assert.equal(saved.active,true);assert.equal(saved.photoData,'');assert.equal(saved.createdBy,'admin');
});
test('Artesãs: nome obrigatório, limites, situação e imagem inválidos são rejeitados',async()=>{
 const c=cloud();for(const patch of [{name:' \t '},{name:'a'.repeat(121)},{presentation:'a'.repeat(1001)},{active:'true'},{photoData:'data:image/svg+xml;base64,AAAA'},{id:'bad/id'}]) await assert.rejects(c.service.saveArtisanToCloud({...sample,...patch},options));assert.equal(c.writes,0);
});
test('Artesãs: foto opcional validada; edição remove fotografia sem excluir cadastro',async()=>{
 const c=cloud();await c.service.saveArtisanToCloud({...sample,photoData:photo},options);assert.equal(c.records.get('artisans/permanent-id').photoData,photo);
 await c.service.saveArtisanToCloud(sample,{mode:'update',mutationId:'remove-photo',expectedVersion:'100:17'});assert.equal(c.records.get('artisans/permanent-id').photoData,'');
});
for(const code of ['unauthenticated','admin/not-authorized','permission-denied'])test('Artesãs: acesso negado '+code,async()=>{
 const c=cloud();c.deny({code});await assert.rejects(c.service.saveArtisanToCloud(sample,options),/autorização/);assert.equal(c.writes,0);
});
test('Artesãs: confirmação efetiva e falhas não produzem sucesso ou fila local',async()=>{
 const c=cloud();let resolve;c.delay(new Promise(done=>{resolve=done}));let confirmed=false;
 const pending=c.service.saveArtisanToCloud(sample,options).then(()=>{confirmed=true});await new Promise(done=>setImmediate(done));assert.equal(confirmed,false);assert.equal(c.records.size,0);
 resolve();await pending;assert.equal(confirmed,true);
 for(const code of ['unavailable','permission-denied']){const failed=cloud();failed.fail({code});await assert.rejects(failed.service.saveArtisanToCloud(sample,options));assert.equal(failed.records.size,0);failed.fail(null);await failed.service.saveArtisanToCloud(sample,options);assert.equal(failed.records.size,1);}
});
test('Artesãs: resposta perdida e repetição não duplicam cadastro nem atualização',async()=>{
 const c=cloud();c.lose();await assert.rejects(c.service.saveArtisanToCloud(sample,options),/confirmar/);await c.service.saveArtisanToCloud(sample,options);await c.service.saveArtisanToCloud(sample,options);assert.equal(c.writes,1);
 await assert.rejects(c.service.saveArtisanToCloud({...sample,name:'Outra'},options),/outros dados/);
});
test('Artesãs: edição preserva ID, criação, campos futuros e estado; conflito tem precisão de nanossegundos',async()=>{
 const stamp={seconds:10,nanoseconds:1,toMillis:()=>10000};const c=cloud({'artisans/permanent-id':{...sample,name:'Maria',createdAt:7,createdBy:'original',active:false,updatedAt:stamp,future:{keep:true}}});
 await assert.rejects(c.service.saveArtisanToCloud({...sample,name:'Nova'}, {mode:'update',mutationId:'edit',expectedVersion:'10:2'}),/outro acesso/);
 await c.service.saveArtisanToCloud({...sample,name:'Nova',presentation:'Nova apresentação'}, {mode:'update',mutationId:'edit',expectedVersion:'10:1'});
 const result=c.records.get('artisans/permanent-id');assert.equal(result.createdAt,7);assert.equal(result.createdBy,'original');assert.equal(result.active,false);assert.equal(result.future.keep,true);assert.equal(result.presentation,'Nova apresentação');assert.equal(c.records.size,1);
});
test('Artesãs: desativação/reativação alteram somente situação e auditoria, nunca produtos',async()=>{
 const c=cloud();await c.service.saveArtisanToCloud(sample,options);c.records.set('products/existing',{name:'Produto intocado'});
 await c.service.saveArtisanToCloud({...sample,name:'Não usar',active:false},{mode:'status',mutationId:'off',expectedVersion:'100:17'});
 assert.equal(c.records.get('artisans/permanent-id').active,false);assert.equal(c.records.get('artisans/permanent-id').name,'Maria da Silva');
 await c.service.saveArtisanToCloud(sample,{mode:'status',mutationId:'on',expectedVersion:'100:17'});assert.equal(c.records.get('artisans/permanent-id').active,true);assert.equal(c.records.get('products/existing').name,'Produto intocado');
});
test('Artesãs: leitura ignora cache/pending, recebe edição de outra sessão e restaura somente servidor',()=>{
 const c=cloud();const values=[];let caches=0,errors=0;const stop=c.service.subscribeToArtisans(x=>values.push(x),()=>errors++,()=>caches++);
 c.emit([sample],true);c.emit([sample],false,true);assert.equal(caches,2);assert.equal(values.length,0);assert.equal(c.writes,0);
 c.emit([sample]);c.emit([{...sample,name:'Nome remoto'}]);assert.equal(values[1][0].name,'Nome remoto');c.error({code:'permission-denied'});assert.equal(errors,1);stop();assert.equal(c.stopped,true);
 const second=cloud();let restored;second.service.subscribeToArtisans(x=>restored=x,()=>{},()=>{});assert.equal(restored,undefined);second.emit([]);assert.equal(restored.length,0);
});
function screen(service={},configured=true){const h=hooks();const modules=load('src/screens/ArtisansScreen.tsx',{react:h.react,'react/jsx-runtime':jsx,'../components/PhotoCapture':{PhotoCapture:'PhotoCapture'},'../services/artisans':service,'../services/firebase':{isFirebaseConfigured:()=>configured},'../components/AdminPageHeader':{AdminPageHeader:'PageHeader'},'../components/ArtisanAvatar':{ArtisanAvatar:'Avatar'},'lucide-react':{},'../admin-artisans.css':{},'../admin-form.css':{}},{setTimeout:()=>1,clearTimeout(){},window:{addEventListener(){},removeEventListener(){}},document:{activeElement:null,body:{style:{overflow:''}},getElementById(){return null;}}});return{...modules,h};}
test('Artesãs UI: busca tolera acentos, espaços e maiúsculas e mantém desativadas',()=>{
 const s=screen();const result=s.filterArtisans([{...sample,name:'Cecília',active:false},{...sample,id:'2',name:'Maria'}],' CECILIA ');assert.equal(result.length,1);assert.equal(result[0].active,false);
});
test('Artesãs UI: formulário preserva campos, ID e tentativa após erro e impede clique duplicado',async()=>{
 const c=cloud();let calls=[],reject,saved=0;const s=screen({...c.service,saveArtisanToCloud:(a,o)=>{calls.push({a,o});return new Promise((_,fail)=>{reject=fail})}});
 const props={initial:null,onSaved:()=>saved++,onCancel(){}};const render=()=>s.h.render(s.ArtisanForm,props);let tree=render();
 for(const [id,value] of [['artisan-name','Maria'],['artisan-presentation','Texto preenchido']])nodes(tree).find(n=>n.props?.id===id).props.onChange({target:{value}});
 nodes(tree).find(n=>n.type==='PhotoCapture').props.onPhotoSelected(photo);tree=render();let form=nodes(tree).find(n=>n.type==='form');const pending=form.props.onSubmit({preventDefault(){}});await form.props.onSubmit({preventDefault(){}});assert.equal(calls.length,1);
 reject(Error('Falha de conexão'));await pending;tree=render();assert.match(text(tree),/Falha de conexão/);assert.equal(nodes(tree).find(n=>n.props?.id==='artisan-name').props.value,'Maria');assert.equal(nodes(tree).find(n=>n.type==='PhotoCapture').props.photoData,photo);assert.equal(saved,0);
 const retry=nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});reject(Error('Sem permissão'));await retry;assert.equal(calls[0].a.id,calls[1].a.id);assert.equal(calls[0].o.mutationId,calls[1].o.mutationId);assert.equal(saved,0);
});
test('Artesãs UI: sem Firebase é explícito e não cria exemplos',()=>{const s=screen({},false);s.h.render(s.ArtisansScreen);const tree=s.h.render(s.ArtisansScreen);assert.match(text(tree),/Não foi possível carregar as artesãs neste ambiente/);assert.doesNotMatch(text(tree),/artesã fictícia/);});
test('Artesãs UI: erro da leitura não desmonta formulário preenchido; desativação exige confirmação',async()=>{
 let next,fail,saves=0;const c=cloud();const s=screen({...c.service,subscribeToArtisans:(n,f)=>{next=n;fail=f;return()=>{}},saveArtisanToCloud:async()=>{saves++}});
 const render=()=>s.h.render(s.ArtisansScreen);render();next([{...sample,name:'Maria'}]);let tree=render();nodes(tree).find(n=>n.props?.['aria-label']==='Desativar Maria').props.onClick();tree=render();assert.equal(saves,0);assert.match(text(tree),/As peças cadastradas em seu nome continuarão no catálogo/);await nodes(tree).find(n=>n.type==='button'&&n.props.children==='Desativar artesã').props.onClick();assert.equal(saves,1);
 tree=render();nodes(tree).find(n=>n.type==='button'&&text(n).includes('Cadastrar artesã')).props.onClick();tree=render();const form=nodes(tree).find(n=>n.type===s.ArtisanForm);assert.ok(form);fail({code:'unavailable'});tree=render();assert.ok(nodes(tree).find(n=>n.type===s.ArtisanForm));
});

test('Artesãs: identificadores seguros não dependem de randomUUID em HTTP local',()=>{
 const c=cloud();const a=c.service.createArtisanId(),b=c.service.createArtisanId();assert.match(a,/^[a-f0-9]{32}$/);assert.notEqual(a,b);
});

// Testes da seleção por nome, sem usar o Firebase real.
test('Seleção de artesã: só sugere ativas, busca por acento e exige clique para associar',()=>{
 const h=hooks();let publish,selected,unresolved;const c=cloud();
 const Picker=load('src/components/ArtisanPicker.tsx',{react:h.react,'react/jsx-runtime':jsx,'../services/artisans':{...c.service,subscribeToArtisans:next=>{publish=next;return()=>{}}}},{setTimeout:()=>1,clearTimeout(){}}).ArtisanPicker;
 const props={value:null,disabled:false,onChange:value=>{selected=value},onUnresolvedChange:value=>{unresolved=value}};
 const render=()=>h.render(Picker,props);render();publish([{...sample,id:'active',name:'Cecília',active:true},{...sample,id:'inactive',name:'Cecília desativada',active:false}]);let tree=render();
 nodes(tree).find(n=>n.props?.id==='piece-artisan-search').props.onChange({target:{value:'cecilia'}});tree=render();assert.equal(unresolved,true);assert.equal(selected,undefined);
 const list=nodes(tree).find(n=>n.type==='ul');const choices=nodes(list).filter(n=>n.type==='button');assert.equal(choices.length,1);choices[0].props.onClick();assert.equal(selected.id,'active');assert.equal(selected.name,'Cecília');assert.equal(unresolved,false);
});
