import { build, loadEnv } from 'vite';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const environment = loadEnv('development', process.cwd(), 'VITE_FIREBASE_');
if (environment.VITE_FIREBASE_PROJECT_ID !== 'fibrarte-desenvolvimento'
  || environment.VITE_FIREBASE_AUTH_DOMAIN !== 'fibrarte-desenvolvimento.firebaseapp.com'
  || !environment.VITE_FIREBASE_API_KEY || !environment.VITE_FIREBASE_APP_ID) {
  throw new Error('Build interrompido: configure exclusivamente o Firebase de desenvolvimento em .env.development.local.');
}
// Verifica o destino sem imprimir a configuração ou credenciais.
console.log('Configuração do Firebase de desenvolvimento verificada.');
const checked = spawnSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url))], {stdio:'inherit'});
if (checked.status !== 0) process.exit(checked.status || 1);
await build({mode:'development',define:{'import.meta.env.VITE_PUBLIC_BASE_URL':JSON.stringify('https://fibrartecatalogo.web.app')}});
