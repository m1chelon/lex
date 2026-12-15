import calendar from '../assets/game/calendar.webp';
import scale from '../assets/game/scale.webp';
import clock from '../assets/game/clock.webp';
import folder from '../assets/game/folder.webp';
import hammer from '../assets/game/hammer.webp';
import mug from '../assets/game/mug.webp';
import lamp from '../assets/game/lamp.webp';
import { useEffect, type CSSProperties } from 'react';
import type { PlanMode } from '../learn/plan';
import { isLowPerformance, reducedMotion } from './settings';
import aprender from '../assets/game/aprender.webp';
import casos from '../assets/game/casos.webp';
import guiada from '../assets/game/guiada.webp';
import memorizar from '../assets/game/memorizar.webp';
import provar from '../assets/game/provar.webp';
import relampago from '../assets/game/relampago.webp';
import simulado from '../assets/game/simulado.webp';
import medal from '../assets/game/medal.webp';

const art = { calendar, scale, clock, folder, hammer, mug, lamp, aprender, casos, 'memorizar-guiada': guiada, memorizar, provar, relampago, simulado, medal };

export function ModeArt({ mode }: { mode: PlanMode | keyof typeof art }) {
  return <img className="mode-art" src={art[mode]} alt="" draggable={false} width={56} height={56} />;
}

export function ClockRing({ elapsed, remaining, duration }: { elapsed: number; remaining: number | null; duration: number }) {
  const fraction = remaining === null ? (elapsed % 60) / 60 : Math.max(0, Math.min(1, remaining / Math.max(1, duration)));
  return <svg className="clock-ring" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <circle cx="12" cy="12" r="10" opacity=".23" />
    <circle cx="12" cy="12" r="10" transform="rotate(-90 12 12)" pathLength="1" strokeDasharray={fraction + ' 1'} />
    <path d="M12 7v5l3 2" strokeLinecap="round" strokeWidth="1.8" />
  </svg>;
}

export function Sparks({ count = 10 }: { count?: number }) {
  return <span aria-hidden="true" className="sparks">
    {Array.from({ length: count }, (_, i) => <i key={i} style={{ '--angle': (360 * i / count) + 'deg', '--reach': (36 + (i * 17 % 42)) + 'px', '--delay': (i % 4) * 48 + 'ms' } as CSSProperties} />)}
  </span>;
}

export function Award({ promotion = false }: { promotion?: boolean }) {
  return <span className={'award' + (promotion ? ' promotion' : '')} aria-hidden="true">
    <Sparks count={promotion ? 24 : 14} /><ModeArt mode="medal" />
  </span>;
}

export function XPTokens() {
  return <span className="xp-tokens" aria-hidden="true">
    {[-88, 74, -54, 92, -78].map((x, i) => <i key={x} style={{ '--x': x + 'px', '--delay': i * 95 + 'ms' } as CSSProperties}>XP</i>)}
  </span>;
}

// One moving highlight at a time. Never intercept a tap or trigger a React render.
export function useGlassReflections() {
  useEffect(() => {
    const quiet = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
    let frame = 0;
    let active: HTMLElement | null = null;
    const clear = () => {
      cancelAnimationFrame(frame);
      active?.style.removeProperty('--shine');
      active = null;
    };
    let looking: HTMLElement | null = null;
    function look(event: Event) {
      const choice = event.target instanceof Element && event.target.closest<HTMLElement>('.study-options .opt, .memory-choices .chip, .law-check button');
      const mascot = choice && choice.closest('.question-content')?.querySelector<HTMLElement>('.mascot-question');
      if (looking) looking.removeAttribute('data-look');
      looking = null;
      if (!choice || !mascot || reducedMotion() || isLowPerformance()) return;
      const box = choice.getBoundingClientRect(), eye = mascot.getBoundingClientRect();
      mascot.dataset.look = box.left+box.width/2 > eye.left+eye.width/2 ? 'right' : 'down';
      looking = mascot;
    }
    document.addEventListener('focusin', look);
    document.addEventListener('pointerover', look, { passive:true });
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return;
      const surface = event.target.closest<HTMLElement>('.home-guide-grid button,.jg-mode,.tabbar,.home-search,.btn-primary,.branch-card,.study-options .opt,.memory-choices .chip,.contest-panel');
      if (surface !== active) clear();
      if (!surface || quiet.matches || document.documentElement.dataset.transparency === 'reduced' || reducedMotion() || isLowPerformance()) return;
      active = surface;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = surface.getBoundingClientRect();
        surface.style.setProperty('--shine', 'radial-gradient(145px 86px at ' + (event.clientX - box.left) + 'px ' + (event.clientY - box.top) + 'px,#f3fdff2e,transparent)');
      });
    }
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', clear);
    document.addEventListener('scroll', clear, true);
    return () => {
      clear();
      document.removeEventListener('focusin',look);
      document.removeEventListener('pointerover',look);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', clear);
      document.removeEventListener('scroll', clear, true);
    };
  }, []);
}
