import React from 'react';
import wordmark from '../assets/fibrarte-wordmark.svg';
import { AppScreen } from '../types';
import { ArrowLeft, Store, Lock } from 'lucide-react';

interface HeaderProps {
  currentScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onLock?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentScreen, onNavigate, onLock }) => {
  const isShowcase = currentScreen === 'showcase';
  const isManage = currentScreen === 'manage';

  return (
    <header className="sticky top-0 z-30 bg-[#FFFBE7]/95 backdrop-blur-md border-b border-[#DAD8C5] px-4 py-3 shadow-xs">
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-y-2">
        {/* Lado Esquerdo: Voltar ou Logo */}
        <div className="flex items-center gap-2.5">
          {!isShowcase && !isManage && (
            <button
              type="button"
              onClick={() => onNavigate('manage')}
              className="tactile-button p-2 -ml-2 rounded-2xl text-[#3C5C2D] hover:bg-[#DAD8C5]/50 flex items-center gap-1 font-bold text-base"
              aria-label="Voltar para a gestão"
            >
              <ArrowLeft size={28} strokeWidth={2.5} />
              <span className="text-base font-extrabold">Voltar</span>
            </button>
          )}

          {(isShowcase || isManage) && (
            <div className="flex shrink-0 items-center gap-2.5">
              <img src="/fibrarte-symbol.jpeg" alt="" width={52} height={52} className="size-11 rounded-lg object-contain sm:size-13" />
              <img src={wordmark} alt="Fibrarte" width={219} height={51} className="brand-wordmark" />
            </div>
          )}
        </div>

        {/* Lado Direito: Indicador ou Botão de Alternância e Bloqueio */}
        <div className="flex items-center gap-2">
          {!isShowcase && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('showcase')}
                className="tactile-button bg-white border-2 border-[#3C5C2D] text-[#3C5C2D] hover:bg-[#3C5C2D] hover:text-white px-3 py-1.5 rounded-full text-xs font-black shadow-2xs transition flex items-center gap-1.5"
              >
                <Store size={14} />
                <span className="inline">Ver vitrine</span>
              </button>

              {onLock && (
                <button
                  type="button"
                  onClick={onLock}
                  className="tactile-button bg-[#FFFBE7] border border-[#BD0239]/40 text-[#BD0239] hover:bg-[#BD0239] hover:text-white px-2.5 py-1.5 rounded-full text-xs font-bold shadow-2xs transition flex items-center gap-1"
                  title="Bloquear e sair da gestão"
                >
                  <Lock size={13} />
                  <span>Sair</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
};
