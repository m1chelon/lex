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

// Let navigation start immediately while the decorative cover turns.
function openBook(card: HTMLButtonElement) {
  if (reducedMotion() || isLowPerformance() || !card.animate) return;
  const rect = card.getBoundingClientRect();
  const book = document.createElement('div');
  book.className = 'book-opening';
  book.setAttribute('aria-hidden', 'true');
  Object.assign(book.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  const art = card.querySelector<HTMLImageElement>('.cover-painting');
  if (!art) return;
  book.append(art.cloneNode());
  document.body.append(book);
  const animation = book.animate([
    { transform: 'perspective(800px) rotateY(0deg)', opacity: 1 },
    { transform: 'perspective(800px) rotateY(-48deg)', opacity: .9, offset: .5 },
    { transform: 'perspective(800px) rotateY(-106deg)', opacity: 0 },
  ], { duration: 410, easing: 'cubic-bezier(.25,.6,.25,1)' });
  animation.onfinish = animation.oncancel = () => book.remove();
}

export function CatalogCard({ kind, title, icon, subtitle, seen, total, active, onOpen }: {
  kind: CoverKind; title: string; icon: ReactNode; subtitle: string;
  seen?: number; total?: number; active?: boolean; onOpen: () => void;
}) {
  return <button className={'course' + (active ? ' active' : '')} data-kind={kind}
    onPointerMove={tilt} onPointerLeave={reset} onPointerCancel={reset}
    style={{ '--read': (total ? Math.min(100, (seen ?? 0) / total * 100) : 0) + '%' } as React.CSSProperties}
    onClick={event => { haptic('tap'); openBook(event.currentTarget); onOpen(); }}>
    <CourseCover kind={kind} />
    <span className="book-binding" aria-hidden="true" />
    {!!total && !!seen && <span className="book-frame" aria-hidden="true" />}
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
