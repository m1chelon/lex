import { orderLessons } from '../learn/lessonOrder';
import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../data/db';
import { databases, lessonStorageKey, lessonPreferences, type Exam, type LessonInfo } from '../data/tjmsContent';
import { profileStorageKey } from '../data/profiles';
import { SOURCES } from '../core/sources';
import { dayKey } from '../learn/mood';
import { courseTopics, topicoLabel } from '../learn/plan';
import { WEEKDAYS, plannerDate, plannerDateKey, weekStart } from '../learn/planner';
import { doctrineLabel } from '../learn/doctrineCourses';
import { readActivity, type Activity, type Track } from '../learn/calendar';
import { SubjectGlyph } from '../ui/ramo';
import { MapScreen } from './MapScreen';
import { SelectionPill } from '../ui/SelectionPill';
import { PageHeader, Sheet, toast } from '../ui/primitives';
import { Mascot } from '../ui/Mascot';
import { ICalendar, IChevL, IChevR, IClock, IProgressChart } from '../ui/icons';
import { nav } from '../ui/nav';
import './studyCalendar.css';

type View='month'|'plan'|'stats'|'progress';
type Action='Leitura'|'Questões'|'Revisão';
type Block={time?:string;id:string;day:string;exam:Exam;subject:string;minutes:number;action:Action;lesson?:string;topic?:string;fixed?:boolean;done?:boolean};
const exams:Exam[]=['tjms','tjsp','tjdft'];
const trackOptions:Track[]=['Conteúdo','Lei seca','Simulado'];
const total=(rows:Activity[])=>rows.reduce((a,r)=>({n:a.n+r.attempts,ok:a.ok+r.hits,rev:a.rev+r.retries,recovered:a.recovered+r.recovered}),{n:0,ok:0,rev:0,recovered:0});
const label=(day:string)=>plannerDate(day).toLocaleDateString('pt-BR',{day:'numeric',month:'short'});
function saved<T,>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(profileStorageKey(key)) ?? 'null') ?? fallback;}catch{return fallback;}}
function save(key:string,value:unknown) {
  try { localStorage.setItem(profileStorageKey(key),JSON.stringify(value)); }
  catch { toast('Sem espaço para salvar o calendário. As mudanças ficam só nesta tela.'); }
}
function launch(b:Block){
  if(b.lesson)nav.push({name:'planned-lesson',exam:b.exam,lesson:b.lesson,action:b.action});
  else nav.push({name:'session',config:{area:b.exam,focus:'topico:'+b.topic,mode:b.action==='Leitura'?'aprender':'memorizar',minutes:b.minutes}});
}
async function history(){
  const records=(await db.kv.where('key').startsWith('calendar.activity.').toArray()).map(r=>readActivity(r.key,r.value)).filter((r):r is Activity=>r!==null);
  const grouped=new Map<string,Activity>();
  const seen=new Set<string>();
  const topics = new Map(exams.map(exam => [exam, courseTopics(exam)]));
  for(const r of await db.reviews.where('at').belowOrEqual(Date.now()).toArray()){
    const exam=r.exam ?? 'geral', law=r.articleId?.split('.')[0];
    const topic=exam==='geral'?undefined:topics.get(exam)?.find(t=>law && t.laws.includes(law));
    const course = r.cardId.startsWith('G:') ? 'Língua Portuguesa' : r.cardId.startsWith('D:') ? doctrineLabel(r.cardId.split(':')[1]) : undefined;
    const subject=topicoLabel(r.subject || course || topic?.topico || SOURCES.find(s=>s.id===law)?.ramo || 'Estudo geral');
    const day=dayKey(new Date(r.at)),track=r.mode==='simulado'?'Simulado':course || r.type==='doctrine'?'Conteúdo':'Lei seca';
    const key=JSON.stringify([day,exam,subject,track]);
    const item=grouped.get(key) ?? {day,exam,subject,title:subject,track,attempts:0,hits:0,retries:0,recovered:0,pages:[]};
    const attemptKey = exam + ':' + r.cardId;
    if(seen.has(attemptKey)){item.retries++;item.recovered+=Number(r.correct);}
    else {item.attempts++;item.hits+=Number(r.correct);}
    seen.add(attemptKey);grouped.set(key,item);
  }
  return records.concat([...grouped.values()]);
}
export function StudyCalendar({root,initialExam,initialView='month'}:{root?:boolean;initialExam?:Exam;initialView?:View}){
  const today=dayKey();
  const [priorityOnly,setPriorityOnly]=useState(false);
  const [weekly,setWeekly]=useState(false);
  const [time,setTime]=useState('');

  const [adding,setAdding]=useState(false);
  const [view,setView]=useState<View>(initialView),[exam,setExam]=useState<Exam>(initialExam ?? 'tjms');
  const [all,setAll]=useState(!initialExam),[day,setDay]=useState(today);
  const [rows,setRows]=useState<Activity[]>([]),[lessons,setLessons]=useState<LessonInfo[]>([]);
  const [blocks,setBlocks]=useState<Block[]>(() => {
    const list = saved<Block[]>('calendar.blocks',[]);
    return Array.isArray(list) ? list.filter(b => b && typeof b.id === 'string' && typeof b.day === 'string'
      && typeof b.subject === 'string' && exams.includes(b.exam) && Number.isFinite(b.minutes)) : [];
  });
  const [hours,setHours]=useState<number[]>(() => {
    const values = saved<number[]>('calendar.hours',[]);
    return Array.isArray(values) && values.length===7 && values.every(h=>Number.isFinite(h) && h>=0 && h<=24)
      ? values : [1,1,1,1,1,0,0];
  });
  const [preview,setPreview]=useState<Block[]|null>(null),[period,setPeriod]=useState(30),[track,setTrack]=useState('');
  const [chosen,setChosen]=useState(''),[action,setAction]=useState<Action>('Questões'),[minutes,setMinutes]=useState(30);
  const [week,setWeek]=useState(weekStart(today));
  useEffect(()=>{const sub=liveQuery(history).subscribe({next:setRows,error:()=>toast('Falha ao carregar o histórico.')});return ()=>sub.unsubscribe();},[]);
  useEffect(()=>{setLessons([]);const sub=liveQuery(()=>databases[exam].catalog.toArray().then(orderLessons)).subscribe(setLessons);return ()=>sub.unsubscribe();},[exam]);
  const topics=courseTopics(exam);
  const subjects=[...new Set([...topics.map(t=>topicoLabel(t.topico)),...lessons.map(l=>l.subject)])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const subject=subjects.includes(chosen)?chosen:subjects[0];
  const goal=lessonPreferences(exam).target;
  const examRows=rows.filter(r=>r.exam===exam && r.day<=today);
  const scores=[...new Set([...subjects,...examRows.map(r=>r.subject)])].map(name=>{
    const records=examRows.filter(r=>r.subject===name && (!period || r.day>=plannerDateKey(today,1-period)) && (!track || track===r.track));
    const sum=total(records),pct=sum.n?100*sum.ok/sum.n:null;
    return {name,records,...sum,pct};
  }).sort((a,b)=>(a.pct ?? 101)-(b.pct ?? 101));
  const dayRows=rows.filter(r=>all || r.exam===exam),visibleBlocks=blocks.filter(b=>all || b.exam===exam);
  function commit(next:Block[]){save('calendar.blocks',next);setBlocks(next);setPreview(null);}
  function makeBlock(name:string,date:string,length:number,kind:Action):Block{
    const candidates=lessons.filter(l=>l.subject===name);
    const recent=examRows.filter(r=>r.subject===name && r.id).sort((a,b)=>b.day.localeCompare(a.day));
    const lesson=candidates.find(l=>l.id===recent.find(r=>kind!=='Revisão' || r.attempts>r.hits)?.id) ?? candidates[0];
    return {id:crypto.randomUUID(),exam,subject:name,day:date,minutes:length,action:kind,lesson:lesson?.id,topic:topics.find(t=>topicoLabel(t.topico)===name)?.topico};
  }
  function redistribute(){
    const next=[...blocks];
    let moved=0;
    for(const pending of blocks.filter(b=>b.exam===exam && b.day<today && !b.done && !b.fixed)){
      for(let i=0;i<7;i++){
        const date=plannerDateKey(week,i);
        const used=next.filter(b=>b.day===date).reduce((n,b)=>n+b.minutes,0);
        if(date>=today && used+pending.minutes<=hours[i]*60){
          next[next.indexOf(pending)]={...pending,day:date};
          moved++;break;
        }
      }
    }
    if(moved)commit(next);
    toast(moved?moved+' blocos redistribuídos.':'Nenhum bloco pendente cabe nesta semana.');
  }
  function generate(){
    const counts=new Map<string,number>();
    const priority=(s:string)=>{
      const history=examRows.filter(r=>r.subject===s),sum=total(history);
      const last=history.map(r=>r.day).sort().at(-1);
      return (counts.get(s) || 0)*100 + (sum.n>=5 && sum.ok/sum.n*100<goal?-15:0) + (last && last>=plannerDateKey(today,-6)?10:0);
    };
    const draft:Block[]=[];
    for(let i=0;i<7;i++){
      const date=plannerDateKey(week,i);
      if(date<today)continue;
      const occupied=blocks.filter(b=>b.day===date && (b.exam!==exam || b.fixed || b.done)).reduce((n,b)=>n+b.minutes,0);
      let left=Math.max(0,Math.round(hours[i]*60)-occupied);
      while(left>0 && subjects.length){
        const name=[...subjects].sort((a,b)=>priority(a)-priority(b))[0];
        const stats=total(examRows.filter(r=>r.subject===name));
        const length=Math.min(left,40);
        draft.push(makeBlock(name,date,length,stats.n>=5 && stats.ok/stats.n*100<goal?'Revisão':'Questões'));
        counts.set(name,(counts.get(name) || 0)+1);left-=length;
      }
    }
    setPreview(draft);
  }
  const month=plannerDate(day);month.setDate(1);
  const first=weekStart(weekly?day:dayKey(month)),daysInMonth=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells=weekly?7:Math.ceil(((month.getDay()+6)%7+daysInMonth)/7)*7;
  const jumpMonth=(n:number)=>setDay(dayKey(new Date(month.getFullYear(),month.getMonth()+n,1)));
  function selectExam(next:Exam){setExam(next);setAll(false);setPreview(null);setChosen('');}
  const accumulated=(view==='stats'?lessons:[]).flatMap(l=>{
    let p;
    try {p=JSON.parse(localStorage.getItem(lessonStorageKey(l.id,exam)) || '{}');}
    catch {return [];}
    if(!p)return [];
    const pct=p.accuracy ?? p.score;
    return typeof pct==='number'?[{lesson:l,pct}]:[];
  });
  const dateRows=dayRows.filter(r=>r.day===day);
  const dateBlocks=visibleBlocks.filter(b=>b.day===day).sort((a,b)=>(a.time || '24').localeCompare(b.time || '24'));
  const plannedMinutes=dateBlocks.reduce((minutes,b)=>minutes+b.minutes,0);
  const initialAttempts=scores.reduce((sum,s)=>sum+s.n,0);
  const initialHits=scores.reduce((sum,s)=>sum+s.ok,0);
  const priorities=scores.filter(s=>s.n>=5 && s.pct!==null && s.pct<goal);
  const duration=(value:number)=>[Math.floor(value/60)?Math.floor(value/60)+'h':'',value%60?value%60+'min':''].filter(Boolean).join(' ') || '0min';
  const blockLine=(b:Block)=><div className="cal-block-title" key={b.id}><SubjectGlyph title={b.subject} small/><div className="agenda-item"><strong>{b.subject} <small>{b.exam.toUpperCase()}</small></strong><span>{b.action} · {b.minutes} min {b.done?'· Concluído':''}</span></div></div>;
  const title = { month: 'Calendário de estudos', plan: 'Planejar semana', stats: 'Raio X do concurso', progress: 'Progresso' };
  return <div className="stack cal-screen">
    <PageHeader hideBack={root} title={title[view]}
      sub={view==='month' ? 'Seu estudo dia a dia' : view==='progress' ? 'Seu desempenho' : exam.toUpperCase()}
      right={view==='progress' && <button className="btn btn-quiet btn-sm" onClick={() => nav.push({ name: 'planner' })}><ICalendar size={17} /> Planner</button>} />
    <div className="cal-tabs" role="group" aria-label="Visão do calendário"><SelectionPill value={view} className="cal-pill" />{([['month','Calendário',ICalendar],['plan','Planner',IClock],['stats','Raio X',IProgressChart],['progress','Progresso',IProgressChart]] as const).map(([id,text,Icon])=><button key={id} aria-pressed={id===view} onClick={()=>setView(id)}><Icon size={16}/>{text}</button>)}</div>
    <div key={view} className="stack cal-body" data-view={view}>
    {view==='progress' && <MapScreen/>}{view!=='progress' && <div className="cal-scope">{view==='month' && <button className="btn btn-sm" aria-pressed={all} onClick={()=>setAll(true)}>Todos</button>}{exams.map(e=><button key={e} className="btn btn-sm" aria-pressed={(!all || view!=='month') && exam===e} onClick={()=>selectExam(e)}>{e.toUpperCase()}</button>)}</div>}
    {view==='month' && <><div className="stack cal-period"><section className="card cal-month"><header><div><small>{month.getFullYear()}</small><h2>{month.toLocaleDateString('pt-BR',{month:'long'})}</h2></div><div className="row"><button className="btn btn-sm" onClick={()=>setDay(today)}>Hoje</button><button aria-label={weekly?"Semana anterior":"Mês anterior"} className="icon-btn" onClick={()=>weekly?setDay(plannerDateKey(day,-7)):jumpMonth(-1)}><IChevL/></button><button aria-label={weekly?"Próxima semana":"Próximo mês"} className="icon-btn" onClick={()=>weekly?setDay(plannerDateKey(day,7)):jumpMonth(1)}><IChevR/></button></div></header>
    <div className="cal-period-row"><div className="calendar-scale">{([false,true] as const).map(w=><button key={String(w)} aria-pressed={weekly===w} onClick={()=>setWeekly(w)}>{w?'Semana':'Mês'}</button>)}</div><label className="cal-jump">Ir para data<input type="date" aria-label="Ir para data" value={day} onChange={e=>e.target.value && setDay(e.target.value)}/></label></div><div className="cal-grid">{WEEKDAYS.map(d=><small key={d}>{d.slice(0,3)}</small>)}{Array.from({length:cells},(_,i)=>{
      const date=plannerDateKey(first,i),actual=[...new Set(dayRows.filter(r=>r.day===date).map(r=>r.subject))],planned=[...new Set(visibleBlocks.filter(b=>b.day===date).map(b=>b.subject))];
      const tags=[...actual.map(s=>({s,p:false})),...planned.map(s=>({s,p:true}))];
      return <button key={date} aria-label={date+' '+tags.map(t=>t.s).join(', ')} aria-pressed={day===date} className={date.slice(0,7)!==day.slice(0,7)?'outside':''} onClick={()=>setDay(date)}><b className={date===today?'is-today':undefined}>{Number(date.slice(-2))}</b>{tags.slice(0,2).map(t=><em className={t.p?'planned':''} key={String(t.p)+t.s}>{t.s.replace(/^Direito /i,'')}</em>)}{tags.length>2 && <small>+{tags.length-2}</small>}</button>;
    })}</div><footer><span>Estudado</span><span>Planejado</span></footer></section>
    {weekly && <div className="cal-week-list">{Array.from({length:7},(_,i)=>{
      const date=plannerDateKey(first,i);
      const items=visibleBlocks.filter(b=>b.day===date).sort((a,b)=>(a.time || '24').localeCompare(b.time || '24'));
      if(!items.length)return null;
      return <section key={date}><strong>{label(date)}</strong>{items.map(b=><button key={b.id} onClick={()=>{setDay(date);document.querySelector('.cal-day-heading')?.scrollIntoView({block:'start'});}}><time>{b.time || 'Livre'}</time><span>{b.subject}<small>{b.action} · {b.minutes} min · {b.exam.toUpperCase()}</small></span></button>)}</section>;
    })}</div>}
    </div>
    <div className="stack cal-agenda">
    <div className="cal-day-heading"><div><small>{plannerDate(day).toLocaleDateString('pt-BR',{weekday:'long'})}</small><h2>Agenda de {label(day)}</h2></div><button className="btn btn-primary btn-sm" onClick={()=>setAdding(true)}>＋ Planejar</button></div>{dateBlocks.length>0 && <p className="cal-day-total">{dateBlocks.length} blocos · {duration(plannedMinutes)} planejados · {dateBlocks.filter(b=>b.done).length} concluídos</p>}{!dateRows.length && !dateBlocks.length && <div className="cal-capi"><Mascot size={54} decorative/><span>Dia livre. Escolha uma matéria para começar seu plano.</span></div>}
    {[...new Set(dateRows.map(r=>r.exam+'|'+r.subject))].map(key=>{
      const group=dateRows.filter(r=>r.exam+'|'+r.subject===key),sum=total(group),n=sum.n+sum.rev;
      const first=group[0];
      return <details className="card cal-report" key={key}><summary><SubjectGlyph title={first.subject} small/><span><strong>{first.subject}</strong><small>{first.exam==='geral'?'Estudo geral':first.exam.toUpperCase()} · {n?n+' questões':'Leitura'}</small></span><b>{n?Math.round(100*(sum.ok+sum.recovered)/n)+'%':'›'}</b></summary>{group.map((r,i)=><p key={i}>{r.title} · {r.track}{r.pages.length>0 && ' · Páginas '+r.pages.slice().sort((a,b)=>a-b).join(', ')}</p>)}</details>;
    })}
    {dateBlocks.map(b=><div className="card cal-event" key={b.id}><time>{b.time || 'Horário livre'}</time>{blockLine(b)}<div className="cal-block-actions"><button className="btn btn-primary btn-sm" onClick={()=>launch(b)}>Começar</button><details><summary>Editar bloco</summary><div className="cal-tools"><select value={b.subject} aria-label="Trocar matéria do bloco" onChange={e=>commit(blocks.map(v=>v.id===b.id?{...makeBlock(e.target.value,b.day,b.minutes,b.action),id:b.id,time:b.time,fixed:true}:v))}>{(b.exam===exam?subjects:[b.subject]).map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>commit(blocks.map(v=>v.id===b.id?{...v,done:!v.done}:v))}>{b.done?'Reabrir':'Concluir'}</button><button onClick={()=>commit(blocks.map(v=>v.id===b.id?{...v,fixed:!v.fixed}:v))}>{b.fixed?'Desafixar':'Fixar'}</button><input type="time" aria-label="Alterar horário" value={b.time ?? ''} onChange={e=>commit(blocks.map(v=>v.id===b.id?{...v,time:e.target.value,fixed:true}:v))}/><input aria-label="Mover bloco" type="date" value={b.day} onChange={e=>e.target.value && commit(blocks.map(v=>v.id===b.id?{...v,day:e.target.value,fixed:true}:v))}/><button onClick={()=>commit(blocks.filter(v=>v.id!==b.id))}>Remover</button></div></details></div></div>)}
    </div>
    <Sheet open={adding} label="Planejar dia" onClose={()=>setAdding(false)}><section className="cal-screen stack"><h3>Planejar este dia · {exam.toUpperCase()}</h3><label>Horário de início <input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label><select aria-label="Matéria" value={subject} onChange={e=>setChosen(e.target.value)}>{subjects.map(s=><option key={s}>{s}</option>)}</select><div className="cal-tools"><select aria-label="Atividade" value={action} onChange={e=>setAction(e.target.value as Action)}>{['Questões','Revisão','Leitura'].map(k=><option key={k}>{k}</option>)}</select><label><input type="number" min="1" max="1440" value={minutes} onChange={e=>setMinutes(Math.trunc(Number(e.target.value)))}/> min</label><button disabled={!subject || minutes<1 || minutes>1440} onClick={()=>{commit([...blocks,{...makeBlock(subject,day,minutes,action),time,fixed:true}]);setAdding(false);toast('Bloco adicionado.');}}>Adicionar</button></div></section></Sheet></>}
    {view==='plan' && <><div className="cal-capi"><Mascot size={54}/><strong>Quanto tempo você tem para estudar em cada dia?</strong></div><section className="card stack"><div className="row between"><button className="icon-btn" aria-label="Semana anterior" onClick={()=>{setWeek(plannerDateKey(week,-7));setPreview(null);}}><IChevL/></button><b>{label(week)} — {label(plannerDateKey(week,6))}</b><button className="icon-btn" aria-label="Próxima semana" onClick={()=>{setWeek(plannerDateKey(week,7));setPreview(null);}}><IChevR/></button></div>
    <div className="cal-hours">{WEEKDAYS.map((d,i)=><label key={d}>{d}<span><input aria-label={'Horas de '+d} type="number" min="0" max="24" step="0.25" value={hours[i]} onChange={e=>{const next=hours.map((h,j)=>i===j?Math.min(24,Math.max(0,Number(e.target.value))):h);setHours(next);save('calendar.hours',next);setPreview(null);}}/> h</span></label>)}</div><button className="btn" onClick={()=>{const next=hours.map((h,i)=>i<5?hours[0]:h);setHours(next);save('calendar.hours',next);setPreview(null);}}>Repetir segunda nos dias úteis</button><button className="btn btn-primary" onClick={generate}>Gerar prévia da semana</button><button className="btn" onClick={redistribute}>Redistribuir pendências</button></section>
    {preview && <section className="card stack"><h3>Prévia · {exam.toUpperCase()}</h3>{preview.length===0?<p>Sem tempo disponível nos dias restantes desta semana.</p>:<><p>{duration(preview.reduce((sum,b)=>sum+b.minutes,0))} em {preview.length} blocos</p>{[...new Set(preview.map(b=>b.day))].map(date=>{
      const items=preview.filter(b=>b.day===date);
      return <details className="cal-plan-day" key={date} open={date===preview[0]?.day}><summary><strong>{plannerDate(date).toLocaleDateString('pt-BR',{weekday:'short',day:'numeric',month:'short'})}</strong><span>{duration(items.reduce((sum,b)=>sum+b.minutes,0))} · {items.length} blocos</span></summary>{items.map(blockLine)}</details>;
    })}</>}{!!preview.length && <button className="btn btn-primary" onClick={()=>{commit([...blocks.filter(b=>b.exam!==exam || b.fixed || b.done || b.day<today || b.day<week || b.day>plannerDateKey(week,6)),...preview]);setDay(preview[0].day);setAll(false);setView('month');}}>Salvar semana</button>}</section>}</>}
    {view==='stats' && <><div className="cal-tools"><select aria-label="Período" value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={0}>Todo o histórico</option></select><select aria-label="Modalidade" value={track} onChange={e=>setTrack(e.target.value)}><option value="">Todas as modalidades</option>{trackOptions.map(t=><option key={t}>{t}</option>)}</select></div><div className="cal-capi"><Mascot mood="think" size={52}/><strong>{scores.find(s=>s.n>=5 && s.pct!<goal)?.name ? 'Priorize '+scores.find(s=>s.n>=5 && s.pct!<goal)!.name+' na próxima revisão.' : 'Acompanhe sua primeira tentativa e as revisões por matéria.'}</strong></div>
    {accumulated.length>0 && (!track || track==='Conteúdo') && <details className="card"><summary><strong>Resultado acumulado das aulas</strong><span>{accumulated.length} aulas</span></summary>{accumulated.map(a=><p key={a.lesson.id}>{a.lesson.subject} · {a.lesson.title} · {Math.round(a.pct)}%</p>)}</details>}
    <div className="cal-stats-summary"><span><strong>{initialAttempts?Math.round(initialHits*100/initialAttempts)+'%':'—'}</strong>Acerto inicial</span><span><strong>{initialAttempts}</strong>Primeiras tentativas</span><span><strong>{priorities.length}</strong>Matérias abaixo da meta¹</span></div><small className="muted">¹ Com pelo menos cinco primeiras tentativas.</small><button className="btn btn-sm" aria-pressed={priorityOnly} onClick={()=>setPriorityOnly(!priorityOnly)}>{priorityOnly?'Mostrar todas as matérias':'Ver só prioridades'}</button>{priorityOnly && !priorities.length && <p>Nenhuma matéria com cinco tentativas abaixo da meta neste período.</p>}
    {(priorityOnly?priorities:scores).map(s=>{const status=!s.n?'Sem tentativas':s.n<5?'Poucas respostas':s.pct!>=goal?'Meta atingida':s.pct!>=goal-10?'Próxima da meta':'Priorizar revisão';return <details className="card cal-report" key={s.name}><summary><SubjectGlyph title={s.name} small/><span><strong>{s.name}</strong><small style={{color:s.n<5?'var(--muted)':s.pct!>=goal?'#77d6ab':s.pct!>=goal-10?'#ebc46d':'#fa8f9f'}}>{status} · {s.n} questões</small></span><b>{s.pct===null?'—':s.pct.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%'}</b></summary><div className="cal-meter" style={{color:s.n<5?'#a6afc4':s.pct!>=goal?'#77d6ab':s.pct!>=goal-10?'#ebc46d':'#fa8f9f'}}><i style={{width:(s.pct ?? 0)+'%'}}/><em style={{left:goal+'%'}}/></div><p>{status} · Meta {goal}%</p><p>Primeiras tentativas · {s.ok}/{s.n} acertos</p><p>Revisões · {s.recovered}/{s.rev} acertos</p>{[...new Set(s.records.map(r=>r.title))].map(title=>{const sum=total(s.records.filter(r=>r.title===title));return <small key={title}>{title} · {sum.n-sum.ok} erros iniciais<br/></small>;})}<button className="btn btn-sm" onClick={()=>{setChosen(s.name);setAction('Revisão');setAll(false);setView('month');setAdding(true);}}>Planejar revisão</button>{!!s.n && (subjects.includes(s.name)) && <button className="btn btn-sm" onClick={()=>launch(makeBlock(s.name,today,20,'Revisão'))}>Revisar agora</button>}</details>;})}</>}
    </div>
  </div>;
}
