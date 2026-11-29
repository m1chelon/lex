import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { contentDB, installContent, getLesson, type LessonInfo, type LessonContent } from '../data/tjmsContent';
import { TjmsSubject } from './TjmsSubject';
import { IBook, IUpload, ITarget, IMap } from '../ui/icons';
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
  if(view==='map' || !lesson)return <section className="contest-panel tjms-content"><header className="tj-catalog-heading"><IMap size={25}/><div><h2 className="title-m">Mapa da Trilha de Conteúdo</h2><small>{subjects.length} matérias · {catalog.length} aulas instaladas</small></div></header><div className="tj-actions"><label><ITarget size={17}/> Meta de acertos (%) <input type="number" min="1" max="100" defaultValue={prefs.target} onBlur={e=>{const target=Math.max(1,Math.min(100,Number(e.target.value)||80));e.target.value=String(target);settings({...prefs,target});}}/></label> {importButton}</div>{notice}<div className="subjects-grid">
    {subjects.map(subject=>{const items=catalog.filter(m=>m.subject===subject);return <TjmsSubject key={subject} title={subject} total={items.length} complete={items.filter(m=>(read(m.id).score ?? -1)>=prefs.target).length}>{items.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR',{numeric:true})).map(m=>{const progress=read(m.id),label=status(progress,prefs.target);return <button key={m.id} className="btn lesson" data-status={label} disabled={busy} onClick={()=>void open(m)}>{m.title}<small>{label} · {m.number} questões{progress.miss.length>0 && ' · '+progress.miss.length+' para revisar'}</small></button>;})}</TjmsSubject>;})}</div></section>;
  const {meta,content}=lesson;
  const controls=<div className="row">{content.questions.length>0 && <button className="btn" onClick={()=>start(false)}>{p.run && !p.run.review?'Continuar questões':'Resolver questões'}</button>}{p.miss.length>0 && <button className="btn" onClick={()=>start(true)}>Revisar erros ({p.miss.length})</button>}{view==='read' && p.last && <button className="btn" onClick={()=>setView('summary')}>Ver resultado</button>}</div>;
  const run=p.run,q=run && content.questions.find(q=>q.n===run.ids[run.index]);
  return <section className="contest-panel tjms-content"><button className="btn" onClick={()=>{setView('map');setLesson(undefined);}}>Mapa da trilha</button><h2 className="title-m">{meta.title}</h2>{pdf && <a href={pdf} target="_blank" rel="noreferrer">Consultar PDF original</a>}{notice}
    <div className={view==='read'?'pdf-area':'study-area'} ref={area}>
    {view==='read' && <>{pdf && <Suspense fallback={<p>Carregando o PDF…</p>}><TjmsPdf key={meta.id} url={pdf} id={meta.id}/></Suspense>}{controls}</>}
    {view==='quiz' && run && q && <><p>{run.review?'Revisão':'Questões'} · {run.index+1} de {run.ids.length}</p><p className="stem">{q.stem}</p>{q.choices.map((choice,i)=><button key={i} className="btn choice" aria-pressed={run.answers[q.n]===i} onClick={()=>store({...p,run:{...run,answers:{...run.answers,[q.n]:i}}})}>{choice}</button>)}<div className="row">{run.index>0 && <button className="btn" onClick={()=>store({...p,run:{...run,index:run.index-1}})}>Anterior</button>}<button className="btn" disabled={run.answers[q.n]===undefined} onClick={advance}>{run.index+1===run.ids.length?'Concluir e corrigir':'Próxima questão'}</button><button className="btn" onClick={()=>setView('read')}>Voltar à leitura</button></div></>}
    {view==='summary' && p.last && <><h3>Resultado da {p.last.review?'revisão':'aula'}</h3><p>{p.last.correct} acertos · {p.last.ids.length-p.last.correct} erros · {Math.round(100*p.last.correct/p.last.ids.length)}% nesta rodada</p><p>Aproveitamento da aula: {Math.round(p.score!)}% · Meta: {prefs.target}% · {status(p,prefs.target)}</p>{controls}<button className="btn" onClick={()=>setView('read')}>Voltar à leitura</button>{content.questions.filter(item=>p.last!.ids.includes(item.n)).map(item=><details key={item.n}><summary>Questão {item.n} · {p.marks[item.n]===item.answer?'Acerto':'Erro'}</summary><p>{item.stem}</p><p>Sua resposta: {item.choices[p.marks[item.n]]}</p><p>Gabarito: {item.choices[item.answer]}</p>{item.comment && <p>{item.comment}</p>}</details>)}</>}
    </div></section>;
}
