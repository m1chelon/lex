import 'fake-indexeddb/auto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { db, type ReviewRow } from '../src/data/db';
import { eraseProfileData, importBackup } from '../src/data/backup';
import { annotationStore } from '../src/data/pdfAnnotations';
import { lessonPreferences, lessonStorageKey, validLesson } from '../src/data/tjmsContent';
import { receiveSession, unpackSession, packSession } from '../src/data/transfer';
import { finishSession, loadSession, saveSession, SessionConflict, type SessionState } from '../src/learn/session';
import { sessionPoints } from '../src/learn/career';
import { historyKey } from '../src/learn/highlights';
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
    {kind:'cloze-multi',blanks:[{answer:'a',options:['a','a']}]}, {kind:'cloze-type',answer:null}];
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
