import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from './pdfEngine';
import type { Exam, Question } from '../data/tjmsContent';
import { profileStorageKey } from '../data/profiles';
import { fold } from '../learn/text';
import { IBook, ISearch, IClipboard, IClose, IText } from '../ui/icons';
import { playSound } from '../ui/feedback';
import { annotationStore, markPrefix, ocrPrefix, type Mark } from '../data/pdfAnnotations';
import { useLiveAsync } from '../ui/primitives';

const sections = [
  ['Anotações', IText], ['Buscar', ISearch], ['Páginas', IBook], ['Praticar', IClipboard],
] as const;

function Thumbnail({ doc, n }: { doc: PDFDocumentProxy; n: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    let cancel: (() => void) | undefined, gone = false;
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      void doc.getPage(n).then(page => {
        if (gone) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 180 / Math.max(base.width, base.height) });
        el.width = viewport.width; el.height = viewport.height;
        const task = page.render({ canvas: el, viewport });
        cancel = () => task.cancel();
        return task.promise;
      }).catch(() => { /* The page number stays usable. */ });
    });
    watch.observe(el);
    return () => { gone = true; cancel?.(); watch.disconnect(); };
  }, [doc,n]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

function PageNotes({ exam, id, page }: { exam: Exam; id: string; page: number }) {
  const pageKey = profileStorageKey(`pdf.note.${exam}.${id}.${page}`);
  const legacy = profileStorageKey(`pdf.note.${id}.${page}`);
  const [note, setNote] = useState(() => {
    try { return localStorage.getItem(pageKey) ?? localStorage.getItem(legacy) ?? ''; } catch { return ''; }
  });
  const [status, setStatus] = useState('Anotações ficam neste dispositivo.');
  return <label className="stack">Página {page}
    <textarea rows={5} maxLength={8000} value={note} placeholder="Escreva uma anotação…" onChange={e => {
      const text = e.currentTarget.value;
      setNote(text);
      try {
        // O valor vazio impede o reaparecimento de uma nota antiga apagada neste edital.
        if (text || localStorage.getItem(legacy) !== null) localStorage.setItem(pageKey,text);
        else localStorage.removeItem(pageKey);
        setStatus(text ? 'Anotação salva neste dispositivo.' : 'Anotação removida.');
      } catch { setStatus('Sem espaço. Copie o texto antes de sair.'); }
    }} />
    <small role="status">{status}</small>
  </label>;
}

function TextSearch({ doc, prefix, go }: { doc: PDFDocumentProxy; prefix: string; go: (n:number)=>void }) {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<{ n: number; excerpt: string }[]>([]);
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!term) { setResults([]); setStatus(''); return; }
    let active = true;
    async function search() {
      setResults([]); let count = 0, skipped = 0;
      for (let n=1; n<=doc.numPages; n++) {
        if (!active) break;
        setStatus(`Buscando na página ${n} de ${doc.numPages}…`);
        try {
          const raw = await (await doc.getPage(n)).getTextContent();
          let text = raw.items.map(item => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ').trim();
          if (!text) text = (await annotationStore.words.get(prefix+n))?.map(w=>w.text).join(' ') ?? '';
          if (!active) return;
          if (!text) skipped++;
          const index = fold(text).indexOf(term);
          if (active && index !== -1) {
            const excerpt = text.slice(Math.max(0,index-38),index+term.length+54);
            setResults(old => [...old, { n, excerpt }]); count++;
          }
        } catch { skipped++; }
      }
      if (active) setStatus(`Páginas encontradas · ${count}${skipped ? '. Sem texto disponível · '+skipped : ''}`);
    }
    void search();
    return () => { active = false; };
  }, [term,doc,prefix]);
  return <div className="stack"><form className="row" onSubmit={e=>{e.preventDefault();setTerm(fold(query.trim()).replace(/\s+/g, ' '));}}>
    <input className="input" type="search" value={query} aria-label="Pesquisar no PDF" placeholder="Buscar no PDF" onChange={e=>setQuery(e.target.value)} />
    <button disabled={!query.trim()} className="icon-btn glass" aria-label="Pesquisar"><ISearch/></button>
  </form>
  <small role="status">{status || 'Pesquisa o texto do PDF e as páginas já reconhecidas por OCR.'}</small>
  {results.map(hit=><button key={hit.n} className="page-link" onClick={()=>go(hit.n)}><strong>Pág. {hit.n}</strong> {hit.excerpt}</button>)}
  </div>;
}

function Practice({ questions, page, go }: { questions: Question[]; page: number; go: (n:number)=>void }) {
  const [index,setIndex] = useState(()=>Math.max(0, questions.findIndex(q=>q.page === page)));
  const [answer,setAnswer] = useState<number>();
  const q = questions[index];
  if (!q) return <p>Esta aula tem apenas leitura.</p>;
  return <section className="stack">
    <small>Treino livre · {index+1} de {questions.length} · Sem alterar a nota da aula</small>
    {q.page && <button className="page-link" onClick={()=>go(q.page!)}>Consultar página {q.page}</button>}
    <strong>{q.stem}</strong>
    {q.choices.map((choice,i)=><button key={i} disabled={answer!==undefined} className="page-link"
      data-grade={answer===undefined ? undefined : q.answer===i ? 'ok' : answer===i ? 'bad' : undefined}
      onClick={()=>{setAnswer(i);playSound(q.answer===i?'correct':'stamp');}}>{String.fromCharCode(65+i)} · {choice}</button>)}
    {answer!==undefined && <><p role="status">{answer===q.answer ? 'Correto' : 'Resposta correta · '+q.choices[q.answer]}</p>
      {q.comment && <p>{q.comment}</p>}
      <button className="btn btn-primary" onClick={()=>{ setAnswer(undefined);setIndex((index+1)%questions.length); }}>
        {index+1===questions.length?'Recomeçar':'Próxima questão'}</button></>}
  </section>;
}

export function PdfCompanion({ doc, exam, id, page, questions, go, close }: {
  doc: PDFDocumentProxy; exam: Exam; id: string; page: number; questions: Question[]; go:(n:number)=>void; close:()=>void;
}) {
  const [tab,setTab] = useState(0);
  const [group,setGroup] = useState(()=>Math.floor((page-1)/12));
  const prefix = markPrefix(exam,id);
  const marks = useLiveAsync(()=>annotationStore.marks.where('page').startsWith(prefix).toArray(),[prefix]);
  const [category,setCategory] = useState('Todos');
  const shown = (marks ?? []).filter(m=>category==='Todos' || (m.category ?? 'Regra')===category)
    .sort((a,b)=>Number(a.page.slice(prefix.length))-Number(b.page.slice(prefix.length)));
  return <aside className="pdf-companion" aria-label="Caderno da aula">
    <div className="row between"><h3>Caderno da aula</h3><button className="icon-btn glass" aria-label="Fechar caderno" onClick={close}><IClose/></button></div>
    <div className="companion-tabs">{sections.map(([label, Icon],i)=><button key={label} aria-pressed={i===tab}
      onClick={()=>{setTab(i);setGroup(Math.floor((page-1)/12));}}><Icon size={17}/>{label}</button>)}</div>
    <div key={tab} className="companion-body stack">
      {tab===0 && <>
        <PageNotes key={page} exam={exam} id={id} page={page}/>
        <label>Trechos marcados <select value={category} onChange={e=>setCategory(e.target.value)}>{['Todos','Regra','Exceção','Prazo','Revisar'].map(c=><option key={c}>{c}</option>)}</select></label>
        {!shown.length && <small>Use o marca-texto para reunir trechos da aula aqui.</small>}
        {shown.map((mark:Mark)=>{
          const n=Number(mark.page.slice(prefix.length));
          return <button className="page-link" key={mark.id} onClick={()=>go(n)}><strong>{mark.category ?? 'Regra'} · Pág. {n}</strong> {mark.text}</button>;
        })}
      </>}
      {tab===1 && <TextSearch doc={doc} go={go} prefix={ocrPrefix(id)}/>}
      {tab===2 && <>
        <div className="row between"><button className="btn btn-sm" disabled={!group} onClick={()=>setGroup(group-1)}>Anteriores</button>
        <button className="btn btn-sm" disabled={(group+1)*12>=doc.numPages} onClick={()=>setGroup(group+1)}>Seguintes</button></div>
        <div className="pdf-thumbs">{Array.from({length:Math.min(12,doc.numPages-group*12)},(_,i)=>group*12+i+1).map(n=>
          <button key={n} aria-label={'Miniatura da página '+n} aria-current={page===n?'page':undefined} onClick={()=>go(n)}><Thumbnail doc={doc} n={n}/>{n}</button>)}</div>
      </>}
      {tab===3 && <Practice questions={questions} go={go} page={page}/>}
    </div>
  </aside>;
}
