import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { OptionList, TucaReact } from './Session';
import { MascotQuestion } from '../ui/Mascot';
import { IClose } from '../ui/icons';
import { Progress } from '../ui/primitives';
import { haptic } from '../ui/settings';
import type { Question } from '../data/tjmsContent';

export function splitExamStem(text:string) {
  const prefix = text.trimStart().match(/^\(([^()]{2,500})\)\s*([\s\S]+)$/);
  if (!prefix || !prefix[1].includes('/') || !/(?:\b(?:19|20)\d{2}\b|\bQ\d{3,}|CESPE|CEBRASPE|FCC|FGV|VUNESP|BANCA)/i.test(prefix[1])) return {stem:text, board:'', detail:'', year:'', code:''};
  const fields=prefix[1].split('/').map(part=>part.trim()).filter(Boolean);
  const code=/^Q\d+$/i.test(fields[0]) ? fields.shift() : '';
  const year=/^(?:19|20)\d{2}$/.test(fields.at(-1) || '') ? fields.pop() : '';
  let board=fields.shift() || '';
  if (/^CESPE$/i.test(board) && /^CEBRASPE$/i.test(fields[0])) board+=' / '+fields.shift();
  return {stem:prefix[2], board, detail:fields.join(' · '), year, code};
}

type Props={q:Question;selected?:number;index:number;total:number;title:string;review:boolean;onAnswer:(i:number)=>void;onNext:()=>void;onPause:()=>void};
export function TjmsQuestion({q,selected,index,total,title,review,onAnswer,onNext,onPause}:Props){
  const dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLDivElement>(null),verdict=useRef<HTMLDivElement>(null);
  const reduce=useReducedMotion();
  useLayoutEffect(()=>{const el=dialog.current;el?.showModal();return ()=>el?.close();},[]);
  useLayoutEffect(()=>{body.current?.scrollTo(0,0);},[index]);
  useEffect(()=>{if(selected!==undefined) verdict.current?.scrollIntoView({block:'nearest',behavior:reduce?'instant':'smooth'});},[index,selected,reduce]);
  const {stem,board,detail,year,code}=splitExamStem(q.stem), answered=selected!==undefined;
  const [paused,setPaused]=useState(false),[seconds,setSeconds]=useState(3);
  const advance=useRef(onNext);
  useLayoutEffect(()=>{advance.current=onNext;},[onNext]);
  useEffect(()=>{
    if(selected!==q.answer || paused)return;
    let left=3;
    setSeconds(left);
    const timer=window.setInterval(()=>{
      if(document.hidden)return;
      setSeconds(--left);
      if(left===0){clearInterval(timer);advance.current();}
    },1000);
    return ()=>clearInterval(timer);
  },[selected,q.answer,paused]);
  const binary=q.choices.length===2 && q.choices.every(c=>/^(certo|errado)\.?$/i.test(c.trim()));
  return <dialog className="tj-session study-ambient" ref={dialog} aria-label="Questões do concurso" onCancel={e=>{e.preventDefault();onPause();}}>
    <div className="ex-wrap study-layout">
      <header className="question-head"><div className="row question-toolbar">
        <button className="icon-btn glass" onClick={onPause} aria-label="Pausar e voltar à leitura"><IClose/></button>
        <div className="question-progress"><span className="small muted">Questão {index+1} de {total}</span><Progress value={(index+1)/total}/></div>
        <span className="badge badge-muted">{review?'Revisão':'Concurso'}</span></div><p className="question-module">{title}</p>
      </header>
      <div className="question-body" ref={body}><motion.div key={q.n} className="stack question-content" initial={reduce?false:{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <MascotQuestion text={binary?'Julgue o item a seguir.':'Responda à questão.'}/>
        <article className="law-art tj-item">
          {board && <header><strong className="badge badge-gold">{board}</strong>{year && <span className="badge badge-muted">{year}</span>}{code && <small>{code}</small>}{detail && <p>{detail}</p>}</header>}
          <p className="law">{stem}</p>
        </article>
        <OptionList answered={answered} chosen={selected?.toString()} options={q.choices.map((text,i)=>({id:String(i),text,correct:i===q.answer}))} onPick={id=>{if(!answered){onAnswer(Number(id));haptic(Number(id)===q.answer?'ok':'soft');}}}/>
        {answered && <div ref={verdict} className="stack answer-feedback"><TucaReact correct={selected===q.answer} combo={0} review={review}/>
          <div className="trap-card small"><p><strong>Gabarito</strong> · {q.choices[q.answer]}</p>{selected!==q.answer && <p><strong>Sua resposta</strong> · {q.choices[selected]}</p>}{q.comment && <p className="tj-comment">{q.comment}</p>}</div></div>}
      </motion.div></div>
      <footer className="answer-dock">{selected===q.answer && <div className="auto-countdown"><span role="timer">{paused?'Avanço pausado':'Próxima em '+seconds+' s'}</span><button className="btn btn-quiet btn-sm" onClick={()=>setPaused(!paused)}>{paused?'Retomar avanço':'Pausar avanço'}</button></div>}<button className="btn btn-primary btn-block" disabled={!answered} onClick={onNext}>{index+1===total?'Ver resumo':'Próxima questão'}</button><button className="exit-link" onClick={onPause}>Pausar e voltar à leitura</button></footer>
    </div>
  </dialog>;
}
