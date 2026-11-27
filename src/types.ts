export interface ProductSizeOption {id: string; label: string; priceCents: number; measurements: string}
export interface Product {
  // Projeção pública calculada: os tamanhos continuam sendo registros individuais.
  sizeOptions?: ProductSizeOption[];
  id: string;
  name: string;
  description: string;
  price?: string; // Texto legado/apresentação; priceCents é o valor canônico.
  priceCents?: number;
  updatedAt?: number;
  photoData: string; // Base64 data URL
  createdAt: number;
  // Campos opcionais para compatibilidade retroativa
  categoryId?: string;
  categoryName?: string;
  material?: string;
  measurements?: string;
  artisanId?: string;
  artisanName?: string;
}

export type CraftPiece = Product;

export interface StoreSettings {
  contactPhone: string; // Telefone WhatsApp da loja para onde os pedidos serão enviados
  storeName?: string;
  instagram?: string;
  email?: string;
  address?: string;
}

export type AppScreen = 'showcase' | 'home' | 'settings' | 'manage' | 'register' | 'admin' | 'artisans' | 'portfolios' | 'trash';

export interface Artisan {
  id: string;
  name: string;
  presentation: string;
  photoData: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  version: string;
}

export interface ArtisanSaveOptions {
  mode: 'create' | 'update' | 'status';
  mutationId: string;
  expectedVersion: string;
}



export interface ProductSaveOptions {
  mode: 'create' | 'update';
  mutationId: string;
  expectedUpdatedAt: number;
  clearArtisan?: boolean;
  clearCategory?: boolean;
}
