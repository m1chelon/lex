import { useState } from 'react';
import { IHistory } from '../ui/icons';
import { Sheet } from '../ui/primitives';

export function TjmsRestart({title,onRestart,onOpen,compact=false}:{title:string;onRestart:()=>void;onOpen?:()=>void;compact?:boolean}){
  const [open,setOpen]=useState(false);
  return <><button className={compact?'icon-btn glass':'btn btn-quiet'} type="button" aria-label="Recomeçar questões" title="Recomeçar questões" onClick={()=>{onOpen?.();setOpen(true);}}><IHistory size={19}/>{!compact && 'Recomeçar questões'}</button>
    <Sheet open={open} label="Recomeçar questões" onClose={()=>setOpen(false)}>
      <div className="stack tj-reader-sheet"><h2 className="title-m">Recomeçar do zero?</h2>
      <strong>{title}</strong><p>As respostas, o resultado e a lista de erros desta aula serão apagados. Você volta à questão 1.</p>
      <button className="btn btn-primary" onClick={()=>{setOpen(false);onRestart();}}>Zerar e ir à questão 1</button>
      <button className="btn btn-quiet" onClick={()=>setOpen(false)}>Cancelar</button></div>
    </Sheet></>;
}
