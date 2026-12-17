import { useLayoutEffect, useRef } from 'react';
import { isLowPerformance, reducedMotion } from './settings';

// Um indicador por grupo. Um segundo toque parte da posição visível, mesmo
// quando a animação anterior ainda não chegou ao botão de destino.
export function SelectionPill({ value, className }: { value: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const quiet = reducedMotion() || isLowPerformance();
  useLayoutEffect(() => {
    const pill = ref.current;
    const group = pill?.parentElement;
    if (!pill || !group) return;
    const button = group.querySelector<HTMLElement>(':scope > button:is([aria-current=page],[aria-pressed=true])');
    function align(move: boolean) {
      if (!pill) return;
      if (!button || !button.offsetWidth || !button.offsetHeight) {
        pill.hidden = true;
        return;
      }
      const x = button.offsetLeft, y = button.offsetTop;
      const w = button.offsetWidth, h = button.offsetHeight;
      if (!pill.hidden && pill.offsetLeft === x && pill.offsetTop === y &&
          pill.offsetWidth === w && pill.offsetHeight === h && !quiet) return;
      const from = move && !quiet && !pill.hidden && pill.style.width ? pill.getBoundingClientRect() : null;
      pill.getAnimations?.().forEach(a => a.cancel());
      pill.hidden = false;
      Object.assign(pill.style, {
        left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px',
        borderRadius: getComputedStyle(button).borderRadius,
      });
      if (!from?.width || !from.height || !pill.animate) return;
      const to = pill.getBoundingClientRect();
      if (!to.width || !to.height) return;
      const dx = from.left - to.left, dy = from.top - to.top;
      const transform = `translate3d(${dx}px,${dy}px,0) scale(${from.width / to.width},${from.height / to.height})`;
      pill.animate([{ transform }, { transform: 'none' }], {
        duration: 340, easing: 'cubic-bezier(.22,.61,.25,1)',
      });
    }
    align(true);
    // Ao girar o aparelho a barra pode passar da horizontal para a vertical.
    const resize = () => align(false);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(group);
    if (button) observer.observe(button);
    return () => observer.disconnect();
  }, [value, quiet]);

  return <span className={'selection-pill ' + className} ref={ref} aria-hidden="true" />;
}
