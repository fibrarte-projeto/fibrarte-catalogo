import type { AppScreen } from '../types';
import { Users, Link, Trash2, Settings, Package } from 'lucide-react';
import { AdminPageHeader } from '../components/AdminPageHeader';
import { AdminQuickAccessCard } from '../components/AdminQuickAccessCard';
const shortcuts = [
  {screen:'manage',title:'Produtos',text:'Cadastre e organize as peças do catálogo.',Icon:Package},
  {screen:'artisans',title:'Artesãs',text:'Gerencie as artesãs da Fibrarte.',Icon:Users},
  {screen:'portfolios',title:'Portfólios',text:'Compartilhe e divulgue as criações.',Icon:Link},
  {screen:'trash',title:'Lixeira',text:'Recupere peças excluídas.',Icon:Trash2},
  {screen:'settings',title:'Configurações',text:'Atualize as informações da Fibrarte.',Icon:Settings}
] as const;
export function AdminHomeScreen({onNavigate, previewOnly: _previewOnly = false}: {onNavigate: (screen: AppScreen) => void; previewOnly?: boolean}) {
  return <section className="a3-home a31-home">
    <AdminPageHeader title="Painel Fibrarte" subtitle="Gerencie o catálogo, as artesãs e a divulgação das criações." />
    <div className="a3-shortcuts">{shortcuts.map(({screen,title,text,Icon}) => <AdminQuickAccessCard key={screen} title={title} description={text} tone={screen==='artisans'||screen==='trash'?'red':screen==='portfolios'?'yellow':'green'} icon={<Icon size={27} />} onClick={() => onNavigate(screen)} />)}</div>
  </section>;
}
