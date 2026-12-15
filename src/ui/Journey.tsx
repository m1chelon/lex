import { useMemo, useRef, useState } from 'react';
import { getArticle } from '../data/corpus';
import type { Heading } from '../core/types';
import type { ArticleMastery } from '../learn/mastery';
import type { ArtStatus } from '../learn/articleStatus';
import { Mascot } from './Mascot';
import { haptic, reducedMotion } from './settings';
import { Award } from './GameArt';

type Progress = { mastery?: Map<string,ArticleMastery>; results?: Map<string,ArtStatus> };
function stage(id: string, { mastery, results }: Progress) {
  const m = mastery?.get(id), status = results?.get(id);
  if (m?.due || status === 'bad' || status === 'mid') return 'review';
  if (m?.level === 5) return 'gold';
  return m?.seen || status === 'ok' ? 'seen' : 'new';
}
const labels = { review:'Revisar', gold:'Dominado', seen:'Praticado', new:'A estudar' };
const x = [62,150,238,238,150,62];
const point = (i:number) => ({ x:x[i%6], y:54 + Math.floor(i/3)*90 });

// O capítulo abrange apenas os artigos do recorte selecionado.
export function Journey({ ids, mastery, results, pick }: Progress & { ids:string[]; pick:(id:string)=>void }) {
  const groups = useMemo(() => {
    const map = new Map<string,{ title:string; ids:string[] }>();
    const headings = new Map<string,Map<string,Heading>>();
    for (const id of ids) {
      const hit = getArticle(id);
      if (!hit) continue;
      const {law,art} = hit;
      if (!headings.has(law.id)) headings.set(law.id,new Map(law.headings.map(h=>[h.id,h])));
      const byId = headings.get(law.id)!;
      const leaf = art.h ? byId.get(art.h) : undefined;
      let chapter = leaf;
      while (chapter && chapter.kind !== 'capitulo') chapter = chapter.parent ? byId.get(chapter.parent) : undefined;
      chapter ??= leaf;
      const key = law.id + '/' + (chapter?.id ?? '');
      if (!map.has(key)) map.set(key,{title: [hit.law.short, chapter?.label,chapter?.title].filter(Boolean).join(' · '),ids:[]});
      map.get(key)!.ids.push(id);
    }
    return [...map.values()];
  }, [ids]);
  const [index,setIndex] = useState<number>();
  const [zoom,setZoom] = useState(1);
  const port = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x:number; y:number; left:number; top:number; moved:boolean }>();
  const progress = { mastery,results };
  const first = groups.findIndex(group=>group.ids.some(id=>stage(id,progress)==='review'));
  const current = first >= 0 ? first : Math.max(0,groups.findIndex(group=>group.ids.some(id=>stage(id,progress)==='new')));
  const selected = index != null && groups[index] ? index : current;
  const group = groups[selected];
  if (!group) return null;
  const states = group.ids.map(id=>stage(id,progress));
  const at = states.includes('review') ? states.indexOf('review') : states.includes('new') ? states.indexOf('new') : states.length-1;
  const full = !states.includes('new') && !states.includes('review');
  function center(i:number) {
    const el = port.current;
    if (!el) return;
    const pos = point(i);
    el.scrollTo({left:pos.x * zoom-el.clientWidth/2,top:pos.y*zoom-el.clientHeight/2,behavior:reducedMotion()?'instant':'smooth'});
  }
  const height = point(group.ids.length-1).y+48;
  return <section className="journey stack" aria-label="Jornada de artigos">
    <h3 className="title-s">Jornada de artigos</h3>
    <select className="input" aria-label="Trecho da jornada" value={selected} onChange={e=>{setIndex(+e.target.value); port.current?.scrollTo(0,0);}}>
      {groups.map((g,i)=><option key={i} value={i}>{g.title}</option>)}
    </select>
    <div className="trail-controls">
      <button onClick={()=>setZoom(n=>Math.max(.9,n-.2))} aria-label="Diminuir zoom">−</button>
      <button onClick={()=>center(at)}>Ir à Capi</button>
      <button onClick={()=>setZoom(n=>Math.min(2,n+.2))} aria-label="Aumentar zoom">+</button>
    </div>
    <div className="trail-port" ref={port} tabIndex={0} aria-label="Arraste para percorrer os artigos"
      onPointerDown={e=>{
        drag.current=undefined;
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        const {scrollLeft:left,scrollTop:top}=e.currentTarget;
        drag.current={x:e.clientX,y:e.clientY,left,top,moved:false};
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if (!d || !(e.buttons & 1)) return;
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if (Math.hypot(dx,dy)<6) return;
        d.moved=true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.scrollTo(d.left-dx,d.top-dy);
      }}
      onClickCapture={e=>{if (e.detail && drag.current?.moved) e.stopPropagation(); drag.current=undefined;}}>
      <div className="trail-canvas" style={{width:300*zoom,height:height*zoom}}>
        <svg width="100%" height="100%" viewBox={`0 0 300 ${height}`} aria-hidden="true">
          {states.slice(1).map((_,i)=><line key={i} x1={point(i).x} y1={point(i).y} x2={point(i+1).x} y2={point(i+1).y} className={states[i]} />)}
        </svg>
        {group.ids.map((id,i)=>{
          const art=getArticle(id)!.art;
          return <button className={'trail-node '+states[i]} key={id} onClick={()=>{ haptic('soft'); pick(id); }}
            style={{left:point(i).x*zoom,top:point(i).y*zoom,width:56*zoom,height:52*zoom,fontSize:14*zoom}}
            aria-label={art.lab+' · '+labels[states[i]]}>
            {art.n}{i===at && <span className="guide"><Mascot size={38} decorative still /></span>}
          </button>;
        })}
      </div>
    </div>
    <div className="trail-key">{Object.entries(labels).map(([k,v])=><span key={k} className={k}>{v}</span>)}</div>
    {full && <div key={group.ids[0]} className="row"><Award /><strong>Trecho concluído · {group.ids.length} artigos praticados</strong></div>}
  </section>;
}
