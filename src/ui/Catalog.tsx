import { Segmented } from './primitives';
import { setSettings, useSettings } from './settings';
import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { CourseCover, type CoverKind } from './CourseCover';
import { ICheck, IChevR, IClose, ISearch } from './icons';
import { haptic, isLowPerformance, reducedMotion } from './settings';

export function Library({children, extra = ''}: { children:ReactNode; extra?:string }) {
  const { library } = useSettings();
  const grid = useRef<HTMLDivElement>(null);
  const previous = useRef(library);
  useLayoutEffect(() => {
    const changed = previous.current !== library;
    previous.current = library;
    if (!changed || reducedMotion() || isLowPerformance()) return;
    const reveal = grid.current?.animate?.(
      [{ opacity: .64, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
      { duration: 280, easing: 'cubic-bezier(.22,.61,.25,1)' },
    );
    return () => reveal?.cancel();
  }, [library]);
  return <>
    <Segmented className="library-view" label="Visualização da biblioteca" value={library} options={[{id:'estante',label:'Estante'}, {id:'grade',label:'Grade'}, {id:'lista',label:'Lista'}]} onChange={value => setSettings({ library:value })} />
    <div ref={grid} className={'contest-catalog '+extra} data-view={library}>{children}</div>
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
    if (!target || !rect.width || !rect.height) { book.remove(); return; }
    // Apenas a camada decorativa se move. A capa não deve recalcular o layout
    // a cada quadro, nem continuar sobre outra tela se o usuário já voltou.
    const dx = target.left - rect.left, dy = target.top - rect.top;
    const end = `translate3d(${dx}px,${dy}px,0) scale(${target.width / rect.width},${target.height / rect.height})`;
    const animation = book.animate([
      { transform: 'none', opacity: .95 },
      { transform: end, opacity: 0 },
    ], { duration: 340, easing: 'cubic-bezier(.22,.7,.22,1)' });
    const cancel = () => animation.cancel();
    const clear = () => {
      window.removeEventListener('pointerdown', cancel, true);
      window.removeEventListener('keydown', cancel, true);
      book.remove();
    };
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('keydown', cancel, true);
    animation.onfinish = animation.oncancel = clear;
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
