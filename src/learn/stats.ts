import { db, type CardRow } from '../data/db';
import { dayKey } from './mood';
import { isDue } from './scheduler';

export interface Stats { todayMs: number; todayCount: number; lastPracticeAt: number | null; streak: number; due: number; learned: number; total: number; accuracy7: number; days: { day: string; ms: number }[] }
const calendarDate = (from: Date, offset: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);

export function dailyProgress(ms: number, goal: number) {
  const minutes = Math.floor(ms / 60_000);
  const fraction = Math.min(1, ms / (goal * 60_000));
  return { minutes, fraction, percent: Math.min(100, Math.floor(ms * 100 / (goal * 60_000))) };
}

export async function getStats(now = new Date()): Promise<Stats> {
  let reviews: { at: number; ms: number; correct: boolean }[] = [];
  let cards: CardRow[] = [];
  let lastPracticeAt: number | null = null;
  try {
    reviews = await db.reviews.where('at').between(+calendarDate(now, -60), +now, true, true).toArray();
    lastPracticeAt = reviews.at(-1)?.at ?? (await db.reviews.where('at').belowOrEqual(+now).last())?.at ?? null;
    cards = await db.cards.toArray();
  } catch { /* sem dados */ }
  const today = dayKey(now);
  const byDay = new Map<string, number>();
  for (const r of reviews) {
    const day = dayKey(new Date(r.at));
    byDay.set(day, (byDay.get(day) ?? 0) + Math.max(0, Math.min(r.ms, 120000)));
  }
  let streak = 0;
  let offset = byDay.has(today) ? 0 : 1;
  while (offset <= 60 && byDay.has(dayKey(calendarDate(now, -offset)))) {
    streak++;
    offset++;
  }
  // Consulte só as datas anteriores se a sequência cruzar a janela das estatísticas.
  if (offset > 60) {
    try {
      const dates = await db.reviews.where('at').below(+calendarDate(now, -60)).keys();
      const older = new Set(dates.map(at => dayKey(new Date(Number(at)))));
      while (older.has(dayKey(calendarDate(now, -offset)))) { streak++; offset++; }
    } catch { /* Conserva os dias já confirmados. */ }
  }
  const last7 = reviews.filter((r) => r.at >= +calendarDate(now, -6));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = calendarDate(now, i - 6);
    return { day: date.toLocaleDateString('pt-BR', { weekday: 'narrow' }), ms: byDay.get(dayKey(date)) ?? 0 };
  });
  return {
    todayMs: byDay.get(today) || 0,
    todayCount: reviews.filter((r) => r.at >= +calendarDate(now, 0)).length,
    lastPracticeAt,
    streak, due: cards.filter((c) => isDue(c.fsrs, now)).length,
    learned: cards.filter((c) => c.fsrs.reps > 0).length, total: cards.length,
    accuracy7: last7.length ? last7.filter((r) => r.correct).length / last7.length : 0, days,
  };
}
