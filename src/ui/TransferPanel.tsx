import { useRef, useState } from 'react';
import { loadSession, sessionInProgress, type SessionState } from '../learn/session';
import { packSession, receiveSession, unpackSession } from '../data/transfer';
import { transferSlot, useCloud } from '../data/cloudSync';
import { nav } from './nav';
import { Sheet, useLiveAsync } from './primitives';
import { ICloud, IUpload, IDownload } from './icons';

function describe(s: SessionState) {
  const item = s.items[s.index];
  const elapsed = Math.floor(((s.pausedAt ?? s.startedAt) - s.startedAt) / 1000);
  const detail = item.blanks && s.results.length === s.index ? ' · Lacuna ' + ((s.draft?.length ?? 0) + 1) + ' de ' + item.blanks.length : '';
  return `${item.where || s.config.title || 'Treino'} · Etapa ${s.index + 1}${detail} · ${Math.floor(elapsed/60)}:${String(elapsed%60).padStart(2,'0')} de treino`;
}

export function TransferPanel() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [incoming, setIncoming] = useState<SessionState>();
  const file = useRef<HTMLInputElement>(null);
  const local = useLiveAsync(loadSession, []);
  const cloud = useCloud().status === 'signed-in';
  const paused = sessionInProgress(local) && local.pausedAt ? local : null;
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setMessage(''); setBusy(true);
    try { await action(); }
    catch (e) { setMessage(e instanceof Error && !(e instanceof SyntaxError) && e.name !== 'FirebaseError' ? e.message : 'Falha na transferência. Confira a conexão ou o arquivo.'); }
    finally { setBusy(false); }
  }
  return <>
    <button className="btn btn-quiet" onClick={() => { setIncoming(undefined); setMessage(''); setOpen(true); }}><ICloud size={20}/> Continuar em outro aparelho</button>
    <Sheet open={open} onClose={() => setOpen(false)} label="Transferir treino">
      <div className="stack transfer-panel">
        <h2 className="title-m">Transferir treino</h2>
        <p className="small muted">Pause pelo × da questão. Envie uma cópia para a mesma conta Google ou leve o arquivo ao outro aparelho. Abra Perfil → Continuar em outro aparelho para receber.</p>
        <p className="small">A cópia leva o treino e o cronômetro pausado. O histórico completo fica no backup do perfil.</p>
        {paused && <div className="card stack">
          <strong>Treino neste aparelho</strong><p>{describe(paused)}</p>
          {cloud && <button disabled={busy} className="btn btn-quiet" onClick={() => run(async () => {
            await transferSlot(packSession(paused)); setMessage('Enviado. No outro aparelho, escolha Receber da conta.');
          })}>Enviar à conta e substituir o último envio</button>}
          <button className="btn btn-quiet" disabled={busy} onClick={() => run(async () => {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([packSession(paused)], {type:'application/json'}));
            link.download = 'lex-treino.json'; document.body.append(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(link.href), 5000);
          })}><IDownload size={18}/> Baixar treino</button>
        </div>}
        {cloud && <button disabled={busy} className="btn btn-quiet" onClick={() => run(async () => { setIncoming(undefined); setIncoming(unpackSession(await transferSlot())); })}>Receber da conta</button>}
        <input type="file" hidden ref={file} accept=".json,application/json" onChange={event => {
          const selected = event.target.files?.[0]; event.target.value = '';
          if (selected) void run(async () => { setIncoming(undefined); setIncoming(unpackSession(await selected.text())); });
        }}/>
        <button disabled={busy} className="btn btn-quiet" onClick={() => file.current?.click()}><IUpload size={18}/> Receber arquivo de treino</button>
        {incoming && <><strong>Treino recebido</strong><p>{describe(incoming)}</p>
          <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => {
            await receiveSession(incoming); setOpen(false); nav.push({ name:'session', resume:true });
          })}>Retomar neste aparelho</button></>}
        <p role="status">{busy ? 'Aguarde…' : message}</p>
      </div>
    </Sheet>
  </>;
}
