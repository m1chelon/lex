import { getSettings } from './settings';
import { useEffect } from 'react';

const field = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

// Use the active view's controls so keyboard answers follow the same rules as taps.
function studyKey(event: KeyboardEvent) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey ||
      event.metaKey || event.altKey || event.shiftKey) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(field) || document.querySelector('dialog[open]:not(.tj-session), [role="dialog"][aria-modal="true"]')) return;
  const quiz = document.querySelector('dialog.tj-session[open]');
  const panels = quiz ? quiz.querySelectorAll<HTMLElement>('.study-layout')
    : document.querySelectorAll<HTMLElement>('.screen:not([aria-hidden=true]) .study-layout');
  if (panels.length !== 1) return;
  const panel = panels[0];
  const key = event.key;
  const keys = getSettings().bindings;
  const matches = (value:string) => key.toLowerCase() === value.toLowerCase();
  let control: HTMLButtonElement | null | undefined;
  if (matches(keys.pause)) control = panel.querySelector<HTMLButtonElement>('.question-toolbar > button:first-child');
  else if (matches(keys.advance) && (key !== 'Enter' || !target?.closest('button, a, summary, [role=button]'))) {
    control = panel.querySelector<HTMLButtonElement>('footer.answer-dock .btn-primary');
  } else if (matches(keys.previous) || matches(keys.next)) {
    control = panel.querySelector<HTMLButtonElement>(matches(keys.previous) ? '[data-step=previous]' : '[data-step=next]');
  } else if (/^[1-9a-e]$/i.test(key) && !panel.hasAttribute('data-preview')) {
    if (!/\d/.test(key) && !panel.querySelector('.opt-key')) return;
    const index = /\d/.test(key) ? Number(key) - 1 : key.toLowerCase().charCodeAt(0) - 97;
    control = panel.querySelectorAll<HTMLButtonElement>('.study-options > .opt, .memory-choices > .chip, .law-check > button, .order-options > .opt')[index];
  }
  if (!control || control.disabled || !control.getClientRects().length) return;
  event.preventDefault();
  control.click();
}

export function usePlatform() {
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;
    function measure() {
      const input = document.activeElement;
      // Some browsers already resize the page. Only compensate for an overlay keyboard.
      const covered = viewport && viewport.scale === 1 && innerHeight - viewport.height > 100 && input?.matches(field);
      if (covered && input) {
        root.style.setProperty('--keyboard-height', `${viewport.height}px`);
        root.style.setProperty('--keyboard-top', `${viewport.offsetTop}px`);
        root.dataset.keyboard = 'open';
        const bounds = input.getBoundingClientRect();
        if (bounds.bottom > viewport.offsetTop + viewport.height || bounds.top < viewport.offsetTop) {
          input.scrollIntoView({ block: 'nearest' });
        }
      } else {
        delete root.dataset.keyboard;
        root.style.removeProperty('--keyboard-height');
        root.style.removeProperty('--keyboard-top');
      }
    }
    function queue() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    viewport?.addEventListener('resize', queue);
    viewport?.addEventListener('scroll', queue);
    window.addEventListener('focusin', queue);
    window.addEventListener('focusout', queue);
    window.addEventListener('keydown', studyKey);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', queue);
      viewport?.removeEventListener('scroll', queue);
      window.removeEventListener('focusin', queue);
      window.removeEventListener('focusout', queue);
      window.removeEventListener('keydown', studyKey);
    };
  }, []);
}
