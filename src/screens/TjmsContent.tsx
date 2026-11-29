import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { contentDB, installContent, getLesson, type LessonInfo, type LessonContent } from '../data/tjmsContent';
import { TjmsSubject } from './TjmsSubject';
import { IBook, IUpload, ITarget, IMap } from '../ui/icons';
import { Mascot, MascotQuestion } from '../ui/Mascot';
import { Progress as ProgressBar } from '../ui/primitives';
import './tjmsContent.css';

const TjmsPdf = lazy(() => import('./TjmsPdf'));

interface Run { ids: number[]; index: number; answers: Record<number,number>; review: boolean }
interface Progress { started?: boolean; miss: number[]; marks: Record<number,number>; anchor?: number; score?: number; run?: Run; last?: { ids:number[]; correct:number; review:boolean } }
const key = (id:string) => 'lex.tjms.'+(localStorage.getItem('lex.active-profile') || 'principal')+'.'+id;
function read(id:string): Progress { return JSON.parse(localStorage.getItem(key(id)) || '{"miss":[],"marks":{}}'); }
function status(p:Progress, goal:number) {
  if (p.score !== undefined) return p.score >= goal ? 'Meta atingida' : 'Abaixo da meta';
  return p.started ? 'Em andamento' : 'Não iniciada';
}
export function TjmsContent() {
  const [catalog,setCatalog] = useState<LessonInfo[]>();
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [lesson,setLesson] = useState<{meta:LessonInfo;content:LessonContent}>();
  const [p,setP] = useState<Progress>({miss:[],marks:{}});
  const [view,setView] = useState<'map'|'read'|'quiz'|'summary'>('map');
  const [prefs,setPrefs] = useState<{target:number;size:number;font:string}>(() => JSON.parse(localStorage.getItem(key('prefs')) || '{"target":80,"size":19,"font":"Georgia"}'));
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);

  const [pdf,setPdf] = useState('');
  useEffect(() => {
    const sub=liveQuery(()=>contentDB.catalog.toArray()).subscribe({next:setCatalog,error:()=>setMessage('Não foi possível abrir o armazenamento deste navegador.')});
    return ()=>sub.unsubscribe();
  },[]);
  useEffect(()=>{
    if (!lesson) return;
    let active=true, url='';
    contentDB.pdf.get(lesson.meta.id).then(blob=>{
      if(active && blob){url=URL.createObjectURL(blob.slice(0,blob.size,'application/pdf'));setPdf(url);}
    }).catch(()=>setMessage('O PDF original está indisponível.'));
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[lesson]);
  useEffect(()=>{
    area.current?.scrollTo(0,0);
  },[view,lesson]);
  const questionIndex=p.run?.index;
  useEffect(()=>{
    if(view==='quiz')area.current?.scrollIntoView({block:'start'});
  },[view,questionIndex]);
  function settings(next: typeof prefs){setPrefs(next);localStorage.setItem(key('prefs'),JSON.stringify(next));}
  function store(next:Progress,id=lesson!.meta.id){localStorage.setItem(key(id),JSON.stringify(next));setP(next);}
  async function install(file?:File){
    if(!file)return;
    setBusy(true);setMessage('Instalando as aulas neste aparelho…');
    try{await installContent(file);setMessage('Pacote instalado.');}
    catch(e){setMessage(e instanceof Error?e.message:'Falha ao instalar o pacote.');}
    finally{setBusy(false);if(fileInput.current)fileInput.current.value='';}
  }
  async function open(meta:LessonInfo){
    setBusy(true);
    try{const content=await getLesson(meta.id);setPdf('');setLesson({meta,content});store({...read(meta.id),started:true},meta.id);setView('read');setMessage('');}
    catch(e){setMessage(e instanceof Error?e.message:'Falha ao abrir a aula.');}
    finally{setBusy(false);}
  }
  function start(review:boolean){
    const current=read(lesson!.meta.id);
    const run=current.run?.review===review ? current.run : {ids:review?[...current.miss]:lesson!.content.questions.map(q=>q.n),index:0,answers:{},review};
    store({...current,run});setView('quiz');
  }
  function advance(){
    if(!lesson || !p.run)return;
    const run=p.run;
    if(run.index+1<run.ids.length){store({...p,run:{...run,index:run.index+1}});area.current?.scrollTo(0,0);return;}
    const marks={...p.marks,...run.answers}, missed=new Set(p.miss);
    let correct=0;
    for(const q of lesson.content.questions.filter(q=>Object.hasOwn(run.answers,q.n))){
      if(run.answers[q.n]===q.answer){correct++;missed.delete(q.n);}else missed.add(q.n);
    }
    const score=100*lesson.content.questions.filter(q=>marks[q.n]===q.answer).length/lesson.content.questions.length;
    store({...p,marks,miss:[...missed],score,run:undefined,last:{ids:run.ids,correct,review:run.review}});setView('summary');
  }
  const importButton=<><input hidden ref={fileInput} type="file" accept=".zip" onChange={e=>void install(e.target.files?.[0])}/><button className="btn" disabled={busy} onClick={()=>fileInput.current?.click()}><IUpload size={16}/> {busy?'Aguarde…':'Instalar pacote ZIP'}</button></>;
  const notice=message && <p role="status">{message}</p>;
  if(!catalog?.length)return <section className="contest-panel tjms-content tj-lock"><span className="subject-symbol"><IBook size={30}/></span><h2 className="title-m">Trilha de Conteúdo</h2><p>{catalog?'Instale o ZIP do TJMS para desbloquear as aulas e as questões neste aparelho.':'Consultando aulas instaladas…'}</p>{catalog && importButton}{notice}</section>;
  const subjects=[...new Set(catalog.map(m=>m.subject))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  if(view==='map' || !lesson)return <section className="contest-panel tjms-content"><header className="tj-catalog-heading"><IMap size={25}/><div><h2 className="title-m">Mapa da Trilha de Conteúdo</h2><small>{subjects.length} matérias · {catalog.length} aulas instaladas</small></div></header><section className="tj-goal" aria-labelledby="tj-goal-label">
      <div className="tj-goal-heading"><ITarget size={22}/><label htmlFor="tj-target" id="tj-goal-label">Meta de acertos</label><output htmlFor="tj-target">{prefs.target}%</output></div>
      <input id="tj-target" type="range" min="1" max="100" step="1" value={prefs.target} aria-valuetext={prefs.target+' por cento'} onChange={e=>settings({...prefs,target:Number(e.target.value)})}/>
      <div className="chips" role="group" aria-label="Metas rápidas">{[60,70,80,90,100].map(value=><button key={value} className="chip" aria-pressed={value===prefs.target} onClick={()=>settings({...prefs,target:value})}>{value}%</button>)}</div>
    </section><div className="tj-install">{importButton}</div>{notice}<div className="subjects-grid">
    {subjects.map(subject=>{const items=catalog.filter(m=>m.subject===subject);return <TjmsSubject key={subject} title={subject} total={items.length} complete={items.filter(m=>(read(m.id).score ?? -1)>=prefs.target).length}>{items.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR',{numeric:true})).map(m=>{const progress=read(m.id),label=status(progress,prefs.target);return <button key={m.id} className="btn lesson" data-status={label} disabled={busy} onClick={()=>void open(m)}>{m.title}<small>{label} · {m.number} questões{progress.miss.length>0 && ' · '+progress.miss.length+' para revisar'}</small></button>;})}</TjmsSubject>;})}</div></section>;
  const {meta,content}=lesson;
  const controls=<div className="row">{content.questions.length>0 && <button className="btn" onClick={()=>start(false)}>{p.run && !p.run.review?'Continuar questões':'Resolver questões'}</button>}{p.miss.length>0 && <button className="btn" onClick={()=>start(true)}>Revisar erros ({p.miss.length})</button>}{view==='read' && p.last && <button className="btn" onClick={()=>setView('summary')}>Ver resultado</button>}</div>;
  const run=p.run,q=run && content.questions.find(q=>q.n===run.ids[run.index]);
  if(view==='quiz' && run && q){
    const selected=run.answers[q.n];
    const position=run.index+1;
    const back=()=>{store({...p,run:{...run,index:run.index-1}});};
    return <section className="contest-panel tjms-content tj-practice">
      <header className="stack" ref={area}>
        <div className="row between"><span className="badge badge-gold">{run.review?'Revisão de erros':'Questões da aula'}</span><span className="small muted">Questão {position} de {run.ids.length}</span></div>
        <ProgressBar value={position/run.ids.length} label="Progresso da rodada"/>
        <p className="small muted">{meta.subject} · {meta.title}</p>
      </header>
      <div className="stack question-content" key={q.n}>
        <MascotQuestion text={q.stem}/>
        <div className="study-options" role="group" aria-label="Alternativas">{q.choices.map((choice,i)=>
          <button key={i} className={'opt'+(selected===i?' selected':'')} aria-pressed={selected===i} onClick={()=>store({...p,run:{...run,answers:{...run.answers,[q.n]:i}}})}>
            <span className="opt-key" aria-hidden="true">{String.fromCharCode(65+i)}</span><span className="grow">{choice}</span>
          </button>)}</div>
      </div>
      <footer className="tj-quiz-footer"><div className="row">{position>1 && <button className="btn btn-quiet" onClick={back}>Anterior</button>}
        <button className="btn btn-primary grow" disabled={selected===undefined} onClick={advance}>{position===run.ids.length?'Concluir e corrigir':'Próxima questão'}</button></div>
        <button className="exit-link" onClick={()=>setView('read')}>Pausar e voltar à leitura</button>
      </footer>
    </section>;
  }
  return <section className="contest-panel tjms-content"><button className="btn" onClick={()=>{setView('map');setLesson(undefined);}}>Mapa da trilha</button><h2 className="title-m">{meta.title}</h2>{notice}
    <div className={view==='read'?'pdf-area':'study-area'} ref={area}>
    {view==='read' && <>{pdf && <Suspense fallback={<p>Carregando o PDF…</p>}><TjmsPdf key={meta.id} url={pdf} id={meta.id}/></Suspense>}{controls}</>}
    {view==='summary' && p.last && <><div className="tj-result"><Mascot mood={p.score!>=prefs.target?'cheer':'think'} size={78} decorative/><h3 className="title-m">Resultado da {p.last.review?'revisão':'aula'}</h3>
      <div className="tj-result-grid">{[[Math.round(100*p.last.correct/p.last.ids.length)+'%','na rodada'],[p.last.correct,'acertos'],[p.last.ids.length-p.last.correct,'erros']].map(([value,label])=><div className="card" key={label}><strong className="title-l">{value}</strong><small>{label}</small></div>)}</div>
      <p>{status(p,prefs.target)} · Aproveitamento da aula {Math.round(p.score!)}% · Meta {prefs.target}%</p></div>{controls}<button className="btn" onClick={()=>setView('read')}>Voltar à leitura</button>{content.questions.filter(item=>p.last!.ids.includes(item.n)).map(item=><details key={item.n}><summary>Questão {item.n} · {p.marks[item.n]===item.answer?'Acerto':'Erro'}</summary><p>{item.stem}</p><p>Sua resposta: {item.choices[p.marks[item.n]]}</p><p>Gabarito: {item.choices[item.answer]}</p>{item.comment && <p>{item.comment}</p>}</details>)}</>}
    </div></section>;
}
