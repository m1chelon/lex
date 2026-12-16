import { db } from '../data/db';
import type { Exam } from '../data/tjmsContent';
import { isPlannerDay } from './planner';
import { dayKey } from './mood';

export type Track = 'Conteúdo' | 'Lei seca' | 'Simulado';
export type Activity = {day:string; exam:Exam|'geral'; subject:string; title:string; track:Track; id?:string; attempts:number; hits:number; retries:number; recovered:number; pages:number[]};
export function readActivity(key: string, value: unknown): Activity | null {
  const item = value as Activity | null;
  if (!item || !isPlannerDay(item.day) || typeof item.subject !== 'string' || typeof item.title !== 'string'
    || ![item.attempts,item.hits,item.retries,item.recovered].every(n => Number.isSafeInteger(n) && n >= 0)
    || item.hits > item.attempts || item.recovered > item.retries
    || !Array.isArray(item.pages) || !item.pages.every(n => Number.isSafeInteger(n) && n > 0)) return null;
  // As leituras de artigos já eram salvas sem id de aula, inclusive em Estudo geral.
  if (item.track === 'Lei seca') {
    const prefix = readingPrefix(item.day, item.exam);
    return ['tjms','tjsp','tjdft','geral'].includes(item.exam) && key.startsWith(prefix) && key.length > prefix.length
      && item.id === undefined && !item.attempts && !item.retries && !item.pages.length ? item : null;
  }
  return item.track === 'Conteúdo' && ['tjms','tjsp','tjdft'].includes(item.exam) && typeof item.id === 'string'
    && !!item.id && key === ['calendar.activity',item.day,item.exam,item.id].join('.') ? item : null;
}

const readingPrefix = (day:string, exam:Activity['exam']) => 'calendar.activity.read.' + day + '.' + exam + '.';

export function recordReading(exam: Activity['exam'], articleId: string, subject: string, title: string) {
  const day = dayKey();
  const value: Activity = {day,exam,subject,title,track:'Lei seca',attempts:0,hits:0,retries:0,recovered:0,pages:[]};
  return db.kv.put({key:readingPrefix(day,exam) + articleId, value});
}

export function seenNumbers(value: unknown): number[] {
  return Array.isArray(value) ? value.filter(Number.isSafeInteger) : [];
}

export function mergeActivity(local: Activity, incoming: Activity): Activity {
  // Os totais históricos não identificam cada tentativa. Evite somar cópias do mesmo histórico.
  const attempts = incoming.attempts > local.attempts ? incoming : local;
  const retries = incoming.retries > local.retries ? incoming : local;
  return { ...local, attempts:attempts.attempts, hits:attempts.hits,
    retries:retries.retries, recovered:retries.recovered, pages:[...new Set([...local.pages,...incoming.pages])] };
}

export function recordContent(exam:Exam, lesson:{id:string;subject:string;title:string}, answer?:{number:number;ok:boolean;repeat:boolean}, page?:number){
  const day=dayKey(), key='calendar.activity.'+[day,exam,lesson.id].join('.');
  return db.transaction('rw',db.kv,async()=>{
    const row=await db.kv.get(key);
    const item:Activity=readActivity(key,row?.value) ?? {day,exam,...lesson,track:'Conteúdo',attempts:0,hits:0,retries:0,recovered:0,pages:[]};
    if(answer){
      const seenKey='calendar.seen.'+exam+'.'+lesson.id;
      const seen=seenNumbers((await db.kv.get(seenKey))?.value);
      if(answer.repeat || seen.includes(answer.number)){item.retries++;item.recovered+=Number(answer.ok);}
      else {item.attempts++;item.hits+=Number(answer.ok);}
      if(!seen.includes(answer.number))await db.kv.put({key:seenKey,value:[...seen,answer.number]});
    }
    if(page && !item.pages.includes(page))item.pages.push(page);
    await db.kv.put({key,value:item});
  });
}
