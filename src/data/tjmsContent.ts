import { activeProfile, profileStorageKey } from './profiles';
import Dexie, { type Table } from 'dexie';

export type Exam = 'tjms' | 'tjsp';
// Keep the same profile for the lifetime of the page, including when a second tab switches.
export const lessonStorageKey = (id: string, exam: Exam) =>
  'lex.' + exam + (id === 'prefs' ? '.' : '.v2.') + activeProfile.id + '.' + id;

export function lessonPreferences(exam: Exam) {
  const defaults = { target:80, size:19, font:'Georgia' };
  try {
    const value = JSON.parse(localStorage.getItem(lessonStorageKey('prefs', exam)) ?? '{}');
    const target = Number(value?.target);
    return { ...defaults, target: Number.isInteger(target) && target > 0 && target <= 100 ? target : defaults.target };
  } catch { return defaults; }
}

export interface LessonInfo {
  id: string; title: string; subject: string; pdf: string; number: number;
}
export interface Question {
  n: number; stem: string; choices: string[]; answer: number; page?: number; comment?: string;
}
export interface LessonContent { text: string; questions: Question[] }

class ContentDB extends Dexie {
  catalog!: Table<LessonInfo, string>;
  data!: Table<Blob, string>;
  pdf!: Table<Blob, string>;
  constructor(exam: Exam) {
    super('lex-'+exam+'-conteudo');
    this.version(1).stores({ catalog: '', data: '', pdf: '' });
  }
}
export const databases = {tjms:new ContentDB('tjms'), tjsp:new ContentDB('tjsp')};

export async function installContent(file: File, exam: Exam, report?: (percent: number) => void) {
  const contentDB = databases[exam];
  const entries = new Map<string, Blob>();
  const decoder = new TextDecoder();
  let pos = 0;
  while (pos + 30 <= file.size) {
    const header = new DataView(await file.slice(pos, pos + 30).arrayBuffer());
    if (header.getUint32(0, true) !== 0x04034b50) break;
    if (header.getUint16(8, true) || (header.getUint16(6, true) & 9)) throw Error('Selecione o ZIP original preparado para o Lex.');
    const bytes = header.getUint32(18, true);
    const length = header.getUint16(26, true);
    const start = pos + 30 + length + header.getUint16(28, true);
    if (start + bytes > file.size) throw Error('O arquivo está incompleto.');
    const path = decoder.decode(await file.slice(pos + 30, pos + 30 + length).arrayBuffer());
    entries.set(path, file.slice(start, start + bytes));
    pos = start + bytes;
    report?.(Math.floor(15 * pos / file.size));
  }
  const manifest = entries.get('lex-'+exam+'.json');
  if (!manifest) throw Error('Selecione o pacote do '+exam.toUpperCase()+' para esta trilha.');
  const { format, lessons } = JSON.parse(await manifest.text()) as {format: number; lessons: LessonInfo[]};
  if (format !== 1 || !Array.isArray(lessons) || !lessons.length) throw Error('Formato de pacote incompatível.');
  for (const m of lessons) {
    if (!m || !/^[a-f0-9]{64}$/.test(m.id) || typeof m.title !== 'string' || typeof m.subject !== 'string' || !entries.has('aulas/'+m.id+'.gz') || !entries.has(m.pdf)) throw Error('O pacote contém uma aula incompleta.');
  }
  report?.(15);
  const totalBytes = lessons.reduce((sum, lesson) =>
    sum + entries.get(lesson.pdf)!.size + entries.get('aulas/'+lesson.id+'.gz')!.size, 0);
  let savedBytes = 0;
  // Detach each payload from the large ZIP before IndexedDB clones the blob.
  // Read outside the transaction so slow file providers cannot invalidate it.
  for (const lesson of lessons) {
    const source = entries.get(lesson.pdf)!;
    const data = entries.get('aulas/'+lesson.id+'.gz')!;
    const pdfBlob = new Blob([await source.arrayBuffer()], {type:'application/pdf'});
    const dataBlob = new Blob([await data.arrayBuffer()]);
    await contentDB.transaction('rw', contentDB.pdf, contentDB.data, async () => {
      await contentDB.pdf.put(pdfBlob, lesson.id);
      await contentDB.data.put(dataBlob, lesson.id);
    });
    savedBytes += source.size + data.size;
    report?.(15 + Math.floor(84 * savedBytes / Math.max(1, totalBytes)));
  }
  await contentDB.catalog.bulkPut(lessons, lessons.map(lesson => lesson.id));
  report?.(100);
}

export async function getLesson(id: string, exam: Exam): Promise<LessonContent> {
  const file = await databases[exam].data.get(id);
  if (!file) throw Error('Reinstale o ZIP para recuperar esta aula.');
  const content = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json();
  if (!validLesson(content)) throw Error('A aula contém questões ou gabaritos inválidos. Confira o pacote original.');
  return content;
}

export function validLesson(content: LessonContent | null): content is LessonContent {
  if (!Array.isArray(content?.questions)) return false;
  const ids = new Set<number>();
  for (const q of content.questions) {
    if (!q || !Number.isSafeInteger(q.n) || ids.has(q.n) || typeof q.stem !== 'string'
      || !Array.isArray(q.choices) || q.choices.length < 2 || !q.choices.every(c => typeof c === 'string' && c.trim())
      || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length
      || (q.comment != null && typeof q.comment !== 'string')) return false;
    ids.add(q.n);
  }
  return true;
}

// A mesma aula pode fazer parte de dois editais. A v2 usava uma chave única.
const pageKey = (exam: Exam, id: string) => profileStorageKey(exam + '.pdf.v3.page.' + id);
export function readingPage(exam: Exam, id: string, total: number) {
  try {
    const saved = localStorage.getItem(pageKey(exam, id)) ?? localStorage.getItem(profileStorageKey('tjms.pdf.v2.page.' + id));
    return Math.min(total, Math.max(1, Math.trunc(Number(saved)) || 1));
  } catch { return 1; }
}

export function saveReadingPage(exam: Exam, id: string, page: number) {
  try { localStorage.setItem(pageKey(exam, id), String(page)); } catch { /* Continua sem persistência local. */ }
}
