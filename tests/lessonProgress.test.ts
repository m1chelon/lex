import { expect, it } from 'vitest';
import { reconcileLesson, resumeLesson, type Progress } from '../src/learn/lessonProgress';
import { validLesson } from '../src/data/tjmsContent';

const content = { text:'', questions:[1,2,4].map(n => ({ n, stem:'Questão ' + n, choices:['A','B'], answer:1 })) };
const progress: Progress = { marks:{1:0,2:1,3:1}, miss:[1,3], started:true, score:66,
  last:{ids:[1,2,3],correct:2,review:false}, run:{ids:[1,2,3,2],index:2,answers:{1:1,2:7,3:0},review:false} };

it('recupera a questão pendente após alteração da aula e retira alternativas que deixaram de existir', () => {
  const restored = reconcileLesson(progress,content);
  expect(restored.run).toEqual({ids:[1,2,4],index:1,answers:{1:1},review:false,elapsedMs:0});
  expect(restored.miss).toEqual([1]);
  expect(restored.last).toEqual({ids:[1,2],correct:1,review:false});
  expect(restored.score).toBeCloseTo(100/3);
  expect(restored.accuracy).toBe(100);
});

it('atalhos da agenda e do leitor respeitam a rodada aberta nos dois sentidos', () => {
  for (const review of [true,false]) {
    const saved = {...progress,run:{...progress.run!,review,index:0,ids:[1],elapsedMs:4400}};
    const restored = reconcileLesson(saved,content);
    const next = resumeLesson(restored,content,!review,7000);
    expect(next?.run).toMatchObject({review,answers:{1:1},index:0,elapsedMs:4400,startedAt:7000});
  }
});

it('uma revisão sem questões válidas deixa de bloquear o treino', () => {
  const saved = {...progress,run:{...progress.run!,review:true,index:0,ids:[3]}};
  const restored = reconcileLesson(saved,content);
  expect(restored.run).toBeUndefined();
  expect(resumeLesson(restored,content,true,10)?.run.ids).toEqual([1]);
});

it('rejeita enunciados vazios, páginas inválidas e alternativas visualmente repetidas', () => {
  for (const invalid of [{stem:' '},{page:0},{choices:['ação  direta',' ação direta ']}]) {
    expect(validLesson({text:'',questions:[{...content.questions[0],...invalid}]})).toBe(false);
  }
});
