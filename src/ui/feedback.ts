import { useEffect } from 'react';
import { getSettings, isLowPerformance, reducedMotion, setSettings, useSettings } from './settings';
import { toast } from './primitives';

let context: AudioContext | undefined;
type Cue = 'glass' | 'page' | 'correct' | 'stamp' | 'award';

// Short, locally synthesized cues. Only open the audio device following a user gesture.
export function playSound(cue: Cue, run = 1) {
  if (!getSettings().sound || typeof AudioContext === 'undefined' || document.hidden) return;
  try {
    const ctx = context ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    function envelope(node: AudioScheduledSourceNode, start: number, duration: number, volume: number, filter?: BiquadFilterNode) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      if (filter) node.connect(filter).connect(gain); else node.connect(gain);
      gain.connect(ctx.destination);
      node.start(start);
      node.stop(start + duration);
    }
    if (cue === 'page' || cue === 'stamp' || cue === 'correct') {
      const page = cue === 'page';
      const noise = ctx.createBufferSource();
      noise.buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .22), ctx.sampleRate);
      const data = noise.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(page ? 750 : 280, now);
      filter.frequency.exponentialRampToValueAtTime(page ? 3400 : 80, now + .12);
      envelope(noise, now, page ? .22 : .13, page ? .055 : .32, filter);
      if (page) return;
    }
    const series = [392,440,494,587,659,784,880,988];
    const notes = cue === 'award' ? [523,659,784,1046] : cue === 'correct' ? [series[Math.min(7, Math.max(0,run-1))],1046]
      : cue === 'stamp' ? [124] : [972,1458];
    notes.forEach((hz, i) => {
      const tone = ctx.createOscillator();
      tone.frequency.value = hz;
      const glass = cue === 'glass';
      envelope(tone, now + i * (glass ? .018 : .085), glass ? .135 : .3, (glass ? .028 : .075) / (1 + i * .4));
    });
  } catch { /* O jogo continua quando o aparelho bloqueia o áudio. */ }
}

export async function enableTilt(on: boolean) {
  if (!on) { setSettings({ tilt: false }); return; }
  try {
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    if (!sensor || !isSecureContext || (sensor.requestPermission && await sensor.requestPermission() !== 'granted')) {
      toast('O sensor de inclinação está indisponível ou sem permissão.');
      return;
    }
    setSettings({ tilt: true });
  } catch { toast('O navegador bloqueou o sensor de inclinação.'); }
}

export function useAtmosphere() {
  const { tilt, transparency, perf, motion, studyFocus, sound } = useSettings();
  useEffect(() => {
    if (!sound) return;
    const click = (e: Event) => {
      const button = e.target instanceof Element && e.target.closest('button');
      if (!button || button.closest('.memory-choices,.study-options,.conf')) return;
      playSound(button.matches('.course,.ramo-law,.continue-item,.answer-dock .btn-primary,.turn-page') ? 'page' : 'glass');
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, [sound]);
  useEffect(() => {
    if (!tilt || transparency === 'reduced' || isLowPerformance() || reducedMotion() || matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches) return;
    const root = document.documentElement;
    let last = -100, origin: number | undefined;
    const sense = (event: DeviceOrientationEvent) => {
      if (event.gamma == null || event.beta == null || document.hidden || reducedMotion() || performance.now() - last < 55) return;
      last = performance.now();
      origin ??= event.beta;
      const pos = (angle: number) => Math.round(Math.min(100, Math.max(0, 50 + angle * 1.9))) + '%';
      root.style.setProperty('--glide', `radial-gradient(ellipse at ${pos(event.gamma)} ${pos(event.beta - origin)}, #d6faff29, transparent 66%)`);
    };
    window.addEventListener('deviceorientation', sense);
    return () => { window.removeEventListener('deviceorientation', sense); root.style.removeProperty('--glide'); };
  }, [tilt, transparency, perf, motion, studyFocus]);
}

export function fitWord(button: HTMLElement) {
  if (reducedMotion() || isLowPerformance() || !button.animate) return;
  const blank = button.closest('.question-content')?.querySelector('.mblank.current');
  if (!blank) return;
  const from = button.getBoundingClientRect(), to = blank.getBoundingClientRect();
  if (to.bottom < 0 || to.top > innerHeight) return;
  const word = document.createElement('span');
  word.textContent = button.textContent;
  word.setAttribute('aria-hidden', 'true');
  word.className = 'flying-word';
  Object.assign(word.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px' });
  document.body.append(word);
  const x = to.left + (to.width - from.width) / 2 - from.left;
  const y = to.top - from.top;
  const anim = word.animate([{ transform:'scale(1)' }, { transform:`translate(${x*.52}px,${y*.65-12}px) rotate(-5deg)`, opacity:.92 },
    { transform:`translate(${x}px,${y}px) scale(.7)`, opacity:0 }], { duration:320, easing:'ease-out' });
  anim.onfinish = anim.oncancel = () => word.remove();
}
