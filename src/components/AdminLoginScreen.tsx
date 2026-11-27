import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import wordmark from '../assets/fibrarte-wordmark.svg';
import type { AdminSession } from '../services/adminAuth';
import { authErrorMessage, loginAdministrator, requestPasswordReset } from '../services/adminAuth';

interface Props {
  onSuccess: () => void;
  onReturn: () => void;
  session?: AdminSession;
  notice?: string;
  onLogout?: () => void;
}
export function AdminLoginScreen({ onSuccess, onReturn, session, notice, onLogout }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const submitting = useRef(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    emailInput.current?.focus();
    return () => { mounted.current = false; };
  }, []);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting.current || session?.status === 'checking') return;
    submitting.current = true; setBusy(true); setError(''); setMessage('');
    try {
      if (recovery) {
        await requestPasswordReset(email);
        if (mounted.current) setMessage('Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha. Confira também a caixa de spam.');
      } else {
        await loginAdministrator(email, password);
        if (mounted.current) { setPassword(''); onSuccess(); }
      }
    } catch (failure) { if (mounted.current) { setError(authErrorMessage(failure)); setPassword(''); } }
    finally { submitting.current = false; if (mounted.current) setBusy(false); }
  };
  const checking = session?.status === 'checking';
  const disabled = busy || checking;
  const sessionMessage = notice || session?.message || (session?.status === 'unauthorized' ? 'Esta conta não tem autorização administrativa.' : '');
  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="page-title" aria-busy={disabled}>
        <img src={wordmark} alt="Fibrarte" width={219} height={51} className="admin-login-logo" />
        <p className="admin-login-eyebrow">CATÁLOGO DIGITAL</p>
        <h1 id="page-title" className="admin-login-title">{recovery ? 'Recuperar senha' : 'Acesso administrativo'}</h1>
        <p className="admin-login-intro">{recovery ? 'Informe seu e-mail para receber um link de recuperação.' : 'Entre com sua conta para cuidar do catálogo.'}</p>
        {checking && <p role="status" className="admin-login-feedback">Verificando sua sessão…</p>}
        {sessionMessage && <p role="alert" className="admin-login-feedback admin-login-error">{sessionMessage}</p>}
        <form onSubmit={submit} className="admin-login-form">
          <div><label htmlFor="admin-email">E-mail</label>
            <input ref={emailInput} id="admin-email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} required disabled={disabled}
              placeholder="Seu e-mail" value={email} onChange={e => setEmail(e.target.value)} /></div>
          {!recovery && <div><label htmlFor="admin-password">Senha</label>
            <div className="admin-password-field"><input id="admin-password" type={visible ? 'text' : 'password'} autoComplete="current-password" required disabled={disabled}
              placeholder="Sua senha" value={password} onChange={e => setPassword(e.target.value)} />
              <button type="button" disabled={disabled} aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={visible}
                className="admin-password-toggle" onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={20} /> : <Eye size={20} />}</button></div></div>}
          {error && <p role="alert" className="admin-login-feedback admin-login-error">{error}</p>}
          {message && <p role="status" className="admin-login-feedback">{message}</p>}
          <button type="submit" disabled={disabled} className="admin-login-submit">{busy ? (recovery ? 'Enviando solicitação…' : 'Verificando acesso…') : (recovery ? 'Enviar link de recuperação' : 'Entrar')}</button>
          <button type="button" disabled={disabled} className="admin-login-text-button" onClick={() => {
            setRecovery(v => !v); setPassword(''); setError(''); setMessage('');
          }}>{recovery ? 'Voltar para o login' : 'Esqueci minha senha'}</button>
        </form>
        {session?.email && session.status !== 'authorized' && onLogout && <button type="button" className="admin-login-text-button" onClick={onLogout}>Encerrar sessão desta conta</button>}
        <a href="/" className="admin-login-return" onClick={event => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); onReturn(); }
        }}><ArrowLeft size={16} aria-hidden="true" /> Voltar ao catálogo</a>
      </section>
      <p className="admin-login-caption">Artesanato em fibra de bananeira</p>
    </main>
  );
}
