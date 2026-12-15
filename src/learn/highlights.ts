import type { SessionState, SessionConfig } from './session';

export interface Score { id: string; mode: string; hits: number; total: number; at: number }
export const historyKey = 'scoreHistory';

export function modeKey(cfg:SessionConfig) {
  return [cfg.area ?? 'geral',cfg.blitz ? 'relampago' : cfg.mode,cfg.activity ?? '',cfg.doctrine?.courseId ?? '',cfg.focus].join('|');
}

export function saveScore(history: Score[], s: SessionState): Score[] {
  const answers = s.results.filter(r=>r.correct != null);
  if (!answers.length) return history;
  const row = { id:s.id, mode:modeKey(s.config), hits:answers.filter(r=>r.correct).length, total:answers.length, at:s.finishedAt ?? s.startedAt };
  return [row,...history.filter(r=>r.id!==s.id)].slice(0,100);
}

export function highlight(answers: boolean[]) {
  let best = 0, end = 0, run = 0;
  answers.forEach((hit,i)=>{
    run = hit ? run+1 : 0;
    if (run>best) { best=run; end=i+1; }
  });
  return { best, start:end-best+1, end };
}

const milestones = new Map([[5,'Bom ritmo!'],[10,'Dez seguidas!'],[20,'Vinte sem errar!'],[50,'Cinquenta seguidas!']]);
export const streakMessage = (combo: number) => milestones.get(combo);

export function recentScores(history: Score[], config: SessionConfig) {
  const mode = modeKey(config);
  return history.filter(r => r?.total > 0 && r.mode === mode)
    .sort((a,b) => a.at - b.at).slice(-8).map(r => Math.round(100 * r.hits / r.total));
}
