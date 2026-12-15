import { recordContent } from '../learn/calendar';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { databases, lessonStorageKey as key, lessonPreferences, saveReadingPage, type Exam, installContent, getLesson, type LessonInfo, type LessonContent } from '../data/tjmsContent';
import { TjmsSubject, TjmsHeadingIcon } from './TjmsSubject';
import { IBook, IUpload, ITarget, IMap, IClipboard, ISearch, IChevR, IChevL, ICheck } from '../ui/icons';
import { Mascot } from '../ui/Mascot';
import { Sheet, toast } from '../ui/primitives';
import { TjmsQuestion, QuestionGrid, splitExamStem } from './TjmsQuestion';
import { TjmsRestart } from './TjmsRestart';
import { TjmsComment } from './TjmsComment';
import type { Correction } from './tjmsCorrections';
import './tjmsContent.css';

const TjmsPdf = lazy(() => import('./TjmsPdf'));

interface Run { startedAt?: number; elapsedMs?: number; ids: number[]; index: number; answers: Record<number,number>; review: boolean }
interface Progress { accuracy?:number; started?: boolean; miss: number[]; marks: Record<number,number>; anchor?: number; score?: number; run?: Run; last?: { ids:number[]; correct:number; review:boolean } }
function read(id:string, exam:Exam): Progress {
  const empty: Progress = { miss:[], marks:{} };
  try {
    const p = JSON.parse(localStorage.getItem(key(id,exam)) ?? 'null') as Progress | null;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return empty;
    const run = p.run;
    const validRun = run && Array.isArray(run.ids) && run.ids.length && run.ids.every(Number.isSafeInteger)
      && Number.isInteger(run.index) && run.index >= 0 && run.index < run.ids.length
      && run.answers && typeof run.answers === 'object' && typeof run.review === 'boolean';
    return { started: !!p.started, score: Number.isFinite(p.score) ? p.score : undefined,
      accuracy: Number.isFinite(p.accuracy) ? p.accuracy : undefined,
      miss: Array.isArray(p.miss) ? p.miss.filter(Number.isSafeInteger) : [],
      marks: p.marks && typeof p.marks === 'object' ? p.marks : {},
      last: Array.isArray(p.last?.ids) && p.last.ids.length && Number.isFinite(p.last.correct) ? p.last : undefined,
      run: validRun ? run : undefined };
  } catch { return empty; }
}
function write(id:string, exam:Exam, value:unknown) {
  try { localStorage.setItem(key(id,exam),JSON.stringify(value)); }
  catch { toast('Não foi possível salvar a aula. As alterações ficam só nesta tela.'); }
}
function quantity(n:number,one:string,many:string) { return n+' '+(n===1?one:many); }
function status(p:Progress, goal:number) {
  if (p.score !== undefined) return p.score >= goal ? 'Meta atingida' : 'Abaixo da meta';
  return p.started ? 'Em andamento' : 'Não iniciada';
}
function accuracy(p:Progress,content:LessonContent){
  const answers={...p.marks,...p.run?.answers};
  const marked=content.questions.filter(q=>Object.hasOwn(answers,q.n));
  return marked.length?100*marked.filter(q=>answers[q.n]===q.answer).length/marked.length:undefined;
}
export function TjmsContent({exam,launch}:{exam:Exam; launch?:{lesson:string;action:string}}) {
  const contentDB=databases[exam];
  const [catalog,setCatalog] = useState<LessonInfo[]>();
  const [message,setMessage] = useState('');
  const [installPercent,setInstallPercent] = useState<number|null>(null);
  const [busy,setBusy] = useState(false);
  const [lesson,setLesson] = useState<{meta:LessonInfo;content:LessonContent}>();
  const [p,setP] = useState<Progress>({miss:[],marks:{}});
  const [view,setView] = useState<'map'|'read'|'quiz'|'summary'>('map');
  const [prefs,setPrefs] = useState(() => lessonPreferences(exam));
  const [subject,setSubject]=useState('');
  const [query,setQuery]=useState('');
  const [resultFilter,setResultFilter]=useState(false);
  const [editGoal,setEditGoal]=useState(false);
  const [draft,setDraft]=useState(prefs.target);
  const fileInput = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLDivElement>(null);

  const [corrections,setCorrections]=useState<Record<number,Correction>>({});
  const [mapLesson,setMapLesson]=useState<{meta:LessonInfo;content:LessonContent}>();
  const [mapIndex,setMapIndex]=useState(-1);
  const [,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    async function migrate(){
      for(const m of catalog || []){
        const old=read(m.id,exam);
        if(old.accuracy!==undefined || !Object.keys(old.run?.answers || {}).length)continue;
        const content=await getLesson(m.id,exam);
        if(!active)return;
        const latest=read(m.id,exam);
        localStorage.setItem(key(m.id,exam),JSON.stringify({...latest,accuracy:accuracy(latest,content)}));
        refresh(v=>v+1);
      }
    }
    void migrate().catch(()=>{});return ()=>{active=false;};
  },[catalog,exam]);
  async function showLessonMap(meta:LessonInfo){
    setBusy(true);
    try{setMapIndex(-1);setMapLesson({meta,content:await getLesson(meta.id,exam)});}
    catch{setMessage('Não foi possível abrir o mapa desta aula.');}
    finally{setBusy(false);}
  }
  const [finding,setFinding]=useState(false);
  const [returnTo,setReturnTo]=useState<'summary'|'quiz'>();
  const [pdf,setPdf] = useState('');
  useEffect(() => {
    const sub=liveQuery(()=>contentDB.catalog.toArray()).subscribe({next:setCatalog,error:()=>setMessage('Não foi possível abrir o armazenamento deste navegador.')});
    return ()=>sub.unsubscribe();
  },[contentDB]);
  useEffect(()=>{
    if (!lesson) return;
    let active=true, url='';
    contentDB.pdf.get(lesson.meta.id).then(blob=>{
      if (active && !blob) setMessage('O PDF está ausente. Reinstale o pacote desta trilha.');
      if(active && blob){url=URL.createObjectURL(blob.slice(0,blob.size,'application/pdf'));setPdf(url);}
    }).catch(()=>{if(active)setMessage('O PDF original está indisponível.');});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[lesson,contentDB]);
  useEffect(()=>{
    area.current?.scrollTo(0,0);
  },[view,lesson]);
  const questionIndex=p.run?.index;
  useEffect(()=>{
    if(view==='quiz')area.current?.scrollIntoView({block:'start'});
  },[view,questionIndex]);
  useEffect(()=>{
    if(!pdf || !lesson?.content.questions.length)return;
    const ctrl=new AbortController();
    setFinding(true);
    import('./tjmsCorrections').then(module=>ctrl.signal.aborted?{}:module.indexCorrections(pdf,lesson.content.questions,ctrl.signal))
      .then(result=>{if(!ctrl.signal.aborted)setCorrections(result);})
      .catch(()=>{}).finally(()=>{if(!ctrl.signal.aborted)setFinding(false);});
    return ()=>ctrl.abort();
  },[pdf,lesson]);
  useEffect(()=>{
    const meta=catalog?.find(m=>m.id===launch?.lesson);
    if(!meta || !launch)return;
    let active=true;
    void getLesson(meta.id,exam).then(content=>{
      if(!active)return;
      const progress=read(meta.id,exam);
      setPdf('');setReturnTo(undefined);setCorrections({});setLesson({meta,content});setP(progress);setView('read');
      if(launch.action==='Leitura')return;
      const review=launch.action==='Revisão';
      const ids=review?progress.miss:content.questions.map(q=>q.n);
      if(!ids.length){
        setMessage(review?'Esta aula está sem erros pendentes para revisão.':'Esta aula contém apenas leitura.');
        return;
      }
      const run=progress.run?.review===review?progress.run:{ids,index:0,answers:{},review};
      const next={...progress,started:true,run:{...run,startedAt:Date.now()}};
      write(meta.id,exam,next);setP(next);setView('quiz');
    }).catch(()=>setMessage('Não foi possível abrir a aula.'));
    return ()=>{active=false;};
  },[catalog,exam,launch]);
  function pauseClock(){
    if(p.run?.startedAt)store({...p,run:{...p.run,elapsedMs:(p.run.elapsedMs || 0)+Math.max(0,Date.now()-p.run.startedAt),startedAt:undefined}});
  }
  function readSource(page:number){
    if(!lesson)return;
    saveReadingPage(exam,lesson.meta.id,page);
    pauseClock();
    setReturnTo(view==='summary'?'summary':'quiz');setView('read');
  }
  function settings(next: typeof prefs){setPrefs(next);write('prefs',exam,next);}
  function store(next:Progress,id=lesson!.meta.id){if(lesson?.meta.id===id)next={...next,accuracy:accuracy(next,lesson.content)};write(id,exam,next);setP(next);}
  async function install(file?:File){
    if(!file)return;
    setInstallPercent(0);setBusy(true);setMessage('Instalando as aulas neste aparelho…');
    try{await installContent(file,exam,setInstallPercent);setMessage('100% · Pacote instalado.');}
    catch(e){
      if(e instanceof Error && e.name==='QuotaExceededError')setMessage('Espaço insuficiente no aparelho. Libere espaço e selecione o ZIP novamente.');
      else if(e instanceof Error && e.name==='NotReadableError')setMessage('O celular perdeu acesso ao arquivo. Salve o ZIP em Downloads e selecione a cópia local.');
      else setMessage(e instanceof Error?e.message:'Falha ao instalar o pacote.');
    }
    finally{setInstallPercent(null);setBusy(false);if(fileInput.current)fileInput.current.value='';}
  }
  async function open(meta:LessonInfo){
    setBusy(true);
    try{const content=await getLesson(meta.id,exam);setPdf('');setResultFilter(false);setCorrections({});setReturnTo(undefined);setLesson({meta,content});store({...read(meta.id,exam),started:true},meta.id);setView('read');setMessage('');}
    catch(e){setMessage(e instanceof Error?e.message:'Falha ao abrir a aula.');}
    finally{setBusy(false);}
  }
  function start(review:boolean){
    const current=p;
    const run=current.run?.review===review ? current.run : {ids:review?[...current.miss]:lesson!.content.questions.map(q=>q.n),index:0,answers:{},review};
    if (!run.ids.length) return;
    store({...current,run:{...run,startedAt:Date.now()}});setView('quiz');
  }
  function restart(){
    if(!lesson?.content.questions.length)return;
    store({started:true,marks:{},miss:[],run:{startedAt:Date.now(),ids:lesson.content.questions.map(q=>q.n),index:0,answers:{},review:false}});
    setReturnTo(undefined);setView('quiz');
  }
  function advance(){
    if(!lesson || !p.run)return;
    const run=p.run;
    const pendingIndex=run.ids.findIndex(n=>!Object.hasOwn(run.answers,n));
    if(pendingIndex!==-1){
      const next=run.ids.findIndex((n,i)=>i>run.index && !Object.hasOwn(run.answers,n));
      store({...p,run:{...run,index:next===-1?pendingIndex:next}});
      return;
    }
    const marks={...p.marks,...run.answers}, missed=new Set(p.miss);
    let correct=0;
    for(const q of lesson.content.questions.filter(q=>Object.hasOwn(run.answers,q.n))){
      if(run.answers[q.n]===q.answer){correct++;missed.delete(q.n);}else missed.add(q.n);
    }
    const score=100*lesson.content.questions.filter(q=>marks[q.n]===q.answer).length/lesson.content.questions.length;
    setResultFilter(false);
    store({...p,marks,miss:[...missed],score,run:undefined,last:{ids:run.ids,correct,review:run.review}});setView('summary');
  }
  const importButton=<><input hidden ref={fileInput} type="file" accept=".zip" onChange={e=>void install(e.target.files?.[0])}/><button className="btn" disabled={busy} onClick={()=>fileInput.current?.click()}><IUpload size={16}/> {installPercent !== null ? `Instalando · ${installPercent}%` : busy?'Aguarde…':'Instalar pacote ZIP'}</button>{installPercent !== null && <progress aria-label="Instalação do pacote ZIP" max={100} value={installPercent} style={{width:'100%',accentColor:'var(--accent)'}}/>}</>;
  const notice=message && <p role="status">{message}</p>;
  if(!catalog?.length)return <section className="contest-panel tjms-content tj-lock"><span className="subject-symbol"><IBook size={30}/></span><h2 className="title-m">Trilha de Conteúdo</h2><p>{catalog?'Instale o ZIP do '+exam.toUpperCase()+' para desbloquear as aulas e as questões neste aparelho.':'Consultando aulas instaladas…'}</p>{catalog && importButton}{notice}</section>;
  const subjects=[...new Set(catalog.map(m=>m.subject))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  if(view==='map' || !lesson){
    const norm=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const lessons=catalog.filter(m=>(!subject || m.subject===subject) && norm(m.title+' '+m.subject).includes(norm(query.trim()))).sort((a,b)=>a.title.localeCompare(b.title,'pt-BR',{numeric:true}));
    return <section className="tjms-content tj-library stack">
      {subject && <button className="tj-back" onClick={()=>{setSubject('');setQuery('');}}><IChevL size={16}/> Todas as matérias</button>}
      <header className="tj-library-head"><div className="tj-heading-group"><TjmsHeadingIcon title={subject}/><div><p className="caps">{subject?'Matéria':'Trilha de conteúdo'}</p><h2 className="title-l">{subject || 'Minhas aulas'}</h2><p className="small muted">{subject?quantity(catalog.filter(m=>m.subject===subject).length,'aula','aulas'):quantity(subjects.length,'matéria','matérias')+' · '+quantity(catalog.length,'aula','aulas')}</p></div></div>
        <button className="tj-goal-trigger" onClick={()=>{setDraft(prefs.target);setEditGoal(true);}} aria-label={'Ajustar meta de acertos, atual '+prefs.target+'%'}><ITarget size={18}/><span>Meta <strong>{prefs.target}%</strong></span><IChevR size={14}/></button></header>
      <label className="tj-search"><ISearch size={18}/><input type="search" aria-label="Buscar aulas" placeholder={subject?'Buscar nesta matéria':'Buscar aula ou matéria'} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      {subject || query.trim()?<div className="tj-lesson-grid">{lessons.map(m=>{const progress=read(m.id,exam),label=status(progress,prefs.target);const rate=progress.accuracy ?? progress.score;
        return <article key={m.id} className="tj-lesson-tile" data-status={label}><button className="tj-open-lesson" disabled={busy} onClick={()=>void open(m)}>
        <span className="tj-tile-meta"><IBook size={17}/>{m.number?quantity(m.number,'questão','questões'):'Leitura'}</span><strong>{m.title}</strong>{!subject && <small>{m.subject}</small>}
        <span className="tj-tile-foot"><span><i/>{label}</span><IChevR size={17}/></span>{progress.miss.length>0 && <small>{progress.miss.length} para revisar</small>}</button>
        {m.number>0 && <div className="tj-tile-score"><span data-tone={rate===undefined?'empty':rate>=prefs.target?'met':rate>=prefs.target*.8?'near':'low'}>{rate===undefined?'Sem respostas':rate.toLocaleString('pt-BR',{maximumFractionDigits:1})+'% de acertos'}</span>
        <button aria-label={'Mapa das questões de '+m.title} disabled={busy} onClick={()=>void showLessonMap(m)}><IMap size={15}/> Mapa das questões</button></div>}</article>;})}{!lessons.length && <p role="status">Nenhuma aula encontrada.</p>}</div>:
        <div className="subjects-grid">{subjects.map(name=>{const items=catalog.filter(m=>m.subject===name);return <TjmsSubject key={name} title={name} total={items.length} complete={items.filter(m=>(read(m.id,exam).score ?? -1)>=prefs.target).length} onOpen={()=>setSubject(name)}/>;})}</div>}
      <div className="tj-install">{importButton}</div>{notice}
      {mapLesson && <CatalogMap exam={exam} lesson={mapLesson} index={mapIndex} onSelect={setMapIndex} onClose={()=>setMapLesson(undefined)} onTrain={index=>{
        const {meta,content}=mapLesson,current=read(meta.id,exam),n=content.questions[index].n;
        const previous=current.run;
        const run=previous?.ids.includes(n) ? previous : {
          ids:content.questions.map(q=>q.n),answers:previous?{...current.marks,...previous.answers}:{},index:0,review:false
        };
        setPdf('');setCorrections({});setReturnTo(undefined);setLesson({meta,content});setMapLesson(undefined);
        store({...current,started:true,run:{...run,index:run.ids.indexOf(n),startedAt:Date.now()}},meta.id);setView('quiz');
      }}/>}
      <Sheet open={editGoal} onClose={()=>setEditGoal(false)} label="Meta de acertos"><div className="stack tj-goal-sheet"><ITarget size={28}/><h2 className="title-m">Meta de acertos</h2><p className="small muted">Percentual necessário para marcar uma aula em verde.</p><output htmlFor="tj-target">{draft}<small>%</small></output>
        <input id="tj-target" type="range" min="1" max="100" value={draft} aria-label="Percentual de acertos" aria-valuetext={draft+'%'} onChange={e=>setDraft(Number(e.target.value))}/>
        <div className="tj-presets">{[60,70,80,90,100].map(value=><button key={value} className="chip" aria-pressed={draft===value} onClick={()=>setDraft(value)}>{value}%</button>)}</div>
        <button className="btn btn-primary btn-block" onClick={()=>{settings({...prefs,target:draft});setEditGoal(false);}}><ICheck size={16}/> Salvar meta</button></div></Sheet>
    </section>;
  }
  const {meta,content}=lesson;
  const controls=<div className="row">{content.questions.length>0 && <button className="btn btn-primary" onClick={()=>{setReturnTo(undefined);start(false);}}><IClipboard size={18}/>{p.run && !p.run.review?'Continuar questões':'Resolver questões'}</button>}{p.miss.length>0 && <button className="btn" onClick={()=>start(true)}>Revisar erros ({p.miss.length})</button>}{view==='read' && p.last && <button className="btn" onClick={()=>setView('summary')}>Ver resultado</button>}</div>;
  const byNumber=new Map(content.questions.map(item=>[item.n,item]));
  const run=p.run,q=run && byNumber.get(run.ids[run.index]);
  if(view==='quiz' && run && q) return <TjmsQuestion startedAt={(run.startedAt ?? Date.now())-(run.elapsedMs || 0)} key={q.n} q={q} selected={run.answers[q.n]} index={run.index} total={run.ids.length} map={run.ids.map(n=>({n,state:run.answers[n]===undefined?'pending':run.answers[n]===byNumber.get(n)?.answer?'correct':'wrong'}))} onJump={index=>store({...p,run:{...run,index}})} title={meta.title} review={run.review} source={corrections[q.n]} loading={finding} onRead={readSource} onNext={advance} onRestart={restart} onPause={()=>{pauseClock();setView('read');}} onAnswer={answer=>{
      if(Object.hasOwn(run.answers,q.n))return;
      void recordContent(exam,meta,{number:q.n,ok:answer===q.answer,repeat:run.review || Object.hasOwn(p.marks,q.n)}).catch(()=>setMessage('Falha ao registrar a atividade no calendário.'));
      store({...p,run:{...run,answers:{...run.answers,[q.n]:answer}}});
    }}/>;
  return <section className="contest-panel tjms-content"><button className="btn" onClick={()=>{setView('map');setLesson(undefined);}}>Mapa da trilha</button><h2 className="title-m">{meta.title}</h2>{notice}
    <div className={view==='read'?'pdf-area':'study-area'} ref={area}>
    {view==='read' && pdf && <Suspense fallback={<p>Abrindo a aula…</p>}><TjmsPdf questions={content.questions} exam={exam} key={meta.id} url={pdf} id={meta.id} title={meta.title} subject={meta.subject} count={content.questions.length} restart={(p.run || p.last) && <TjmsRestart title={meta.title} onRestart={restart} compact/>}
      actionLabel={returnTo==='quiz'?'Voltar à correção':returnTo==='summary'?'Ver resultado':p.run?'Continuar questões':'Questões'}
      onAction={()=>{if(returnTo){if(returnTo==='quiz' && p.run)store({...p,run:{...p.run,startedAt:Date.now()}});setView(returnTo);setReturnTo(undefined);}else start(p.run?.review ?? false);}}
      onClose={()=>{setView('map');setLesson(undefined);}} more={<div className="tj-reader-extras">{p.miss.length>0 && <button className="btn" onClick={()=>start(true)}>Revisar erros ({p.miss.length})</button>}{p.last && <button className="btn" onClick={()=>setView('summary')}>Resultado da aula</button>}</div>}/></Suspense>}
    {view==='summary' && p.last && <><div className="tj-result"><Mascot mood={p.score!>=prefs.target?'cheer':'think'} size={78} decorative/><h3 className="title-m">Resultado da {p.last.review?'revisão':'aula'}</h3>
      <div className="tj-result-grid">{[[Math.round(100*p.last.correct/p.last.ids.length)+'%','na rodada'],[p.last.correct,'acertos'],[p.last.ids.length-p.last.correct,'erros']].map(([value,label])=><div className="card" key={label}><strong className="title-l">{value}</strong><small>{label}</small></div>)}</div>
      <p>{status(p,prefs.target)} · Aproveitamento da aula {Math.round(p.score!)}% · Meta {prefs.target}%</p></div>{controls}<TjmsRestart title={meta.title} onRestart={restart}/><button className="btn" onClick={()=>setView('read')}>Voltar à leitura</button><div className="tj-result-filter"><h3>Gabarito comentado</h3><button className="chip" aria-pressed={resultFilter} onClick={()=>setResultFilter(!resultFilter)}>Só erros</button></div>{resultFilter && p.last.correct===p.last.ids.length && <p>Nenhum erro nesta rodada.</p>}{content.questions.filter(item=>p.last!.ids.includes(item.n) && (!resultFilter || p.marks[item.n]!==item.answer)).map(item=><details key={item.n}><summary>Questão {item.n} · {p.marks[item.n]===item.answer?'Acerto':'Erro'}</summary><p className="small muted">{[splitExamStem(item.stem).board,splitExamStem(item.stem).year].filter(Boolean).join(" · ")}</p><p>{splitExamStem(item.stem).stem}</p><p>Sua resposta: {item.choices[p.marks[item.n]]}</p><p>Gabarito: {item.choices[item.answer]}</p><TjmsComment q={item} source={corrections[item.n]} loading={finding} onRead={readSource}/></details>)}</>}
    </div></section>;
}

function CatalogMap({exam,lesson,index,onSelect,onClose,onTrain}:{exam:Exam;lesson:{meta:LessonInfo;content:LessonContent};index:number;onSelect:(i:number)=>void;onClose:()=>void;onTrain:(i:number)=>void}){
  const p=read(lesson.meta.id,exam),answers={...p.marks,...p.run?.answers};
  const questions=lesson.content.questions,q=questions[index];
  return <Sheet open label="Mapa das questões" onClose={onClose}>
    {q?<div className="stack tj-catalog-item"><button className="btn btn-quiet" onClick={()=>onSelect(-1)}><IChevL size={16}/> Mapa das questões</button>
      <h2 className="title-m">Questão {q.n}</h2><p>{splitExamStem(q.stem).stem}</p>
      {answers[q.n]!==undefined && <div className="card"><p>Sua resposta · {q.choices[answers[q.n]]}</p><p>Gabarito · {q.choices[q.answer]}</p></div>}
      {(!p.run || p.run.ids.includes(q.n)) && <button className="btn btn-primary" onClick={()=>onTrain(index)}>Abrir no treino</button>}</div>:
      <QuestionGrid title={lesson.meta.title} index={-1} onJump={onSelect} map={questions.map(q=>({n:q.n,state:answers[q.n]===undefined?'pending':answers[q.n]===q.answer?'correct':'wrong'}))}/>}
  </Sheet>;
}
