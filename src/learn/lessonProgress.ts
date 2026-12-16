import type { LessonContent } from '../data/tjmsContent';

interface Run { startedAt?: number; elapsedMs?: number; ids: number[]; index: number; answers: Record<number,number>; review: boolean }
export interface Progress { accuracy?:number; started?: boolean; miss: number[]; marks: Record<number,number>; anchor?: number; score?: number; run?: Run; last?: { ids:number[]; correct:number; review:boolean } }

// A numeração pode mudar quando o aluno instala uma nova edição do pacote.
export function reconcileLesson(saved: Progress, content: LessonContent): Progress {
  const questions = new Map(content.questions.map(q => [q.n, q]));
  const known = (ids: number[]) => [...new Set(ids.filter(id => questions.has(id)))];
  function validAnswers(ids: number[], source: Record<number, number>) {
    const answers: Record<number,number> = {};
    for (const id of ids) {
      const choice = source[id];
      if (Number.isInteger(choice) && choice >= 0 && choice < questions.get(id)!.choices.length) answers[id] = choice;
    }
    return answers;
  }
  const all = [...questions.keys()];
  const marks = validAnswers(all, saved.marks);
  const miss = all.filter(id => Object.hasOwn(marks,id) ? marks[id] !== questions.get(id)!.answer : saved.miss.includes(id));
  const lastIds = known(saved.last?.ids ?? []).filter(id => Object.hasOwn(marks,id));
  const count = (ids: number[]) => ids.filter(id => marks[id] === questions.get(id)!.answer).length;
  const last = lastIds.length ? { ids:lastIds, correct:count(lastIds), review:!!saved.last?.review } : undefined;
  const previous = saved.run;
  let run: Run | undefined;
  if (previous) {
    const ids = known(previous.ids);
    if (!previous.review) {
      const existing = new Set(ids);
      ids.push(...all.filter(id => !existing.has(id)));
    }
    if (ids.length) {
      const answers = validAnswers(ids, previous.answers);
      const current = ids.indexOf(previous.ids[previous.index]);
      const index = current >= 0 ? current : Math.max(0, ids.findIndex(id => !Object.hasOwn(answers,id)));
      const elapsedMs = Number.isFinite(previous.elapsedMs) ? Math.max(0, previous.elapsedMs!) : 0;
      run = { ids, index, answers, review:previous.review, elapsedMs };
    }
  }
  const answered = {...marks,...run?.answers};
  const marked = all.filter(id => Object.hasOwn(answered,id));
  const accuracy = marked.length ? 100 * marked.filter(id => answered[id] === questions.get(id)!.answer).length / marked.length : undefined;
  return { ...saved, marks, miss, last, run, accuracy, score:last ? 100 * count(all) / all.length : undefined };
}

export function resumeLesson(progress: Progress, content: LessonContent, review: boolean, now: number) {
  // A troca de atalho (calendário, leitura ou mapa) nunca reinicia uma rodada aberta.
  const run = progress.run ?? { ids:review ? [...progress.miss] : content.questions.map(q => q.n), index:0, answers:{}, review };
  if (!run.ids.length) return;
  return { ...progress, started:true, run:{ ...run, startedAt:now } };
}
