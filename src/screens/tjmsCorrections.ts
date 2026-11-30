import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Question } from '../data/tjmsContent';

GlobalWorkerOptions.workerSrc=worker;
export type Correction={text?:string;page:number};
const normalize=(s:string)=>s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
type Line={text:string;page:number;end:number};

// Match the question text, not its position in the answer key. Some lessons discuss
// early questions in the theory chapter and start the annotated key at a later number.
export async function indexCorrections(url:string, questions:Question[], signal:AbortSignal){
  const task=getDocument({url,isEvalSupported:false});
  const stop=()=>{void task.destroy();};
  signal.addEventListener('abort',stop,{once:true});
  const result:Record<number,Correction>={};
  try{
    const doc=await task.promise;
    const lines:Line[]=[];
    let flat='';
    for(let n=1;n<=doc.numPages;n++){
      if(signal.aborted)break;
      const page=await doc.getPage(n),items=await page.getTextContent();
      const height=page.view[3]-page.view[1];
      let current='',lastY=0;
      function flush(){if(current.trim() && !/conteúdo deste livro eletrônico é licenciado|sua reprodução, cópia, divulgação|sujeitando-se aos infratores/i.test(current)){flat+=normalize(current);lines.push({text:current.trim(),page:n,end:flat.length});}current='';}
      for(const it of items.items){
        if(!('str' in it))continue;
        const y=it.transform[5]-page.view[1];
        if(y<height*.06 || y>height*.91)continue;
        if(Math.abs(y-lastY)>3)flush();
        current+=it.str;lastY=y;
        if(it.hasEOL)flush();
      }
      flush();page.cleanup();
    }
    function lineAt(offset:number){
      let low=0,high=lines.length;
      while(low<high){const mid=(low+high)>>>1;if(lines[mid].end<=offset)low=mid+1;else high=mid;}
      return low;
    }
    for(const q of questions){
      const anchor=normalize(q.stem).slice(-80);
      if(anchor.length<12)continue;
      const binary=q.choices.every(v=>/^(certo|errado)\.?$/i.test(v.trim()));
      const last=normalize(q.choices.at(-1) || '').slice(-70);
      let hit=flat.lastIndexOf(anchor);
      while(hit>=0){
        const finish=hit+anchor.length;
        const fallback=lines[lineAt(hit)]?.page;
        if(fallback && !result[q.n])result[q.n]={page:fallback};
        let end=finish;
        if(!binary && last){
          const choice=flat.indexOf(last,finish);
          const bound=q.choices.reduce((size,c)=>size+c.length,0)+180;
          if(choice<0 || choice-finish>bound){if(!hit)break;hit=flat.lastIndexOf(anchor,hit-1);continue;}
          end=choice+last.length;
        }
        const first=lineAt(end-1)+1;
        const body:string[]=[];
        for(let k=first;k<lines.length && k<first+250;k++){
          const value=lines[k].text;
          if(/^\s*\d{1,3}[.)]\s*(?:\(|$)/.test(value) || /^(gabarito|questões de concurso)$/i.test(value))break;
          const marker=value.match(/^(?:letra\s+([a-e])|(certo|errado))\s*[.!]?$/i);
          if(marker){
            const expected=marker[1]?marker[1].toLowerCase().charCodeAt(0)-97:q.choices.findIndex(c=>normalize(c)===normalize(marker[2]));
            if(expected===q.answer && body.length)result[q.n]={text:body.join(' ').replace(/- ([a-zà-ú])/g,'-$1'),page:lines[first].page};
            break;
          }
          body.push(value);
        }
        if(result[q.n]?.text || !hit)break;
        hit=flat.lastIndexOf(anchor,hit-1);
      }
    }
    return result;
  }finally{signal.removeEventListener('abort',stop);if(!signal.aborted)await task.destroy();}
}
