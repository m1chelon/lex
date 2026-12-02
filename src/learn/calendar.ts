import { db } from '../data/db';
import type { Exam } from '../data/tjmsContent';
import { dayKey } from './mood';

export type Track = 'Conteúdo' | 'Lei seca' | 'Simulado';
export type Activity = {day:string; exam:Exam|'geral'; subject:string; title:string; track:Track; id?:string; attempts:number; hits:number; retries:number; recovered:number; pages:number[]};
export function recordContent(exam:Exam, lesson:{id:string;subject:string;title:string}, answer?:{number:number;ok:boolean;repeat:boolean}, page?:number){
  const day=dayKey(), key='calendar.activity.'+[day,exam,lesson.id].join('.');
  return db.transaction('rw',db.kv,async()=>{
    const row=await db.kv.get(key);
    const item:Activity=(row?.value as Activity) ?? {day,exam,...lesson,track:'Conteúdo',attempts:0,hits:0,retries:0,recovered:0,pages:[]};
    if(answer){
      const seenKey='calendar.seen.'+exam+'.'+lesson.id;
      const seen=((await db.kv.get(seenKey))?.value as number[] | undefined) ?? [];
      if(answer.repeat || seen.includes(answer.number)){item.retries++;item.recovered+=Number(answer.ok);}
      else {item.attempts++;item.hits+=Number(answer.ok);}
      if(!seen.includes(answer.number))await db.kv.put({key:seenKey,value:[...seen,answer.number]});
    }
    if(page && !item.pages.includes(page))item.pages.push(page);
    await db.kv.put({key,value:item});
  });
}
