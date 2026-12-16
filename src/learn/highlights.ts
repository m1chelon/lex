import type { SessionState, SessionConfig } from './session';

export interface Score { id: string; mode: string; hits: number; total: number; at: number }
export const historyKey = 'scoreHistory';

export function modeKey(cfg:SessionConfig) {
  const base = [cfg.area ?? 'geral',cfg.blitz ? 'relampago' : cfg.mode,cfg.activity ?? '',cfg.doctrine?.courseId ?? '',cfg.focus].join('|');
  const goal = cfg.planner?.goal;
  const details = {
    articles: cfg.articleIds?.length ? [...new Set(cfg.articleIds)].sort() : undefined,
    mix: cfg.mode === 'provar' ? cfg.mix : undefined,
    topic: cfg.gramatica?.topic,
    book: cfg.doctrine?.book, module: cfg.doctrine?.moduleId, filter: cfg.doctrine?.filter,
    goal: goal?.kind === 'doctrine' ? [goal.kind, goal.courseId, goal.unit] : goal?.kind,
  };
  const scope = JSON.stringify(details);
  return scope === '{}' ? base : `${base}|${scope}`;
}

export function mergeScores(...sources: unknown[]): Score[] {
  const scores = new Map<string, Score>();
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const row of source) {
      if (!row || typeof row.id !== 'string' || typeof row.mode !== 'string' || !Number.isFinite(row.at)
          || !Number.isSafeInteger(row.total) || !Number.isSafeInteger(row.hits)
          || row.total <= 0 || row.hits < 0 || row.hits > row.total) continue;
      const previous = scores.get(row.id);
      if (!previous || row.at > previous.at) scores.set(row.id, row);
    }
  }
  return [...scores.values()].sort((a,b) => b.at - a.at).slice(0,100);
}

export function saveScore(history: Score[], s: SessionState): Score[] {
  const answers = s.results.filter(r=>r.correct != null);
  if (!answers.length) return history;
  const row = { id:s.id, mode:modeKey(s.config), hits:answers.filter(r=>r.correct).length, total:answers.length, at:s.finishedAt ?? s.startedAt };
  return [row,...mergeScores(history).filter(r=>r.id!==s.id)].slice(0,100);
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
