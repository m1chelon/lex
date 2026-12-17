import { PdfCompanion } from './PdfCompanion';
import type { Question } from '../data/tjmsContent';
import { recordContent } from '../learn/calendar';
import { readingPage, saveReadingPage, type Exam } from '../data/tjmsContent';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getDocument, type PDFDocumentProxy } from './pdfEngine';
import { IFocusPage, IRestorePage, IChevL, IChevR, IMoon, ISun, IStudy, IClipboard, IBook, IHighlight, ITrash, ISliders } from '../ui/icons';
import { Sheet, toast } from '../ui/primitives';
import { profileStorageKey } from '../data/profiles';

import { PdfMarks, type Tool } from './PdfMarks';
import { markPrefix, ocrPrefix, separateLegacyMarks } from '../data/pdfAnnotations';
import './pdfMarks.css';

const themes = [
  { id: 'original', label: 'Original', Icon: ISun },
  { id: 'escuro', label: 'Escuro', Icon: IMoon },
  { id: 'sepia', label: 'Sépia', Icon: IStudy },
];

// Treat antialiased pixels as ink coverage and blend ink and paper in linear light.
function recolor(canvas:HTMLCanvasElement,theme:string) {
  const ink=theme==='escuro'?[255,255,255]:[52,36,23];
  const paper=theme==='escuro'?[0,0,0]:[246,232,202];
  const ctx=canvas.getContext('2d')!;
  const linear=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  const encode=(v:number)=>Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));
  const ramp=new Uint8Array(256*3);
  for(let level=0;level<256;level++){
    const paperWeight=linear(level/255);
    for(let k=0;k<3;k++)ramp[level*3+k]=encode(linear(ink[k]/255)*(1-paperWeight)+linear(paper[k]/255)*paperWeight);
  }
  // Process short strips to avoid a second full-page bitmap on mobile.
  for(let y=0;y<canvas.height;y+=128){
    const image=ctx.getImageData(0,y,canvas.width,Math.min(128,canvas.height-y));
    const pixels=image.data;
    for(let i=0;i<pixels.length;i+=4){
      const level=((54*pixels[i]+183*pixels[i+1]+19*pixels[i+2]+128)>>8)*3;
      pixels[i]=ramp[level];pixels[i+1]=ramp[level+1];pixels[i+2]=ramp[level+2];
    }
    ctx.putImageData(image,0,y);
  }
}
// O zoom amplia também a janela até ocupar a coluna disponível.
// Medir a largura de referência sem aplicar a ampliação duas vezes.
const readerWidth = 850;
function baseWidth(root: HTMLElement) {
  const gutter = root.offsetWidth - root.clientWidth;
  return Math.max(0, Math.min(root.offsetWidth, readerWidth) - gutter);
}
const zoomSteps = [1, 1.25, 1.5, 2, 3, 4];
function Page({ doc, n, width, theme, measure }: { measure:(page:number,ratio:number)=>void; theme:string; doc: PDFDocumentProxy; n: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    async function paint() {
      const page = await doc.getPage(n);
      const node = canvas.current;
      if (!active || !node) return;
      const natural=page.getViewport({scale:1});
      const density=Math.max(2,Math.min(4,(window.devicePixelRatio || 1)*1.5));
      measure(n,natural.height/natural.width);
      const scale=Math.min(width*density/natural.width,Math.sqrt(8_000_000/(natural.width*natural.height)),8192/Math.max(natural.width,natural.height));
      const viewport = page.getViewport({ scale });
      node.style.visibility="hidden";
      node.width = Math.ceil(viewport.width);
      node.height = Math.ceil(viewport.height);
      task = page.render({ canvas: node, viewport });
      await task.promise;
      if(active && theme!=='original')recolor(node,theme);
      if(active)node.style.visibility='visible';
    }
    paint().catch(()=>{ if(active)setFailed(true); });
    return () => { active = false; task?.cancel(); };
  },[doc,n,width,theme,measure]);
  return <>{failed && <p role="alert">Página indisponível. Volte à aula e tente novamente.</p>}
    <canvas ref={canvas} hidden={failed} aria-label={'Página '+n} /></>;
}

function preference(key:string, fallback:string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function rememberPreference(key:string, value:string) {
  try { localStorage.setItem(key,value); }
  catch { toast('Ajuste aplicado somente nesta leitura.'); }
}

export default function TjmsPdf({questions,exam,url,id,title,subject,count,restart,actionLabel,onAction,onClose,more}:{questions:Question[];exam:Exam;url:string;id:string;title:string;subject:string;count:number;restart:ReactNode;actionLabel:string;onAction:()=>void;onClose:()=>void;more:ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [actions,setActions]=useState<HTMLDivElement|null>(null);
  const [tool,setTool]=useState<Tool>('read');
  const [panel,setPanel]=useState<'appearance'|'page'>();
  const [jump,setJump]=useState('1');
  useLayoutEffect(()=>{const el=dialog.current;el?.showModal();return ()=>el?.close();},[]);
  const host = useRef<HTMLDivElement>(null);
  const themeKey = profileStorageKey('tjms.pdf.theme');
  const brightnessKey=profileStorageKey('tjms.pdf.brightness');
  const [brightness,setBrightness]=useState(()=>{
    const saved=Number(preference(brightnessKey,'100'));
    return Number.isFinite(saved)?Math.min(100,Math.max(30,saved)):100;
  });
  const [theme,setTheme] = useState(()=>themes.find(t => t.id === preference(themeKey,'original'))?.id ?? 'original');
  const [doc,setDoc] = useState<PDFDocumentProxy>();
  const [error,setError] = useState(false);
  const [current,setCurrent] = useState(1);
  useEffect(()=>{
    if(!doc)return;
    const timer=setTimeout(()=>{void recordContent(exam,{id,subject,title},undefined,current).catch(()=>{});},1200);
    return ()=>clearTimeout(timer);
  },[current,doc,exam,id,subject,title]);
  const [visible,setVisible] = useState<number[]>([]);
  const [width,setWidth] = useState(0);
  const [ratio,setRatio] = useState(1.414);
  const [zoom,setZoom] = useState(1);
  const [companion,setCompanion] = useState(false);
  const [focus,setFocus] = useState(false);
  const [ratios,setRatios] = useState<Record<number,number>>({});
  const measurePage = useCallback((n:number,value:number) => {
    setRatios(old => old[n] === value ? old : { ...old, [n]: value });
  }, []);
  // As folhas fora da janela mantêm as dimensões já medidas, mesmo sem canvas.
  const anchor = useRef({page:1, offset:0, left:0});
  const remember = (page:number) => {
    setCurrent(page);
    saveReadingPage(exam,id,page);
  };
  useEffect(()=>{
    let active=true;
    if (exam !== 'tjdft') void separateLegacyMarks(id).catch(() => {
      if (active) toast('Não foi possível recuperar destaques anteriores. Reabra a aula para tentar de novo.');
    });
    const task=getDocument({url,isEvalSupported:false});
    const ready=task.promise.then(async result=>{
      if(!active)return;
      const first=await result.getPage(1);
      if(!active)return;
      const size=first.getViewport({scale:1});
      setRatio(size.height/size.width);setDoc(result);
    }).catch(()=>{if(active)setError(true);});
    return ()=>{
      active=false;
      // O PDF.js ainda pode estar criando o documento. Encerrar o worker nessa
      // etapa interrompe a própria inicialização quando a pessoa abre as questões.
      void ready.then(()=>task.destroy()).catch(()=>{ /* O leitor já foi fechado. */ });
    };
  },[url,id]);
  useEffect(()=>{
    const root=host.current;
    if(!root || !doc)return;
    function measure(){setWidth(baseWidth(root!));}
    measure();
    const resize=new ResizeObserver(measure);resize.observe(root);
    const near=new Set<number>();
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const n=Number((entry.target as HTMLElement).dataset.page);
        if(entry.isIntersecting)near.add(n);else near.delete(n);
      }
      setVisible([...near]);
    },{root,rootMargin:'70% 0px'});
    for(const element of root.children)observer.observe(element);
    go(readingPage(exam,id,doc.numPages));
    return ()=>{resize.disconnect();observer.disconnect();};
  },[doc,exam,id]);
  useLayoutEffect(() => {
    const root=host.current;
    if (!root || !width) return;
    const {page,offset,left}=anchor.current;
    const sheet=root.children[page-1] as HTMLElement|undefined;
    if (!sheet) return;
    root.scrollTop=sheet.offsetTop + offset*sheet.clientWidth;
    root.scrollLeft=left*sheet.clientWidth;
  },[width,zoom,ratios,focus]);
  function go(n:number){
    const node=host.current?.children[n-1] as HTMLElement|undefined;
    if (!host.current || !node) return;
    anchor.current={page:n,offset:0,left:0};
    host.current.scrollTo(0,node.offsetTop);
    remember(n);
  }
  return <dialog ref={dialog} className="tj-reader" aria-label={'Leitor de '+title} onCancel={e=>{e.preventDefault();if(companion)setCompanion(false);else onClose();}}>
    <div className="tj-desk" data-focus={focus || undefined}>
      <button className="reader-focus icon-btn glass" aria-pressed={focus}
        aria-label={focus ? 'Mostrar controles' : 'Leitura sem distrações'}
        onClick={() => { setTool('read'); setCompanion(false); setFocus(!focus); }}>
        {focus ? <IRestorePage size={20}/> : <IFocusPage size={20}/>}
      </button>
      <header className="tj-desk-head"><button className="icon-btn glass" aria-label="Voltar à trilha" onClick={onClose}><IChevL/></button>
      <div className="tj-desk-title"><small><IBook size={13}/>{subject}</small><h2>{title}</h2></div>
      <button className="icon-btn glass" aria-label="Ajustes de leitura" onClick={()=>setPanel('appearance')}><ISliders size={20}/></button></header>
      <nav className="reader-tools" aria-label="Ferramentas de leitura">{([['read','Leitura',IBook],['mark','Marca-texto',IHighlight],['erase','Apagar',ITrash]] as const).map(([mode,label,Icon])=><button key={mode} aria-pressed={mode===tool} onClick={()=>setTool(mode)}><Icon size={17}/>{label}</button>)}
        <button disabled={!doc} aria-pressed={companion} onClick={()=>setCompanion(!companion)}>Caderno</button><small>{tool==='mark'?'Selecione o texto e salve o destaque.':tool==='erase'?'Toque no destaque para apagá-lo.':doc ? Math.round(current/doc.numPages*100)+'% da aula' : ''}</small><div ref={setActions}/></nav>
      <main className="tj-paper-well" data-companion={companion || undefined}>
    {error ? <p role="alert">Não foi possível exibir o PDF. Volte ao mapa e reinstale o pacote ZIP neste aparelho.</p> : !doc ? <p role="status">Abrindo o PDF…</p> : <>
    <div className="pdf-window" onKeyDown={event=>{
      if (event.target !== event.currentTarget || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        event.preventDefault();
        go(current+(event.key === 'PageDown' ? 1 : -1));
      }
    }} style={{maxWidth:readerWidth*zoom, '--pdf-brightness':brightness/100} as CSSProperties} ref={host} tabIndex={0} aria-label="Páginas do PDF" data-theme={theme} onScroll={e=>{
      const root=e.currentTarget;
      // Um scroll pendente da largura anterior pode chegar antes do ResizeObserver.
      if (!width || baseWidth(root) !== width) return;
      const line=root.scrollTop+Math.min(80,root.clientHeight/4);
      let low=0,high=root.children.length-1;
      while(low<high){const mid=Math.ceil((low+high)/2);if((root.children[mid] as HTMLElement).offsetTop<=line)low=mid;else high=mid-1;}
      const page=root.children[low] as HTMLElement;
      if (page.clientWidth) anchor.current={page:low+1, offset:(root.scrollTop-page.offsetTop)/page.clientWidth, left:root.scrollLeft/page.clientWidth};
      if (current!==low+1) remember(low+1);
    }}>
      {Array.from({length:doc.numPages},(_,i)=>{
        const n=i+1;
        return <div className="pdf-sheet" key={n} data-page={n} style={{width:width ? width*zoom : '100%',aspectRatio:String(1/(ratios[n] ?? ratio))}}>
          {width>0 && visible.includes(n) && <div className="pdf-page-surface">
            <Page theme={theme} doc={doc} n={n} width={width*zoom} measure={measurePage}/>
            <PdfMarks actions={actions} doc={doc} n={n} width={width*zoom} pageKey={markPrefix(exam,id)+n} ocrKey={ocrPrefix(id)+n} tool={tool==='mark' && current!==n?'read':tool}/>
          </div>}
        </div>;
      })}
    </div>
    </>}
    {doc && companion && <PdfCompanion doc={doc} exam={exam} id={id} page={current} questions={questions} close={()=>setCompanion(false)}
      go={n=>{go(n);if(matchMedia('(max-width:719px)').matches)setCompanion(false);}}/>}
    </main>
      <footer className="tj-desk-dock">
        <div className="tj-reading-track"><span style={{width:doc?(current/doc.numPages*100)+'%':'0'}}/></div>
        <div className="tj-dock-row"><div className="tj-folio"><button aria-label="Página anterior" disabled={current<=1} onClick={()=>go(current-1)}><IChevL size={17}/></button>
        <button aria-label={'Ir para página. Página '+current+' de '+(doc?.numPages || 0)} disabled={!doc} onClick={()=>{setJump(String(current));setPanel('page');}}><strong>{current}</strong><span>/ {doc?.numPages || '…'}</span></button>
        <button aria-label="Próxima página" disabled={!doc || current>=doc.numPages} onClick={()=>go(current+1)}><IChevR size={17}/></button></div>
        <div className="reader-zoom" role="group" aria-label="Zoom">
          <button aria-label="Diminuir zoom" disabled={zoom===1} onClick={()=>setZoom(zoomSteps[zoomSteps.indexOf(zoom)-1])}>−</button>
          <button aria-label="Ajustar à largura" onClick={()=>setZoom(1)}>{zoom*100}%</button>
          <button aria-label="Aumentar zoom" disabled={zoom===4} onClick={()=>setZoom(zoomSteps[zoomSteps.indexOf(zoom)+1])}>+</button>
        </div>
        <div className="tj-reader-primary">{restart}{count>0 && <button className="btn btn-primary tj-question-cta" onClick={onAction}><IClipboard size={19}/>{actionLabel}</button>}</div></div></footer>
    </div>
    <Sheet open={!!panel} label={panel==='page'?'Ir para página':'Ajustes de leitura'} onClose={()=>setPanel(undefined)}>
      {panel==='page'?<form className="tj-reader-sheet stack" onSubmit={e=>{e.preventDefault();go(Number(jump));setPanel(undefined);}}>
        <h2 className="title-m">Ir para página</h2><label>Página <input type="number" aria-label="Número da página" min={1} max={doc?.numPages} required value={jump} onChange={e=>setJump(e.target.value)}/> de {doc?.numPages}</label><button className="btn btn-primary">Ir para página</button>
      </form>:<div className="tj-reader-sheet stack"><h2 className="title-m">Ajustes de leitura</h2><h3>Aparência</h3><div className="tj-papers">{themes.map(({id:mode,label,Icon})=><button key={mode} data-tone={mode} aria-pressed={mode===theme} onClick={()=>{setTheme(mode);rememberPreference(themeKey,mode);}}><span>Aa</span><small><Icon size={13}/>{label}</small></button>)}</div>
      <div className="tj-brightness"><div><label htmlFor="tj-pdf-brightness"><ISun size={17}/> Brilho da página</label><output htmlFor="tj-pdf-brightness">{brightness}%</output></div>
        <input type="range" id="tj-pdf-brightness" min={30} max={100} step={1} value={brightness} aria-valuetext={brightness+'%'} onChange={e=>{const value=Number(e.target.value);setBrightness(value);rememberPreference(brightnessKey,String(value));}}/></div>
      <h3>Ampliação</h3><div className="tj-zoom">{zoomSteps.map(z=><button key={z} className="chip" aria-pressed={zoom===z} onClick={()=>setZoom(z)}>{z*100}%</button>)}</div>{more}</div>}
    </Sheet>
  </dialog>;
}
