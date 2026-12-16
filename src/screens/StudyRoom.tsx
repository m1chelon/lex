import { useEffect, useState } from 'react';
import { db } from '../data/db';
import { profileStorageKey } from '../data/profiles';
import { getCareer, RANKS } from '../learn/career';
import { Mascot } from '../ui/Mascot';
import { ModeArt } from '../ui/GameArt';
import { pomodoroSeconds } from '../learn/pomodoro';
import { PomodoroSheet, usePomo } from '../ui/Pomodoro';
import { PageHeader, Segmented, useLiveAsync } from '../ui/primitives';
import { haptic } from '../ui/settings';
import { nav } from '../ui/nav';

const activities = [
  { id:'read', label:'Ler', mood:'think', art:'aprender' },
  { id:'write', label:'Escrever', mood:'proud', art:'provar' },
  { id:'coffee', label:'Café', mood:'happy', art:'mug' },
  { id:'sleep', label:'Dormir', mood:'sleep', art:null },
] as const;
const roomKey = profileStorageKey('lex.room.v1');
function readRoom() {
  try {
    const room = JSON.parse(localStorage.getItem(roomKey) ?? '{}');
    return { left: room.left !== false, light: room.light !== false, action: activities.findIndex(a => a.id === room.action) };
  } catch { return { left:true, light:true, action:0 }; }
}

export function CapiDesk({ initial = 0, size = 140 }: { initial?: number; size?: number }) {
  const [turn, setTurn] = useState(initial);
  const activity = activities[turn % activities.length];
  return <button className="desk-capi" data-action={activity.id} aria-label={'Capi · ' + activity.label + '. Trocar atividade'}
    onClick={() => { haptic('soft'); setTurn(v => v + 1); }}>
    <Mascot key={turn} size={size} mood={activity.mood} decorative />
    {activity.art && <ModeArt mode={activity.art} />}
  </button>;
}

export function StudyRoom() {
  const [room, setRoom] = useState(readRoom);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pomo = usePomo();
  const progress = useLiveAsync(async () => {
    const [keys, career] = await Promise.all([db.reviews.orderBy('cardId').uniqueKeys(),getCareer()]);
    return { books: keys.length, career };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const save = (patch: Partial<typeof room>) => {
    const next = { ...room, ...patch };
    setRoom(next);
    try { localStorage.setItem(roomKey, JSON.stringify({ ...next, action: activities[next.action]?.id })); } catch { /* modo privado */ }
  };
  const seconds = pomo ? pomodoroSeconds(pomo, now) : 0;
  const action = pomo ? (pomo.phase === 'focus' ? 1 : 2) : Math.max(0,room.action);
  const books = progress?.books ?? 0;
  const awards = RANKS.slice(1,(progress?.career.rank ?? 0)+1);
  return <div className="stack room-page">
    <PageHeader title="Sala de estudos" sub="O cantinho da Capi" />
    <div className="room" data-left={room.left} data-light={room.light} data-focus={pomo?.phase}>
      <div className="room-window" aria-hidden="true" />
      <div className="room-shelf" aria-label={books + ' questões diferentes praticadas'}>
        {Array.from({ length: Math.min(20, Math.ceil(books/10)) }, (_,i) => <i key={i} />)}
      </div>
      <div className="room-diplomas" aria-hidden="true">{awards.map(rank => <ModeArt key={rank.name} mode="simulado" />)}</div>
      <time>{new Date(now).toLocaleTimeString('pt-BR',{ hour:'2-digit',minute:'2-digit' })}</time>
      <div className="room-desk" />
      {books>=5 && <div className="room-plant" aria-label="Planta da Capi" data-grown={books>=30}>
        <i/><i/><i/>{books>=30 && <><i/><i/></>}<b/>
      </div>}
      {books>=60 && <div className="room-medal"><ModeArt mode="medal" /></div>}
      <button className="room-lamp" aria-label="Luminária" aria-pressed={room.light} onClick={() => save({ light:!room.light })}><ModeArt mode="lamp" /></button>
      <div className="room-stack" aria-hidden="true"><ModeArt mode="memorizar-guiada" /></div>
      <CapiDesk key={action} initial={action} size={220} />
      <button className="room-timer" onClick={() => setOpen(true)}><ModeArt mode="clock" />
        {pomo ? (pomo.paused ? 'Pausado' : pomo.phase === 'focus' ? 'Foco' : 'Pausa') + ' · ' + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') : 'Iniciar Pomodoro'}
      </button>
    </div>
    <div className="stack card">
      <h2 className="title-s">Organizar a mesa</h2>
      <Segmented label="Posição da luminária" value={room.left ? 'left' : 'right'} options={[{ id:'left',label:'Luz à esquerda' },{ id:'right',label:'Luz à direita' }]} onChange={v => save({left:v==='left'})} />
      <p className="small muted">Toque na luminária para ligar ou apagar. Toque na Capi para mudar a atividade.</p>
      {!pomo && <Segmented label="Atividade ao entrar" value={activities[action].id} options={activities.map(({id,label}) => ({id,label}))} onChange={id => save({action:activities.findIndex(a=>a.id===id)})} />}
      <button className="btn btn-quiet" onClick={() => nav.push({ name:'capi-shop' })}>Trocar roupa da Capi</button>
    </div>
    <div className="stack card">
      <h2 className="title-s">Estante de conquistas</h2>
      <p className="small muted">{books} questões diferentes praticadas. Cada livro na estante representa até dez questões, com espaço para vinte volumes.</p>
      <p className="small muted">{books<5?`Faltam ${5-books} questões diferentes para ganhar a planta.`:books<30?`A muda cresce em mais ${30-books} questões diferentes.`:books<60?`A planta cresceu! Faltam ${60-books} questões diferentes para a medalha.`:'Planta adulta e medalha de dedicação na sala.'}</p>
      <p>{awards.length ? 'Diplomas da Capi · ' + awards.map(a => a.name).join(' · ') : 'O primeiro diploma da Capi chega com a promoção a Assessor.'}</p>
    </div>
    <PomodoroSheet open={open} onClose={() => setOpen(false)} />
  </div>;
}
