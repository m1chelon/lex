import { Segmented } from './primitives';
import { setSettings, useSettings } from './settings';
import { useRef, type PointerEvent, type ReactNode } from 'react';
import { CourseCover, type CoverKind } from './CourseCover';
import { ICheck, IChevR, IClose, ISearch } from './icons';
import { haptic, isLowPerformance, reducedMotion } from './settings';

export function Library({children, extra = ''}: { children:ReactNode; extra?:string }) {
  const { library } = useSettings();
  return <>
    <Segmented label="Visualização da biblioteca" value={library} options={[{id:'estante',label:'Estante'}, {id:'grade',label:'Grade'}, {id:'lista',label:'Lista'}]} onChange={value => setSettings({ library:value })} />
    <div className={'contest-catalog '+extra} data-view={library}>{children}</div>
  </>;
}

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
  requestAnimationFrame(() => {
    const header = document.querySelector<HTMLElement>('.screen:not([aria-hidden]) .contest-cover-header');
    const target = header?.getBoundingClientRect();
    const width = target?.width || Math.min(innerWidth - 32, rect.width * 1.3);
    const left = (innerWidth-width)/2;
    const top = target?.top ?? Math.max(16, rect.top-48);
    const end = { left:left+'px', top:top+'px', width:width+'px', height:(target?.height || rect.height)+'px' };
    const animation = book.animate([
      { transform:'perspective(900px) rotateY(0deg)', opacity:1 },
      { transform:'perspective(900px) translateZ(42px) rotateY(-12deg)', offset:.28 },
      { ...end, transform:'perspective(900px) rotateY(0deg)', opacity:.95, offset:.64 },
      { ...end, transform:'perspective(900px) rotateY(-90deg)', opacity:0 },
    ], { duration:580, easing:'cubic-bezier(.3,.6,.4,1)' });
    animation.onfinish = animation.oncancel = () => book.remove();
  });
}

export function CatalogCard({ kind, title, icon, subtitle, seen, total, active, onOpen }: {
  kind: CoverKind; title: string; icon: ReactNode; subtitle: string;
  seen?: number; total?: number; active?: boolean; onOpen: () => void;
}) {
  return <button className={'course' + (active ? ' active' : '')} data-kind={kind}
    onPointerMove={tilt} onPointerLeave={reset} onPointerCancel={reset}
    style={{ '--depth': Math.round(3 + Math.min(9, Math.sqrt(total ?? 0) / 4)) + 'px', '--read': (total ? Math.min(100, (seen ?? 0) / total * 100) : 0) + '%' } as React.CSSProperties}
    onClick={event => { haptic('tap'); openBook(event.currentTarget); onOpen(); }}>
    <CourseCover kind={kind} />
    {!!seen && <span className="bookmark" aria-hidden="true" />}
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
