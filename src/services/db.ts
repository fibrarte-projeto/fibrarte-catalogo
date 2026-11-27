import { Product, CraftPiece, StoreSettings } from '../types';

const DB_NAME = 'fibrarte_db';
const DB_VERSION = 1;
const STORE_PIECES = 'pieces';
const STORE_ARTISANS = 'artisans';
const STORAGE_SETTINGS_KEY = 'fibrarte_store_settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORE_ARTISANS)) {
        db.createObjectStore(STORE_ARTISANS, { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains(STORE_PIECES)) {
        const pieceStore = db.createObjectStore(STORE_PIECES, { keyPath: 'id' });
        pieceStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Configurações da Loja (Telefone de Contato para Pedidos)
export function getStoreSettings(): StoreSettings {
  try {
    const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.contactPhone === 'string') {
        return parsed;
      }
    }
  } catch (e) {
    console.error('Erro ao ler configurações da loja:', e);
  }

  // Número padrão inicial (pode ser editado a qualquer momento na Gestão)
  return {
    contactPhone: '',
    storeName: 'Fibrarte'
  };
}

export function saveStoreSettings(settings: StoreSettings): void {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('Erro ao salvar configurações da loja:', e);
  }
}

// Apenas prepara a estrutura. Nunca insere ou modifica produtos na inicialização.
export async function initDatabase(): Promise<void> {
  const db = await openDatabase();
  db.close();
}

// Produtos do Catálogo Único
export async function getAllProducts(): Promise<Product[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PIECES, 'readonly');
    const store = tx.objectStore(STORE_PIECES);
    const req = store.getAll();
    req.onsuccess = () => {
      const products: Product[] = req.result || [];
      // Ordena pelos mais recentes
      products.sort((a, b) => b.createdAt - a.createdAt);
      resolve(products);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveProduct(product: Product): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PIECES, 'readwrite');
    const store = tx.objectStore(STORE_PIECES);
    const req = store.put(product);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProduct(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_PIECES, 'readwrite');
    const store = tx.objectStore(STORE_PIECES);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Aliases para manter compatibilidade
export const getAllPieces = getAllProducts;
export const savePiece = saveProduct;
export const deletePiece = deleteProduct;

// Stubs para compatibilidade temporária
export async function getAllArtisans(): Promise<any[]> {
  return [];
}
export async function getArtisanById(_id: string): Promise<any> {
  return undefined;
}
export async function saveArtisan(_artisan: any): Promise<void> {}
export async function deleteArtisan(_id: string): Promise<void> {}
export async function getPiecesByArtisan(_artisanId: string): Promise<CraftPiece[]> {
  return getAllProducts();
}
