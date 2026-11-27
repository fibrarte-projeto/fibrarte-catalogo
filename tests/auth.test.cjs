const test = require('node:test');
const assert = require('node:assert/strict');
const {load, hooks, jsx, nodes, text} = require('./helpers.cjs');
function harness() {
  const states = [], records = [], intervals = [], timers = [];
  let authListener, authError, loginFailure, readFailure, resetFailure, logoutFailure;
  let recordActive = true, resetCalls = 0, logoutCalls = 0, persistence;
  const auth = {};
  const user = {uid: 'test-uid', email: 'admin@example.invalid', getIdToken: async () => 'mock-token'};
  const snapshot = (active = recordActive, cache = false) => ({exists: () => true, data: () => ({active}), metadata: {fromCache: cache, hasPendingWrites: false}});
  const service = load('src/services/adminAuth.ts', {
    './firebase': {getDevelopmentApp: () => ({}), requireDatabase: () => ({})},
    'firebase/auth': {
      initializeAuth: (_app, options) => {persistence = options.persistence; return auth;}, browserSessionPersistence: 'session',
      onIdTokenChanged: (_auth, next, error) => {authListener = next; authError = error; return () => {};},
      signInWithEmailAndPassword: async (_auth, email, password) => {
        assert.equal(email, 'admin@example.invalid'); assert.equal(password, ' Test Password ');
        if (loginFailure) throw loginFailure;
        return {user};
      },
      signOut: async () => {logoutCalls++; if (logoutFailure) throw logoutFailure; authListener?.(null);},
      sendPasswordResetEmail: async () => {resetCalls++; if (resetFailure) throw resetFailure;}
    },
    'firebase/firestore': {doc: (_db, ...parts) => parts.join('/'), getDocFromServer: async () => {
      if (readFailure) throw readFailure; return snapshot();
    }, onSnapshot: (ref, _options, next, error) => {
      const record = {ref, next, error, stopped: false}; records.push(record); return () => {record.stopped = true;};
    }}
  }, {setInterval: callback => {intervals.push(callback); return intervals.length;}, clearInterval: () => {},
    setTimeout: callback => {timers.push(callback); return timers.length;}, clearTimeout: () => {}});
  return {service, states, records, intervals, timers, user, snapshot,
    observe: () => service.observeAdminSession(state => states.push(state)),
    auth: value => authListener(value), authError: error => authError(error),
    failLogin: error => {loginFailure = error;}, failRead: error => {readFailure = error;},
    failReset: error => {resetFailure = error;}, failLogout: error => {logoutFailure = error;},
    active: value => {recordActive = value;}, get persistence() {return persistence;},
    get resetCalls() {return resetCalls;}, get logoutCalls() {return logoutCalls;}
  };
}
const credentials = ['admin@example.invalid', ' Test Password '];
const last = h => h.states.at(-1);
test('auth 1. Login válido consulta autorização no servidor e preserva senha exata', async () => {
  const h = harness(); h.observe(); await h.service.loginAdministrator(...credentials);
  h.auth(h.user); h.records[0].next(h.snapshot());
  assert.equal(last(h).status, 'authorized'); assert.equal(h.records[0].ref, 'administrators/test-uid');
});
for (const [name, code] of [['senha incorreta', 'auth/wrong-password'], ['conta inexistente', 'auth/user-not-found']]) {
  test('auth 2/3. ' + name + ' não libera acesso nem revela existência', async () => {
    const h = harness(); h.observe(); h.failLogin({code});
    await assert.rejects(h.service.loginAdministrator(...credentials));
    assert.match(h.service.authErrorMessage({code}), /E-mail ou senha inválidos/);
    assert.equal(h.records.length, 0);
  });
}
test('auth 4. Conta autenticada não autorizada é encerrada e negada', async () => {
  const h = harness(); h.observe(); h.active(false);
  await assert.rejects(h.service.loginAdministrator(...credentials), /sem autorização/);
  assert.equal(h.logoutCalls, 1); assert.equal(last(h).status, 'signed-out');
  h.auth(h.user); h.records[0].error({code: 'permission-denied'});
  assert.equal(last(h).status, 'unauthorized');
});
test('auth 5. Recuperação envia solicitação e trata rede sem enumerar contas', async () => {
  const h = harness(); await h.service.requestPasswordReset('admin@example.invalid'); assert.equal(h.resetCalls, 1);
  h.failReset({code: 'auth/user-not-found'}); await h.service.requestPasswordReset('missing@example.invalid');
  h.failReset({code: 'auth/network-request-failed'}); await assert.rejects(h.service.requestPasswordReset('admin@example.invalid'));
  assert.match(h.service.authErrorMessage({code: 'auth/network-request-failed'}), /Falha de conexão/);
});
test('auth 6. Logout limpa sessão e assinaturas anteriores não restauram acesso', async () => {
  const h = harness(); h.observe(); h.auth(h.user); h.records[0].next(h.snapshot());
  await h.service.logoutAdministrator(); assert.equal(last(h).status, 'signed-out');
  h.records[0].next(h.snapshot()); assert.equal(last(h).status, 'signed-out');
});
test('auth 11. Sessão restaurada exige nova confirmação do servidor, sem aceitar cache', () => {
  const h = harness(); h.observe(); assert.equal(h.persistence, 'session');
  h.auth(h.user); assert.equal(last(h).status, 'checking');
  h.records[0].next(h.snapshot(true, true)); assert.equal(last(h).status, 'checking');
  h.records[0].next(h.snapshot()); assert.equal(last(h).status, 'authorized');
  const second = harness(); second.observe(); second.auth(second.user);
  assert.equal(last(second).status, 'checking');
});
test('auth 12. Revogação por documento inativo ou permissão negada retira acesso', () => {
  const h = harness(); h.observe(); h.auth(h.user); h.records[0].next(h.snapshot());
  h.records[0].next(h.snapshot(false)); assert.equal(last(h).status, 'unauthorized');
  h.records[0].error({code: 'permission-denied'}); assert.equal(last(h).status, 'unauthorized');
});
test('auth. Falha/expiração do token e timeout fecham acesso', async () => {
  const h = harness(); h.observe(); h.auth(h.user); h.records[0].next(h.snapshot());
  h.user.getIdToken = async () => {throw {code: 'auth/user-token-expired'};};
  await h.intervals[0](); assert.equal(last(h).status, 'error');
  assert.match(last(h).message, /sessão não é mais válida/);
  h.auth(h.user); h.timers.at(-1)(); assert.equal(last(h).status, 'error');
});
test('auth. Renovação válida do token não desmonta a tela administrativa', async () => {
  const h = harness(); h.observe(); h.auth(h.user); h.records[0].next(h.snapshot());
  const count = h.states.length; h.auth(h.user);
  assert.equal(h.states.length, count); assert.equal(h.records.length, 1);
  await h.intervals[0](); assert.equal(last(h).status, 'authorized');
});
test('auth. Callback antigo não autoriza depois de trocar usuário ou desmontar', () => {
  const h = harness(); const stop = h.observe(); h.auth(h.user);
  h.auth({...h.user, uid: 'second'}); h.records[0].next(h.snapshot());
  assert.equal(last(h).status, 'checking'); stop(); h.records[1].next(h.snapshot());
  assert.equal(last(h).status, 'checking');
});
test('auth. Rede falha durante login autorizado: não há sucesso e encerra sessão', async () => {
  const h = harness(); h.observe(); h.failRead({code: 'unavailable'});
  await assert.rejects(h.service.loginAdministrator(...credentials)); assert.equal(h.logoutCalls, 1);
});

test('UI. Recuperação e login têm labels, loading e erros; não há criação pública', async () => {
  const h = hooks(); let reject, calls = 0;
  const Modal = load('src/components/AdminLoginScreen.tsx', {
    react: h.react, 'react/jsx-runtime': jsx, 'lucide-react': {}, '../assets/fibrarte-wordmark.svg': 'logo.webp',
    '../services/adminAuth': {loginAdministrator: () => {calls++; return new Promise((_resolve, fail) => {reject = fail;});},
      requestPasswordReset: async () => {}, authErrorMessage: () => 'E-mail ou senha inválidos.'}
  }, {document: {activeElement: null, addEventListener() {}, removeEventListener() {}}}).AdminLoginScreen;
  const props = {onSuccess() {throw Error('Não deve liberar');}, onClose() {}};
  const render = () => h.render(Modal, props);
  render(); let tree = render();
  assert.ok(nodes(tree).find(n => n.props?.id === 'admin-email'));
  assert.ok(nodes(tree).find(n => n.props?.id === 'admin-password'));
  const submit = nodes(tree).find(n => n.type === 'form').props.onSubmit;
  const waiting = submit({preventDefault() {}}); await submit({preventDefault() {}}); assert.equal(calls, 1);
  tree = render(); assert.match(text(tree), /Verificando acesso/);
  reject({code: 'auth/invalid-credential'}); await waiting; tree = render(); assert.match(text(tree), /E-mail ou senha inválidos/);
  nodes(tree).find(n => n.type === 'button' && n.props.children === 'Esqueci minha senha').props.onClick();
  tree = render(); assert.equal(nodes(tree).find(n => n.props?.id === 'admin-password'), undefined);
  await nodes(tree).find(n => n.type === 'form').props.onSubmit({preventDefault() {}});
  tree = render(); assert.match(text(tree), /Se este e-mail estiver cadastrado/);
});

test('auth. Erro do observador invalida callback antigo', () => {
  const h = harness(); h.observe(); h.auth(h.user);
  h.authError({code: 'auth/user-token-expired'}); h.records[0].next(h.snapshot());
  assert.equal(last(h).status, 'error');
});
test('Firebase. Configuração de outro projeto não inicializa SDK nem permite Auth', () => {
  let initialized = false;
  const service = load('src/services/firebase.ts', {
    'firebase/app': {getApps: () => [], initializeApp: () => {initialized = true;}},
    'firebase/firestore': {}, './productValidation': load('src/services/productValidation.ts', {})
  }, {__env: {VITE_FIREBASE_PROJECT_ID: 'outro-projeto', VITE_FIREBASE_API_KEY: 'mock'}});
  assert.equal(initialized, false); assert.throws(() => service.getDevelopmentApp(), /somente o Firebase de desenvolvimento/);
});
