import React, { useState, useMemo, useEffect } from 'react';
import { Product } from '../types';
import { PieceDetailModal } from '../components/PieceDetailModal';
import { Search } from 'lucide-react';
import type { Profiles } from '../services/publicArtisans';
import { productPath } from '../services/productDetails';
import { ProductAuthorship } from '../components/ProductAuthorship';

interface PublicCatalogScreenProps {
  pieces: Product[];
  contactPhone: string;
  profiles?: Profiles;
  navigate?: (path: string) => void;
  embedded?: boolean;
}

export const PortfolioProductGrid: React.FC<PublicCatalogScreenProps> = ({
  pieces,
  contactPhone,
  profiles,
  navigate,
  embedded = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const Heading = embedded ? 'h2' : 'h1';
  const [activePiece, setActivePiece] = useState<Product | null>(null);
  useEffect(() => {
    setActivePiece(current => current ? pieces.find(piece => piece.id === current.id) || null : null);
  }, [pieces]);

  // Filtragem por busca
  const filteredPieces = useMemo(() => {
    if (!searchQuery.trim()) return pieces;
    const q = searchQuery.toLowerCase();
    return pieces.filter(
      (piece) =>
        piece.name.toLowerCase().includes(q) ||
        (piece.description && piece.description.toLowerCase().includes(q))
    );
  }, [pieces, searchQuery]);

  // Ação de Fazer Pedido no WhatsApp
  const handleOrderWhatsApp = (piece: Product) => {
    const cleanPhone = (contactPhone || '').replace(/\D/g, '');
    const fullPhone = cleanPhone ? (cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone) : '';
    const textMessage = `Olá! Gostaria de fazer o pedido do produto "${piece.name || 'Artesanato'}" da Fibrarte!\n${
      piece.description ? `\nDetalhes: ${piece.description}` : ''
    }${piece.price ? `\nValor: ${piece.price}` : ''}\n\nPodemos combinar a entrega e o pagamento?`;
    const encoded = encodeURIComponent(textMessage);
    const url = fullPhone ? `https://wa.me/${fullPhone}?text=${encoded}` : `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(url, '_blank');
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-5 sm:px-6 sm:py-8 animate-fadeIn">
      <div className="catalog-intro">
        <Heading className="brand-heading text-4xl sm:text-5xl text-[#BD0239]">{embedded ? 'Peças desta artesã' : 'Catálogo de peças'}</Heading>
        {!embedded && <p className="mt-1 text-base">Artesanato em fibra de bananeira</p>}
      </div>

      {/* Barra de Pesquisa Rápida */}
      <div className="my-5 flex gap-2">
        <div className="relative flex-1">
          <Search size={20} className="absolute left-3.5 top-3.5 text-[#4C5144]" />
          <input
            type="text"
            aria-label="Buscar peça"
            placeholder="Buscar peça"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white pl-10 pr-4 py-3 rounded-2xl border-2 border-[#DAD8C5] font-bold text-[#151A14] focus:outline-hidden focus:border-[#3C5C2D] text-base placeholder-[#4C5144]/60 shadow-xs"
          />
        </div>
      </div>

      {/* Grade de Produtos */}
      {filteredPieces.length === 0 ? (
        <div className="p-10 bg-white rounded-3xl border-2 border-dashed border-[#A29E82] text-center my-6">
          <p className="text-xl font-bold text-[#151A14]">Nenhum produto encontrado.</p>
          <p className="text-sm text-[#4C5144] font-medium mt-1">
            {searchQuery.trim() ? 'Tente outro termo de busca.' : embedded ? 'Esta artesã ainda não tem peças publicadas no catálogo.' : 'Novas peças aparecerão aqui quando forem publicadas.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[560px]:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredPieces.map((piece) => {
            return (
              <div
                key={piece.id}
                className="bg-white rounded-xl overflow-hidden border border-[#DAD8C5] shadow-sm hover:shadow-lg transition flex flex-col justify-between"
              >
                <img
                  src={piece.photoData}
                  alt={piece.name}
                  className="catalog-photo"
                  loading="lazy"
                />
                <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
                  <h2 className="brand-heading text-2xl leading-tight">{piece.name || 'Peça artesanal'}</h2>
                  {piece.price && <p className="font-bold text-[#3C5C2D] break-words">{piece.price}</p>}
                  <ProductAuthorship piece={piece} profiles={profiles} navigate={navigate} />
                  <div className="mt-auto grid gap-2 pt-2">
                    <button type="button" className="brand-button brand-button-outline"
                      aria-label={`Ver detalhes de ${piece.name}`} onClick={() => navigate ? navigate(productPath(piece.id) + window.location.search) : setActivePiece(piece)}>
                      Ver detalhes
                    </button>
                    <button type="button" className="brand-button" onClick={() => handleOrderWhatsApp(piece)}>
                      Pedir pelo WhatsApp
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Detalhes da Peça com Foto HD e Pedido */}
      {activePiece && (
        <PieceDetailModal
          piece={activePiece}
          profiles={profiles}
          navigate={navigate}
          contactPhone={contactPhone}
          onClose={() => setActivePiece(null)}
        />
      )}
    </div>
  );
};

