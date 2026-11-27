import { useState } from 'react';
import { Menu, X, ArrowUpRight, Mail, MapPin } from 'lucide-react';
import wordmark from '../assets/fibrarte-wordmark.svg';
import brandSymbol from '../assets/fibrarte-symbol-transparent.png';
import { PublicLink } from './PublicLink';
import { whatsappContact } from '../services/institutionalPhone';
import { publicInstitution } from '../services/institutionalInfo';
import type {StoreSettings} from '../types';

export function catalogContact(phone: string): string | null {
  return whatsappContact(phone);
}
export function CatalogHeader({contactPhone, navigate, skipTarget = 'catalog-content', section = 'catalog'}: {contactPhone: string; navigate: (path: string) => void; skipTarget?: string; section?: 'catalog'|'artisans'}) {
  const [open, setOpen] = useState(false);
  const contact = catalogContact(contactPhone);
  return <header className="d1-header">
    <a href={`#${skipTarget}`} className="d1-skip">{skipTarget === 'product-content' ? 'Ir para os detalhes' : section==='artisans'?'Ir para as artesãs':'Ir para o catálogo'}</a>
    <div className="d1-container d1-header-inner">
      <PublicLink href="/" navigate={navigate} className="d1-logo" aria-label="Fibrarte — início"><img className="d1-logo-symbol" src={brandSymbol} alt="" width="480" height="855" /><span className="d1-logo-text"><img src={wordmark} alt="Fibrarte" width="219" height="51" /><span>Artesanato em fibra de bananeira</span></span></PublicLink>
      <nav aria-label="Navegação principal" className="d1-desktop-nav"><PublicLink href="/" navigate={navigate} data-label="Catálogo" aria-current={section==='catalog'?'page':undefined}>Catálogo</PublicLink><PublicLink href="/artesas" navigate={path=>{setOpen(false);navigate(path);}} data-label="Artesãs" aria-current={section==='artisans'?'page':undefined}>Artesãs</PublicLink></nav>
      {contact && <a className="d1-button d1-header-contact" href={contact} target="_blank" rel="noopener noreferrer">Fale com a gente <ArrowUpRight size={16} aria-hidden="true" /></a>}
      <button type="button" className="d1-icon-button d1-menu-button" aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open} aria-controls="catalog-menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div>
    {open && <nav id="catalog-menu" aria-label="Navegação no celular" className="d1-mobile-menu" onKeyDown={event => {if (event.key === 'Escape') {setOpen(false); document.querySelector<HTMLButtonElement>('.d1-menu-button')?.focus();}}}>
      <PublicLink href="/" navigate={path => {setOpen(false); navigate(path);}} data-label="Catálogo" aria-current={section==='catalog'?'page':undefined}>Catálogo</PublicLink>
      <PublicLink href="/artesas" navigate={path=>{setOpen(false);navigate(path);}} data-label="Artesãs" aria-current={section==='artisans'?'page':undefined}>Artesãs</PublicLink>
      {contact && <a href={contact} target="_blank" rel="noopener noreferrer">Conversar pelo WhatsApp <ArrowUpRight size={16} /></a>}
    </nav>}
  </header>;
}
export function CatalogFooter({contactPhone, navigate, settings}: {contactPhone: string; navigate: (path: string) => void;settings?:Partial<StoreSettings>}) {
  const info=publicInstitution({contactPhone,...settings}),hasContact=Boolean(info.whatsapp||info.instagram||info.email||info.address);
  return <footer className="d1-footer"><div className="d1-container">
    <div className={`d1-footer-top${hasContact?'':' d1-footer-no-contact'}`}><div className="d1-footer-about"><span className="d9-footer-logo"><img className="d9-footer-symbol" src={brandSymbol} alt="" width="480" height="855"/><img src={wordmark} alt="Fibrarte" width="219" height="51" /></span>{info.name!=='Fibrarte'&&<strong className="d1-footer-name">{info.name}</strong>}<p>Da fibra da bananeira, peças feitas à mão que celebram a criatividade e o trabalho das nossas artesãs.</p><span className="d1-eyebrow">Natureza que se transforma em arte.</span></div>
      <nav aria-label="Navegação do rodapé"><h2>Navegação</h2><PublicLink href="/" navigate={navigate}>Catálogo</PublicLink><PublicLink href="/artesas" navigate={navigate}>Nossas artesãs <ArrowUpRight size={14} aria-hidden="true" /></PublicLink></nav>
      {hasContact&&<div className="d1-footer-contact"><h2>Entre em contato</h2><p className="d1-footer-contact-label">Canais institucionais de {info.name}</p>{info.whatsapp&&<a href={info.whatsapp.href} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={17} aria-hidden="true"/><span>WhatsApp: {info.whatsapp.text}</span></a>}{info.instagram&&<a href={info.instagram.href} target="_blank" rel="noopener noreferrer"><Instagram size={17} aria-hidden="true"/><span>{info.instagram.text}</span></a>}{info.email&&<a href={info.email.href}><Mail size={17} aria-hidden="true"/><span>{info.email.text}</span></a>}{info.address&&<address><MapPin size={17} aria-hidden="true"/><span>{info.address}</span></address>}</div>}
    </div><div className="d1-footer-bottom"><span>© {new Date().getFullYear()} {info.name}</span><span>Artesanato em fibra de bananeira · Ceará</span></div>
  </div></footer>;
}

function Instagram({size=17}:{size?:number}) {return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none"/></svg>;}

function WhatsAppIcon({size=17}:{size?:number}) {return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.8a8.5 8.5 0 1 1 16.3-3.7Z"/><path d="m8.1 7.3 1.5-.4 1.1 2.5-1 1c.8 1.6 1.9 2.7 3.5 3.5l1-1 2.5 1.1-.4 1.5c-.2.8-1 1.1-1.8 1-3.8-.7-6.8-3.7-7.5-7.5-.1-.8.3-1.5 1.1-1.7Z"/></svg>;}
