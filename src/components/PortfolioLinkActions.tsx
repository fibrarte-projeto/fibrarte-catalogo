import { useRef, useState } from 'react';
import { copyPortfolioLink, sharePortfolioLink, supportsPortfolioShare } from '../services/portfolioSharing';
export function PortfolioLinkActions({url, title}: {url: string; title: string}) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const act = async (share: boolean) => {
    if (working.current) return;
    working.current = true; setBusy(true); setMessage(''); setError('');
    try {
      if (share) {
        const result = await sharePortfolioLink(url, title);
        setMessage(result === 'shared' ? 'Link compartilhado.' : result === 'copied' ? 'Link copiado.' : 'Compartilhamento cancelado.');
      } else {await copyPortfolioLink(url); setMessage('Link copiado. Agora você pode colar onde quiser compartilhar.');}
    } catch (failure) {setError(failure instanceof Error ? failure.message : 'Não foi possível copiar o link.');}
    finally {working.current = false; setBusy(false);}
  };
  return <div>
    <div className="flex flex-wrap gap-3">
      <a href={url} target="_blank" rel="noopener noreferrer" className="brand-button brand-button-outline inline-flex items-center justify-center">Visualizar</a>
      <button type="button" className="brand-button" disabled={busy} onClick={() => act(false)}>Copiar link</button>
      {supportsPortfolioShare(url) && <button type="button" className="brand-button brand-button-outline" disabled={busy} onClick={() => act(true)}>Compartilhar</button>}
    </div>
    {message && <p role="status" className="mt-3 text-sm text-[#3C5C2D]">{message}</p>}
    {error && <div className="mt-3"><p role="alert" className="text-sm text-red-800">{error}</p>
      <label className="mt-2 block text-sm">Link para copiar manualmente
        <input className="brand-input mt-2" readOnly value={url} onFocus={event => event.target.select()} />
      </label></div>}
  </div>;
}
