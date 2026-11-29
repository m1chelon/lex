import { useEffect, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { IChevL, IChevR, IMoon, ISun, IStudy } from '../ui/icons';
import { profileStorageKey } from '../data/profiles';

GlobalWorkerOptions.workerSrc = worker;
const themes = [
  { id: 'original', label: 'Original', Icon: ISun },
  { id: 'escuro', label: 'Escuro', Icon: IMoon },
  { id: 'sepia', label: 'Sépia', Icon: IStudy },
];

// Anchor ink and paper explicitly. Compress pale and dark tones to retain fine glyphs.
function recolor(canvas:HTMLCanvasElement,theme:string) {
  const ink=theme==='escuro'?[241,240,234]:[52,36,23];
  const paper=theme==='escuro'?[22,26,41]:[246,232,202];
  const ctx=canvas.getContext('2d')!;
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  const ramp=Array.from({length:256},(_,level)=>{
    const fraction=Math.min(1,Math.max(0,(level-84)/156));
    return ink.map((color,i)=>Math.round(color+(paper[i]-color)*fraction));
  });
  for(let i=0;i<image.data.length;i+=4){
    const rgb=ramp[Math.round(.2126*image.data[i]+.7152*image.data[i+1]+.0722*image.data[i+2])];
    image.data[i]=rgb[0];image.data[i+1]=rgb[1];image.data[i+2]=rgb[2];
  }
  ctx.putImageData(image,0,0);
}
function Page({ doc, n, width, theme }: { theme:string; doc: PDFDocumentProxy; n: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    async function paint() {
      const page = await doc.getPage(n);
      const node = canvas.current;
      if (!active || !node) return;
      const scale = Math.min(2.5, window.devicePixelRatio || 1) * width / page.getViewport({ scale: 1 }).width;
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
  },[doc,n,width,theme]);
  return failed ? <p>Página indisponível. Volte à aula e tente novamente.</p> : <canvas ref={canvas} aria-label={'Página '+n} />;
}

export default function TjmsPdf({ url, id }: {url:string; id:string}) {
  const host = useRef<HTMLDivElement>(null);
  const pageKey = profileStorageKey('tjms.pdf.page.'+id);
  const themeKey = profileStorageKey('tjms.pdf.theme');
  const [theme,setTheme] = useState(()=>localStorage.getItem(themeKey) || 'original');
  const [doc,setDoc] = useState<PDFDocumentProxy>();
  const [error,setError] = useState(false);
  const [current,setCurrent] = useState(1);
  const [visible,setVisible] = useState<number[]>([]);
  const [width,setWidth] = useState(0);
  const [ratio,setRatio] = useState(1.414);
  const [zoom,setZoom] = useState(1);
  useEffect(()=>{
    let active=true;
    const task=getDocument({url,isEvalSupported:false});
    task.promise.then(async result=>{
      const first=await result.getPage(1);
      if(!active)return;
      const size=first.getViewport({scale:1});
      setRatio(size.height/size.width);setDoc(result);
    }).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;void task.destroy();};
  },[url]);
  useEffect(()=>{
    const root=host.current;
    if(!root || !doc)return;
    function measure(){setWidth(root!.clientWidth);}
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
    const n=Math.min(doc.numPages,Math.max(1,Number(localStorage.getItem(pageKey))||1));
    root.scrollTop=(root.children[n-1] as HTMLElement).offsetTop;
    setCurrent(n);
    return ()=>{resize.disconnect();observer.disconnect();};
  },[doc,pageKey]);
  function go(n:number){
    const node=host.current?.children[n-1] as HTMLElement|undefined;
    if(host.current && node)host.current.scrollTop=node.offsetTop;
  }
  return <div className="tj-pdf">
    <div className="pdf-tools"><div className="pdf-tones" role="group" aria-label="Aparência do PDF">{themes.map(({id:mode,label,Icon})=><button key={mode} aria-pressed={theme===mode} onClick={()=>{setTheme(mode);localStorage.setItem(themeKey,mode);}}><Icon size={16}/>{label}</button>)}</div>
    <label>Zoom <select aria-label="Zoom do PDF" value={zoom} onChange={e=>{const n=current;setZoom(Number(e.target.value));requestAnimationFrame(()=>go(n));}}>{[1,1.5,2].map(z=><option value={z} key={z}>{z*100}%</option>)}</select></label></div>
    {error ? <p role="alert">Não foi possível exibir o PDF. Volte ao mapa e reinstale o pacote ZIP neste aparelho.</p> : !doc ? <p role="status">Abrindo o PDF…</p> : <>
    <div className="pdf-window" ref={host} tabIndex={0} aria-label="Páginas do PDF" data-theme={theme} onScroll={e=>{
      const root=e.currentTarget, line=root.scrollTop+Math.min(80,root.clientHeight/4);
      let low=0,high=root.children.length-1;
      while(low<high){const mid=Math.ceil((low+high)/2);if((root.children[mid] as HTMLElement).offsetTop<=line)low=mid;else high=mid-1;}
      setCurrent(low+1);localStorage.setItem(pageKey,String(low+1));
    }}>{Array.from({length:doc.numPages},(_,i)=><div className="pdf-sheet" key={i} data-page={i+1} style={{width:(100*zoom)+'%',aspectRatio:String(1/ratio)}}>{width>0 && visible.includes(i+1) && <Page key={theme} theme={theme} doc={doc} n={i+1} width={width*zoom}/>}</div>)}</div>
    <div className="pdf-pager"><button className="btn" aria-label="Página anterior" disabled={current<=1} onClick={()=>go(current-1)}><IChevL size={17}/></button><span>Página {current} de {doc.numPages}</span><button className="btn" aria-label="Próxima página" disabled={current>=doc.numPages} onClick={()=>go(current+1)}><IChevR size={17}/></button></div></>}
  </div>;
}
