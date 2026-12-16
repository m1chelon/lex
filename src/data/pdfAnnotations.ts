import Dexie, { type Table } from 'dexie';
import { profileStorageKey } from './profiles';
import type { Exam } from './tjmsContent';

export type Box={x:number;y:number;w:number;h:number};
export type Word=Box & {text:string};
export type Mark={category?:string;id:string;page:string;text:string;boxes:Box[]};
class Annotations extends Dexie {
  marks!:Table<Mark,string>; words!:Table<Word[],string>;
  constructor(){super('lex-pdf-annotations');this.version(1).stores({marks:'id,page',words:''})}
}
export const annotationStore = new Annotations();

export const markPrefix = (exam: Exam, id: string) => profileStorageKey(`highlight.${exam}.${id}.`);
export const ocrPrefix = (id: string) => profileStorageKey(`highlight.${id}.`);

// Antes, o destaque da mesma aula aparecia nos dois cadernos. Preserve-o nos
// dois, mas permita editar cada cópia separadamente. O OCR pertence ao PDF.
export async function separateLegacyMarks(id: string) {
  const { marks } = annotationStore;
  const oldPrefix = profileStorageKey(`highlight.${id}.`);
  await annotationStore.transaction('rw', marks, async () => {
    const shared = await marks.where('page').startsWith(oldPrefix).toArray();
    if (!shared.length) return;
    await marks.bulkPut(shared.flatMap(mark => {
      const page = mark.page.slice(oldPrefix.length);
      return [
        { ...mark, page: markPrefix('tjms',id) + page },
        { ...mark, id: 'tjsp.' + mark.id, page: markPrefix('tjsp',id) + page },
      ];
    }));
  });
}

export async function clearPdfAnnotations() {
  const prefix = profileStorageKey('highlight.');
  const { marks, words } = annotationStore;
  await annotationStore.transaction('rw', marks, words, async () => {
    await marks.where('page').startsWith(prefix).delete();
    await words.where(':id').startsWith(prefix).delete();
  });
}
