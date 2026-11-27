import { initializeApp, getApps, getApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import {
  initializeFirestore, memoryLocalCache, collection, doc, onSnapshot,
  getDocsFromServer, query, orderBy, where, Firestore
} from 'firebase/firestore';
import { Product, StoreSettings } from '../types';
import { formatPrice, timestampMillis } from './productValidation';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};
export const isFirebaseConfigured = () => Boolean(firebaseConfig.projectId && firebaseConfig.apiKey);

export function describeDataError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  if (code.endsWith('permission-denied') || code.endsWith('unauthenticated'))
    return 'Sem permissão para consultar o catálogo. Verifique as permissões de acesso.';
  return 'Não foi possível confirmar os dados com o servidor. Verifique a conexão e tente novamente.';
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let initializationError: unknown;
if (isFirebaseConfigured()) {
  try {
    if (firebaseConfig.projectId !== 'fibrarte-desenvolvimento') {
      throw new Error('Esta versão permite somente o Firebase de desenvolvimento.');
    }
    app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    if (app.options.projectId !== 'fibrarte-desenvolvimento') throw new Error('Projeto Firebase não autorizado.');
    // Não reabre a fila persistente de escritas de versões antigas.
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
  } catch (error) { initializationError = error; }
}
export function getDevelopmentApp(): FirebaseApp {
  if (initializationError) throw initializationError;
  if (!app) throw new Error('Firebase de desenvolvimento não configurado.');
  return app;
}
export function requireDatabase(): Firestore {
  if (initializationError) throw initializationError;
  if (!db) throw new Error('Firebase não configurado.');
  return db;
}
function readProduct(snapshot: { id: string; data: () => any }): Product {
  const data = snapshot.data();
  return { id: snapshot.id, name: data.name || '', description: data.description || '',
    price: Number.isSafeInteger(data.priceCents) ? formatPrice(data.priceCents) : data.price || undefined,
    ...Object.fromEntries(['categoryId','categoryName','material','measurements'].filter(key => typeof data[key] === 'string').map(key => [key,data[key]])),
    priceCents: data.priceCents, updatedAt: timestampMillis(data.updatedAt),
    photoData: data.photoData || '', createdAt: timestampMillis(data.createdAt),
    ...(data.artisanId ? { artisanId: data.artisanId } : {}),
    ...(data.artisanName ? { artisanName: data.artisanName } : {}) };
}

export function subscribeToProducts(
  onProductsUpdate: (products: Product[]) => void,
  onError: (error: unknown) => void = () => {},
  onCache: () => void = () => {},
  artisanId?: string
): () => void {
  try {
    const source = collection(requireDatabase(), 'products');
    const q = artisanId ? query(source, where('artisanId', '==', artisanId)) : query(source, orderBy('createdAt', 'desc'));
    return onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        onCache();
        return;
      }
      onProductsUpdate(snapshot.docs.map(readProduct).sort((a, b) => b.createdAt - a.createdAt));
    }, onError);
  } catch (error) { onError(error); return () => {}; }
}
export async function getCloudProductsOnce(): Promise<Product[]> {
  const snapshot = await getDocsFromServer(query(collection(requireDatabase(), 'products'), orderBy('createdAt', 'desc')));
  return snapshot.docs.map(readProduct).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveStoreSettingsToCloud(settings: Partial<StoreSettings>, expectedPhone?: string | StoreSettings): Promise<void> {
  const {saveInstitutionalSettings} = await import('./institutionalSettings');
  await saveInstitutionalSettings(settings, expectedPhone);
}
export function subscribeToStoreSettings(onSettings: (settings: StoreSettings) => void,
  onError: (error: unknown) => void = () => {}, onCache: () => void = () => {}): () => void {
  try {
    return onSnapshot(doc(requireDatabase(), 'settings', 'store'), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {onCache(); return;}
      const data = snapshot.exists() ? snapshot.data() : {};
      onSettings({ contactPhone: typeof data.contactPhone === 'string' ? data.contactPhone : '', storeName: typeof data.storeName === 'string' && data.storeName.trim() ? data.storeName : 'Fibrarte',
        ...Object.fromEntries(['instagram','email','address'].filter(key=>typeof data[key]==='string').map(key=>[key,data[key]])) });
    }, onError);
  } catch (error) { onError(error); return () => {}; }
}
