const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {load, hooks, jsx, nodes, text, fakeBrowser} = require('./helpers.cjs');
function app(initial = '/', restored = {status: 'signed-out'}, options = {}) {
  const h = hooks(), browser = fakeBrowser(initial);
  const navigation = load('src/navigation.ts', {react: h.react}, {window: browser});
  let notify, observerCalls = 0, stopped = 0, logoutCalls = 0, productSubscriptions = 0;
  const mocks = {react: h.react, 'react/jsx-runtime': jsx, './navigation': navigation, './services/productDetails':load('src/services/productDetails.ts',{'./institutionalPhone':load('src/services/institutionalPhone.ts',{})}), './components/PublicLink': {PublicLink:'PublicLink'}, './services/publicArtisans': {subscribeToPublicProfiles: (_ids,next) => {next({}); return () => {}; }},
    './services/products': {saveProductToCloud: async () => {}, deleteProductFromCloud: async () => {}},
    './services/adminAuth': {observeAdminSession: callback => {
      notify = callback; observerCalls++; callback(restored); return () => {stopped++;};
    }, logoutAdministrator: async () => {logoutCalls++; notify({status: 'signed-out'});}, authErrorMessage: () => 'Falha de conexão'},
    './services/firebase': {isFirebaseConfigured: () => true, describeDataError: () => 'Falha de conexão', WRITE_BLOCKED_MESSAGE: 'Escritas bloqueadas',
      subscribeToProducts: next => {productSubscriptions++; next(options.products || []); return () => {};}, subscribeToStoreSettings: () => () => {},
      saveProductToCloud: async () => {throw Error('Blocked');}, deleteProductFromCloud: async () => {throw Error('Blocked');},
      saveStoreSettingsToCloud: async () => {throw Error('Blocked');}}
  };
  mocks['./services/bulkArchive'] = {archiveProductsInGroups:async()=>({archived:[],remaining:[],unknown:[]})};
  mocks['./components/DevelopmentPreview'] = {DevelopmentPreview:'DevelopmentPreview'};
  mocks['./components/AdminLayout'] = {AdminLayout:'AdminLayout'};
  mocks['./components/CatalogChrome'] = {CatalogHeader:'CatalogHeader', CatalogFooter:'CatalogFooter'};
  for (const name of ['Header', 'AdminLoginScreen']) mocks['./components/' + name] = {[name]: name};
  for (const name of ['ManageScreen', 'AdminHomeScreen', 'AdminSettingsScreen', 'RegisterPieceScreen', 'AdminScreen', 'PublicCatalogScreen', 'PublicProductScreen', 'ArtisansScreen', 'PublicArtisansScreen', 'ArtisanPortfolioScreen', 'PortfoliosScreen', 'TrashScreen']) mocks['./screens/' + name] = {[name]: name};
  mocks['./services/catalogView']=load('src/services/catalogView.ts',{'./productValidation':load('src/services/productValidation.ts',{})});
  const App = load('src/App.tsx', mocks, {__env: {DEV:Boolean(options.dev)}, window: browser, document: {title: ''}, setTimeout: () => 1, clearTimeout() {}}).App;
  const render = () => h.render(App,options.props);
  const settle = () => {let tree; for (let i=0;i<4;i++) tree=render(); return tree;};
  return {browser, render, settle, get productSubscriptions(){return productSubscriptions;}, notify: state => notify(state), get observerCalls(){return observerCalls;}, get stopped(){return stopped;}, get logoutCalls(){return logoutCalls;}};
}
const find = (tree, type) => nodes(tree).find(n => n.type === type);
const authorized = {status: 'authorized', email: 'admin@example.invalid'};

test('Rotas. Catálogo não observa autenticação, não mostra conta ou login', () => {
  const a = app('/', authorized), tree = a.settle();
  assert.ok(find(tree, 'PublicCatalogScreen')); assert.equal(find(tree, 'AdminLoginScreen'), undefined);
  assert.equal(a.observerCalls, 0); assert.doesNotMatch(text(tree), /admin@example|Área administrativa|Encerrar sessão/);
  assert.ok(find(tree, 'CatalogHeader')); assert.equal(find(tree, 'Header'), undefined);
});
test('Rotas. Parâmetro legado não abre login dentro do catálogo', () => {
  const a = app('/?modo=gestao'), tree = a.settle();
  assert.ok(find(tree, 'PublicCatalogScreen')); assert.equal(find(tree, 'AdminLoginScreen'), undefined);
});
test('Rotas. /admin abre a página de login e não carrega o catálogo', () => {
  const a = app('/admin'), tree = a.settle();
  assert.ok(find(tree, 'AdminLoginScreen')); assert.equal(find(tree, 'PublicCatalogScreen'), undefined);
});
for (const status of ['signed-out','unauthorized','error']) {
  test('Rotas. Painel redireciona sessão ' + status + ' sem renderizar gestão', () => {
    const a = app('/admin/painel', {status}), tree = a.settle();
    assert.equal(a.browser.location.pathname, '/admin'); assert.ok(find(tree, 'AdminLoginScreen'));
    assert.equal(find(tree, 'ManageScreen'), undefined);
  });
}
test('Rotas. Sessão em restauração aguarda servidor sem redirecionar indevidamente', () => {
  const a = app('/admin/painel', {status: 'checking'}); let tree = a.settle();
  assert.equal(a.browser.location.pathname, '/admin/painel'); assert.match(text(tree), /Verificando sessão e autorização/);
  assert.equal(find(tree, 'ManageScreen'), undefined);
  a.notify(authorized); tree = a.settle(); assert.ok(find(tree,'ManageScreen'));
});
test('Rotas. Login e sessão restaurada em /admin redirecionam ao painel', () => {
  const a = app('/admin'); let tree = a.settle();
  a.notify(authorized); find(tree, 'AdminLoginScreen').props.onSuccess(); tree = a.settle();
  assert.equal(a.browser.location.pathname, '/admin/painel'); assert.ok(find(tree, 'AdminHomeScreen'));
  const restored = app('/admin', authorized); assert.ok(find(restored.settle(), 'AdminHomeScreen'));
});
test('Rotas. Sair redireciona a /admin; Voltar não expõe painel protegido', async () => {
  const a = app('/admin/painel', authorized); let tree = a.settle();
  await find(tree, 'AdminLayout').props.onLogout(); tree = a.settle();
  assert.equal(a.logoutCalls, 1); assert.equal(a.browser.location.pathname, '/admin');
  assert.ok(find(tree, 'AdminLoginScreen')); a.browser.history.back();
  assert.equal(find(a.settle(), 'ManageScreen'), undefined);
});
test('Rotas. Navegação entre catálogo, login e painel respeita Voltar e Avançar', () => {
  const h = hooks(), browser = fakeBrowser('/');
  const nav = load('src/navigation.ts', {react:h.react}, {window:browser});
  const render = () => h.render(nav.useAppRoute);
  let r = render(); r.navigate('/admin'); r = render(); assert.equal(r.route.page, 'login');
  r.navigate('/admin/painel'); r = render(); assert.equal(r.route.page, 'panel');
  browser.history.back(); assert.equal(render().route.page, 'login');
  browser.history.back(); assert.equal(render().route.page, 'catalog');
  browser.history.forward(); assert.equal(render().route.page, 'login');
});
test('Rotas. Subtelas existentes têm histórico; edição direta preserva identidade', () => {
  const h = hooks(), browser = fakeBrowser('/admin/painel');
  const nav = load('src/navigation.ts', {react:h.react}, {window:browser});
  assert.equal(nav.resolveRoute('/artesas').page, 'artisans');
  assert.equal(nav.resolveRoute('/artesas/qualquer').page, 'portfolio');
  const encoded = nav.screenPath('register', 'peça / especial');
  const url = new URL(encoded, 'http://test.invalid');
  assert.equal(nav.resolveRoute(url.pathname,url.search).editId, 'peça / especial');
  const a = app('/admin/painel?tela=relatorios', authorized); assert.ok(find(a.settle(),'AdminSettingsScreen'));
});
test('Hospedagem. Rewrite SPA aponta para index.html para links diretos', () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname,'../vercel.json'),'utf8'));
  assert.ok(config.rewrites.some(rule => rule.source === '/(.*)' && rule.destination === '/index.html'));
});

test('Catálogo. Header público real não contém botões ou links administrativos', () => {
  const Header = load('src/components/Header.tsx', {
    react: {}, 'react/jsx-runtime': jsx, '../assets/fibrarte-wordmark.svg': 'logo.webp', 'lucide-react': {}
  }).Header;
  const tree = Header({currentScreen: 'showcase', onNavigate() {}, onLock() {}});
  assert.equal(nodes(tree).filter(n => n.type === 'button').length, 0);
  assert.equal(nodes(tree).filter(n => n.type === 'a').length, 0);
});
test('Links diretos. Manifesto, ícone e service worker usam caminhos absolutos', () => {
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  assert.match(html, /href="\/manifest.webmanifest"/);
  assert.match(html, /register\('\/sw.js'\)/);
  assert.doesNotMatch(html, /href="\.\//);
});

test('Rotas. Artesãs exige autorização e mantém histórico separado das páginas públicas',()=>{
 for(const state of [{status:'signed-out'},{status:'unauthorized'},authorized]){
  const a=app('/admin/painel?tela=artesas',state);const tree=a.settle();assert.equal(Boolean(find(tree,'ArtisansScreen')),state.status==='authorized');
 }
 const h=hooks(),browser=fakeBrowser('/admin/painel');const nav=load('src/navigation.ts',{react:h.react},{window:browser});
 assert.equal(nav.screenPath('artisans'),'/admin/painel?tela=artesas');assert.equal(nav.resolveRoute('/artesas').page,'artisans');
 const read=()=>h.render(nav.useAppRoute);let route=read();route.navigate(nav.screenPath('artisans'));assert.equal(read().route.screen,'artisans');browser.history.back();assert.equal(read().route.screen,'manage');browser.history.forward();assert.equal(read().route.screen,'artisans');
});

test('Rotas públicas: lista e portfólio não exigem login nem exibem gestão',()=>{
 for(const [url,component] of [['/artesas','PublicArtisansScreen'],['/artesas/permanent-id','ArtisanPortfolioScreen', 'PortfoliosScreen', 'TrashScreen']]){
  const a=app(url,{status:'signed-out'}),tree=a.settle();assert.ok(find(tree,component));assert.equal(a.observerCalls,0);assert.equal(find(tree,'ManageScreen'),undefined);assert.equal(find(tree,'AdminLoginScreen'),undefined);
 }
});
test('Rotas públicas: ID estável, caminho inválido, atualização e histórico',()=>{
 const h=hooks(),browser=fakeBrowser('/artesas/permanent-id');const nav=load('src/navigation.ts',{react:h.react},{window:browser});const read=()=>h.render(nav.useAppRoute);
 assert.equal(read().route.artisanId,'permanent-id');assert.equal(nav.resolveRoute('/artesas/permanent-id').page,'portfolio');
 for(const url of ['/artesas/a/b','/artesas/%2F','/artesas/'+ 'a'.repeat(129)])assert.equal(nav.resolveRoute(url).page,'not-found');
 read().navigate('/artesas');assert.equal(read().route.page,'artisans');read().navigate('/');assert.equal(read().route.page,'catalog');browser.history.back();assert.equal(read().route.page,'artisans');browser.history.back();assert.equal(read().route.artisanId,'permanent-id');browser.history.forward();assert.equal(read().route.page,'artisans');
});

test('Rotas. Seção Portfólios exige autorização e restaura por link direto',()=>{
 for(const state of [{status:'signed-out'},{status:'unauthorized'},authorized]){const a=app('/admin/painel?tela=portfolios',state),tree=a.settle();assert.equal(Boolean(find(tree,'PortfoliosScreen')),state.status==='authorized');}
 const nav=load('src/navigation.ts',{react:hooks().react});assert.equal(nav.screenPath('portfolios'),'/admin/painel?tela=portfolios');assert.equal(nav.resolveRoute('/admin/painel','?tela=portfolios').screen,'portfolios');
});

test('Rotas. Lixeira protegida, link direto e retorno ao painel',()=>{
 for(const state of [{status:'signed-out'},{status:'unauthorized'},authorized]){const a=app('/admin/painel?tela=lixeira',state),tree=a.settle();assert.equal(Boolean(find(tree,'TrashScreen')),state.status==='authorized');}
 const nav=load('src/navigation.ts',{react:hooks().react});assert.equal(nav.screenPath('trash'),'/admin/painel?tela=lixeira');assert.equal(nav.resolveRoute('/admin/painel','?tela=lixeira').screen,'trash');
});

test('D2. Rota direta pública, ID inválido e histórico',()=>{
 const h=hooks(),browser=fakeBrowser('/produtos/permanent-id'),nav=load('src/navigation.ts',{react:h.react},{window:browser});const read=()=>h.render(nav.useAppRoute);
 assert.equal(read().route.productId,'permanent-id');assert.equal(read().route.page,'product');
 for(const path of ['/produtos/a/b','/produtos/%2F','/produtos/'+ 'a'.repeat(129)])assert.equal(nav.resolveRoute(path).page,'not-found');
 read().navigate('/');read().navigate('/produtos/another');browser.history.back();assert.equal(read().route.page,'catalog');browser.history.forward();assert.equal(read().route.productId,'another');
 const tree=app('/produtos/permanent-id').settle();assert.ok(find(tree,'PublicProductScreen'));assert.ok(find(tree,'CatalogHeader'));assert.ok(find(tree,'CatalogFooter'));assert.equal(find(tree,'AdminLoginScreen'),undefined);
});

test('D3. Início e configurações têm links próprios e continuam protegidos',()=>{
 const nav=load('src/navigation.ts',{react:hooks().react});for(const [screen,view,component] of [['home','inicio','AdminHomeScreen'],['settings','configuracoes','AdminSettingsScreen']]){assert.equal(nav.screenPath(screen),'/admin/painel?tela='+view);assert.equal(nav.resolveRoute('/admin/painel','?tela='+view).screen,screen);for(const state of [{status:'signed-out'},{status:'unauthorized'},authorized]){const tree=app('/admin/painel?tela='+view,state).settle();assert.equal(Boolean(find(tree,component)),state.status==='authorized');assert.equal(Boolean(find(tree,'AdminLayout')),state.status==='authorized');}}
});

test('D9. Interfaces normais ignoram os antigos parâmetros de demonstração e moldura',()=>{for(const suffix of ['?demo=1','?preview=celular','?demo=1&preview=celular']){const a=app('/admin/painel'+suffix,authorized);const tree=a.settle();assert.ok(find(tree,'ManageScreen'));assert.equal(find(tree,'ManageScreen').props.previewOnly,false);assert.equal(find(tree,'DevelopmentPreview'),undefined);}});

test('D9. Navegação administrativa acompanha Voltar e Avançar sem trocar autenticação',()=>{const a=app('/admin/painel?tela=inicio',authorized);let tree=a.settle();find(tree,'AdminLayout').props.onNavigate('manage');tree=a.settle();assert.ok(find(tree,'ManageScreen'));find(tree,'AdminLayout').props.onNavigate('settings');assert.ok(find(a.settle(),'AdminSettingsScreen'));a.browser.history.back();assert.ok(find(a.settle(),'ManageScreen'));a.browser.history.forward();assert.ok(find(a.settle(),'AdminSettingsScreen'));assert.equal(a.observerCalls,1);});
test('D4. Edição e retorno mantêm busca, filtro, carregamento progressivo e rolagem',()=>{const product={id:'p',name:'Cesto',createdAt:1,updatedAt:1,priceCents:1000};const a=app('/admin/painel',authorized,{products:[product]});let t=a.settle();const state={search:'cesto',artisan:'a',page:2,mobileLimit:40,filtersOpen:true};find(t,'ManageScreen').props.onViewStateChange(state);t=a.settle();find(t,'ManageScreen').props.onEditPiece(product);t=a.settle();assert.ok(find(t,'RegisterPieceScreen'));find(t,'RegisterPieceScreen').props.onNavigate('manage');t=a.settle();assert.equal(find(t,'ManageScreen').props.viewState.search,'cesto');assert.equal(find(t,'ManageScreen').props.viewState.mobileLimit,40);});
test('D5. Navegação protege alterações ao usar links internos',()=>{const h=hooks(),browser=fakeBrowser('/admin/painel?tela=cadastro');const nav=load('src/navigation.ts',{react:h.react},{window:browser});let pending;browser.fibrarteLeaveGuard=proceed=>{pending=proceed;return true;};const read=()=>h.render(nav.useAppRoute);read().navigate('/admin/painel');assert.equal(read().route.screen,'register');pending();assert.equal(read().route.screen,'manage');});
test('D6. Cadastro e edição de artesãs têm URLs protegidas e acompanham Voltar/Avançar',()=>{const a=app('/admin/painel?tela=artesas',authorized);let t=a.settle();find(t,'ArtisansScreen').props.onOpenForm();t=a.settle();assert.equal(find(t,'ArtisansScreen').props.formAction,'create');a.browser.history.back();assert.equal(find(a.settle(),'ArtisansScreen').props.formAction,undefined);find(a.settle(),'ArtisansScreen').props.onOpenForm('artisan-fixed');t=a.settle();assert.equal(find(t,'ArtisansScreen').props.editingId,'artisan-fixed');assert.equal(find(t,'ArtisansScreen').props.formAction,'edit');});
test('D7.1. Todas as páginas públicas usam cabeçalho/rodapé atuais e seleção de Artesãs',()=>{for(const path of ['/','/produtos/p','/artesas','/artesas/a']){const t=app(path).settle();assert.ok(find(t,'CatalogFooter'));const header=find(t,'CatalogHeader');assert.ok(header);assert.equal(header.props.section,path.startsWith('/artesas')?'artisans':'catalog');assert.equal(find(t,'AdminLayout'),undefined);}});
test('D9. Atualizar página interna autenticada preserva a seção e não retorna ao início',()=>{for(const [view,component]of [['configuracoes','AdminSettingsScreen'],['portfolios','PortfoliosScreen'],['lixeira','TrashScreen'],['artesas','ArtisansScreen']]){const a=app('/admin/painel?tela='+view,authorized);assert.ok(find(a.settle(),component));assert.equal(a.browser.location.search,'?tela='+view);}});
