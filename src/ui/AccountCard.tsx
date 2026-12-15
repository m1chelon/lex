// Conta Google opcional: entrar, ver a última sincronização, sincronizar e sair.
import { useSyncExternalStore } from 'react';
import { cloudState, signInWithGoogle, signOutCloud, syncNow, useCloud } from '../data/cloudSync';
import { haptic } from './settings';
import { toast } from './primitives';
import { ICloud } from './icons';

function ago(at?: number) {
  if (!at) return 'ainda não sincronizado';
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'sincronizado agora';
  if (s < 3600) return `sincronizado há ${Math.round(s / 60)} min`;
  return `sincronizado às ${new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

function GoogleG() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
}

function onConnectionChange(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

export function AccountCard() {
  const online = useSyncExternalStore(onConnectionChange, () => navigator.onLine);
  const c = useCloud();
  if (c.status === 'signed-in' && c.user) {
    return (
      <section className="account-card glass" aria-label="Conta Google">
        <div className="row" style={{ gap: 12 }}>
          {c.user.photo ? <img className="account-photo" src={c.user.photo} alt="" referrerPolicy="no-referrer" /> : <span className="account-photo"><ICloud size={20} /></span>}
          <span className="grow" style={{ minWidth: 0 }}>
            <strong className="ellipsis">{c.user.name}</strong>
            <small className="muted ellipsis" style={{ display: 'block' }}>{c.user.email}</small>
            <small className={c.error ? 'warn' : 'muted'} role="status">{!online ? 'Offline · Progresso local' : c.syncing ? 'Sincronizando…' : c.error ?? `Progresso ${ago(c.lastSync)}`}</small>
          </span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-quiet btn-sm grow" disabled={!online || c.syncing} onClick={async () => { haptic('tap'); await syncNow(); if (!cloudErrorNow()) toast('Progresso sincronizado'); }}><ICloud size={16} /> Sincronizar agora</button>
          <button className="btn btn-quiet btn-sm" onClick={async () => { haptic('soft'); await signOutCloud(); toast('Você saiu da conta. O progresso continua neste aparelho.'); }}>Sair</button>
        </div>
      </section>
    );
  }
  return (
    <section className="account-card glass" aria-label="Conta Google">
      <strong>Leve seu progresso para qualquer aparelho</strong>
      <p className="small muted" style={{ margin: 0 }}>{online ? 'Use a mesma conta Google e o mesmo perfil no celular, tablet e computador. Confira a última sincronização antes de trocar de aparelho.' : 'Você está offline. Seu progresso fica neste aparelho. Conecte-se para entrar com o Google.'}</p>
      <button className="btn btn-google btn-block" disabled={!online || c.status === 'loading'} onClick={async () => { haptic('tap'); try { await signInWithGoogle(); } catch { /* mensagem já exibida */ } }}>
        <GoogleG /> {c.status === 'loading' ? 'Carregando…' : 'Entrar com Google'}
      </button>
      {c.error && <p className="small warn" role="alert" style={{ margin: 0 }}>{c.error}</p>}
    </section>
  );
}

const cloudErrorNow = () => cloudState().error;
