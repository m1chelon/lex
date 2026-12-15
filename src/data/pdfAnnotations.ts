import Dexie, { type Table } from 'dexie';
import { profileStorageKey } from './profiles';

export type Box={x:number;y:number;w:number;h:number};
export type Word=Box & {text:string};
export type Mark={category?:string;id:string;page:string;text:string;boxes:Box[]};
class Annotations extends Dexie {
  marks!:Table<Mark,string>; words!:Table<Word[],string>;
  constructor(){super('lex-pdf-annotations');this.version(1).stores({marks:'id,page',words:''})}
}
export const annotationStore = new Annotations();

export async function clearPdfAnnotations() {
  const prefix = profileStorageKey('highlight.');
  const { marks, words } = annotationStore;
  await annotationStore.transaction('rw', marks, words, async () => {
    await marks.where('page').startsWith(prefix).delete();
    await words.where(':id').startsWith(prefix).delete();
  });
}
