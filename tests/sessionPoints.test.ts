import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { db, type ReviewRow } from '../src/data/db';
import { sessionPoints } from '../src/learn/career';

const row: ReviewRow = { cardId: 'art5', dim: 'literal', type: 'cloze-type', correct: true,
  at: 1730000000000, ms: 1500, rating: 3, mode: 'provar' };
const hit = { key: row.cardId, correct: true, ms: row.ms };
afterEach(async () => { await db.reviews.clear(); });

it('soma cada tentativa pelo registro final, inclusive após marcar um chute', async () => {
  const first = await db.reviews.add({ ...row });
  const last = await db.reviews.add({ ...row });
  await db.reviews.update(last, { rating: 2, guessed: true });
  const result = await sessionPoints({ items: [], results: [
    { ...hit, reviewId: first }, { ...hit, reviewId: last }, { ...hit, correct: false }, { ...hit, correct: null },
  ] });
  expect(result.gained).toBe(15);
  expect(result.before.xp).toBe(0);
  expect(result.after.xp).toBe(15);
});

it('detecta a promoção sem recontar pontos já salvos na retomada', async () => {
  await db.reviews.bulkAdd(Array.from({ length: 299 }, () => ({ ...row })));
  const reviewId = await db.reviews.add({ ...row });
  const result = await sessionPoints({ items: [], results: [{ ...hit, reviewId }] });
  expect(result.before.rank).toBe(0);
  expect(result.after.rank).toBe(1);
  expect(result.after.xp).toBe(3000);
});

it('mantém o resumo de treinos antigos e ignora registros de outro cartão', async () => {
  const reviewId = await db.reviews.add({ ...row, cardId: 'art7' });
  expect((await sessionPoints({ items: [], results: [hit, { ...hit, reviewId }] })).gained).toBe(4);
});
