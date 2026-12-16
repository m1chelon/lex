import { useSyncExternalStore } from 'react';
import type { Level } from '../content/types';
import type { AreaId } from '../core/areas';
import { PROFILE_SETTINGS_KEY, profileStorageKey } from '../data/profiles';
import { ufOf, type WeatherLocation } from './locations';

export const soundLabels = { glass:'Vidro', page:'Papel', writing:'Escrita', correct:'Acerto', stamp:'Carimbo', award:'Conquista' };
export type Cue = keyof typeof soundLabels;
export const defaultKeys = { next: 'ArrowRight', previous: 'ArrowLeft', advance: 'Enter', pause: 'Escape' };
export type Controls = typeof defaultKeys;
const volumes = { glass:70, page:70, writing:55, correct:75, stamp:65, award:80 };
export function validKey(key:string) {
  return typeof key === 'string' && /^(?:[f-z]|ArrowRight|ArrowLeft|Enter|Escape)$/i.test(key);
}
function preferences(value:Partial<Settings>) {
  const levels = { ...volumes };
  for (const key of Object.keys(levels) as Cue[]) {
    const level = value.levels?.[key];
    if (typeof level === 'number' && Number.isFinite(level)) levels[key] = Math.min(100, Math.max(0,level));
  }
  const bindings = { ...defaultKeys };
  for (const key of Object.keys(bindings) as (keyof Controls)[]) {
    const hotkey = value.bindings?.[key];
    if (hotkey && validKey(hotkey)) bindings[key] = hotkey;
  }
  return { levels, bindings: new Set(Object.values(bindings).map(k=>k.toLowerCase())).size===4 ? bindings : defaultKeys };
}
export interface Settings {
  levels: Record<Cue,number>;
  bindings: Controls;
  level: Level;
  dailyMinutes: number;
  lawFont: 'sans' | 'serif';
  textSize: 'm' | 'l' | 'xl';
  transparency: 'auto' | 'full' | 'reduced';
  motion: 'auto' | 'full' | 'reduced';
  perf: 'auto' | 'low';
  sound: boolean;
  tilt: boolean;
  library: 'estante' | 'grade' | 'lista';
  haptics: boolean;
  underlineAll: boolean;
  area: AreaId;
  provarMix: 'literal' | 'casos' | 'ambos';
  /** Temperatura de cor: Aura (fria, azul-noite), Clássico (quente, grafite e ouro) ou automático (quente à noite). */
  theme: 'aura' | 'estudio' | 'classico' | 'auto'; // legado: o app usa só o tema Aura
  /** Como a Capi chama o jogador. */
  name: string;
  /** Horário preferido de estudo. */
  when: 'manha' | 'tarde' | 'noite';
  /** Localidade usada pelo clima e pelas variações regionais do Capi. */
  weather: WeatherLocation;
  /** Bem-estar (check-in de humor e respiração): pode ser desligado. */
  wellbeing: boolean;
  studio: 'estudio' | 'biblioteca' | 'forum';
  studyFocus: boolean;
  hand: 'left' | 'right';
}
const DEFAULTS: Settings = { hand:'right', bindings:defaultKeys, levels:volumes, level: 'simples', dailyMinutes: 15, lawFont: 'sans', textSize: 'm', transparency: 'auto', motion: 'auto', perf: 'auto', sound: false, tilt: false, library: 'estante', haptics: true, underlineAll: false, area: 'geral', provarMix: 'ambos', theme: 'aura', name: '', when: 'noite', weather: { on: true }, wellbeing: true, studio: 'estudio', studyFocus: false };
function normalizedSettings(value: Partial<Settings>): Settings {
  return {
    level: ['simples', 'tecnico', 'concurso'].includes(value.level ?? '') ? value.level! : DEFAULTS.level,
    dailyMinutes: typeof value.dailyMinutes === 'number' && Number.isFinite(value.dailyMinutes) && value.dailyMinutes > 0 ? value.dailyMinutes : DEFAULTS.dailyMinutes,
    lawFont: value.lawFont === 'serif' ? 'serif' : DEFAULTS.lawFont,
    textSize: value.textSize === 'l' || value.textSize === 'xl' ? value.textSize : DEFAULTS.textSize,
    transparency: value.transparency === 'full' || value.transparency === 'reduced' ? value.transparency : DEFAULTS.transparency,
    motion: value.motion === 'full' || value.motion === 'reduced' ? value.motion : DEFAULTS.motion,
    perf: value.perf === 'low' ? 'low' : DEFAULTS.perf,
    sound: value.sound === true,
    ...preferences(value),
    tilt: value.tilt === true,
    library: value.library === 'grade' || value.library === 'lista' ? value.library : 'estante',
    haptics: typeof value.haptics === 'boolean' ? value.haptics : DEFAULTS.haptics,
    underlineAll: value.underlineAll === true,
    area: value.area === 'tjsp' || value.area === 'tjms' || value.area === 'tjdft' ? value.area : DEFAULTS.area,
    provarMix: value.provarMix === 'literal' || value.provarMix === 'casos' ? value.provarMix : DEFAULTS.provarMix,
    theme: 'aura',
    name: typeof value.name === 'string' ? value.name.slice(0, 24) : '',
    when: value.when === 'manha' || value.when === 'tarde' ? value.when : DEFAULTS.when,
    weather: {
      on: typeof value.weather?.on === 'boolean' ? value.weather.on : DEFAULTS.weather.on,
      lat: Number.isFinite(value.weather?.lat) && Math.abs(value.weather!.lat!) <= 90 ? value.weather!.lat : undefined,
      lon: Number.isFinite(value.weather?.lon) && Math.abs(value.weather!.lon!) <= 180 ? value.weather!.lon : undefined,
      city: typeof value.weather?.city === 'string' ? value.weather.city : undefined,
      uf: ufOf(value.weather?.uf) ?? (typeof value.weather?.city === 'string' ? ufOf(value.weather.city.split(' – ')[1]) : undefined),
    },
    wellbeing: typeof value.wellbeing === 'boolean' ? value.wellbeing : DEFAULTS.wellbeing,
    studio: value.studio === 'biblioteca' || value.studio === 'forum' ? value.studio : 'estudio',
    studyFocus: value.studyFocus === true,
    hand: value.hand==='left' ? 'left' : 'right',
  };
}

export function readProfileSettings(id?: string): Settings {
  try { return normalizedSettings(JSON.parse(localStorage.getItem(profileStorageKey(PROFILE_SETTINGS_KEY, id)) || '{}') ?? {}); }
  catch { return DEFAULTS; }
}

const KEY = profileStorageKey(PROFILE_SETTINGS_KEY);
let state = readProfileSettings();
const subs = new Set<() => void>();
export function subscribeSettings(fn: () => void) { subs.add(fn); return () => subs.delete(fn); }

function apply() {
  if (typeof document === 'undefined') return;
  const r = document.documentElement;
  r.dataset.hand = state.hand;
  r.dataset.lawfont = state.lawFont;
  r.dataset.textsize = state.textSize;
  if (state.transparency === 'auto') delete r.dataset.transparency; else r.dataset.transparency = state.transparency;
  if (state.motion === 'auto') delete r.dataset.motion; else r.dataset.motion = state.motion;
  if (isLowPerformance()) r.dataset.perf = 'low'; else delete r.dataset.perf;
  r.dataset.theme = effectiveTheme();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#0e1324');
}
/** Tema em uso agora: no automático, Aura (fria) das 6h às 18h e Clássico (quente) à noite. */
export function effectiveTheme(): 'aura' {
  return 'aura';
}
export function isLowPerformance() {
  if (state.perf === 'low') return true;
  if (typeof navigator === 'undefined') return false;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (memory !== undefined && memory <= 2) || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2);
}
if (typeof document !== 'undefined') apply();

export function setSettings(p: Partial<Settings>) {
  state = normalizedSettings({ ...state, ...p });
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  apply();
  subs.forEach((f) => f());
}
export const getSettings = () => state;
export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, () => state, () => state);
}
export function reducedMotion() {
  if (state.studyFocus && typeof document !== 'undefined' && document.documentElement.dataset.study === '1') return true;
  if (state.motion === 'reduced') return true;
  if (state.motion === 'full') return false;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function haptic(kind: 'tap' | 'ok' | 'bad' | 'soft' | 'award' = 'tap') {
  if (!state.haptics || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  const pattern = { tap: 8, soft: 4, ok: [10, 40, 14], bad: [28, 50, 28], award: [12, 35, 12, 35, 32] }[kind];
  try { navigator.vibrate(pattern as number | number[]); } catch { /* sem suporte */ }
}
