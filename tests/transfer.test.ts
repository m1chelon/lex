import 'fake-indexeddb/auto';
import { expect, it, beforeEach } from 'vitest';
import { db } from '../src/data/db';
import { packSession, receiveSession, unpackSession } from '../src/data/transfer';
import { loadSession, saveSession, type SessionState } from '../src/learn/session';

const base = {dim:'literal',family:'literal',prompt:'Teste',expectedMs:12000,stage:1} as const;
const example: SessionState = {
  id:'a', config:{ mode:'memorizar-guiada', focus:'auto', minutes:15 }, index:1,
  startedAt:5000, pausedAt:15000, questionMs:3200, previewSecond:11,
  items:[{...base,key:'1',kind:'tf',answer:'V',stem:[]},{...base,key:'2',kind:'cloze-multi',stem:[{t:'a',blank:true},{t:'c',blank:true}],
    blanks:[{answer:'a',options:['a','b']},{answer:'c',options:['c','d']}]}],
  draft:['a'], results:[{key:'1',correct:true,ms:3400,reviewId:77}],
};
beforeEach(async () => { await db.kv.clear(); });

it('transporta só a sessão pausada e mantém rascunho, etapa e relógio', async () => {
  const state=unpackSession(packSession(example));
  await receiveSession(state);
  const local=await loadSession();
  expect(local).toMatchObject({index:1,previewSecond:11,draft:['a'],questionMs:3200,pausedAt:15000});
  expect(local?.results[0].reviewId).toBeUndefined();
  expect(()=>packSession({...example,pausedAt:undefined})).toThrow();
  expect(()=>unpackSession(packSession({...example,draft:['inválida']}))).toThrow();
});
it('não substitui sessão diferente, ativa, concluída ou mais recente', async () => {
  for (const patch of [{id:'b'},{pausedAt:undefined},{finishedAt:17000},{pausedAt:20000},{draft:['b']}]) {
    await saveSession({...example,...patch});
    await expect(receiveSession(example)).rejects.toThrow();
    expect(await loadSession()).toMatchObject(patch);
  }
});
it('recusa alternativas incompletas e rascunhos de ordem inválidos', () => {
  const item = example.items[1];
  const multi = { ...item, blanks:[{answer:'c',options:['a','b']}] };
  const order = { ...item, kind:'order' as const, orderItems:[{id:'b',lab:'I',t:'um'},{id:'c',lab:'II',t:'dois'}] };
  for (const invalid of [multi, order]) {
    expect(() => unpackSession(packSession({...example, items:[example.items[0],invalid]}))).toThrow();
  }
});

it('impede trocar a ordem dos gabaritos ou sugerir a resposta de outra lacuna', () => {
  const item = example.items[1];
  const blanks = item.blanks!;
  for (const invalid of [[...blanks].reverse(), [{...blanks[0], options:['a','C']},blanks[1]]]) {
    expect(() => unpackSession(packSession({...example,draft:[],items:[example.items[0],{...item,blanks:invalid}]}))).toThrow();
  }
});

it('impede que campos incompatíveis ou uma digitação com gabarito trocado quebrem o treino recebido', () => {
  for (const fields of [
    {options:{}}, {readingFocus:[null]}, {expectedMs:'lento'}, {blanks:{}},
    {kind:'cloze-type',stem:[{t:'dois',blank:true}],answer:'três'},
  ]) {
    const transfer = JSON.parse(packSession(example));
    Object.assign(transfer.session.items[0],fields);
    expect(() => unpackSession(JSON.stringify(transfer))).toThrow('treino pausado válido');
  }
});
