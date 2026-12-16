// Auditoria de cobertura: confere, para cada artigo exigido no edital, se todos os dispositivos
// (caput, parágrafos, incisos, alíneas e itens) recebem ao menos uma questão em cada modo de jogo.
// Execução: npx vitest run --config audit/vitest.audit.config.ts
import 'fake-indexeddb/auto';
import { db } from '../src/data/db';
import { readFile, writeFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { areaLaws, type AreaId } from '../src/core/areas';
import { coverage, ensureLaws, getArticle, initCorpus } from '../src/data/corpus';
import { provisionUnits } from '../src/learn/provisions';
import { buildSession, type Mode, type SessionConfig } from '../src/learn/session';
import { validImportedSession } from '../src/learn/validExercise';
import { gerarSimulado, readSavedSimulado, simuladoReview, type Estilo } from '../src/learn/simulado';
import { normAnswer } from '../src/learn/text';
import { recordAnswer } from '../src/learn/scheduler';

const AREA = (process.env.AUDIT_AREA ?? 'tjsp') as AreaId;
const LIMIT = Number(process.env.AUDIT_LIMIT ?? 0);

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(new URL(`../public/${url}`, import.meta.url), 'utf8')));
  await initCorpus();
  await ensureLaws(areaLaws(AREA));
}, 120_000);
afterAll(() => vi.unstubAllGlobals());

type Row = { article: string; mode: string; missing: string[] };

it(`cobre todos os dispositivos exigidos (${AREA})`, async () => {
  const required = [...coverage(AREA).required].sort();
  const articles = LIMIT ? required.slice(0, LIMIT) : required;
  const modes: { id: string; cfg: Partial<SessionConfig>; kinds?: string[] }[] = [
    { id: 'memorizar', cfg: { mode: 'memorizar' as Mode } },
    { id: 'memorizar-guiada', cfg: { mode: 'memorizar-guiada' as Mode } },
    { id: 'aprender', cfg: { mode: 'aprender' as Mode }, kinds: ['cloze-mc'] },
    { id: 'casos', cfg: { mode: 'casos' as Mode }, kinds: ['case'] },
    { id: 'provar', cfg: { mode: 'provar' as Mode } },
    { id: 'relampago', cfg: { mode: 'memorizar' as Mode, blitz: true } },
  ];
  const styles: Estilo[] = ['leiseca', 'cebraspe', 'fgv'];
  const gaps: Row[] = [];
  const totals: Record<string, { units: number; covered: number }> = {};
  let units = 0;
  const errors: string[] = [];
  let checked = 0;
  function validate(id: string, options: { text: string; correct: boolean }[], expected?: number) {
    checked++;
    const texts = options.map(o => normAnswer(o.text));
    if (texts.includes('') || texts.length < 2 || (expected && texts.length !== expected)
      || new Set(texts).size !== texts.length || options.filter(o => o.correct).length !== 1) errors.push(id);
  }
  // O IndexedDB deste teste é simulado. Cada artigo começa com um perfil limpo,
  // conservando as respostas entre as rodadas de Relâmpago do mesmo artigo.
  for (const [index, id] of articles.entries()) {
    if (index % 100 === 0) console.log(AREA, index, '/', articles.length);
    await Promise.all([db.cards.clear(), db.reviews.clear(), db.kv.clear()]);
    const hit = getArticle(id);
    if (!hit) {
      errors.push('Artigo obrigatório ausente do acervo ' + id);
      continue;
    }
    const expected = provisionUnits(hit.art).map((u) => u.id);
    if (!expected.length) continue;
    units += expected.length;
    const base: SessionConfig = { area: AREA, focus: 'auto', mode: 'memorizar', minutes: 30, articleIds: [id] };
    const record = (mode: string, got: Set<string>) => {
      const missing = expected.filter((u) => !got.has(u));
      const t = (totals[mode] ??= { units: 0, covered: 0 });
      t.units += expected.length;
      t.covered += expected.length - missing.length;
      if (missing.length) gaps.push({ article: id, mode, missing });
    };
    for (const m of modes) {
      const got = new Set<string>();
      // O Relâmpago sorteia 20 questões e prioriza dispositivos ainda não respondidos:
      // simula rodadas sucessivas, registrando as respostas, até esgotar o artigo.
      const rounds = m.id === 'relampago' ? Math.ceil(expected.length / 20) + 2 : 1;
      for (let round = 0; round < rounds; round++) {
      const session = await buildSession({ ...base, ...m.cfg }, false);
      const { items } = session;
      if (!validImportedSession(session)) errors.push('restauração ' + m.id + ' ' + id);
      if (m.id === 'relampago') for (const item of items) {
        if (!item.unitId) continue;
        await recordAnswer({ cardId: item.key, base: { articleId: item.articleId, unitId: item.unitId, dim: item.dim, type: 'law' },
          correct: true, ms: 5000, expectedMs: 10000, mode: 'audit', type: 'law' });
      }
      for (const item of items) {
        if (m.kinds && !m.kinds.includes(item.kind)) continue;
        if (item.options) validate(item.key, item.options);
        for (const blank of item.blanks ?? []) {
          validate(item.key, blank.options.map(text => ({ text, correct: text === blank.answer })));
          if (blank.options.some(text => text !== blank.answer && item.blanks?.some(b => normAnswer(b.answer) === normAnswer(text)))) errors.push(item.key);
        }
        if (item.unitId) got.add(item.unitId);
        item.readingFocus?.forEach((f) => got.add(f.unitId));
      }
      }
      record(m.id, got);
    }
    for (const style of styles) {
      const exam = await gerarSimulado(base, style, expected.length, null);
      if (!readSavedSimulado(exam, exam.id)) errors.push('restauração simulado ' + style + ' ' + id);
      const pending = simuladoReview(exam, 'blank');
      const retry = await buildSession({ ...base, activity: 'retry' }, false, pending);
      if (retry.items.length !== exam.questoes.length || !validImportedSession(retry)) errors.push('revisão ' + style + ' ' + id);
      for (const [i, q] of exam.questoes.entries()) {
        const expected = q.ce ? q.ce === 'C' ? 'Certo' : 'Errado' : q.options?.find(o => o.correct)?.text;
        if (!expected || retry.items[i]?.options?.find(o => o.correct)?.text !== expected) errors.push('gabarito ' + q.id);
        if (q.options) validate(q.id, q.options, q.conceptId ? undefined : 5);
        else if (!q.ce || q.ce === 'E' && q.texto === q.officialText) errors.push(q.id);
      }
      record(`simulado-${style}`, new Set(exam.questoes.flatMap((q) => q.unitId ? [q.unitId] : [])));
    }
  }
  const summary = Object.entries(totals).map(([mode, t]) => `${mode.padEnd(20)} ${t.covered}/${t.units} (${(100 * t.covered / t.units).toFixed(2)}%)`);
  const report = [
    `Área: ${AREA} · artigos: ${articles.length} · dispositivos treináveis: ${units}`, '', ...summary, '',
    'Lacunas (artigo · modo · dispositivos sem questão):',
    `Grupos de alternativas verificados: ${checked}, inconsistências: ${errors.length}`, ...errors,
    ...gaps.map((g) => `${g.article} · ${g.mode} · ${g.missing.join(', ')}`),
  ].join('\n');
  await writeFile(new URL(`./coverage-${AREA}.txt`, import.meta.url), report + '\n');
  console.log(summary.join('\n'));
  expect(errors.slice(0, 20)).toEqual([]);
  expect(gaps.slice(0, 20)).toEqual([]);
  expect(units).toBeGreaterThan(0);
}, 3_600_000);
