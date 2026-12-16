import type { AreaId } from '../core/areas';
import { db, kvGet, type CardRow, type ReviewRow } from '../data/db';
import { findLawConcept } from '../content/lawCases';
import { createEmptyCard, fsrs, Rating, type Grade } from 'ts-fsrs';

export type Exam = Exclude<AreaId, 'geral'>;

export function isExam(area?: AreaId): area is Exam {
  return area === 'tjsp' || area === 'tjms' || area === 'tjdft';
}

// As leituras antigas com origem já têm uma chave de calendário. O sufixo
// inclui o ponto do artigo (e pode conter outros pontos).
export async function examReadings() {
  const read = { tjsp: new Set<string>(), tjms: new Set<string>(), tjdft: new Set<string>() };
  const keys = await db.kv.where('key').startsWith('calendar.activity.read.').keys();
  for (const key of keys) {
    const match = /^calendar\.activity\.read\.\d{4}-\d{2}-\d{2}\.(tjsp|tjms|tjdft)\.(.+)$/.exec(String(key));
    if (match) read[match[1] as Exam].add(match[2]);
  }
  return read;
}

export async function readArticlesFor(area?: AreaId) {
  return isExam(area) ? (await examReadings())[area] : new Set(await kvGet<string[]>('readArticles', []));
}

export function examReviews(area: Exam, now = Date.now()) {
  return db.reviews.where('[exam+at]').between([area, 0], [area, now], true, true).toArray();
}

export function cardArticleIds({ articleId, conceptId }: Pick<CardRow, 'articleId' | 'conceptId'>) {
  if (articleId) return [articleId];
  return conceptId ? findLawConcept(conceptId)?.refs.map(({ law, art }) => law + '.' + art) ?? [] : [];
}

export function reviewConcept(row: ReviewRow) {
  return row.conceptId ?? (row.cardId.startsWith('C:') ? row.cardId.slice(2) : undefined);
}

// O cartão global continua atendendo à visão "Todas as leis". Para um edital,
// reconstrua apenas as tentativas dele, em ordem, sem alterar dados salvos.
// Sem sorteio de datas, abrir a mesma tela não muda a próxima revisão.
const schedule = fsrs({ enable_fuzz: false, maximum_interval: 365 });
export function examCards(ordered: ReviewRow[]) {
  const cards = new Map<string, CardRow>();
  for (const r of ordered) {
    const date = new Date(r.at);
    let card = cards.get(r.cardId);
    if (!card) {
      card = { id: r.cardId, articleId: r.articleId, unitId: r.unitId, conceptId: reviewConcept(r),
        dim: r.dim, type: r.type, createdAt: r.at, correct: 0, wrong: 0, stage: 0, fsrs: createEmptyCard(date) };
      cards.set(card.id, card);
    }
    const grade = Number.isInteger(r.rating) && r.rating >= Rating.Again && r.rating <= Rating.Easy
      ? r.rating as Grade : r.correct ? Rating.Good : Rating.Again;
    card.fsrs = schedule.next(card.fsrs, date, grade).card;
    card.stage = Math.max(0, Math.min(4, card.stage + (r.guessed ? 0 : r.correct ? 1 : -1)));
    if (r.correct) card.correct++; else card.wrong++;
    const answer = r.type === 'simulado' ? r.target : r.expected;
    card.lastBlanks = r.correct ? answer?.split(' | ').filter(text => text.length <= 40).slice(0, 3) : undefined;
  }
  return cards;
}

export async function studyCards(area?: AreaId) {
  return isExam(area) ? [...examCards(await examReviews(area)).values()] : db.cards.toArray();
}
