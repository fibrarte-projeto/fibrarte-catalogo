import type { ReactNode } from 'react';
import type { AppScreen } from '../types';
import { ArrowLeft, ExternalLink, LogOut } from 'lucide-react';
import botanicalCorner from '../assets/d9-botanical-corner.png';
import wordmark from '../assets/fibrarte-wordmark.svg';
import symbol from '../assets/fibrarte-symbol-flat.png';
import '../admin.css';

/** Estrutura única das páginas autenticadas. A navegação passa pelo painel. */
export function AdminLayout({screen, onNavigate, onLogout, children}: {
  screen: AppScreen; onNavigate: (screen: AppScreen) => void; onLogout: () => void; children: ReactNode;
}) {
  const artisanForm = screen === 'artisans' && new URLSearchParams(window.location.search).has('acao');
  const internal = screen !== 'home' && screen !== 'register' && !artisanForm;
  return <div className="a3-layout d9-admin">
    <a className="a3-skip" href="#admin-content">Ir para o conteúdo</a>
    <div className="a3-workspace">
      <header className="d9-admin-header"><div className="d9-admin-header-inner">
        <div className="a3-brand"><img className="a3-symbol" src={symbol} alt="" width="480" height="855"/><div><img className="a3-wordmark" src={wordmark} alt="Fibrarte" width="219" height="51"/><span>Área administrativa</span></div></div>
        <div className="a3-topbar-actions"><button type="button" onClick={()=>onNavigate('showcase')}><ExternalLink size={18} aria-hidden="true"/>Ver catálogo</button><button type="button" onClick={onLogout}><LogOut size={18} aria-hidden="true"/>Sair da conta</button></div>
      </div></header>
      <div id="admin-content" className="a3-content"><img className="d9-admin-corner" src={botanicalCorner} alt="" aria-hidden="true" decoding="async"/>{internal&&<button type="button" className="d9-back" onClick={()=>onNavigate('home')}><ArrowLeft size={18} aria-hidden="true"/>Voltar ao painel</button>}{children}</div>
    </div>
  </div>;
}
