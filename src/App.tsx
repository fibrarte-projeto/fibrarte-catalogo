import {groupCatalogProducts,catalogProductById} from './services/catalogView';
import { useState, useEffect, useRef } from 'react';
import { Product, AppScreen, StoreSettings, ProductSaveOptions } from './types';
import { isFirebaseConfigured, describeDataError,
  subscribeToProducts,
  subscribeToStoreSettings, saveStoreSettingsToCloud } from './services/firebase';
import { archiveProductsInGroups } from './services/bulkArchive';
import { saveProductToCloud, deleteProductFromCloud } from './services/products';
import type { AdminListViewState } from './services/adminProductView';
import { AdminLayout } from './components/AdminLayout';
import { AdminHomeScreen } from './screens/AdminHomeScreen';
import { AdminSettingsScreen } from './screens/AdminSettingsScreen';
import { Header } from './components/Header';
import { CatalogHeader, CatalogFooter } from './components/CatalogChrome';
import { ManageScreen } from './screens/ManageScreen';
import { RegisterPieceScreen } from './screens/RegisterPieceScreen';
import { ArtisansScreen } from './screens/ArtisansScreen';
import { PortfoliosScreen } from './screens/PortfoliosScreen';
import { TrashScreen } from './screens/TrashScreen';
import { PublicArtisansScreen } from './screens/PublicArtisansScreen';
import { ArtisanPortfolioScreen } from './screens/ArtisanPortfolioScreen';
import { PublicLink } from './components/PublicLink';
import { subscribeToPublicProfiles } from './services/publicArtisans';
import type { Profiles } from './services/publicArtisans';
import { PublicProductScreen } from './screens/PublicProductScreen';
import { productPath } from './services/productDetails';
import { PublicCatalogScreen } from './screens/PublicCatalogScreen';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { AdminSession, observeAdminSession, logoutAdministrator, authErrorMessage } from './services/adminAuth';
import { useAppRoute, screenPath } from './navigation';

export function App({previewPieces = [], previewLoading = false, previewFailed = false}: {previewPieces?: Product[]; previewLoading?: boolean; previewFailed?: boolean} = {}) {
  const { route, navigate } = useAppRoute();
  const catalogScroll = useRef(0);
  const catalogReturn = useRef('/' + window.location.search);
  const previousPage = useRef(route.page);
  const [adminListView,setAdminListView] = useState<AdminListViewState>();
  const adminListScroll = useRef(0);
  const previousAdminScreen = useRef(route.screen);
  const [allPieces, setAllPieces] = useState<Product[]>([]);
  const localPreviewParams = new URLSearchParams(window.location.search);
  const localDemo = false;
  const adminDemo = localDemo && route.page === 'panel' && ['manage','home'].includes(route.screen);
  const adminFrame = false;
  const rawPublicPieces = localDemo ? [...allPieces,...previewPieces] : allPieces;
  const publicPieces = groupCatalogProducts(rawPublicPieces);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>({ contactPhone: '', storeName: 'Fibrarte' });
  const [settingsState,setSettingsState] = useState<'loading'|'ready'|'error'>('loading');
  const [catalogStatus, setCatalogStatus] = useState('Carregando catálogo...');
  const [catalogReady, setCatalogReady] = useState(false);
  const editingSnapshot = useRef<{id: string; product: Product} | null>(null);
  const [retry, setRetry] = useState(0);
  const [session, setSession] = useState<AdminSession>({ status: 'checking' });
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [operationNotice, setOperationNotice] = useState('');
  const administrative = route.page === 'login' || route.page === 'panel';
  const authorized = session.status === 'authorized' && !sessionBlocked;
  const publicPage = ['catalog','product','artisans','portfolio'].includes(route.page);
  const modernPublic = publicPage;
  const needsCatalog = ['catalog','product','panel','portfolio'].includes(route.page) && !adminFrame;
  const productArtisanId = route.page === 'portfolio' ? route.artisanId : undefined;
  const [profiles, setProfiles] = useState<Profiles>({});
  const [profilesRetry, setProfilesRetry] = useState(0);
  const profileIds = route.page === 'portfolio' ? route.artisanId || '' : (route.page === 'catalog' || route.page === 'product' || route.page === 'panel' && route.screen === 'manage')
    ? [...new Set(allPieces.map(piece => piece.artisanId).filter((id): id is string => Boolean(id)))].sort().join(',') : '';
  useEffect(()=>{if(route.page!=='artisans')return;return subscribeToStoreSettings(setStoreSettings,()=>setStoreSettings({contactPhone:'',storeName:'Fibrarte'}),()=>setStoreSettings({contactPhone:'',storeName:'Fibrarte'}));},[route.page]);
  useEffect(() => subscribeToPublicProfiles(profileIds ? profileIds.split(',') : [], setProfiles), [profileIds, profilesRetry]);

  useEffect(() => {
    setSession({ status: 'checking' });
    if (!administrative) return;
    return observeAdminSession(setSession);
  }, [administrative]);
  useEffect(() => {
    if (route.page === 'login' && authorized) navigate(screenPath('home'), true);
    if (route.page === 'panel' && session.status !== 'checking' && !authorized) navigate('/admin', true);
  }, [route.page, session.status, authorized]);
  useEffect(() => {
    document.title = route.page === 'login' ? 'Acesso administrativo | Fibrarte'
      : route.page === 'panel' ? 'Painel administrativo | Fibrarte'
      : route.page === 'product' ? `${catalogReady ? publicPieces.find(piece => piece.id === route.productId)?.name || 'Peça indisponível' : 'Peça'} | Fibrarte`
      : route.page === 'artisans' ? 'Nossas artesãs | Fibrarte'
      : route.page === 'portfolio' ? `${profiles[route.artisanId || '']?.profile?.name || 'Portfólio'} | Fibrarte` : 'Fibrarte — Catálogo de artesanato';
  }, [route.page, route.artisanId, route.productId, profiles, allPieces, previewPieces, catalogReady]);
  useEffect(() => {
    const previous = previousPage.current; previousPage.current = route.page;
    if (route.page === 'product') window.requestAnimationFrame?.(() => {window.scrollTo(0,0); document.getElementById?.('product-title')?.focus({preventScroll:true});});
    else if (route.page === 'catalog' && previous === 'product') window.requestAnimationFrame?.(() => window.scrollTo(0,catalogScroll.current));
  }, [route.page, route.productId]);

  // Catálogo e painel consultam somente o servidor; login não carrega produtos.
  useEffect(() => {
    if (!needsCatalog) return;
    let unsubscribeProducts: (() => void) | undefined;
    let unsubscribeSettings: (() => void) | undefined;

    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    let settingsTimeout: ReturnType<typeof setTimeout>;
    const settingsFail = () => {if(active){clearTimeout(settingsTimeout);setSettingsState('error');setStoreSettings({contactPhone:'',storeName:'Fibrarte'});}};
    const settingsWait = () => {if(active){clearTimeout(settingsTimeout);setSettingsState('loading');setStoreSettings({contactPhone:'',storeName:'Fibrarte'});settingsTimeout=setTimeout(settingsFail,12000);}};
    const fail = (error: unknown) => {
      if (!active) return;
      clearTimeout(timeout);
      setAllPieces([]);
      setCatalogReady(false);
      setCatalogStatus(describeDataError(error));
    };
    async function loadData() {
      try {
        setAllPieces([]);
        setCatalogReady(false);
        if (!isFirebaseConfigured()) {
          setCatalogStatus('Firebase não configurado. O catálogo remoto não foi consultado.');setSettingsState('error');
        } else {
          setCatalogStatus('Carregando catálogo do servidor...');
          timeout = setTimeout(() => fail(new Error('timeout')), 12000);
          unsubscribeProducts = subscribeToProducts((products) => {
            if (!active) return;
            clearTimeout(timeout);
            setAllPieces(products);
            setCatalogReady(true);
            setCatalogStatus(products.length ? 'Catálogo confirmado pelo servidor.' : 'Catálogo vazio confirmado pelo servidor.');
          }, fail, () => {
            if (!active) return;
            setAllPieces([]);
            setCatalogReady(false);
            setCatalogStatus('Sem confirmação do servidor. Dados de cache não são exibidos; aguardando conexão.');
            clearTimeout(timeout);
            timeout = setTimeout(() => fail(new Error('timeout')), 12000);
          }, productArtisanId);
          settingsWait();
          unsubscribeSettings = subscribeToStoreSettings(settings => {
            if (active) {clearTimeout(settingsTimeout);setStoreSettings(settings);setSettingsState('ready');}
          }, settingsFail, settingsWait);
        }

      } catch (err) {
        fail(err); settingsFail();
      }
    }

    loadData();

    return () => {
      active = false;
      clearTimeout(timeout);clearTimeout(settingsTimeout);
      if (unsubscribeProducts) unsubscribeProducts();
      if (unsubscribeSettings) unsubscribeSettings();
    };
  }, [retry, needsCatalog, productArtisanId]);

  const adminPath = (screen: AppScreen, editId?: string) => {
    const [path, query] = screenPath(screen, editId).split('?');
    const next = new URLSearchParams(query);
    if (import.meta.env.DEV && route.page === 'panel') {
      if (localPreviewParams.get('preview') === 'conteudo') next.set('preview','conteudo');
      if (localDemo && ['home','manage','showcase'].includes(screen)) next.set('demo','1');
    }
    return path + (next.toString() ? '?' + next.toString() : '');
  };
  useEffect(() => {
    const previous = previousAdminScreen.current; previousAdminScreen.current = route.screen;
    if (route.page !== 'panel') return;
    if (route.screen === 'register') window.requestAnimationFrame?.(() => window.scrollTo(0,0));
    else if (route.screen === 'manage' && previous === 'register') window.requestAnimationFrame?.(() => window.scrollTo(0,adminListScroll.current));
  }, [route.page,route.screen,route.editId]);
  const rememberListPosition = () => {adminListScroll.current = window.scrollY || 0;};
  const handleNavigate = (screen: AppScreen) => {
    if (screen !== 'showcase' && !authorized) { navigate('/admin'); return; }
    navigate(adminPath(screen));
  };
  const handleLock = async (confirmed = false) => {
    if (!confirmed && window.fibrarteLeaveGuard?.(() => {void handleLock(true);})) return;
    setSessionBlocked(true);
    setAdminListView(undefined); adminListScroll.current = 0;
    setAuthNotice('');
    navigate('/admin', true);
    try { await logoutAdministrator(); }
    catch (error) { setAuthNotice('Acesso local bloqueado. Não foi possível encerrar a sessão: ' + authErrorMessage(error)); }
  };
  const handleSavePiece = async (product: Product, options: ProductSaveOptions) => { await saveProductToCloud(product, options); setOperationNotice(options.mode === 'create' ? 'Peça cadastrada com sucesso.' : 'Alterações salvas com sucesso.'); };
  const handleDeletePiece = async (id: string, expectedUpdatedAt?: number) => {
    setOperationNotice('');
    await deleteProductFromCloud(id, expectedUpdatedAt);
    setOperationNotice('Produto enviado para a lixeira. Dados e fotografia foram guardados; a recuperação poderá ser solicitada em até 30 dias.');
  };
  const handleUpdateStoreSettings = async (settings: Partial<StoreSettings>, expectedPhone?: string | StoreSettings) => { await saveStoreSettingsToCloud(settings,expectedPhone); };

  const openProduct = (piece: Product) => {
    if (route.page === 'catalog') {catalogScroll.current = window.scrollY || 0; catalogReturn.current = '/' + window.location.search;}
    navigate(productPath(piece.id) + window.location.search);
  };
  const returnToCatalog = () => navigate(catalogReturn.current);
  const publicNavigate = (path: string) => path === '/' && route.page === 'product' ? returnToCatalog() : navigate(path);

  if (route.page === 'login') return <AdminLoginScreen
    session={session} notice={authNotice} onLogout={() => {void handleLock();}} onReturn={() => navigate('/')}
    onSuccess={() => { setSessionBlocked(false); setAuthNotice(''); navigate(screenPath('home'), true); }} />;

  if (route.page === 'panel' && !authorized) return (
    <main className="min-h-screen flex items-center justify-center bg-[#FFFBE7] p-6">
      <p role="status">{session.status === 'checking' ? 'Verificando sessão e autorização…' : 'Redirecionando para o acesso administrativo…'}</p>
    </main>
  );
  if (route.page === 'not-found') return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="brand-heading text-4xl">Página não encontrada</h1>
      <a href="/" className="brand-button">Voltar ao catálogo</a>
    </main>
  );
  if (editingSnapshot.current?.id !== route.editId) editingSnapshot.current = null;
  const currentProduct = route.editId ? allPieces.find(piece => piece.id === route.editId) : undefined;
  if (currentProduct && !editingSnapshot.current) editingSnapshot.current = {id: currentProduct.id, product: currentProduct};
  const editingProduct = editingSnapshot.current?.product || null;
  // Autoras demonstrativas não existem no banco: exibem nome e filtro, sem links fictícios.
  const catalogProfiles: Profiles = localDemo ? {...profiles, ...Object.fromEntries(previewPieces
    .filter(piece => piece.artisanId?.startsWith('visual-demo-author-'))
    .map(piece => [piece.artisanId!, {status:'missing' as const}]))} : profiles;
  const content = (
    <div className={modernPublic ? 'd1-page min-h-screen flex flex-col' : route.page === 'panel' ? 'a3-panel-content' : 'min-h-screen bg-[#FFFBE7] flex flex-col'}>
      {route.page !== 'panel' && (modernPublic ? <CatalogHeader contactPhone={storeSettings.contactPhone} navigate={publicNavigate} section={route.page==='artisans'||route.page==='portfolio'?'artisans':'catalog'} skipTarget={route.page === 'product' ? 'product-content' : route.page==='artisans'?'artisans-content':route.page==='portfolio'?'portfolio-content':'catalog-content'} /> : <Header currentScreen={route.screen} onNavigate={handleNavigate} onLock={() => {void handleLock();}} />)}
      <main className="flex-1 flex flex-col">
        {localDemo && (['catalog','product'].includes(route.page) || adminDemo) && <p className={adminDemo ? 'a3-message a3-success' : 'development-preview-toolbar'} role="status">{previewFailed ? 'Não foi possível carregar as fotos de demonstração. Atualize a página para tentar novamente.' : previewLoading ? 'Carregando fotos locais de demonstração…' : `${previewPieces.length} peças demonstrativas adicionais • fotos locais e preços ilustrativos • nenhum cadastro no banco.${adminDemo ? ' Cadastro, edição e lixeira desabilitados nesta prévia da listagem.' : ''}`}</p>}
        {route.page === 'panel' && (route.screen !== 'manage' || /^(Peça cadastrada|Alterações salvas)/.test(operationNotice)) && operationNotice && <p role="status" className="a3-message a3-success">{operationNotice}</p>}
        {needsCatalog && !modernPublic && route.page !== 'panel' && <div role="status" className="px-4 py-3 text-center">
          {catalogStatus}
          {!catalogReady && <button type="button" className="brand-button ml-3" onClick={() => setRetry(n => n + 1)}>Tentar novamente</button>}
        </div>}
        {['catalog','product'].includes(route.page) && <div hidden={route.page !== 'catalog'}><PublicCatalogScreen pieces={publicPieces} contactPhone={storeSettings.contactPhone} profiles={catalogProfiles} navigate={navigate} ready={catalogReady} status={catalogStatus} onRetry={() => setRetry(n => n + 1)} onOpenProduct={openProduct} /></div>}
        {route.page === 'product' && <PublicProductScreen key={route.productId} piece={catalogReady ? catalogProductById(rawPublicPieces,route.productId!) : undefined} pieces={catalogReady ? publicPieces : []} ready={catalogReady} status={catalogStatus} profiles={catalogProfiles} contactPhone={storeSettings.contactPhone} navigate={navigate} onOpen={openProduct} onReturn={returnToCatalog} catalogHref={catalogReturn.current} onRetry={() => setRetry(n => n + 1)} />}
        {route.page === 'artisans' && <PublicArtisansScreen navigate={navigate} />}
        {route.page === 'portfolio' && <ArtisanPortfolioScreen artisanId={route.artisanId!} profiles={profiles} pieces={allPieces}
          catalogReady={catalogReady} catalogStatus={catalogStatus} contactPhone={storeSettings.contactPhone} navigate={navigate} onRetry={() => {setProfilesRetry(n => n + 1);setRetry(n=>n+1);}} />}
        {route.page === 'panel' && route.screen === 'home' && <AdminHomeScreen onNavigate={handleNavigate} previewOnly={adminDemo} />}
        {route.page === 'panel' && ['settings','admin'].includes(route.screen) && <AdminSettingsScreen storeSettings={storeSettings} onUpdateStoreSettings={handleUpdateStoreSettings} onNavigate={handleNavigate} ready={settingsState==='ready'} loading={settingsState==='loading'} pieces={allPieces} piecesReady={catalogReady} piecesLoading={!catalogReady&&/carregando|aguardando|sem confirmação/i.test(catalogStatus)} onRetry={()=>setRetry(n=>n+1)} />}
        {route.page === 'panel' && route.screen === 'manage' && <ManageScreen
          pieces={adminDemo ? publicPieces : allPieces} storeSettings={storeSettings} onUpdateStoreSettings={handleUpdateStoreSettings} profiles={adminDemo ? catalogProfiles : profiles} previewOnly={adminDemo} viewState={adminListView} onViewStateChange={setAdminListView} ready={catalogReady} status={catalogStatus} onRetry={() => setRetry(n => n + 1)}
          onNavigate={handleNavigate} onDeletePiece={handleDeletePiece} onArchiveSelected={archiveProductsInGroups}
          onEditPiece={product => {rememberListPosition(); navigate(adminPath('register', product.id));}}
          onCreatePiece={() => {rememberListPosition(); handleNavigate('register');}} />}
        {route.page === 'panel' && route.screen === 'register' && (
          route.editId && !editingProduct
            ? <section className="a3-empty" role={catalogReady || /carregando|aguardando|sem confirmação/i.test(catalogStatus) ? 'status' : 'alert'}><h1>{catalogReady ? 'Esta peça não foi encontrada no catálogo atual.' : /carregando|aguardando|sem confirmação/i.test(catalogStatus) ? 'Carregando a peça para edição…' : 'Não foi possível carregar esta peça.'}</h1>{!catalogReady && <button type="button" className="a3-button" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button>}<button type="button" className="a3-button" onClick={()=>handleNavigate('manage')}>Voltar aos produtos</button></section>
            : <RegisterPieceScreen key={route.editId || 'new'} onSavePiece={handleSavePiece}
                onNavigate={handleNavigate} editingProduct={editingProduct} onCancelEdit={() => {}} />
        )}
        {route.page === 'panel' && route.screen === 'artisans' && <ArtisansScreen pieces={allPieces} countsReady={catalogReady} formAction={localPreviewParams.get('acao')==='cadastrar'?'create':localPreviewParams.get('acao')==='editar'?'edit':undefined} editingId={localPreviewParams.get('artesa')||undefined} onOpenForm={id=>navigate(adminPath('artisans')+'&acao='+(id?'editar&artesa='+encodeURIComponent(id):'cadastrar'))} onReturnToList={()=>handleNavigate('artisans')} />}
        {route.page === 'panel' && route.screen === 'portfolios' && <PortfoliosScreen pieces={allPieces} piecesReady={catalogReady} contactPhone={storeSettings.contactPhone} storeSettings={storeSettings} settingsReady={settingsState==='ready'} />}
        {route.page === 'panel' && route.screen === 'trash' && <TrashScreen onProducts={()=>handleNavigate('manage')} />}
      </main>
      {modernPublic && <CatalogFooter contactPhone={storeSettings.contactPhone} settings={storeSettings} navigate={publicNavigate} />}

    </div>
  );
  return route.page === 'panel' ? <AdminLayout screen={route.screen} onNavigate={handleNavigate} onLogout={() => {void handleLock();}}>{content}</AdminLayout> : content;
}
