const test=require('node:test');const assert=require('node:assert/strict');
const {load,hooks,jsx,nodes,text}=require('./helpers.cjs');
function source(){const listeners=[];const sdk={collection:(_db,name)=>({collection:name}),doc:(_db,name,id)=>({collection:name,id}),where:(field,operator,value)=>({field,operator,value}),query:(ref,...constraints)=>({...ref,constraints}),onSnapshot:(ref,options,next,error)=>{const listener={ref,next,error,stopped:false};listeners.push(listener);return()=>{listener.stopped=true}}};
 const service=load('src/services/publicArtisans.ts',{'firebase/firestore':sdk,'./firebase':{requireDatabase:()=>({})}},{setTimeout:()=>1,clearTimeout(){}});
 const emit=(index,data,{cache=false,pending=false,exists=true}={})=>{const item=listeners[index];item.next(item.ref.id?{metadata:{fromCache:cache,hasPendingWrites:pending},id:item.ref.id,exists:()=>exists,data:()=>data}:{metadata:{fromCache:cache,hasPendingWrites:pending},docs:data.map(value=>({id:value.id,data:()=>value}))})};return{service,listeners,emit};
}
const author={id:'author-id',name:'Maria atual',photoData:'',presentation:'Apresentação',active:true};
const piece={id:'piece',name:'Bolsa',description:'Descrição',createdAt:1,photoData:'test-photo',price:'R$ 85,00',artisanId:'author-id',artisanName:'Nome antigo'};
test('Perfis públicos: consulta por ID deduplicada, sem enumeração; inválidos não consultam Firestore',()=>{
 const c=source();let results;const stop=c.service.subscribeToPublicProfiles(['author-id','author-id','bad/id','other'],x=>results=x);assert.equal(c.listeners.length,2);assert.equal(c.listeners[0].ref.id,'author-id');assert.equal(results['author-id'].status,'loading');stop();assert.ok(c.listeners.every(x=>x.stopped));
 for(const id of ['', 'a/b', '../admin', 'x'.repeat(129)])assert.equal(c.service.validArtisanId(id),false);
});
test('Perfis públicos: nome atual, desativação e campos públicos sem depender do produto',()=>{
 const c=source();let result;c.service.subscribeToPublicProfiles(['author-id'],x=>result=x);c.emit(0,{...author,email:'privado',createdBy:'admin',future:'unknown'});assert.equal(result['author-id'].profile.name,'Maria atual');assert.equal(result['author-id'].profile.email,undefined);assert.equal(result['author-id'].profile.createdBy,undefined);
 c.emit(0,{...author,name:'Nome corrigido',active:false});assert.equal(result['author-id'].profile.name,'Nome corrigido');assert.equal(result['author-id'].profile.active,false);assert.equal(piece.artisanName,'Nome antigo');
});
test('Perfis públicos: ausente, cache, erro e callback após desmontagem são tratados',()=>{
 const c=source();let result;c.service.subscribeToPublicProfiles(['author-id'],x=>result=x);c.emit(0,author,{cache:true});assert.equal(result['author-id'].status,'loading');c.emit(0,author,{pending:true});assert.equal(result['author-id'].status,'loading');c.emit(0,null,{exists:false});assert.equal(result['author-id'].status,'missing');c.listeners[0].error({code:'permission-denied'});assert.equal(result['author-id'].status,'error');assert.match(result['author-id'].message,/permissões/);
 let calls=0;const second=source();const stop=second.service.subscribeToPublicProfiles(['author-id'],()=>calls++);stop();const before=calls;second.emit(0,author);assert.equal(calls,before);
});
test('Lista pública: consulta active true e nunca inclui desativadas',()=>{
 const c=source();let profiles,caches=0;c.service.subscribeToActiveArtisans(x=>profiles=x,()=>{},()=>caches++);assert.equal(c.listeners[0].ref.constraints[0].field,'active');assert.equal(c.listeners[0].ref.constraints[0].value,true);
 c.emit(0,[author],{cache:true});assert.equal(caches,1);assert.equal(profiles,undefined);c.emit(0,[author,{...author,id:'off',active:false}]);assert.equal(profiles.length,1);
});
function authorship(){const c=source();return load('src/components/ProductAuthorship.tsx',{'react/jsx-runtime':jsx,'../services/publicArtisans':c.service,'./PublicLink':{PublicLink:'PublicLink'}}).ProductAuthorship;}
test('Autoria: produto sem associação não mostra campo nem inventa autora',()=>{const Component=authorship();assert.equal(Component({piece:{...piece,artisanId:undefined,artisanName:undefined}}),null);assert.equal(Component({piece:{...piece,artisanId:undefined}}),null);});
test('Autoria: nome atual e link estável nos produtos de artesã ativa ou desativada',()=>{
 const Component=authorship();for(const active of [true,false]){const tree=Component({piece,profiles:{'author-id':{status:'ready',profile:{...author,active}}}});assert.match(text(tree),/Maria atual/);assert.doesNotMatch(text(tree),/Nome antigo/);const link=nodes(tree).find(x=>x.type==='PublicLink');assert.equal(link.props.href,'/artesas/author-id');}
});
test('Autoria: registro inexistente mantém nome histórico sem link quebrado; inválido não cria URL',()=>{
 const Component=authorship();let tree=Component({piece,profiles:{'author-id':{status:'missing'}}});assert.match(text(tree),/Nome antigo/);assert.equal(nodes(tree).find(x=>x.type==='PublicLink'),undefined);
 tree=Component({piece:{...piece,artisanId:'bad/id'}});assert.equal(nodes(tree).find(x=>x.type==='PublicLink'),undefined);
});
function portfolio(){const h=hooks();const validation=load('src/services/productValidation.ts',{});const view=load('src/services/catalogView.ts',{'./productValidation':validation});const c=source();const modules=load('src/screens/ArtisanPortfolioScreen.tsx',{react:h.react,'react/jsx-runtime':jsx,'../components/PublicLink':{PublicLink:'PublicLink'},'../components/CatalogProductCard':{CatalogProductCard:'Card'},'../components/ArtisanAvatar':{ArtisanAvatar:'Avatar'},'../components/PublicIntro':{PublicIntro:'Intro'},'../components/BananaLeafDecoration':{BananaLeafDecoration:'Leaf'},'../services/catalogView':view,'../services/productDetails':load('src/services/productDetails.ts',{'./institutionalPhone':load('src/services/institutionalPhone.ts',{})}),'../services/publicArtisans':c.service,'lucide-react':{},'../public-artisans.css':{}});return{...modules,h};}

test('Portfólio: ID permanente, artesã desativada e cartões reais somente das peças associadas',()=>{
 const p=portfolio(),published=[piece,{...piece,id:'other',artisanId:'other'},{...piece,id:'unknown',artisanId:undefined},{...piece,id:'archived',archived:true}];assert.equal(p.portfolioProducts(published,'author-id').length,1);
 for(const active of[true,false]){const tree=p.h.render(p.ArtisanPortfolioScreen,{artisanId:'author-id',profiles:{'author-id':{status:'ready',profile:{...author,active}}},pieces:published,catalogReady:true,navigate(){},onRetry(){}});assert.equal(nodes(tree).filter(n=>n.type==='Card').length,1);assert.match(text(tree),/Maria atual/);assert.doesNotMatch(text(tree),/Desativada|Ativa/);}
});
test('Portfólio: vazio, perfil ausente, erro e carregamento são distintos',()=>{const p=portfolio(),base={artisanId:'author-id',pieces:[],catalogReady:true,navigate(){},onRetry(){}};let tree=p.h.render(p.ArtisanPortfolioScreen,{...base,profiles:{'author-id':{status:'ready',profile:author}}});assert.match(text(tree),/novas criações estarão disponíveis/);tree=p.h.render(p.ArtisanPortfolioScreen,{...base,profiles:{'author-id':{status:'missing'}}});assert.match(text(tree),/Portfólio não encontrado/);assert.equal(nodes(tree).find(n=>n.type==='Card'),undefined);tree=p.h.render(p.ArtisanPortfolioScreen,{...base,profiles:{'author-id':{status:'error',message:'Sem conexão'}}});assert.match(text(tree),/Sem conexão/);tree=p.h.render(p.ArtisanPortfolioScreen,{...base,profiles:{}});assert.match(text(tree),/Carregando portfólio/);});
test('Portfólio: falha ou falta de confirmação do catálogo não apresenta peças antigas',()=>{const p=portfolio();for(const status of ['Carregando peças','Falha de conexão']){const tree=p.h.render(p.ArtisanPortfolioScreen,{artisanId:'author-id',profiles:{'author-id':{status:'ready',profile:author}},pieces:[piece],catalogReady:false,catalogStatus:status,navigate(){},onRetry(){}});assert.equal(nodes(tree).find(n=>n.type==='Card'),undefined);assert.doesNotMatch(text(tree),/novas criações estarão disponíveis/);}});

test('Grade pública: autoria em cada cartão e contexto atualizado nos detalhes',()=>{
 const h=hooks();const Component=load('src/screens/PublicCatalogScreen.tsx',{react:{...h.react,useMemo:fn=>fn()},'react/jsx-runtime':jsx,'../components/PieceDetailModal':{PieceDetailModal:'PieceDetailModal'},'../components/CatalogProductCard':{CatalogProductCard:'CatalogProductCard'},'./PortfolioProductGrid':{PortfolioProductGrid:'PortfolioProductGrid'},'../catalog.css':{},'../components/PublicIntro':{PublicIntro:'Intro'},'../components/BananaLeafDecoration':{BananaLeafDecoration:'Decoration'},'../assets/fibrarte-symbol-flat.png':'symbol.png','../services/catalogView':load('src/services/catalogView.ts',{'./productValidation':load('src/services/productValidation.ts',{})}),'lucide-react':{Search:'Search'}},{document:{activeElement:null}}).CatalogPage;
 const profiles={'author-id':{status:'ready',profile:author}};const props={pieces:[piece],contactPhone:'',profiles,navigate(){}};const render=()=>h.render(Component,props);let tree=render();assert.equal(nodes(tree).find(x=>x.type==='CatalogProductCard').props.profiles,profiles);nodes(tree).find(x=>x.type==='CatalogProductCard').props.onDetails();tree=render();assert.equal(nodes(tree).find(x=>x.type==='PieceDetailModal').props.profiles,profiles);
});
test('Links públicos: navegação preserva modificadores para abrir nova aba',()=>{
 const Component=load('src/components/PublicLink.tsx',{'react/jsx-runtime':jsx}).PublicLink;let visited,prevented=0;const link=Component({href:'/artesas/author-id',navigate:path=>visited=path,children:'Maria'});
 link.props.onClick({button:0,ctrlKey:true,preventDefault(){prevented++}});assert.equal(visited,undefined);link.props.onClick({button:0,preventDefault(){prevented++}});assert.equal(visited,'/artesas/author-id');assert.equal(prevented,1);
});

test('Detalhes do produto: reutilizam a mesma autoria atual e navegação',()=>{
 const h=hooks();const Component=load('src/components/PieceDetailModal.tsx',{react:h.react,'react/jsx-runtime':jsx,'./ProductAuthorship':{ProductAuthorship:'ProductAuthorship'},'lucide-react':{}}).PieceDetailModal;
 const profiles={'author-id':{status:'ready',profile:author}};let closed=0,path;const tree=h.render(Component,{piece,profiles,navigate:value=>path=value,onClose:()=>closed++});
 const credit=nodes(tree).find(x=>x.type==='ProductAuthorship');assert.equal(credit.props.profiles,profiles);credit.props.navigate('/artesas/author-id');assert.equal(closed,1);assert.equal(path,'/artesas/author-id');
});
