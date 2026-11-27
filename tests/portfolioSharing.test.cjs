const test=require('node:test');const assert=require('node:assert/strict');
const {load,hooks,jsx,nodes,text}=require('./helpers.cjs');
const paths={validArtisanId:id=>/^[A-Za-z0-9_-]{1,128}$/.test(id),portfolioPath:id=>'/artesas/'+encodeURIComponent(id)};
function sharing(navigator={},document={}){return load('src/services/portfolioSharing.ts',{'./publicArtisans':paths},{navigator,document});}
test('Links de portfólio: raiz pública, ID permanente, HTTPS preservado e sem caminho administrativo',()=>{
 const service=sharing();assert.equal(service.publicPortfolioUrl('https://fibrarte-desenvolvimento.web.app/admin/painel?tela=relatorios'),'https://fibrarte-desenvolvimento.web.app/');
 assert.equal(service.publicPortfolioUrl('https://fibrarte-desenvolvimento.web.app','fixed-id'),'https://fibrarte-desenvolvimento.web.app/artesas/fixed-id');
 assert.equal(service.publicPortfolioUrl('http://192.168.0.9:3101','fixed-id'),'http://192.168.0.9:3101/artesas/fixed-id');
 for(const id of ['','a/b','../admin','a'.repeat(129)])assert.throws(()=>service.publicPortfolioUrl('https://example.invalid',id));assert.throws(()=>service.publicPortfolioUrl('javascript:alert(1)'));assert.throws(()=>service.publicPortfolioUrl('https://user:password@example.invalid'));
});
test('Links locais: limitações explícitas para computador e Wi-Fi, sem inventar HTTPS',()=>{
 const s=sharing();assert.match(s.linkAvailability('http://127.0.0.1:3100'),/neste computador/);assert.match(s.linkAvailability('http://192.168.0.9:3101'),/mesma rede/);assert.equal(s.linkAvailability('https://fibrarte-desenvolvimento.web.app'),'');
});
test('Cópia: confirma somente depois do Clipboard API resolver',async()=>{
 let copied,resolve;const s=sharing({clipboard:{writeText:url=>{copied=url;return new Promise(done=>resolve=done)}}});let done=false;const task=s.copyPortfolioLink('https://example.invalid/').then(()=>done=true);assert.equal(done,false);resolve();await task;assert.equal(done,true);assert.equal(copied,'https://example.invalid/');
});
function fallback(accepted=true){let removed=false,focused=false,selected=false,range=false,element;const document={activeElement:{focus(){focused=true}},createElement(){element={style:{},select(){selected=true},setSelectionRange(){range=true},remove(){removed=true}};return element},body:{appendChild(){}},execCommand:command=>{assert.equal(command,'copy');return accepted}};return{document,get state(){return{removed,focused,selected,range,value:element.value}}};}
test('Cópia em HTTP local: fallback preserva foco, limpa elemento e copia o endereço correto',async()=>{
 const f=fallback();const s=sharing({},f.document);await s.copyPortfolioLink('http://192.168.0.9:3101/artesas/id');assert.equal(f.state.value,'http://192.168.0.9:3101/artesas/id');assert.equal(f.state.removed,true);assert.equal(f.state.focused,true);assert.equal(f.state.selected,true);
});
test('Cópia negada: tenta fallback, falha compreensível e não confirma sucesso',async()=>{
 const f=fallback(false);const s=sharing({clipboard:{writeText:async()=>{throw Error('denied')}}},f.document);await assert.rejects(s.copyPortfolioLink('https://example.invalid/'),/copiar automaticamente/);assert.equal(f.state.removed,true);
});
test('Compartilhamento: nativo recebe somente título público e URL estável',async()=>{
 let payload;const s=sharing({share:async data=>{payload=data},canShare:()=>true});assert.equal(s.supportsPortfolioShare('https://example.invalid/'),true);assert.equal(await s.sharePortfolioLink('https://example.invalid/artesas/id','Fibrarte — Maria'),'shared');assert.equal(payload.url,'https://example.invalid/artesas/id');assert.equal(payload.title,'Fibrarte — Maria');assert.deepEqual(Object.keys(payload).sort(),['title','url']);
});
test('Compartilhamento: cancelamento não vira sucesso e erro não é ocultado',async()=>{
 const s=sharing({share:async()=>{throw {name:'AbortError'}}});assert.equal(await s.sharePortfolioLink('https://example.invalid/','Title'),'cancelled');const failed=sharing({share:async()=>{throw {name:'NotAllowedError'}}});await assert.rejects(failed.sharePortfolioLink('https://example.invalid/','Title'),/Copiar link/);
});
test('Compartilhamento: navegador sem suporte utiliza cópia; canShare falso não abre o seletor',async()=>{
 let copied,shared=0;const s=sharing({canShare:()=>false,share:async()=>shared++,clipboard:{writeText:async url=>{copied=url}}});assert.equal(await s.sharePortfolioLink('https://example.invalid/','Title'),'copied');assert.equal(copied,'https://example.invalid/');assert.equal(shared,0);
});
test('Ações de link: mensagem só após cópia, bloqueio de clique duplo e fallback manual no erro',async()=>{
 const h=hooks();let resolve,calls=0;const Component=load('src/components/PortfolioLinkActions.tsx',{react:h.react,'react/jsx-runtime':jsx,'../services/portfolioSharing':{copyPortfolioLink:()=>{calls++;return new Promise(done=>resolve=done)},supportsPortfolioShare:()=>false} }).PortfolioLinkActions;
 const render=()=>h.render(Component,{url:'https://example.invalid/',title:'Fibrarte'});let tree=render();const button=nodes(tree).find(n=>n.type==='button');const pending=button.props.onClick();await button.props.onClick();assert.equal(calls,1);tree=render();assert.doesNotMatch(text(tree),/Link copiado/);resolve();await pending;tree=render();assert.match(text(tree),/Link copiado/);const visual=nodes(tree).find(n=>n.type==='a');assert.equal(visual.props.href,'https://example.invalid/');assert.equal(visual.props.target,'_blank');
 const failHooks=hooks();const Failed=load('src/components/PortfolioLinkActions.tsx',{react:failHooks.react,'react/jsx-runtime':jsx,'../services/portfolioSharing':{copyPortfolioLink:async()=>{throw Error('Não foi possível copiar')},supportsPortfolioShare:()=>false}}).PortfolioLinkActions;let failedTree=failHooks.render(Failed,{url:'https://example.invalid/artesas/id',title:'Title'});await nodes(failedTree).find(n=>n.type==='button').props.onClick();failedTree=failHooks.render(Failed,{url:'https://example.invalid/artesas/id',title:'Title'});assert.match(text(failedTree),/Não foi possível copiar/);assert.equal(nodes(failedTree).find(n=>n.type==='input').props.value,'https://example.invalid/artesas/id');
});
test('Exportações antigas reutilizam o cartão de Configurações e não duplicam materiais da D7',()=>{
 const h=hooks();const Screen=load('src/screens/AdminScreen.tsx',{'react/jsx-runtime':jsx,'../components/CatalogDataExportCard':{CatalogDataExportCard:'ExportCard'}}).AdminScreen;
 const tree=h.render(Screen,{allPieces:[]});assert.equal(tree.type,'ExportCard');assert.equal(tree.props.ready,true);assert.doesNotMatch(text(tree),/QR Code|Imprimir|Backup completo/);
});

test('Preparação HTTPS: configuração de hospedagem isolada e atualização direta de rotas',()=>{
 const fs=require('node:fs');const config=JSON.parse(fs.readFileSync('firebase.hosting.development.json','utf8'));assert.deepEqual(config.hosting.map(site=>site.site).sort(),['fibrarte-desenvolvimento','fibrartecatalogo']);for(const site of config.hosting){assert.equal(site.public,'dist');assert.ok(site.rewrites.some(rule=>rule.source==='**'&&rule.destination==='/index.html'));}assert.equal(config.firestore,undefined);
});
test('Preparação HTTPS: build recusa projeto diferente antes de compilar ou publicar',()=>{
 const {spawnSync}=require('node:child_process');const result=spawnSync(process.execPath,['scripts/build-development.mjs'],{env:{...process.env,VITE_FIREBASE_PROJECT_ID:'demo-not-allowed'},encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/Build interrompido/);
});
