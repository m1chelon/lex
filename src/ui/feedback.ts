import { useEffect } from 'react';
import { getSettings, isLowPerformance, reducedMotion, setSettings, useSettings, type Cue } from './settings';
import { toast } from './primitives';

let context: AudioContext | undefined;


// Short, locally synthesized cues. Only open the audio device following a user gesture.
export function playSound(cue: Cue, run = 1) {
  const level = getSettings().levels[cue] / 100;
  if (!level || !getSettings().sound || typeof AudioContext === 'undefined' || document.hidden) return;
  try {
    const ctx = context ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    function envelope(node: AudioScheduledSourceNode, start: number, duration: number, volume: number, filter?: BiquadFilterNode) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * level, start + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      if (filter) node.connect(filter).connect(gain); else node.connect(gain);
      gain.connect(ctx.destination);
      node.start(start);
      node.stop(start + duration);
    }
    if (cue === 'writing') {
      const pencil = ctx.createBufferSource();
      pencil.buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * .085), ctx.sampleRate);
      const data = pencil.buffer.getChannelData(0);
      for (let i=0; i<data.length; i++) data[i] = Math.random()*2-1;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.Q.value = 2;
      band.frequency.setValueAtTime(1850, now);
      band.frequency.linearRampToValueAtTime(4600, now+.08);
      envelope(pencil,now,.085,.07,band);
      return;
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
    const notes = cue === 'award' ? (run>=50 ? [523,659,784,1046,1318,1568] : run>=20 ? [523,784,988,1175,1568] : run>=10 ? [494,659,784,1175] : [523,659,784,1046]) : cue === 'correct' ? [series[Math.min(7, Math.max(0,run-1))],1046]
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
      if (!button || button.closest('.memory-choices,.study-options,.conf,.sound-mixer')) return;
      playSound(button.matches('.course,.ramo-law,.continue-item,.answer-dock .btn-primary,.turn-page') ? 'page' : 'glass');
    };
    let last = 0;
    function write(event: Event) {
      if (event.target instanceof Element && event.target.matches('.question-content form input,.pdf-companion textarea') && performance.now()-last>130) {
        last=performance.now(); playSound('writing');
      }
    }
    document.addEventListener('input',write);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('input',write);
      document.removeEventListener('click', click, true);
    };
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
  const view = blank.closest('.question-body')?.getBoundingClientRect();
  if (to.bottom < (view?.top ?? 0) || to.top > (view?.bottom ?? innerHeight)) return;
  const word = document.createElement('span');
  word.textContent = button.textContent;
  word.setAttribute('aria-hidden', 'true');
  word.className = 'flying-word';
  Object.assign(word.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px' });
  document.body.append(word);
  // Re-measure after React lays out the actual answer, including a wrapped line.
  requestAnimationFrame(() => {
  if (!blank.isConnected) { word.remove(); return; }
  const dest = blank.getBoundingClientRect();
  const x = dest.left + (dest.width - from.width) / 2 - from.left;
  const y = dest.top - from.top;
  const anim = word.animate([{ transform:'scale(1)' }, { transform:`translate(${x*.52}px,${y*.65-12}px) rotate(-5deg)`, opacity:.92 },
    { transform:`translate(${x}px,${y}px) scale(.7)`, opacity:0 }], { duration:320, easing:'ease-out' });
  anim.oncancel = () => word.remove();
  anim.onfinish = () => {
    word.remove();
    if (!blank.isConnected || reducedMotion()) return;
    const color = blank.classList.contains('bad') ? '#ff8d86' : blank.classList.contains('ok') ? '#67f3bf' : '#a6dfff';
    blank.animate([{boxShadow:'0 0 0 0 '+color},{boxShadow:'0 0 0 7px transparent'}],{duration:390});
  };
  });
}
