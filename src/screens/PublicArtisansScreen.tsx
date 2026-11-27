import {useEffect,useState} from 'react';
import {PublicLink} from '../components/PublicLink';
import {ArtisanAvatar} from '../components/ArtisanAvatar';
import {PublicIntro} from '../components/PublicIntro';
import {isFirebaseConfigured} from '../services/firebase';
import {portfolioPath,publicArtisanError,subscribeToActiveArtisans} from '../services/publicArtisans';
import type {PublicArtisan} from '../services/publicArtisans';
import {ArrowUpRight,WifiOff} from 'lucide-react';
import '../public-artisans.css';
export function PublicArtisansScreen({navigate,demoProfiles,demoState}:{navigate:(path:string)=>void;demoProfiles?:PublicArtisan[];demoState?:'loading'|'error'}){
 const [profiles,setProfiles]=useState<PublicArtisan[]>([]),[status,setStatus]=useState('Carregando artesãs…'),[ready,setReady]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(import.meta.env.DEV&&demoProfiles){setProfiles(demoProfiles.filter(p=>p.active));setReady(!demoState);setStatus(demoState==='error'?'Não foi possível carregar as artesãs. Tente novamente.':'Carregando artesãs…');return;}
  let active=true;let timer:ReturnType<typeof setTimeout>;setProfiles([]);setReady(false);
  const fail=(error:unknown)=>{if(active){clearTimeout(timer);setProfiles([]);setReady(false);setStatus(publicArtisanError(error));}};
  const waiting=()=>{if(!active)return;setProfiles([]);setReady(false);setStatus('Carregando artesãs…');clearTimeout(timer);timer=setTimeout(()=>fail({code:'unavailable'}),12000);};
  if(!isFirebaseConfigured()){setStatus('Não foi possível carregar as artesãs neste ambiente. Tente novamente.');return;}
  waiting();const stop=subscribeToActiveArtisans(records=>{if(active){clearTimeout(timer);setProfiles(records.filter(p=>p.active));setReady(true);setStatus('');}},fail,waiting);
  return()=>{active=false;clearTimeout(timer);stop();};
 },[retry,demoState]);
 const loading=!ready&&status==='Carregando artesãs…';
 return <section className="d1-container d71-page d71-artisans-page" id="artisans-content" aria-labelledby="public-artisans-title"><PublicIntro id="public-artisans-title" title="Nossas artesãs" eyebrow="Fibrarte · Histórias que se entrelaçam" description="Conheça as mulheres que dão vida às nossas peças, transformando a fibra da bananeira em arte, cultura e sustentabilidade."/>
 {loading?<div className="d71-artisan-grid" role="status" aria-label="Carregando artesãs" aria-busy="true">{Array.from({length:3},(_,i)=><div key={i} className="d71-skeleton" aria-hidden="true"><span/><div/><div/></div>)}</div>:!ready?<div className="d1-empty" role="alert"><WifiOff size={28} aria-hidden="true"/><h2>Não foi possível carregar as artesãs</h2><p>{status}</p><button type="button" className="d1-button d1-button-primary" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</button></div>:!profiles.length?<div className="d1-empty" role="status"><h2>Em breve, você poderá conhecer as artesãs da Fibrarte.</h2><PublicLink href="/" navigate={navigate} className="d1-button d1-button-primary">Conhecer o catálogo</PublicLink></div>:<ul className="d71-artisan-grid">{profiles.filter(p=>p.active).map(profile=><li className="d71-artisan-card" key={profile.id}><ArtisanAvatar name={profile.name} photoData={profile.photoData} className="d71-avatar" initialsClassName="d71-initials"/><div className="d71-artisan-copy"><h2>{profile.name}</h2>{profile.presentation?.trim()&&<p>{profile.presentation}</p>}</div><PublicLink href={portfolioPath(profile.id)} navigate={navigate} className="d1-button d1-button-primary">Conhecer portfólio <ArrowUpRight size={16} aria-hidden="true"/></PublicLink></li>)}</ul>}
 </section>;
}
