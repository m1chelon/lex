import { useRef, type PointerEvent, type ReactNode } from 'react';
import { CourseCover, type CoverKind } from './CourseCover';
import { ICheck, IChevR, IClose, ISearch } from './icons';
import { haptic, isLowPerformance, reducedMotion } from './settings';

export function CatalogSearch({ label, query, change }: {
  label: string; query: string; change: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="catalog-search">
    <ISearch size={19} />
    <input type="search" aria-label={label} placeholder={label} value={query} ref={input}
      onChange={event => change(event.target.value)} />
    {query && <button aria-label="Limpar busca" onClick={() => { change(''); input.current?.focus(); }}><IClose size={17} /></button>}
  </div>;
}

function tilt(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType === 'touch' || reducedMotion() || isLowPerformance()) return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  card.style.setProperty('--mx', String(x - .5));
  card.style.setProperty('--my', String(y - .5));
}
function reset(event: PointerEvent<HTMLButtonElement>) {
  event.currentTarget.style.removeProperty('--mx');
  event.currentTarget.style.removeProperty('--my');
}

export function CatalogCard({ kind, title, icon, subtitle, seen, total, active, onOpen }: {
  kind: CoverKind; title: string; icon: ReactNode; subtitle: string;
  seen?: number; total?: number; active?: boolean; onOpen: () => void;
}) {
  return <button className={'course' + (active ? ' active' : '')} data-kind={kind}
    onPointerMove={tilt} onPointerLeave={reset} onPointerCancel={reset}
    onClick={() => { haptic('tap'); onOpen(); }}>
    <CourseCover kind={kind} />
    <span className="catalog-badge">{icon}</span>
    {active && <span className="catalog-current"><ICheck size={13} />Em estudo</span>}
    <span className="contest-cover-copy">
      <strong>{title}</strong>
      <small>{subtitle}</small>
      {!!total && <progress value={seen ?? 0} max={total} aria-label={'Progresso em ' + title} />}
      <IChevR size={17} className="catalog-arrow" />
    </span>
  </button>;
}
