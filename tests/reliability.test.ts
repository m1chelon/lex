import 'fake-indexeddb/auto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { db, type ReviewRow } from '../src/data/db';
import { eraseProfileData, importBackup } from '../src/data/backup';
import { annotationStore } from '../src/data/pdfAnnotations';
import { lessonPreferences, lessonStorageKey, validLesson } from '../src/data/tjmsContent';
import { receiveSession, unpackSession, packSession } from '../src/data/transfer';
import { finishSession, loadSession, resumeSession, saveSession, SessionConflict, type SessionState } from '../src/learn/session';
import { sessionPoints } from '../src/learn/career';
import { historyKey } from '../src/learn/highlights';
import { recordContent } from '../src/learn/calendar';
import { ligaDaSemana } from '../src/learn/ponto';
import { plannerTaskKey } from '../src/learn/planner';
import { getStats } from '../src/learn/stats';
import { latestCardReview } from '../src/learn/scheduler';
import { readSavedSimulado } from '../src/learn/simulado';

const row: ReviewRow = { cardId:'a',dim:'literal',type:'cloze-type',correct:true,at:1200,ms:100,rating:2,mode:'provar' };
const exercise = { dim:'literal',family:'literal',prompt:'Complete',stage:1,expectedMs:1000,kind:'cloze-type',
  answer:'prazo',stem:[{t:'prazo', blank:true}] } as const;
const base: SessionState = {
  id:'teste',startedAt:1000,pausedAt:2000,config:{focus:'auto',mode:'provar',minutes:5,order:'misturado'},
  index:1,items:['a','b'].map(key=>({...exercise,key,stem:[...exercise.stem]})),
  results:[{key:'a',ms:100,correct:true,reviewId:1}],draft:['pra'],
};
const file = (kv: unknown[],reviews: ReviewRow[] = []) => ({text: async () => JSON.stringify({app:'LEX',version:3,kv,reviews})});
const score = {id:base.id,mode:'provar',hits:1,total:1,at:3500};

beforeEach(async () => {
  await Promise.all([db.kv.clear(),db.reviews.clear(),db.cards.clear()]);
});
afterEach(() => vi.unstubAllGlobals());

it('remapeia a avaliação de origem mesmo com IDs locais coincidentes, sem duplicar a pontuação', async () => {
  const id = await db.reviews.add({...row, cardId:'outro'});
  const session = {...base, results:[{...base.results[0],reviewId:id}]};
  const copy = file([{key:'session',value:session}],[{...row,id}]);
  for (let i=0;i<2;i++) {
    await saveSession(null);
    await importBackup(copy);
    const restored = (await loadSession())!;
    expect(restored.results[0].reviewId).not.toBe(id);
    expect(await sessionPoints(restored)).toMatchObject({gained:5});
    expect(await db.reviews.count()).toBe(2);
  }
});
it('junta os resultados dos dois aparelhos e não reabre pela nuvem um treino concluído', async () => {
  await db.kv.put({key:historyKey,value:[score]});
  const copy = file([{key:historyKey,value:[null,{...score,id:'b',at:3000},{...score,at:1200}]},{key:'session',value:base}]);
  await importBackup(copy,'cloud');
  await importBackup(copy,'cloud');
  expect((await db.kv.get(historyKey))?.value).toEqual([score,{...score,id:'b',at:3000}]);
  expect(await loadSession()).toBeNull();
  await expect(receiveSession(base)).rejects.toThrow('concluído');
});
it('retoma uma cópia sem creditar XP de outro perfil e mantém as avaliações na volta', async () => {
  const copy = unpackSession(packSession(base));
  await receiveSession(copy);
  expect((await sessionPoints((await loadSession())!)).gained).toBe(0);
  await saveSession(base);
  await receiveSession(copy);
  expect((await loadSession())?.results).toEqual(base.results);
});
it('rejeita troca de treino após outra aba preencher um novo rascunho', async () => {
  const updated = {...base,draft:['praz']};
  await saveSession(updated);
  await expect(finishSession(base,false,{expected:base,replacement:{...base,id:'substituto'}})).rejects.toBeInstanceOf(SessionConflict);
  expect(await loadSession()).toEqual(updated);
});
it('não aceita questões sem resposta, com gabarito duplo ou com partes inválidas', async () => {
  const yes = {id:'a',text:'A',correct:true};
  const options = [yes,{id:'b',text:'B',correct:true}];
  const invalid = [{kind:'case'}, {kind:'cloze-mc',options}, {kind:'doctrine',doctrineParts:[null]},
    {kind:'cloze-multi',blanks:[{answer:'a',options:['a','a']}]},
    {kind:'cloze-multi',blanks:[{answer:'órgão',options:['órgão','ORGAO']}]}, {kind:'cloze-type',answer:null}];
  for (const patch of invalid) {
    const value = {...base,draft:[],items:[base.items[0],{...base.items[1],...patch}]};
    await expect(importBackup(file([{key:'session',value}],[row]))).rejects.toThrow('Treino inválido');
  }
  expect(await db.reviews.count()).toBe(0);
  for (const choices of [options, [yes], [yes,{...yes,correct:false}], [{...yes,correct:false},{id:'b',text:'B',correct:false}]]) {
    const question = {id:'q',estilo:'fgv',enunciado:'Escolha',options:choices};
    expect(readSavedSimulado({id:'s',estilo:'fgv',startedAt:1,respostas:{},questoes:[question]},'s')).toBeNull();
  }
});
it('usa a data da resposta, não a ordem de importação, e mantém sequências superiores a 60 dias',async () => {
  const now = new Date(2026, 10, 1, 14);
  const attempts = Array.from({length:82},(_,i)=>({...row,at:+new Date(2026,10,1-i,10)}));
  await db.reviews.bulkAdd(attempts);
  expect((await latestCardReview('a'))?.at).toBe(attempts[0].at);
  expect((await getStats(now)).streak).toBe(82);
  expect((await getStats(new Date(2026,10,2,13))).streak).toBe(82);
  expect((await getStats(new Date(2026,10,3,13))).streak).toBe(0);
});
it('isola anotações, OCR e progresso de aulas ao limpar um perfil',async () => {
  const local = 'highlight.aula.2', other = 'lex.player.outro.'+local;
  const lesson = lessonStorageKey('aula','tjsp');
  const values: Record<string,string> = {[lesson]:'{}','lex.tjsp.v2.outro.aula':'{}','pdf.note.aula.2':'minha','lex.player.outro.pdf.note.aula.2':'outra'};
  vi.stubGlobal('localStorage',Object.assign(values,{removeItem:(key:string)=>{delete values[key];},getItem:(key:string)=>values[key]??null}));
  for (const page of [local,other]) {
    await annotationStore.marks.put({id:page,page,text:'anotação',boxes:[]});
    await annotationStore.words.put([],page);
  }
  await eraseProfileData();
  expect(await annotationStore.marks.toCollection().primaryKeys()).toEqual([other]);
  expect(await annotationStore.words.toCollection().primaryKeys()).toEqual([other]);
  expect(values[lesson]).toBeUndefined();
  expect(values['pdf.note.aula.2']).toBeUndefined();
  expect(values['lex.player.outro.pdf.note.aula.2']).toBe('outra');
  expect(values['lex.tjsp.v2.outro.aula']).toBe('{}');
});
it('mantém o perfil da aba, recupera preferências corrompidas e bloqueia questões sem gabarito válido', () => {
  vi.stubGlobal('localStorage',{getItem:(key:string)=>key==='lex.active-profile'?'outra-aba':'{'});
  expect(lessonStorageKey('aula','tjms')).toBe('lex.tjms.v2.principal.aula');
  expect(lessonPreferences('tjms').target).toBe(80);
  const q = {n:1,stem:'Teste',choices:['A','B'],answer:1};
  expect(validLesson({text:'',questions:[q]})).toBe(true);
  expect(validLesson({text:'',questions:[q,q]})).toBe(false);
  expect(validLesson({text:'',questions:[{...q,answer:2}]})).toBe(false);
});

it('guarda o recorde ao substituir o Relâmpago e mantém o maior valor entre aparelhos', async () => {
  const blitz = {...base, config:{...base.config,blitz:true}};
  const replacement = {...base,id:'nova'};
  await saveSession(blitz);
  const done = await finishSession(blitz,false,{expected:blitz,replacement});
  expect(done.previousBlitzBest).toBe(0);
  expect((await db.kv.get('blitzBest'))?.value).toBe(1);
  expect(await loadSession()).toEqual(replacement);
  for (const value of [7,2,21,-1,'99']) await importBackup(file([{key:'blitzBest',value}]));
  expect((await db.kv.get('blitzBest'))?.value).toBe(7);
});

it('conserva digitação e rascunho em uma revisão retomada',async () => {
  await saveSession({...base,config:{...base.config,mode:'memorizar',activity:'review'}});
  const restored = await resumeSession();
  expect(restored?.items[1].kind).toBe('cloze-type');
  expect(restored?.draft).toEqual(['pra']);
});

it('uma retomada rápida gera uma nova tela e uma consulta sobreposta conserva a tela do treino', async () => {
  const { nav } = await import('../src/ui/nav');
  const session = () => {
    const top = nav.get().stack.at(-1);
    return top?.name === 'session' ? top.reenter : undefined;
  };
  nav.push({name:'session',resume:true});
  const original = session();
  nav.push({name:'article',id:'cf.5'});
  nav.back();
  expect(session()).toBe(original);
  nav.back();
  nav.push({name:'session',resume:true});
  expect(session()).not.toBe(original);
  const resumed = session();
  nav.replace({name:'session',config:base.config});
  expect(session()).not.toBe(resumed);
  nav.back();
});

it('a meta diária exige o último segundo e o ponto conserva mais de 400 dias', async () => {
  const { dailyProgress } = await import('../src/learn/stats');
  const { mergePontos, pontoStreak } = await import('../src/learn/ponto');
  const { dayKey } = await import('../src/learn/mood');
  expect(dailyProgress(261000,15).percent).toBe(29);
  expect(dailyProgress(899999,15)).toMatchObject({minutes:14,percent:99});
  expect(dailyProgress(900000,15)).toEqual({minutes:15,fraction:1,percent:100});
  expect(dailyProgress(962000,15)).toEqual({minutes:16,fraction:1,percent:100});
  const points = Array.from({length:420},(_,i) => {
    const date = new Date();
    date.setHours(12,0,0,0);
    date.setDate(date.getDate()-i-1);
    return {day:dayKey(date),at:+date,min:5};
  });
  expect(pontoStreak(mergePontos(points))).toBe(420);
});

it('não perde o acesso ao primeiro simulado em andamento após criar mais de 30', async () => {
  const { listSimulados, saveSimulado, previousSimulado } = await import('../src/learn/simulado');
  const current = { id:'s',estilo:'cebraspe',scopeKey:'cf',area:'tjsp',n:1,tempoMin:null,title:'Teste',createdAt:100,startedAt:100,
    questoes:[{id:'q',estilo:'cebraspe',ce:'E',enunciado:'Julgue'}],respostas:{q:'C'} } as const;
  const sim = {...current,questoes:[...current.questoes]};
  for (let i = 1; i <= 32; i++) await saveSimulado({...sim,id:'sim'+i,startedAt:i,createdAt:i});
  const history = await listSimulados();
  expect(history).toHaveLength(32);
  expect(history.at(-1)).toMatchObject({id:'sim1',respostas:{q:'C'}});
  // Versões anteriores cortavam só o índice, mas o conteúdo ainda está no aparelho.
  await db.kv.put({key:'simulados', value:history.slice(0,30).map(entry=>entry.id)});
  expect(await listSimulados()).toEqual(history);
  await db.kv.delete('simulados');
  expect(await listSimulados()).toEqual(history);
  const match = {...history[1],finishedAt:40};
  const other = {...history[0],finishedAt:50,scopeKey:'cp'};
  expect(previousSimulado(sim,[match,other])).toBe(match);
  expect(previousSimulado({...sim,scopeKey:undefined},[match,other])).toBeUndefined();
});

it('preserva páginas, questões já vistas e apenas as tarefas da meta local após importar duas vezes', async () => {
  const goal = {kind:'review' as const,target:2};
  const day = '2026-05-22';
  const key = plannerTaskKey(day,goal);
  const task = {goal,day,groups:[{id:'a',keys:['a','b']}],done:['a']};
  const activity = 'calendar.activity.'+day+'.tjms.a';
  const seen = 'calendar.seen.tjms.a';
  const entry = {day,exam:'tjms',id:'a',subject:'Civil',title:'Aula',track:'Conteúdo',attempts:2,hits:1,retries:0,recovered:0,pages:[1,2]};
  await db.kv.bulkPut([{key,value:task},{key:activity,value:entry},{key:seen,value:[1,2]}]);
  const copy = file([{key,value:{...task,done:['b','outra']}},{key:seen,value:[2,3]},
    {key:activity,value:{...entry,pages:[2,3],retries:1,recovered:1}}]);
  for (let i=0;i<2;i++) await importBackup(copy,'cloud');
  expect((await db.kv.get(key))?.value).toEqual({...task,done:['a','b']});
  expect((await db.kv.get(activity))?.value).toEqual({...entry,pages:[1,2,3],retries:1,recovered:1});
  expect((await db.kv.get(seen))?.value).toEqual([1,2,3]);
});

it('uma atividade inválida não deixa restauração parcial e um registro local corrompido é recuperável', async () => {
  await expect(importBackup(file([{key:'calendar.activity.2026-12-16.tjms.a',value:{pages:null}}],[row]))).rejects.toThrow('calendário');
  expect(await db.reviews.count()).toBe(0);
  await db.kv.put({key:'calendar.seen.tjms.a',value:{}});
  await recordContent('tjms',{id:'a',subject:'Civil',title:'Aula'},{number:2,ok:true,repeat:false},1);
  expect((await db.kv.get('calendar.seen.tjms.a'))?.value).toEqual([2]);
});

it('a liga semanal exclui os lançamentos do futuro', async () => {
  const at = Date.now();
  await db.reviews.add({...row,at});
  const before = await ligaDaSemana();
  expect(before.pts).toBeGreaterThan(0);
  await db.reviews.add({...row,at:at+86400000});
  expect((await ligaDaSemana()).pts).toBe(before.pts);
});

it('ignora simulados vazios e recusa perfis de treino desconhecidos antes da restauração', async () => {
  expect(readSavedSimulado({id:'s',estilo:'fgv',startedAt:1,respostas:{},questoes:[]},'s')).toBeNull();
  for (const invalid of [{area:'sem-edital'},{order:'incerta'},{activity:'outro'}]) {
    const value = {...base,config:{...base.config,...invalid}};
    await expect(importBackup(file([{key:'session',value}]))).rejects.toThrow('Treino inválido');
  }
});
