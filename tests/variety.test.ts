import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { coverage, ensureLaws, getArticle, initCorpus } from '../src/data/corpus';
import { buildSession } from '../src/learn/session';
import { buildMemory, RecentTopics } from '../src/learn/lawQuestions';
import { recordAnswer } from '../src/learn/scheduler';
import { normAnswer } from '../src/learn/text';
import { legalContrastsOf } from '../src/learn/synonyms';
import { agreesWithArticle } from '../src/learn/blankQuality';

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(new URL('../public/' + url, import.meta.url), 'utf8')));
  await initCorpus();
  await ensureLaws(['cf']);
});
afterAll(() => vi.unstubAllGlobals());

it('varia o foco nas seis passagens por Constitucional do TJSP, sem perder dispositivos', async () => {
  const ids = [...coverage('tjsp').required].filter(id => id.startsWith('cf.'));
  const versions = new Map<string, Set<string>>();
  const clock = vi.spyOn(Date, 'now');
  let total = 0, repeated = 0, generic = 0;
  try {
    for (let i = 0; i < 6; i++) {
      clock.mockReturnValue(1797360000000 + i * 9999);
      const session = await buildSession({ area: 'tjsp', focus: 'auto', order: 'linear', mode: 'memorizar-guiada', minutes: 300, articleIds: ids }, false);
      expect(session.items.length).toBeGreaterThanOrEqual(300);
      const history: string[][] = [];
      for (const item of session.items) {
        const targets = item.blanks!.map(b => normAnswer(b.answer));
        const known = versions.get(item.unitId!) ?? new Set<string>();
        versions.set(item.unitId!, known.add(targets.join('|')));
        total += targets.length;
        repeated += targets.filter(t => history.some(row => row.includes(t))).length;
        generic += targets.filter(t => ['federal', 'servidor publico', 'servidores publicos'].includes(t)).length;
        history.push(targets);
        if (history.length > 5) history.shift();
        for (const { answer, options } of item.blanks!) {
          const keys = options.map(normAnswer);
          if (keys.length < 2 || new Set(keys).size !== keys.length || !options.includes(answer)
            || keys.some(k => k !== normAnswer(answer) && targets.includes(k))) throw Error(item.key);
          if (keys.some(k => ['decreto ordinaria', 'mandado efetivo', 'regulamento ordinaria'].includes(k))) throw Error(item.key);
        }
      }
    }
  } finally { clock.mockRestore(); }
  expect(total).toBeGreaterThan(3000);
  expect(repeated / total).toBeLessThan(0.025);
  expect(generic / total).toBeLessThan(0.01);
  expect([...versions.values()].filter(v => v.size > 1).length / versions.size).toBeGreaterThan(0.6);
});

it('alterna depois do acerto e preserva o alvo do erro na revanche', async () => {
  const { law, art } = getArticle('cf.37')!;
  const unit = art.units.find(u => u.id === 'cf.37.i7')!;
  const first = buildMemory(law, art, unit, 1, 'prova', true)!;
  const base = { unitId: unit.id, articleId: art.id, dim: first.dim, type: 'law' };
  const review = { exam: 'tjsp' as const, cardId: first.key, base, expected: first.answer, target: first.answer,
    ms: 1000, expectedMs: 10000, mode: 'memorizar', type: first.kind };
  const { updated } = await recordAnswer({ ...review, correct: true });
  const next = buildMemory(law, art, unit, 1, 'prova', true, new RecentTopics([updated]))!;
  expect(next.answer).not.toBe(first.answer);
  expect(buildMemory(law, art, unit, 1, 'prova', true)).toEqual(first);
  await recordAnswer({ ...review, correct: false });
  const retry = await buildSession({ area: 'tjsp', focus: 'law:cf', mode: 'memorizar', minutes: 5,
    activity: 'review', practiceCardIds: [first.key], revenge: true }, false);
  expect(retry.items[0].blanks!.map(b => b.answer)).toContain(first.answer);
});

it('destaca na leitura o mesmo trecho cobrado na pergunta', async () => {
  const { items } = await buildSession({ area: 'tjsp', focus: 'law:cf', mode: 'aprender', minutes: 30, articleIds: ['cf.37'] }, false);
  for (const point of items[0].readingFocus!) {
    expect(items.find(e => e.unitId === point.unitId)?.answer).toBe(point.text);
  }
});

it('respeita concordância e o contexto do vocabulário', () => {
  expect(agreesWithArticle('na ', 'lei', 'decreto')).toBe(false);
  expect(agreesWithArticle('dos ', 'servidores', 'agente')).toBe(false);
  expect(legalContrastsOf('privativos')).toContain('comuns');
  expect(legalContrastsOf('estrangeiros')).toContain('apátridas');
  expect(legalContrastsOf('recursos', 'recursos orçamentários')).not.toContain('agravos');
});

it('aprende os trechos e alternativas por dispositivo e respeita a resposta mais recente', () => {
  const now = Date.now();
  const day = 86400000;
  const base = { unitId:'cf.37.cpt', cardId:'card', type:'cloze-multi', dim:'literal' as const,
    mode:'memorizar', correct:false, at:now-3*day, ms:1000, rating:1, expected:'federal | eficiência',
    given:'federal | eficácia', alternatives:['eficácia','impessoalidade'] };
  const history = new RecentTopics().learn([base], now);
  expect(history.adjust('federal',base.unitId)).toBeLessThan(0);
  expect(history.adjust('eficiencia',base.unitId)).toBeGreaterThan(0);
  expect(history.adjust('eficiencia','cf.1.cpt')).toBeLessThan(0);
  expect(history.rotate(['eficácia','transparência'])[0]).toBe('transparência');
  const corrected = new RecentTopics().learn([{ ...base, correct:true, at:now-day },base], now);
  expect(corrected.adjust('eficiencia',base.unitId)).toBeLessThan(0);
  expect(new RecentTopics().adjust('eficiencia',base.unitId)).toBe(0);
});
