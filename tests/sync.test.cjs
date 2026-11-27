const formBrowser={addEventListener(){},removeEventListener(){}};
const formMocks={'../components/CategoryPicker':{CategoryPicker:'CategoryPicker'},'../components/CatalogProductCard':{CatalogProductCard:'CatalogProductCard'},'../components/AdminPageHeader':{AdminPageHeader:'AdminPageHeader'},'../admin-form.css':{}};
const test = require('node:test');
const assert = require('node:assert/strict');

const { load, hooks, jsx, nodes, text, fakeBrowser } = require('./helpers.cjs');
function firebase(configured = true) {
  const listeners = [];
  let initialization = null;
  const sdk = {
    initializeFirestore: (_app, options) => { initialization = options; return {}; },
    memoryLocalCache: () => 'memory', collection: (_db, name) => ({ name }),
    doc: (_db, ...parts) => ({ name: parts.join('/') }),
    query: (ref, ...constraints) => ({...ref, constraints}), orderBy: () => ({}), where: (field, operator, value) => ({field, operator, value}),
    onSnapshot(ref, options, next, error) {
      const listener = { ref, options, next, error, stopped: false };
      listeners.push(listener); return () => { listener.stopped = true; };
    },
    getDocsFromServer: async () => ({ docs: [] })
  };
  const service = load('src/services/firebase.ts', {
    'firebase/app': { getApps: () => [], initializeApp: () => ({ options: { projectId: 'fibrarte-desenvolvimento' } }) },
    'firebase/firestore': sdk, './productValidation': load('src/services/productValidation.ts', {})
  }, { __env: configured ? { VITE_FIREBASE_PROJECT_ID: 'fibrarte-desenvolvimento', VITE_FIREBASE_API_KEY: 'mock' } : {} });
  return { service, listeners, get initialization() { return initialization; } };
}
function appHarness(configured = true, path = '/') {
  const cloud = firebase(configured), h = hooks();
  let timeoutCallback, sessionCallback;const timeouts=[];
  const browser = fakeBrowser(path);
  const navigation = load('src/navigation.ts', {react: h.react}, {window: browser});
  const mocks = { react: h.react, 'react/jsx-runtime': jsx, './services/firebase': cloud.service, './services/products': {saveProductToCloud: async () => {throw Error('Unauthorized');}, deleteProductFromCloud: async () => {throw Error('Unauthorized');}}, './navigation': navigation, './services/productDetails':load('src/services/productDetails.ts',{'./institutionalPhone':load('src/services/institutionalPhone.ts',{})}), './components/PublicLink': {PublicLink:'PublicLink'}, './services/publicArtisans': {subscribeToPublicProfiles: (_ids,next) => {next({}); return () => {}; }}, './services/adminAuth': { observeAdminSession: callback => { sessionCallback = callback; callback({status: path.startsWith('/admin') ? 'checking' : 'signed-out'}); return () => {}; }, logoutAdministrator: async () => {}, authErrorMessage: () => 'Falha de autenticação' }, 'lucide-react': { Lock: 'Lock' } };
  mocks['./services/bulkArchive'] = {archiveProductsInGroups:async()=>({archived:[],remaining:[],unknown:[]})};
  mocks['./components/DevelopmentPreview'] = {DevelopmentPreview:'DevelopmentPreview'};
  mocks['./components/AdminLayout'] = {AdminLayout:'AdminLayout'};
  mocks['./components/CatalogChrome'] = {CatalogHeader:'CatalogHeader', CatalogFooter:'CatalogFooter'};
  for (const name of ['Header', 'AdminLoginScreen']) mocks['./components/' + name] = { [name]: name };
  for (const name of ['ManageScreen', 'AdminHomeScreen', 'AdminSettingsScreen', 'RegisterPieceScreen', 'AdminScreen', 'PublicCatalogScreen', 'PublicProductScreen', 'ArtisansScreen', 'PublicArtisansScreen', 'ArtisanPortfolioScreen', 'PortfoliosScreen', 'TrashScreen']) mocks['./screens/' + name] = { [name]: name };
  mocks['./services/catalogView']=load('src/services/catalogView.ts',{'./productValidation':load('src/services/productValidation.ts',{})});
  const App = load('src/App.tsx', mocks, {
    // Legacy cache deliberately inaccessible: any accidental access fails the test.
    indexedDB: { open() { throw Error('Legacy cache must not be read'); } },
    window: browser, document: {title: 'Test'}, URLSearchParams,
    setTimeout: callback => { timeoutCallback = callback;timeouts.push(callback); return 1; }, clearTimeout: () => {}
  }).App;
  const render = () => h.render(App);
  render();
  return { ...cloud, browser, session: value => sessionCallback(value), timeout: () => timeouts.forEach(callback=>callback()), render, unmount: h.unmount, listener: cloud.listeners.find(l => l.ref.name === 'products') };
}
function emit(listener, products, fromCache = false, pending = false) {
  listener.next({ metadata: { fromCache, hasPendingWrites: pending },
    docs: products.map(p => ({ id: p.id, data: () => p })) });
}
const product = { id: 'real-test-id', name: 'Peça de teste', description: 'Descrição de teste', price: 'R$ 10,00', photoData: 'data:test', createdAt: 1 };
const catalog = tree => nodes(tree).find(n => n.type === 'PublicCatalogScreen' && n.props.ready);

test('1. Sem Firebase: estado explícito, nenhuma assinatura e nenhum exemplo', () => {
  const app = appHarness(false), tree = app.render();
  assert.match(text(tree), /Firebase não configurado/);
  assert.equal(app.listeners.length, 0); assert.equal(catalog(tree), undefined);
});
test('2. Resposta remota vazia é legítima e não escreve', () => {
  const app = appHarness(); emit(app.listener, []);
  assert.equal(catalog(app.render()).props.pieces.length, 0);
  assert.match(text(app.render()), /vazio confirmado/);
});
test('3. Produtos confirmados pelo servidor são exibidos', () => {
  const app = appHarness(); emit(app.listener, [product]);
  assert.equal(catalog(app.render()).props.pieces[0].id, product.id);
});
test('4. Cache antigo e escritas pendentes nunca são exibidos', () => {
  const app = appHarness(); emit(app.listener, [{ ...product, id: 'prod-1' }], true);
  assert.equal(catalog(app.render()), undefined);
  assert.match(text(app.render()), /cache não são exibidos/);
  emit(app.listener, [product], false, true); assert.equal(catalog(app.render()), undefined);
  assert.equal(app.initialization.localCache, 'memory');
});
test('5. Exclusão em outro dispositivo remove inclusive o último produto', () => {
  const app = appHarness(); emit(app.listener, [product]); emit(app.listener, []);
  assert.equal(catalog(app.render()).props.pieces.length, 0);
});
test('6. Configurações ausentes são um estado vazio confirmado, sem contato fictício', () => {
  const {service,listeners}=firebase();let settings;service.subscribeToStoreSettings(value=>settings=value);
  listeners[0].next({metadata:{fromCache:false,hasPendingWrites:false},exists:()=>false});
  assert.equal(settings.contactPhone,'');assert.equal(settings.storeName,'Fibrarte');
});

test('7. Permissão negada limpa dados e mostra falha distinta', () => {
  const app = appHarness(); emit(app.listener, [product]);
  app.listener.error({ code: 'permission-denied' });
  assert.equal(catalog(app.render()), undefined); assert.match(text(app.render()), /Sem permissão/);
});
test('8. Reinicialização não recupera catálogo da sessão anterior', () => {
  const first = appHarness(); emit(first.listener, [product]); first.unmount();
  assert.equal(first.listener.stopped, true);
  const second = appHarness(); assert.equal(catalog(second.render()), undefined);
  emit(second.listener, []); assert.equal(catalog(second.render()).props.pieces.length, 0);
});
test('9. Inicialização IndexedDB só prepara estrutura; nenhuma inserção', async () => {
  let closed = false;
  const db = load('src/services/db.ts', {}, { indexedDB: { open() {
    const request = {};
    queueMicrotask(() => { request.result = { close() { closed = true; } }; request.onsuccess(); });
    return request;
  } } });
  await db.initDatabase(); assert.equal(closed, true);
});
test('10. Falha no formulário preserva campos, permite retry e evita envio duplicado', async () => {
  const h = hooks();
  const Screen = load('src/screens/RegisterPieceScreen.tsx', {
    react: h.react, 'react/jsx-runtime': jsx, '../services/productValidation': load('src/services/productValidation.ts', {}), '../components/ArtisanPicker': { ArtisanPicker: 'ArtisanPicker' }, '../components/PhotoCapture': { PhotoCapture: 'PhotoCapture' }, ...formMocks,
    'lucide-react': {}, 'canvas-confetti': () => {}
  }, {window:formBrowser,document:{getElementById:()=>null}}).RegisterPieceScreen;
  let calls = 0, reject;
  const props = { editingProduct: product, onSavePiece: () => { calls++; return new Promise((_resolve, fail) => { reject = fail; }); } };
  const render = () => h.render(Screen, props);
  render(); let tree = render();
  const button = () => nodes(tree).find(n => n.type === 'button' && n.props['aria-label'] === 'Salvar alterações do produto');
  const pending = button().props.onClick(); await button().props.onClick(); assert.equal(calls, 1);
  reject(Error('Falha de conexão')); await pending; tree = render();
  assert.match(text(tree), /Falha de conexão/);
  assert.equal(nodes(tree).find(n => n.props?.id === 'piece-name').props.value, product.name);
  assert.equal(nodes(tree).find(n => n.type === 'PhotoCapture').props.photoData, product.photoData);
  assert.equal(button().props.disabled, false);
  const retry = button().props.onClick(); assert.equal(calls, 2);
  reject(Error('Sem permissão')); await retry; tree = render();
  assert.match(text(tree), /Sem permissão/); assert.doesNotMatch(text(tree), /Produto atualizado com sucesso/);
});
test('11. Falha de conexão não se apresenta como catálogo vazio; retry reassina', () => {
  const app = appHarness(); app.listener.error({code: 'unavailable'});
  let tree = app.render(); assert.match(text(tree), /Verifique a conexão/); assert.equal(catalog(tree), undefined);
  nodes(tree).find(n => n.type === 'PublicCatalogScreen').props.onRetry();
  app.render(); assert.equal(app.listener.stopped, true);
  assert.equal(app.listeners.filter(l => l.ref.name === 'products').length, 2);
});

test('12. Carregamento e timeout não são confundidos com catálogo vazio', () => {
  const app = appHarness();
  assert.match(text(app.render()), /Carregando catálogo do servidor/);
  app.timeout(); assert.match(text(app.render()), /Verifique a conexão/);
  assert.equal(catalog(app.render()), undefined);
});
test('13. Novo cadastro mantém ID entre tentativas e todos os campos após falha', async () => {
  const h = hooks(), ids = [];
  const Screen = load('src/screens/RegisterPieceScreen.tsx', {
    react: h.react, 'react/jsx-runtime': jsx, '../services/productValidation': load('src/services/productValidation.ts', {}), '../components/ArtisanPicker': { ArtisanPicker: 'ArtisanPicker' }, '../components/PhotoCapture': { PhotoCapture: 'PhotoCapture' }, ...formMocks,
    'lucide-react': {}, 'canvas-confetti': () => {}
  }, {window:formBrowser,document:{getElementById:()=>null}}).RegisterPieceScreen;
  const props = { onSavePiece: async product => { ids.push(product.id); throw Error('Conexão interrompida'); } };
  const render = () => h.render(Screen, props);
  render(); let tree = render();
  for (const [id, value] of [['piece-name', 'Nova peça'], ['piece-price', 'R$ 20,00'], ['piece-description', 'Descrição preenchida']])
    nodes(tree).find(n => n.props?.id === id).props.onChange({target: {value}});
  nodes(tree).find(n => n.type === 'PhotoCapture').props.onPhotoSelected('data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  tree = render();
  for (let i = 0; i < 2; i++) {
    await nodes(tree).find(n => n.props?.['aria-label'] === 'Salvar produto no catálogo').props.onClick();
    tree = render();
  }
  assert.equal(ids.length, 2); assert.equal(ids[0], ids[1]);
  assert.equal(nodes(tree).find(n => n.props?.id === 'piece-price').props.value, 'R$ 20,00');
  assert.equal(nodes(tree).find(n => n.props?.id === 'piece-description').props.value, 'Descrição preenchida');
  assert.equal(nodes(tree).find(n => n.type === 'PhotoCapture').props.photoData, 'data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
});
test('14. Formulário em modo protegido não chama gravação', async () => {
  const h = hooks(); let called = false;
  const Screen = load('src/screens/RegisterPieceScreen.tsx', {
    react: h.react, 'react/jsx-runtime': jsx, '../services/productValidation': load('src/services/productValidation.ts', {}), '../components/ArtisanPicker': { ArtisanPicker: 'ArtisanPicker' }, '../components/PhotoCapture': { PhotoCapture: 'PhotoCapture' }, ...formMocks,
    'lucide-react': {}, 'canvas-confetti': () => {}
  }, {window:formBrowser,document:{getElementById:()=>null}}).RegisterPieceScreen;
  const props = { writesDisabled: true, editingProduct: product, onSavePiece: async () => { called = true; } };
  h.render(Screen, props); const tree = h.render(Screen, props);
  const button = nodes(tree).find(n => n.props?.['aria-label'] === 'Salvar alterações do produto');
  assert.equal(button.props.disabled, true); await button.props.onClick(); assert.equal(called, false);
});

test('App auth. URL restrita não libera gestão sem autorização e revogação retira acesso', async () => {
  const app = appHarness(true, '/admin/painel');
  assert.equal(nodes(app.render()).find(n => n.type === 'ManageScreen'), undefined);
  app.session({status: 'authorized', email: 'admin@example.invalid'}); app.render();
  let tree = app.render(); assert.ok(nodes(tree).find(n => n.type === 'ManageScreen'));
  app.session({status: 'unauthorized'}); tree = app.render();
  assert.equal(nodes(tree).find(n => n.type === 'ManageScreen'), undefined);
});
test('App auth. Sair bloqueia imediatamente e callback antigo não reabre gestão', async () => {
  const app = appHarness(true, '/admin/painel');
  app.session({status: 'authorized', email: 'admin@example.invalid'}); app.render(); let tree = app.render();
  await nodes(tree).find(n => n.type === 'AdminLayout').props.onLogout();
  app.session({status: 'authorized', email: 'admin@example.invalid'}); app.render(); tree = app.render();
  assert.equal(nodes(tree).find(n => n.type === 'ManageScreen'), undefined);
});

test('Formulário. Atualização remota do mesmo ID não apaga o rascunho', () => {
  const h=hooks();
  const Screen=load('src/screens/RegisterPieceScreen.tsx',{
    react:h.react,'react/jsx-runtime':jsx,'../services/productValidation':load('src/services/productValidation.ts',{}),
    '../components/ArtisanPicker':{ArtisanPicker:'ArtisanPicker'},'../components/PhotoCapture':{PhotoCapture:'PhotoCapture'},...formMocks,'lucide-react':{},'canvas-confetti':()=>{}
  }, {window:formBrowser,document:{getElementById:()=>null}}).RegisterPieceScreen;
  let props={editingProduct:product,onSavePiece:async()=>{}};
  h.render(Screen,props);let tree=h.render(Screen,props);
  nodes(tree).find(n=>n.props?.id==='piece-name').props.onChange({target:{value:'Rascunho preenchido'}});
  props={...props,editingProduct:{...product,name:'Nome recebido do servidor',updatedAt:99}};
  tree=h.render(Screen,props);
  assert.equal(nodes(tree).find(n=>n.props?.id==='piece-name').props.value,'Rascunho preenchido');
});
test('App. Falha de consulta não desmonta edição já carregada', () => {
  const app=appHarness(true,'/admin/painel?tela=cadastro&editar=real-test-id');
  app.session({status:'authorized',email:'admin@example.invalid'});emit(app.listener,[product]);app.render();
  let tree=app.render();assert.ok(nodes(tree).find(n=>n.type==='RegisterPieceScreen'));
  app.listener.error({code:'unavailable'});tree=app.render();
  assert.equal(nodes(tree).find(n=>n.type==='RegisterPieceScreen').props.editingProduct.name,product.name);
});

test('Formulário: texto de busca sozinho não salva autoria; seleção explícita acompanha o produto',async()=>{
 const h=hooks();const Screen=load('src/screens/RegisterPieceScreen.tsx',{react:h.react,'react/jsx-runtime':jsx,'../services/productValidation':load('src/services/productValidation.ts',{}),'../components/ArtisanPicker':{ArtisanPicker:'ArtisanPicker'},'../components/PhotoCapture':{PhotoCapture:'PhotoCapture'},...formMocks,'lucide-react':{},'canvas-confetti':()=>{}}, {window:formBrowser,document:{getElementById:()=>null}}).RegisterPieceScreen;
 let saved;const props={editingProduct:{...product,price:'45,90',photoData:'data:image/jpeg;base64,/9j/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'},onSavePiece:async data=>{saved=data}};
 const render=()=>h.render(Screen,props);render();let tree=render();let picker=nodes(tree).find(n=>n.type==='ArtisanPicker');picker.props.onUnresolvedChange(true);tree=render();await nodes(tree).find(n=>n.props?.['aria-label']==='Salvar alterações do produto').props.onClick();assert.equal(saved,undefined);
 tree=render();assert.match(text(tree),/Escolha uma artesã na lista/);picker=nodes(tree).find(n=>n.type==='ArtisanPicker');picker.props.onChange({id:'maria-id',name:'Maria'});picker.props.onUnresolvedChange(false);tree=render();await nodes(tree).find(n=>n.props?.['aria-label']==='Salvar alterações do produto').props.onClick();assert.equal(saved.artisanId,'maria-id');assert.equal(saved.artisanName,'Maria');
});

test('Portfólio: consulta produtos com filtro de artesã no servidor, sem baixar todo catálogo',()=>{
 const cloud=firebase();cloud.service.subscribeToProducts(()=>{},()=>{},()=>{},'author-id');const listener=cloud.listeners[0];assert.equal(listener.ref.name,'products');assert.equal(listener.ref.constraints.length,1);assert.equal(listener.ref.constraints[0].field,'artisanId');assert.equal(listener.ref.constraints[0].value,'author-id');
});

test('D2. Retirada e falha de conexão removem dados dos detalhes; nenhuma consulta à lixeira',()=>{
 const app=appHarness(true,'/produtos/real-test-id');emit(app.listener,[product]);let tree=app.render();let detail=nodes(tree).find(n=>n.type==='PublicProductScreen');assert.equal(detail.props.piece.id,product.id);
 emit(app.listener,[]);tree=app.render();detail=nodes(tree).find(n=>n.type==='PublicProductScreen');assert.equal(detail.props.ready,true);assert.equal(detail.props.piece,undefined);
 emit(app.listener,[product]);app.listener.error({code:'unavailable'});detail=nodes(app.render()).find(n=>n.type==='PublicProductScreen');assert.equal(detail.props.ready,false);assert.equal(detail.props.piece,undefined);assert.equal(detail.props.pieces.length,0);assert.equal(app.listeners.some(l=>l.ref.name==='deletedProducts'),false);
});
test('D2. Catálogo continua montado e detalhes reutilizam assinatura confirmada',()=>{
 const app=appHarness();emit(app.listener,[product]);let tree=app.render();catalog(tree).props.onOpenProduct(product);tree=app.render();assert.equal(nodes(tree).find(n=>n.type==='PublicProductScreen').props.piece.id,product.id);assert.ok(nodes(tree).some(n=>n.props?.hidden===true&&n.props.children?.type==='PublicCatalogScreen'));assert.equal(app.listeners.filter(l=>l.ref.name==='products').length,1);
 nodes(tree).find(n=>n.type==='PublicProductScreen').props.onReturn();tree=app.render();assert.equal(nodes(tree).find(n=>n.type==='PublicProductScreen'),undefined);assert.ok(catalog(tree));
});

test('D2. Retorno restaura posição de rolagem sem recarregar o catálogo',()=>{const app=appHarness();const positions=[];app.browser.scrollY=620;app.browser.requestAnimationFrame=fn=>fn();app.browser.scrollTo=(_x,y)=>positions.push(y);emit(app.listener,[product]);catalog(app.render()).props.onOpenProduct(product);let tree=app.render();assert.equal(positions.at(-1),0);nodes(tree).find(n=>n.type==='PublicProductScreen').props.onReturn();app.render();assert.equal(positions.at(-1),620);assert.equal(app.listeners.filter(l=>l.ref.name==='products').length,1);});
test('D8.2. Configurações descartam cache/pendências e distinguem ausência de falha',()=>{
 const {service,listeners}=firebase();let settings,caches=0,failed=false;service.subscribeToStoreSettings(value=>settings=value,()=>failed=true,()=>caches++);const listener=listeners[0];
 listener.next({metadata:{fromCache:true,hasPendingWrites:false},exists:()=>true,data:()=>({contactPhone:'5585912345678'})});assert.equal(settings,undefined);assert.equal(caches,1);
 listener.next({metadata:{fromCache:false,hasPendingWrites:true},exists:()=>true,data:()=>({contactPhone:'5585912345678'})});assert.equal(settings,undefined);assert.equal(caches,2);
 listener.next({metadata:{fromCache:false,hasPendingWrites:false},exists:()=>false});assert.equal(settings.contactPhone,'');assert.equal(failed,false);listener.error({code:'permission-denied'});assert.equal(failed,true);
});
