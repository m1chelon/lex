import { useState } from 'react';
import { highlight } from '../learn/highlights';
import { Ring, toast } from './primitives';
import { ModeArt } from './GameArt';

async function makeCard(label:string, pct:number, hits:number, total:number, best:number) {
  await document.fonts.load('700 78px "Google Sans"');
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(100,0,920,1080);
  gradient.addColorStop(0,'#26465a');
  gradient.addColorStop(.6,'#151e2c');
  gradient.addColorStop(1,'#302a24');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,1080,1080);
  ctx.lineWidth=3;
  ctx.strokeStyle='#ebc985';
  ctx.strokeRect(42,42,996,996);
  ctx.textAlign='center';
  function line(text:string, y:number, font:string, color='#fff9ea') {
    ctx.fillStyle=color;
    ctx.font=font;
    ctx.fillText(text,540,y,890);
  }
  line('L E X',160,'bold 78px "Google Sans"','#ffe1a1');
  line(label,250,'42px "Google Sans"');
  for (const fraction of [1,pct/100]) {
    ctx.beginPath();
    ctx.strokeStyle=fraction===1 && pct!==100 ? '#ffffff28' : '#91f0d9';
    ctx.lineWidth=22;
    ctx.lineCap='round';
    ctx.arc(540,536,212,-Math.PI/2,(fraction*2-.5)*Math.PI);
    ctx.stroke();
  }
  line(pct+'%',564,'bold 124px "Google Sans"');
  line(hits+' de '+total+' acertos',640,'32px "Google Sans"');
  line('Melhor sequência · '+best,875,'46px "Google Sans"');
  line('m1chelon.github.io/lex',962,'30px "Google Sans"','#bdcff6');
  return new Promise<Blob>((resolve,reject)=>{ canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error()),'image/png'); });
}

export function ScoreCard({ answers, previous, label, complete }: { answers:boolean[]; previous?:number; label:string; complete:boolean }) {
  const [busy,setBusy] = useState(false);
  if (!answers.length) return null;
  const { best,start,end } = highlight(answers);
  const hits = answers.filter(Boolean).length;
  const pct = Math.round(hits*100/answers.length);
  const delta = previous == null ? null : pct-previous;
  const badge = answers.length >= 5 && hits === answers.length ? 'Treino perfeito'
    : best >= 5 ? 'Em ritmo · ' + best + ' seguidas'
    : delta != null && delta >= 10 ? 'Em evolução · +' + delta + ' p.p.'
    : complete ? 'Concluído' : null;
  const count = Math.min(12,answers.length);
  async function share() {
    setBusy(true);
    try {
      const blob = await makeCard(label,pct,hits,answers.length,best);
      const file = new File([blob],'LEX-resultado.png',{type:blob.type});
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title:'Meu resultado no LEX'}); return; }
        catch(e) { if ((e as Error).name === 'AbortError') return; }
      }
      const link = document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=file.name;
      link.click();
      toast('Cartão pronto para baixar.');
      setTimeout(()=>URL.revokeObjectURL(link.href),15000);
    } catch { toast('Não foi possível criar o cartão.'); }
    finally { setBusy(false); }
  }
  return <section className="score-card stack" aria-label="Desempenho da partida">
    <div className="row">
      <Ring value={pct/100} size={82} stroke={7}><strong>{pct}%</strong></Ring>
      <div className="grow">
        <h2 className="title-s">{label}</h2>
        <p className="small muted">{best>1 ? `${best} acertos seguidos · questões ${start} a ${end}` : best ? 'Primeiro acerto · questão '+start : 'Revise os erros e tente outra vez.'}</p>
      </div>
    </div>
    {badge && <span className="seal lex-seal"><ModeArt mode="medal" />{badge}</span>}
    <div className="score-bars" aria-label="Percentual de acertos por trecho da partida">
      {Array.from({length:count},(_,i)=>{
        const a=Math.floor(i*answers.length/count), b=Math.floor((i+1)*answers.length/count);
        const rate = Math.round(answers.slice(a,b).filter(Boolean).length*100/(b-a));
        return <span key={i} role="img" aria-label={`Questões ${a+1} a ${b}, ${rate}% de acertos`} title={`Questões ${a+1}–${b} · ${rate}%`}><i style={{height:rate+'%',animationDelay:i*45+'ms'}} /></span>;
      })}
    </div>
    <div className="row between xsmall muted"><span>Início</span><span>Acertos por trecho</span><span>Fim</span></div>
    {delta != null && <p className="small comparison">Anterior · {previous}% <b>{delta>0?'+':''}{delta} p.p.</b></p>}
    <button className="btn btn-quiet" disabled={busy} onClick={() => void share()}><ModeArt mode="medal" /> {busy ? 'Preparando cartão…' : 'Compartilhar resultado'}</button>
  </section>;
}
