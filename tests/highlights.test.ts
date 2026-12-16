import { expect, it } from 'vitest';
import type { SessionState } from '../src/learn/session';
import { highlight, historyKey, modeKey, saveScore, streakMessage, recentScores } from '../src/learn/highlights';
import { isStudyHistory } from '../src/data/progressReset';

const training: SessionState = {
  id:'s1', config:{minutes:5,mode:'memorizar',area:'tjsp',focus:'cf'}, index:3,
  startedAt:100, finishedAt:200, items:[],
  results:[true,false,null].map((correct,i)=>({key:String(i),correct,ms:10})),
};

it('encontra a primeira melhor sequência e a posição das questões',()=>{
  expect(highlight([false,true,true,false,true,true])).toEqual({start:2,end:3,best:2});
  expect(highlight([false,false,true,true,true])).toEqual({start:3,end:5,best:3});
  expect(highlight([]).best).toBe(0);
});

it('exclui leituras e não duplica a mesma sessão no comparativo',()=>{
  const history=saveScore([],training);
  expect(history[0]).toMatchObject({id:'s1',hits:1,total:2,at:200});
  expect(saveScore(history,training)).toEqual(history);
  expect(saveScore(history,{...training,id:'s2',results:[]})).toEqual(history);
  expect(isStudyHistory(historyKey)).toBe(true);
});

it('separa editais, escopos e modalidades e limita o histórico',()=>{
  const key=modeKey(training.config);
  for (const config of [{area:'tjms' as const},{focus:'cp'},{blitz:true},{mode:'memorizar-guiada' as const}]) {
    expect(modeKey({...training.config,...config})).not.toBe(key);
  }
  let history=saveScore([],training);
  for (let i=0;i<120;i++) history=saveScore(history,{...training,id:'new'+i});
  expect(history.length).toBe(100);
  expect(history[0].id).toBe('new119');
});

it('comemora uma vez em cada marco e compara os oito últimos treinos do mesmo escopo', () => {
  expect(Array.from({length:55},(_,i)=>i).filter(streakMessage)).toEqual([5,10,20,50]);
  const history = Array.from({length:11},(_,i)=>({id:String(i),mode:modeKey(training.config),hits:i,total:10,at:i}));
  history.push({...history[0],at:15,mode:'outro'});
  expect(recentScores(history.reverse(),training.config)).toEqual([30,40,50,60,70,80,90,100]);
});

it('separa resultados por recorte, tipo de prova, módulo e tema gramatical', () => {
  const key = (over: Partial<SessionState['config']>) => modeKey({...training.config,...over});
  expect(key({articleIds:['a','b']})).toBe(key({articleIds:['b','a']}));
  expect(key({articleIds:['a']})).not.toBe(key({articleIds:['b']}));
  expect(key({mode:'provar',mix:'literal'})).not.toBe(key({mode:'provar',mix:'casos'}));
  expect(key({activity:'gramatica',gramatica:{topic:'regencia'}})).not.toBe(key({activity:'gramatica'}));
  const course = {courseId:'portugues',filter:'study' as const};
  expect(key({doctrine:{...course,moduleId:'a'}})).not.toBe(key({doctrine:{...course,moduleId:'b'}}));
});
