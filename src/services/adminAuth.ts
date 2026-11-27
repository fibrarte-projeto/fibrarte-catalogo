import {
  initializeAuth, browserSessionPersistence, onIdTokenChanged,
  signInWithEmailAndPassword, sendPasswordResetEmail, signOut, Auth
} from 'firebase/auth';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { getDevelopmentApp, requireDatabase } from './firebase';

export type AdminSession = {
  status: 'checking' | 'signed-out' | 'authorized' | 'unauthorized' | 'error';
  email?: string;
  message?: string;
};
let auth: Auth | undefined;
function requireAuth(): Auth {
  if (!auth) {
    auth = initializeAuth(getDevelopmentApp(), { persistence: browserSessionPersistence });
    auth.languageCode = 'pt-BR';
  }
  return auth;
}
export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  if (['auth/invalid-credential', 'auth/invalid-login-credentials', 'auth/wrong-password', 'auth/user-not-found'].includes(code))
    return 'E-mail ou senha inválidos. Confira os dados e tente novamente.';
  if (code === 'admin/not-authorized' || code === 'permission-denied')
    return 'Esta conta não tem autorização administrativa. Procure a pessoa responsável pelo projeto.';
  if (code === 'auth/invalid-email') return 'Informe um endereço de e-mail válido.';
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (['auth/user-disabled', 'auth/user-token-expired', 'auth/invalid-user-token'].includes(code))
    return 'Sua sessão não é mais válida. Entre novamente ou procure a pessoa responsável.';
  if (code === 'auth/network-request-failed' || code === 'unavailable')
    return 'Falha de conexão. Verifique a internet e tente novamente.';
  return 'Não foi possível confirmar o acesso. Verifique a conexão e a configuração do ambiente de desenvolvimento.';
}
function unauthorizedError() {
  return Object.assign(new Error('Conta sem autorização administrativa.'), { code: 'admin/not-authorized' });
}
export async function loginAdministrator(email: string, password: string): Promise<void> {
  const instance = requireAuth();
  const credential = await signInWithEmailAndPassword(instance, email.trim(), password);
  try {
    // O servidor deve permitir o get do próprio registro ativo. Nunca consulta lista.
    const record = await getDocFromServer(doc(requireDatabase(), 'administrators', credential.user.uid));
    if (!record.exists() || record.data().active !== true) throw unauthorizedError();
  } catch (error) {
    await signOut(instance).catch(() => {});
    throw error;
  }
}
export async function requestPasswordReset(email: string): Promise<void> {
  try { await sendPasswordResetEmail(requireAuth(), email.trim()); }
  catch (error) {
    // Não revela se o endereço existe.
    if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error;
  }
}
export async function logoutAdministrator(): Promise<void> { await signOut(requireAuth()); }

export function observeAdminSession(onChange: (session: AdminSession) => void): () => void {
  let active = true;
  let version = 0;
  let stopRecord: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let observedUid: string | null = null;
  let lastStatus: AdminSession['status'] = 'checking';
  const emit = (session: AdminSession) => { if (active) { lastStatus = session.status; onChange(session); } };
  const clearRecord = () => { stopRecord?.(); stopRecord = undefined; clearTimeout(timer); clearInterval(interval); };
  let stopAuth: (() => void) | undefined;
  try {
    const instance = requireAuth();
    emit({ status: 'checking' });
    stopAuth = onIdTokenChanged(instance, user => {
      if (user && user.uid === observedUid && lastStatus === 'authorized') return;
      observedUid = user?.uid || null;
      const current = ++version;
      clearRecord();
      if (!user) { emit({ status: 'signed-out' }); return; }
      const ref = doc(requireDatabase(), 'administrators', user.uid);
      let revision = 0;
      let refreshing = false;
      const valid = () => active && current === version;
      const fail = (error: unknown) => {
        if (!valid()) return;
        ++revision;
        clearTimeout(timer);
        const code = (error as { code?: string })?.code;
        emit({ status: code === 'permission-denied' ? 'unauthorized' : 'error', email: user.email || '', message: authErrorMessage(error) });
      };
      emit({ status: 'checking', email: user.email || '' });
      timer = setTimeout(() => fail({ code: 'unavailable' }), 12000);
      stopRecord = onSnapshot(ref, { includeMetadataChanges: true }, record => {
        if (!valid()) return;
        ++revision;
        if (record.metadata.fromCache || record.metadata.hasPendingWrites) {
          emit({ status: 'checking', email: user.email || '', message: 'Aguardando confirmação da autorização pelo servidor.' });
          clearTimeout(timer);
          timer = setTimeout(() => fail({ code: 'unavailable' }), 12000);
          return;
        }
        clearTimeout(timer);
        emit({ status: record.exists() && record.data().active === true ? 'authorized' : 'unauthorized', email: user.email || '',
          message: record.exists() && record.data().active === true ? undefined : authErrorMessage(unauthorizedError()) });
      }, fail);
      // Confirma token e revogação periodicamente; listeners também observam alterações da lista.
      interval = setInterval(async () => {
        if (refreshing || !valid()) return;
        refreshing = true;
        const startedAt = revision;
        try {
          await user.getIdToken(true);
          const record = await getDocFromServer(ref);
          if (valid() && startedAt === revision) emit({ status: record.exists() && record.data().active === true ? 'authorized' : 'unauthorized', email: user.email || '' });
        } catch (error) { if (valid() && startedAt === revision) fail(error); }
        finally { refreshing = false; }
      }, 60000);
    }, error => { ++version; clearRecord(); emit({ status: 'error', message: authErrorMessage(error) }); });
  } catch (error) { emit({ status: 'error', message: authErrorMessage(error) }); }
  return () => { active = false; ++version; clearRecord(); stopAuth?.(); };
}

// Usado pelas operações online; não aceita o estado da interface como autorização.
export async function requireAdministrator(): Promise<{uid: string}> {
  const user = requireAuth().currentUser;
  if (!user) throw unauthorizedError();
  await user.getIdToken(true);
  const record = await getDocFromServer(doc(requireDatabase(), 'administrators', user.uid));
  if (!record.exists() || record.data().active !== true) throw unauthorizedError();
  return { uid: user.uid };
}

// Token somente para leitura autenticada na API oficial do mesmo projeto.
export async function administratorReadCredentials(): Promise<{uid: string; token: string}> {
  const {uid} = await requireAdministrator();
  const user = requireAuth().currentUser;
  if (!user || user.uid !== uid) throw unauthorizedError();
  return {uid, token: await user.getIdToken()};
}
