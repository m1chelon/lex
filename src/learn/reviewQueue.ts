import type { AreaId } from '../core/areas';
import { isExam, examReviews, examCards } from './examHistory';
import { db } from '../data/db';
import { isCurrentDoctrineQuestion } from './doctrineCourses';
import { isGrammarKey, grammarExercise } from './gramatica';
import { isDue } from './scheduler';

export const REVIEW_REASON = {
  saved: 'Salva por você',
  wrong: 'Você errou',
  guessed: 'Você chutou',
  due: 'Revisão de hoje',
} as const;

export async function latestReviews(area?: AreaId) {
  const rows = isExam(area) ? await examReviews(area) : await db.reviews.where('at').belowOrEqual(Date.now()).toArray();
  return new Map(rows.map(row => [row.cardId, row]));
}

export async function reviewHistory(area?: AreaId, keys?: string[]) {
  if (isExam(area)) {
    const rows = keys
      ? await db.reviews.where('[exam+cardId]').anyOf(keys.map(key => [area, key])).and(r => r.at <= Date.now()).sortBy('at')
      : await examReviews(area);
    const byKey = examCards(rows);
    const cards = keys ? keys.flatMap(key => byKey.get(key) ?? []) : [...byKey.values()];
    return { cards, latest: new Map(rows.map(r => [r.cardId, r])) };
  }
  const latestForKeys = async () => {
    if (!keys) return latestReviews();
    const rows = await db.reviews.where('cardId').anyOf(keys).and(row => row.at <= Date.now()).toArray();
    rows.sort((a, b) => a.at - b.at || (a.id ?? 0) - (b.id ?? 0));
    return new Map(rows.map(row => [row.cardId, row]));
  };
  const [cards, latest] = await Promise.all([keys ? db.cards.bulkGet(keys) : db.cards.toArray(), latestForKeys()]);
  return { cards: cards.flatMap(card => card ?? []), latest };
}

export async function reviewQueue(area?: AreaId) {
  const [{ cards, latest }, saved] = await Promise.all([
    reviewHistory(area), db.marks.where('kind').equals('review').toArray(),
  ]);
  const marked = new Map(saved.map((mark) => [mark.target, mark.at]));
  const now = new Date();
  return cards.flatMap((card) => {
    const last = latest.get(card.id);
    if (!last) return [];
    if (!card.articleId && !card.conceptId && !card.id.startsWith('P:') && !isCurrentDoctrineQuestion(card.id)
      && !(isGrammarKey(card.id) && grammarExercise(card.id))) return [];
    const savedAt = marked.get(card.id);
    const reason: keyof typeof REVIEW_REASON | null = savedAt !== undefined ? 'saved' : !last.correct ? 'wrong' : last.guessed ? 'guessed' : isDue(card.fsrs, now) ? 'due' : null;
    return reason ? [{ card, last, reason, at: savedAt ?? last.at }] : [];
  }).sort((a, b) => b.at - a.at);
}

export type ReviewItem = Awaited<ReturnType<typeof reviewQueue>>[number];

export function reviewMarkId(cardId: string) { return `review:${cardId}`; }

export async function setReviewMark(cardId: string, saved: boolean) {
  const id = reviewMarkId(cardId);
  if (saved) await db.marks.put({ id, kind: 'review', target: cardId, at: Date.now() });
  else await db.marks.delete(id);
}
