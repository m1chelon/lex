import type { AreaId } from '../core/areas';
import { useSyncExternalStore } from 'react';

export type Tab = 'home' | 'direito' | 'cursos' | 'formacao' | 'calendar' | 'map' | 'me';
export type Route =
  | { name: 'law'; area?: AreaId; id: string; headingId?: string }
  | { name: 'ramo'; ramo: import('../core/sources').Ramo }
  | { name: 'biblioteca' }
  | { name: 'article'; area?: AreaId; id: string; unitId?: string }
  | { name: 'session'; resume?: boolean; config?: import('../learn/session').SessionConfig; plan?: import('../learn/plan').Plan; reenter?: string; retryItems?: readonly import('../learn/generators').Exercise[] }
  | { name: 'lesson'; id: string }
  | { name: 'compare'; id: string }
  | { name: 'glossary' }
  | { name: 'concepts'; topic?: string }
  | { name: 'admin' }
  | { name: 'search'; q?: string; lawId?: string }
  | { name: 'favorites' }
  | { name: 'simulado'; area?: import('../core/areas').AreaId; focus?: string }
  | { name: 'jogar'; scope?: import('../learn/plan').PlanScope; mode?: import('../learn/plan').PlanMode; adjust?: boolean }
  | { name: 'doutrina-curso'; area?: AreaId; id: string; moduleId?: string }
  | { name:'planned-lesson'; exam:'tjms'|'tjsp'|'tjdft'; lesson:string; action:'Leitura'|'Questões'|'Revisão' }
  | { name:'calendar'; exam?:'tjms'|'tjsp'|'tjdft'; view?:'month'|'plan'|'stats' }
  | { name: 'planner' }
  | { name: 'room' }
  | { name: 'capi-shop' }
  | { name: 'perfis' }
  | { name: 'curso'; id: 'tjsp' | 'tjms' | 'tjdft' }
  | { name: 'simulado-run'; id: string }
  | { name: 'forest' }
  | { name: 'ponto' }
  | { name: 'legal'; doc: 'privacidade' | 'termos' | 'sobre' };

interface NavState { tab: Tab; stack: Route[]; dir: 1 | -1 }
let s: NavState = { tab: 'home', stack: [], dir: 1 };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

// Uma retomada rápida pode ocorrer enquanto o React ainda anima a saída do treino anterior.
// Uma nova entrada precisa carregar o estado persistido, mesmo na mesma posição da pilha.
let sessionEntry = 0;
function enter(route: Route): Route {
  return route.name === 'session' ? { ...route, reenter: String(++sessionEntry) } : route;
}

export const nav = {
  get: () => s,
  tab(t: Tab) {
    if (t === s.tab && !s.stack.length) return;
    const order: Tab[] = ['home', 'calendar', 'direito', 'cursos', 'formacao', 'me'];
    const index = (tab: Tab) => order.indexOf(tab === 'map' ? 'calendar' : tab);
    s = { tab: t, stack: [], dir: index(t) >= index(s.tab) ? 1 : -1 };
    emit();
  },
  push(r: Route) { s = { ...s, stack: [...s.stack, enter(r)], dir: 1 }; emit(); },
  replace(r: Route) { s = { ...s, stack: [...s.stack.slice(0, -1), enter(r)], dir: 1 }; emit(); },
  back() { if (!s.stack.length) return; s = { ...s, stack: s.stack.slice(0, -1), dir: -1 }; emit(); },
};
export function useNav() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => s);
}
