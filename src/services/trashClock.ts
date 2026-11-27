import { administratorReadCredentials } from './adminAuth';
import { getDevelopmentApp } from './firebase';
export interface ServerClock {serverMillis: number; monotonicMillis: number}
export const advanceServerClock = (clock: ServerClock): number => clock.serverMillis + Math.max(0, performance.now() - clock.monotonicMillis);

export async function readTrashClock(): Promise<ServerClock> {
  if (getDevelopmentApp().options.projectId !== 'fibrarte-desenvolvimento') throw new Error('Projeto Firebase não autorizado.');
  const {uid, token} = await administratorReadCredentials();
  const database = 'projects/fibrarte-desenvolvimento/databases/(default)';
  const document = `${database}/documents/administrators/${uid}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    // batchGet devolve readTime do servidor. Não cria documento de relógio nem faz escrita.
    const response = await fetch(`https://firestore.googleapis.com/v1/${database}/documents:batchGet`, {
      method:'POST', headers:{Authorization:`Bearer ${token}`, 'Content-Type':'application/json'},
      body:JSON.stringify({documents:[document], mask:{fieldPaths:['active']}}), cache:'no-store', signal:controller.signal
    });
    if (!response.ok) throw Object.assign(new Error('Não foi possível confirmar o horário do servidor.'),
      {code:response.status === 401 || response.status === 403 ? 'permission-denied' : 'unavailable'});
    const body = await response.json();
    const results = Array.isArray(body) ? body : [body];
    const record = results.find(item => item.found?.name === document && item.found?.fields?.active?.booleanValue === true);
    // Normaliza micros/nanossegundos para o ISO com milissegundos suportado também no Safari.
    const serverMillis = typeof record?.readTime === 'string' ? Date.parse(record.readTime.replace(/(\.\d{3})\d+(Z)$/, '$1$2')) : NaN;
    if (!Number.isFinite(serverMillis)) throw new Error('O servidor não confirmou um horário confiável. Atualize a lixeira antes de restaurar.');
    return {serverMillis, monotonicMillis:performance.now()};
  } catch (error) {
    if ((error as {name?: string})?.name === 'AbortError' || error instanceof TypeError)
      throw Object.assign(new Error('Sem conexão para confirmar o horário do servidor.'), {code:'unavailable'});
    throw error;
  } finally {clearTimeout(timer);}
}
