import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import Dexie,{type Table,liveQuery} from 'dexie';
import {TextLayer,type PDFDocumentProxy} from 'pdfjs-dist';

type Box={x:number;y:number;w:number;h:number};
type Word=Box & {text:string};
export type Mark={category?:string;id:string;page:string;text:string;boxes:Box[]};
class Annotations extends Dexie {
  marks!:Table<Mark,string>; words!:Table<Word[],string>;
  constructor(){super('lex-pdf-annotations');this.version(1).stores({marks:'id,page',words:''})}
}
const storage=new Annotations();
export const annotationStore = storage;
const position=(b:Box)=>({left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'});
export type Tool='read'|'mark'|'erase';
export function PdfMarks({doc,n,pageKey,tool,width,actions}:{doc:PDFDocumentProxy;n:number;pageKey:string;tool:Tool;width:number;actions:HTMLElement|null}){
  const layer=useRef<HTMLDivElement>(null);
  const [marks,setMarks]=useState<Mark[]>([]),[status,message]=useState('');
  const [force,forceOcr]=useState(false),[words,setWords]=useState<Word[]>([]);
  const [category,setCategory]=useState('Regra');
  const [selected,select]=useState(false);
  useEffect(()=>{const sub=liveQuery(()=>storage.marks.where('page').equals(pageKey).toArray()).subscribe({next:setMarks,error:()=>message('Falha ao abrir as marcações.')});return ()=>sub.unsubscribe()},[pageKey]);
  useEffect(()=>{
    const node=layer.current;if(!node||tool!=='mark')return;
    const ctrl=new AbortController();let native:TextLayer|undefined;
    async function load(){
      const page=await doc.getPage(n),content=await page.getTextContent();
      if(ctrl.signal.aborted)return;
      if(!force && content.items.some(i=>'str' in i && i.str.trim())){
        const viewport=page.getViewport({scale:width/page.getViewport({scale:1}).width});
        node!.style.setProperty('--total-scale-factor',String(viewport.scale*page.userUnit));
        native=new TextLayer({textContentSource:content,container:node!,viewport});await native.render();message('');return;
      }
      message('Reconhecendo texto nesta página…');
      let cached=await storage.words.get(pageKey);
      if(!cached){
        const {recognizePage}=await import('./pdfOcr');ctrl.signal.throwIfAborted();
        cached=await recognizePage(page,ctrl.signal);ctrl.signal.throwIfAborted();await storage.words.put(cached,pageKey);
      }
      if(!ctrl.signal.aborted){setWords(cached);message(cached.length?'':'Nenhum texto reconhecido nesta página.')}
    }
    setWords([]);message('Preparando texto…');void load().catch(()=>{if(!ctrl.signal.aborted)message('Falha ao preparar o texto. Reabra o marca-texto para tentar novamente.')});
    const selection=()=>{const s=window.getSelection();select(!!s&&!s.isCollapsed&&node.contains(s.anchorNode)&&node.contains(s.focusNode))};
    document.addEventListener('selectionchange',selection);
    return ()=>{ctrl.abort();native?.cancel();node.replaceChildren();select(false);document.removeEventListener('selectionchange',selection)};
  },[doc,n,tool,width,force,pageKey]);
  async function save(){
    const s=window.getSelection(),node=layer.current;
    if(!s?.rangeCount||!node||!node.contains(s.anchorNode)||!node.contains(s.focusNode))return;
    const bounds=node.getBoundingClientRect(),text=s.toString().trim();
    const boxes=Array.from(s.getRangeAt(0).getClientRects()).filter(r=>r.width>0&&r.height>0).map(r=>({x:(r.left-bounds.left)/bounds.width,y:(r.top-bounds.top)/bounds.height,w:r.width/bounds.width,h:r.height/bounds.height}));
    if(!boxes.length||!text)return;
    try{await storage.marks.add({id:crypto.randomUUID(),page:pageKey,text,boxes,category});s.removeAllRanges();message('Trecho marcado.')}catch{message('Não foi possível salvar o destaque.')}
  }
  useEffect(()=>{
    if(!layer.current||!words.length||tool!=='mark')return;
    const node=layer.current;for(const w of words){
      const span=document.createElement('span');span.textContent=w.text+' ';Object.assign(span.style,position(w),{position:'absolute',fontSize:(w.h*node.clientHeight)+'px',whiteSpace:'pre'});node.append(span);
      const length=document.createRange();length.selectNodeContents(span);const actual=length.getBoundingClientRect().width;
      if(actual)span.style.transform='scaleX('+w.w*node.clientWidth/actual+')';
    }
    return ()=>node.replaceChildren();
  },[words,tool,width]);
  return <><div className="pdf-ink" aria-hidden={tool!=='erase'}>{marks.map(mark=>mark.boxes.map((b,i)=>tool==='erase'?<button type="button" key={mark.id+i} style={position(b)} aria-label={'Apagar destaque: '+mark.text} onClick={()=>storage.marks.delete(mark.id).catch(()=>message('Falha ao apagar destaque.'))}/>:<i data-category={mark.category} key={mark.id+i} style={position(b)}/>))}</div>
    {tool==='mark'&&<div ref={layer} className="lex-text-layer"/>}
    {tool==='mark'&&actions&&createPortal(<div className="pdf-mark-actions"><select aria-label="Categoria do destaque" value={category} onChange={e=>setCategory(e.target.value)}>{['Regra','Exceção','Prazo','Revisar'].map(c=><option key={c}>{c}</option>)}</select><button onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()} disabled={!selected} onClick={()=>void save()}>Salvar seleção</button><button disabled={force} onClick={()=>forceOcr(true)}>OCR da página</button>{status&&<small role="status">{status}</small>}</div>,actions)}
    {tool==='erase'&&status&&<small role="status">{status}</small>}</>;
}
