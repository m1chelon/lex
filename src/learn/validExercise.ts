import { fold } from './text';
import type { Exercise, Option, Seg } from './generators';
import type { SessionState } from './session';

const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const lines = (parts: Seg[]) => Array.isArray(parts) && parts.every(p => typeof p?.t === 'string');
const unique = (values: string[]) => new Set(values.map(v => v.normalize('NFC').trim().replace(/\s+/g,' '))).size === values.length;

export function validOptions(options: Option[] | undefined) {
  return Array.isArray(options) && options.length >= 2
    && options.every(o => text(o?.id) && text(o.text) && typeof o.correct === 'boolean'
      && (o.why == null || typeof o.why === 'string'))
    && options.filter(o => o.correct).length === 1
    && unique(options.map(o => o.id)) && unique(options.map(o => o.text));
}

// Validate imported questions before they can become the only resumable session.
function validExercise(item: Exercise) {
  if (!text(item.key) || typeof item.prompt !== 'string' || !lines(item.stem)
      || !Number.isFinite(item.expectedMs) || item.expectedMs < 0 || !Number.isFinite(item.stage)
      || (item.readingFocus != null && (!Array.isArray(item.readingFocus) || !item.readingFocus.every(f => text(f?.unitId) && text(f.text))))
      || (item.options != null && !validOptions(item.options))
      || (item.blanks != null && item.kind !== 'cloze-multi')
      || (item.altered != null && (typeof item.altered.from !== 'string' || typeof item.altered.to !== 'string'))
      || (item.doctrine != null && ![item.doctrine.courseId,item.doctrine.source,item.doctrine.module,item.doctrine.pages].every(v => typeof v === 'string'))
      || (item.context != null && !lines(item.context))
      || [item.answer, item.where, item.lawId, item.articleId, item.unitId, item.companionUnitId, item.conceptId]
        .some(v => v != null && typeof v !== 'string')) return false;
  if (item.doctrineParts != null && (item.kind !== 'doctrine' || !Array.isArray(item.doctrineParts)
    || !item.doctrineParts.length || !item.doctrineParts.every(p => text(p?.prompt) && validOptions(p.options)))) return false;
  switch (item.kind) {
    case 'read': return text(item.articleId);
    case 'term': return text(item.termId);
    case 'lesson': return text(item.lessonId);
    case 'tf': return item.answer === 'V' || item.answer === 'F';
    case 'spot': return item.stem.some(s => s.altered);
    case 'cloze-type': {
      const slots = item.stem.filter(part => part.blank);
      return text(item.answer) && slots.length === 1 && fold(slots[0].t) === fold(item.answer);
    }
    case 'order': return Array.isArray(item.orderItems) && item.orderItems.length >= 2
      && item.orderItems.every(o => text(o?.id) && typeof o.lab === 'string' && text(o.t)) && unique(item.orderItems.map(o => o.id))
      && item.orderItems.map(o => o.id).join('|') === item.answer;
    case 'cloze-multi': {
      if (!Array.isArray(item.blanks) || !item.blanks.length || !item.blanks.every(b => text(b?.answer))) return false;
      const answers = item.blanks.map(b => fold(b.answer));
      const slots = item.stem.filter(s => s.blank);
      return slots.length === item.blanks.length && item.blanks.every((b, index) =>
        fold(slots[index].t) === answers[index] && Array.isArray(b.options) && b.options.length > 1
        && b.options.every(text) && unique(b.options.map(fold)) && b.options.includes(b.answer)
        && b.options.every(option => option === b.answer || !answers.includes(fold(option))));
    }
    case 'cloze-mc': case 'which-article': case 'rubric': case 'concept': case 'doctrine':
    case 'case': case 'mc5': case 'ce': return item.options != null;
    default: return false;
  }
}

export function validImportedSession(state: SessionState) {
  const { config, results, index, items, draft = [] } = state;
  if (!Number.isFinite(config.minutes) || config.minutes < 0 || !text(state.id)
    || [config.title, config.startArticleId, config.backfillThrough, config.gramatica?.topic].some(v => v != null && typeof v !== 'string')
    || [config.blitz, config.infinite, config.timed, config.revenge, config.chosenStart].some(v => v != null && typeof v !== 'boolean')
    || (config.doctrine != null && (!text(config.doctrine.courseId) || !['study','errors','due'].includes(config.doctrine.filter)
      || [config.doctrine.book, config.doctrine.moduleId].some(v => v != null && typeof v !== 'string')))
    || [config.articleIds, config.practiceCardIds, config.sequenceSkip].some(v => v != null && (!Array.isArray(v) || !v.every(text)))
    || !items.every(validExercise) || results.some((r,i) => r.key !== items[i]?.key || r.ms < 0)
    || (state.pausedAt != null && state.pausedAt < state.startedAt)) return false;
  if (state.finishedAt != null) return Number.isFinite(state.finishedAt) && state.finishedAt >= state.startedAt && index === items.length;
  if (results.length < index || results.length > index + 1) return false;
  if (!draft.length) return true;
  const current = items[index];
  if (!current || results.length > index) return false;
  if (current.kind === 'cloze-multi') return draft.length < current.blanks!.length
    && draft.every((v,i) => current.blanks![i].options.includes(v));
  if (current.kind === 'order') return draft.length < current.orderItems!.length && unique(draft)
    && draft.every(id => current.orderItems!.some(o => o.id === id));
  if (current.kind === 'cloze-type') return draft.length === 1 && draft[0].length <= 500;
  const parts = current.doctrineParts;
  return !!parts && draft.length < parts.length && draft.every((v,i) => parts[i].options.some(o => o.id === v));
}
