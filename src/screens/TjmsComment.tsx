import { IBook, IChevR } from '../ui/icons';
import type { Question } from '../data/tjmsContent';
import type { Correction } from './tjmsCorrections';

export function TjmsComment({q,source,loading,onRead}:{q:Question;source?:Correction;loading:boolean;onRead:(page:number)=>void}){
  const text=source?.text || q.comment?.trim();
  return <section className="tj-commentary">
    <header><IBook size={18}/><h3>Correção comentada</h3></header>
    {text?<p>{text}</p>:<p className="small muted" role="status">{loading?'Localizando o comentário no PDF…':'Sem comentário identificado para esta questão.'}</p>}
    <button type="button" className="btn btn-quiet btn-sm" onClick={()=>onRead(source?.page || 1)}><IBook size={15}/>{source?'Consultar página '+source.page:'Consultar PDF da aula'}<IChevR size={14}/></button>
  </section>;
}
