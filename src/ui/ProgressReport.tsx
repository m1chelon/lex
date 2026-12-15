import { useMemo } from 'react';
import { kvGet } from '../data/db';
import { articleTitle, getArticle } from '../data/corpus';
import { historyKey, recentScores, type Score } from '../learn/highlights';
import { masteryFor } from '../learn/mastery';
import type { SessionState } from '../learn/session';
import { useAsync } from './primitives';

export function ProgressReport({ session }: {session: SessionState}) {
  const stats = useMemo(() => {
    const seen = new Set<string>();
    const mistakes = new Map<string, number>();
    session.results.forEach((result, index) => {
      const item = session.items[index];
      if (!item || result.correct === null) return;
      if (item.articleId) seen.add(item.articleId);
      if (!result.correct) {
        const name = item.where || item.prompt;
        mistakes.set(name, (mistakes.get(name) ?? 0)+1);
      }
    });
    return { seen:[...seen], weak: [...mistakes.entries()].sort((a,b)=>b[1]-a[1])[0] };
  },[session]);
  const report = useAsync(async () => {
    const history = await kvGet<Score[]>(historyKey,[]);
    const series = recentScores(Array.isArray(history) ? history : [], session.config);
    const mastery = stats.seen.length ? await masteryFor(stats.seen) : new Map();
    const strong = stats.seen.filter(id=>mastery.get(id)?.level===5).map(id=>{
      const item = getArticle(id);
      return item ? articleTitle(item.law.id,item.art) : id;
    });
    return { strong, series };
  },[session.id]);
  if (!report || !session.results.some(r=>r.correct!==null)) return null;
  const { strong, series } = report;
  const step = 300/Math.max(1,series.length-1);
  return <section className="progress-report card stack">
    <h2 className="title-s">Seu progresso</h2>
    {series.length > 1 && <>
      <div className="row between small"><span>Últimos {series.length} treinos deste tipo</span><strong>{series[0]}% → {series.at(-1)}%</strong></div>
      <svg viewBox="0 0 320 92" role="img" aria-label={'Acertos por treino · '+series.join('%, ')+'%'}>
        {[10,46,82].map(y=><path key={y} d={'M10 '+y+'h300'} stroke="#bfdfff33" strokeDasharray="3 5"/>)}
        <polyline points={series.map((v,i)=>[10+i*step,82-.72*v].join(',')).join(' ')} fill="none" stroke="#85ebd0" strokeWidth="3" strokeLinejoin="round" pathLength="1"/>
        {series.map((v,i)=><circle key={i} cx={10+i*step} cy={82-.72*v} r="4" stroke="#9af8d6" strokeWidth="2" fill="#1a2b48"><title>{v}%</title></circle>)}
      </svg>
    </>}
    {stats.seen.length>0 && <p className="small">Artigos dominados entre os praticados · <strong>{strong.length} de {stats.seen.length}</strong>
      {!!strong.length && <span> · {strong.slice(0,4).join(', ')}{strong.length>4?'…':''}</span>}</p>}
    <p className="small">{stats.weak ? <>Priorize a revisão de <strong>{stats.weak[0]}</strong> ({stats.weak[1]} {stats.weak[1]===1?'erro':'erros'}). Tente novamente sem consultar o texto.</>
      : session.config.mode==='memorizar-guiada' ? 'Tente Memorizar sem a leitura inicial para testar a lembrança do texto.' : 'Na próxima sessão, misture a ordem das questões para testar a memória.'}</p>
  </section>;
}
