import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db, type ReviewRow } from '../src/data/db';
import { createBackupBlob } from '../src/data/profileBackup';
import { importBackup } from '../src/data/backup';
import { finishSimulado, loadSimulado, saveSimulado, updateSimulado, type Simulado } from '../src/learn/simulado';
import { loadSession, saveSession, saveSessionDraft, SessionConflict, type SessionState } from '../src/learn/session';
import { readActivity } from '../src/learn/calendar';
import { getCareer } from '../src/learn/career';
import { latestReviews } from '../src/learn/reviewQueue';
import { getCalibration, loadCalibration } from '../src/learn/scheduler';
import { getStats } from '../src/learn/stats';

beforeEach(async () => {
  await Promise.all([db.kv.clear(),db.cards.clear(),db.reviews.clear(),db.marks.clear()]);
});

it.each(['tjms','tjsp','tjdft','geral'])('reabre o backup de uma leitura de lei da versão anterior em %s', async exam => {
  const day='2026-02-09', article='cp.293';
  const key=['calendar.activity.read',day,exam,article].join('.');
  const value={day,exam,subject:'Direito Penal',title:'CP · Art. 293',track:'Lei seca',pages:[],attempts:0,hits:0,retries:0,recovered:0};
  await db.kv.bulkPut([{key,value},{key:'readArticles',value:[article]}]);
  const file = await createBackupBlob();
  await db.kv.clear();
  await importBackup(file);
  await importBackup(file,'cloud');
  expect((await db.kv.get('readArticles'))?.value).toEqual([article]);
  expect(readActivity(key,(await db.kv.get(key))?.value)).toMatchObject(value);
  expect(readActivity(key.replace(day,'2026-02-10'),value)).toBeNull();
  expect(readActivity(key,{...value,attempts:1})).toBeNull();
});

it.each(['readArticles','termsIntroduced','lessonsDone','simulados'])('recusa uma lista %s corrompida antes de mudar o perfil', async key => {
  const kv = [{key:'blitzBest',value:15},{key,value:{broken:true}}];
  const file = {text:async () => JSON.stringify({app:'LEX',version:3,kv})};
  await expect(importBackup(file)).rejects.toThrow('Lista de progresso inválida');
  expect(await db.kv.count()).toBe(0);
});

it('recupera a calibração corrompida sem descartar uma válida', async () => {
  const valid = {n:30,retention:0.91,predicted:23.5,actual:27};
  await db.kv.put({key:'calib',value:valid});
  await loadCalibration();
  expect(getCalibration()).toEqual(valid);
  await db.kv.put({key:'calib',value:{...valid,retention:'inválida'}});
  await loadCalibration();
  expect(getCalibration()).toEqual({n:0,retention:0.9,predicted:0,actual:0});
});

it('uma avaliação futura não troca o último erro por um acerto nem libera XP antecipadamente', async () => {
  const row: ReviewRow = {cardId:'L:cp.1:literal',type:'cloze-multi',dim:'literal',rating:1,mode:'memorizar',ms:2000,at:Date.now(),correct:false};
  await db.reviews.bulkAdd([row,{...row,correct:true,rating:3,at:row.at+86400000}]);
  expect((await getStats()).todayCount).toBe(1);
  expect((await getCareer()).xp).toBe(0);
  expect((await latestReviews()).get(row.cardId)?.correct).toBe(false);
});

it('o arquivo exportado não leva o humor, a nota privada ou o lembrete dispensado', async () => {
  await db.kv.bulkPut([{key:'moods',value:[{note:'nota pessoal'}]},{key:'moodSkip',value:'2026-03-01'},{key:'readArticles',value:['cf.5']}]);
  const backup = JSON.parse(await (await createBackupBlob()).text());
  expect(backup.kv).toEqual([{key:'readArticles',value:['cf.5']}]);
  expect((await db.kv.get('moods'))?.value).toEqual([{note:'nota pessoal'}]);
});

it('a segunda aba não substitui uma lacuna já preenchida nem pausa uma cópia antiga', async () => {
  const current: SessionState = {id:'rascunho',startedAt:1,config:{mode:'provar',minutes:5,focus:'auto'},index:0,results:[],
    items:[{key:'L:teste',kind:'cloze-type',stage:1,expectedMs:10000,dim:'literal',family:'literal',
      prompt:'Complete',stem:[{t:'lei',blank:true}],answer:'lei'}]};
  await saveSession(current);
  await saveSessionDraft(current,['le']);
  await expect(saveSessionDraft(current,['outra'])).rejects.toBeInstanceOf(SessionConflict);
  await expect(saveSession({...current,pausedAt:10},current)).rejects.toBeInstanceOf(SessionConflict);
  await saveSessionDraft({...current,draft:['le']},['lei']);
  expect((await loadSession())?.draft).toEqual(['lei']);
});

it('diferencia clique repetido de desmarcação e preserva a decisão mais recente no simulado', async () => {
  const sim: Simulado = {id:'duplicado',estilo:'cebraspe',n:1,tempoMin:null,createdAt:1,startedAt:1,title:'Exemplo',
    questoes:[{id:'q1',estilo:'cebraspe',enunciado:'Julgue.',ce:'C'}],respostas:{}};
  await saveSimulado(sim);
  const mark = {questionId:'q1',optionId:'C',displayed:''};
  await Promise.all([updateSimulado(sim.id,mark),updateSimulado(sim.id,mark)]);
  expect((await loadSimulado(sim.id))?.respostas.q1).toBe('C');
  expect(await updateSimulado(sim.id,{...mark,optionId:'E'})).toBe('conflict');
  await updateSimulado(sim.id,{...mark,displayed:'C'});
  expect((await loadSimulado(sim.id))?.respostas.q1).toBe('');
  await updateSimulado(sim.id,mark);
  await Promise.all([finishSimulado(sim.id),finishSimulado(sim.id)]);
  expect(await db.reviews.count()).toBe(1);
});
