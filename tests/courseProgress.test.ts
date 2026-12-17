import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { lawsByRamo } from '../src/core/areas';
import { coverage, ensureLaws, getLaw, getManifest } from '../src/data/corpus';
import { db } from '../src/data/db';
import { courseStats, loadBranchCoverage, loadCourseProgress, loadExamCoverage } from '../src/learn/courseProgress';
import { recordReading } from '../src/learn/calendar';
import { buildSession } from '../src/learn/session';
import { importBackup } from '../src/data/backup';
import { createBackupBlob } from '../src/data/profileBackup';
import { historyArticleStatus } from '../src/learn/articleStatus';
import { reviewHistory, reviewQueue } from '../src/learn/reviewQueue';
import { buildDoctrineSession, doctrineProgress } from '../src/learn/doctrineCourses';
import { markReading, recordAnswer, markSeen } from '../src/learn/scheduler';

beforeEach(async () => {
  await Promise.all([db.cards.clear(), db.reviews.clear(), db.kv.clear()]);
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(new URL(`../public/${url}`, import.meta.url), 'utf8')));
  await ensureLaws(['cp', 'cf', 'cpp']);
});

afterAll(() => vi.unstubAllGlobals());

it('conta cada artigo estudado uma vez por matéria e inclui no total as leis ainda não baixadas', async () => {

  expect(getLaw('l12850')).toBeUndefined();
  await db.kv.put({ key: 'readArticles', value: ['cp.1', 'cp.1', 'cp.88', 'l12850.1', null, 12] });
  await markSeen('literal:cp.1', { articleId: 'cp.1', dim: 'literal', type: 'cloze-multi' });
  await markSeen('caso:cp.316', { conceptId: 'lex-caso-cp.316', dim: 'aplicacao', type: 'concept' });
  await markSeen('literal:cc.1', { articleId: 'cc.1', dim: 'literal', type: 'cloze-multi' });

  const progress = await loadBranchCoverage();
  const laws = lawsByRamo('Penal');
  const total = getManifest()!.laws.filter(({ id }) => laws.includes(id))
    .reduce((sum, law) => sum + (law.articles ?? 0) - (law.stats?.revoked ?? 0), 0);
  expect(progress.get('Penal')).toEqual({ seen: 2, total });
  expect(progress.get('Processual Penal')?.seen).toBe(1);
  expect(progress.get('Civil')?.seen).toBe(1);
  expect(progress.get('Eleitoral')?.seen).toBe(0);
});

const answer = (exam: 'geral' | 'tjms' | 'tjsp' | 'tjdft' | undefined, correct: boolean) => recordAnswer({
  exam, cardId: 'L:cf.5.c:literal', base: { articleId: 'cf.5', unitId: 'cf.5.c', dim: 'literal', type: 'cloze-multi' },
  correct, ms: 3500, expectedMs: 9000, mode: 'memorizar', type: 'cloze-multi',
});

it('calcula as capas completas sem baixar todas as normas', async () => {
  const partial = await loadExamCoverage();
  const full = await loadExamCoverage(true);
  expect(getLaw('nscgj')).toBeUndefined();
  expect(full.tjsp.total).toBeGreaterThan(partial.tjsp.total);
  expect(full.tjms.total).toBeGreaterThan(partial.tjms.total);
  expect(full.tjsp.seen).toBe(0);
});

it('não herda cartões, leituras antigas sem origem ou tentativas do estudo geral', async () => {
  await answer(undefined, true);
  await answer('geral', true);
  await recordReading('geral', 'cf.5', 'Constitucional', 'Art. 5º');
  await db.kv.put({ key: 'readArticles', value: ['cp.293', 'cp.293', 'cp.312', 'cf.5'] });
  await markSeen('literal:cp.312', { articleId: 'cp.312', dim: 'literal', type: 'cloze-multi' });
  await markSeen('conceito:316', { conceptId: 'lex-caso-cp.316', dim: 'aplicacao', type: 'concept' });
  const cards = await loadExamCoverage();
  for (const area of ['tjsp', 'tjms', 'tjdft'] as const) {
    const { required } = coverage(area);
    const stats = courseStats(await loadCourseProgress(area), required);
    expect(cards[area]).toEqual({ seen: stats.seen, total: required.size });
    expect(cards[area].seen).toBe(0);
    expect(stats.firstTotal).toBe(0);
  }
});

it('separa o mesmo artigo nas capas, nos detalhes, na primeira tentativa, nas cores e nos erros', async () => {
  await answer('geral', true);
  await answer('tjms', false);
  await answer('tjsp', true);
  await answer('tjsp', true);
  await recordReading('tjsp', 'cf.5', 'Constitucional', 'Art. 5º');
  await recordReading('tjms', 'cf.6', 'Constitucional', 'Art. 6º');
  const cards = await loadExamCoverage();
  for (const area of ['tjms', 'tjsp', 'tjdft'] as const) {
    const { required } = coverage(area);
    const stats = courseStats(await loadCourseProgress(area), required);
    expect(cards[area]).toEqual({ seen: stats.seen, total: required.size });
    expect(stats.seen).toBe({ tjms: 2, tjsp: 1, tjdft: 0 }[area]);
    expect(stats.correct).toBe(area === 'tjsp' ? 2 : 0);
    expect(stats.firstCorrect).toBe(area === 'tjsp' ? 1 : 0);
    expect(stats.firstTotal).toBe(area === 'tjdft' ? 0 : 1);
    const article = stats.articles.find(item => item.id === 'cf.5')!;
    expect(article.errors).toHaveLength(area === 'tjms' ? 1 : 0);
    expect(article.firm).toBe(area === 'tjsp');
    expect((await historyArticleStatus(['cf.5'], area)).get('cf.5')).toBe({ tjms:'bad', tjsp:'ok', tjdft:'todo' }[area]);
  }
  expect((await reviewQueue('tjms'))[0].reason).toBe('wrong');
  expect((await reviewHistory('tjdft', ['L:cf.5.c:literal'])).cards).toHaveLength(0);
});

it('reapresenta a leitura guiada em outro edital e conserva as origens no backup', async () => {
  await db.kv.put({ key: 'readArticles', value: ['cf.6'] });
  await recordReading('tjms', 'cf.6', 'Direito Constitucional', 'Art. 6º');
  await answer('tjsp', true);
  const original = await createBackupBlob();
  await Promise.all([db.cards.clear(), db.reviews.clear(), db.kv.clear()]);
  await importBackup(original);
  await importBackup(original);
  const cfg = { mode: 'aprender' as const, focus: 'law:cf', minutes: 5, articleIds: ['cf.6'] };
  expect((await buildSession({ ...cfg, area: 'tjms' }, false)).items.some(ex => ex.kind === 'read')).toBe(false);
  expect((await buildSession({ ...cfg, area: 'tjdft' }, false)).items[0].kind).toBe('read');
  expect(await loadExamCoverage()).toMatchObject({ tjms: { seen: 1 }, tjsp: { seen: 1 }, tjdft: { seen: 0 } });
  expect(await db.reviews.count()).toBe(1);
});

it('mantém as questões de Português independentes por edital, inclusive ao refazer erros', async () => {
  const scope = { courseId: 'portugues', filter: 'study' as const };
  const item = (await buildDoctrineSession(scope, 'a', 'tjms'))[0];
  await recordAnswer({ exam: 'tjms', cardId: item.key, base: { type: 'doctrine', dim: item.dim },
    correct: false, ms: 2000, expectedMs: 5000, mode: 'simulado', type: 'doctrine' });
  for (const area of ['tjms', 'tjsp', 'tjdft'] as const) {
    const rows = await doctrineProgress('portugues', area);
    expect(rows.filter(r => r.answered)).toHaveLength(area === 'tjms' ? 1 : 0);
    const errors = await buildDoctrineSession({ ...scope, filter: 'errors' }, 'b', area);
    expect(errors).toHaveLength(area === 'tjms' ? 1 : 0);
  }
});

it('a leitura em lote não rebaixa estágios nem perde tentativas anteriores', async () => {
  await answer('tjsp', true);
  await answer('tjsp', true);
  const id = 'L:cf.5.c:literal';
  const before = await db.cards.get(id);
  await markReading([id, 'novo'].map(key => ({ id: key, articleId: 'cf.5', unitId: 'cf.5.c', dim: 'literal' })));
  expect(await db.cards.get(id)).toEqual(before);
  expect(await db.cards.get('novo')).toMatchObject({ stage: 1, correct: 0, wrong: 0 });
});

it('vincula questões conceituais à origem e desconsidera respostas futuras', async () => {
  await recordAnswer({ exam: 'tjms', cardId: 'conceito:316', base: { conceptId: 'lex-caso-cp.316', dim: 'aplicacao', type: 'concept' },
    correct: true, ms: 5000, expectedMs: 9000, mode: 'casos', type: 'concept' });
  const future = await answer('tjsp', true);
  await db.reviews.update(future.reviewId, { at: Date.now() + 60_000 });
  expect(await loadExamCoverage()).toMatchObject({ tjms: { seen: 1 }, tjsp: { seen: 0 }, tjdft: { seen: 0 } });
  expect((await loadCourseProgress('tjms')).get('cp.316')?.seen).toBe(true);
  expect((await loadCourseProgress('tjsp')).get('cf.5')?.seen).toBe(false);
});
