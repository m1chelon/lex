import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect,it,vi } from 'vitest';
import { withoutOldProgress } from '../src/data/progressReset';

it('restaura dados pessoais do backup antigo sem ressuscitar o histórico',()=>{
  const sample={settings:{name:'Ana'},cards:[1],reviews:[2],marks:[{kind:'note'},{kind:'review'}],
    kv:[{key:'session'},{key:'sim:2'},{key:'tourDone',value:true}]};
  expect(JSON.parse(withoutOldProgress(JSON.stringify(sample)))).toEqual({...sample,cards:[],reviews:[],marks:[{kind:'note'}],kv:[sample.kv[2]]});
});

it('zera os perfis cadastrados uma vez e conserva identidade, material e progresso posterior',async()=>{
  const id='a'.repeat(32),lesson='b'.repeat(64);
  const items=new Map(Object.entries({'lex.active-profile':'principal',['lex.profiles.'+id]:JSON.stringify({id,kind:'estudante',createdAt:1}),
    'lex.settings':'{"name":"Ana"}',['lex.tjms.'+id+'.'+lesson]:'{}',['tjms.pdf.page.'+lesson]:'5','lex.tjms.principal.prefs':'{"target":90}'}));
  vi.stubGlobal('localStorage',{get length(){return items.size;},key:(i:number)=>[...items.keys()][i],getItem:(k:string)=>items.get(k)??null,setItem:(k:string,v:string)=>items.set(k,v),removeItem:(k:string)=>items.delete(k)});
  for(const name of ['lex','lex-player-'+id]){
    const prev=new Dexie(name);prev.version(1).stores({laws:'id',cards:'id, articleId, unitId, conceptId, dim, type, fsrs.due', reviews:'++id, cardId, articleId, unitId, dim, at',marks:'id, kind, target, articleId, at',kv:'key'});
    await prev.table('cards').add({id:'old'});await prev.table('reviews').add({correct:true});await prev.table('laws').add({id:'cf'});
    await prev.table('kv').bulkAdd([{key:'readArticles',value:['a']},{key:'doutrinaMeta',value:{laws:[]}}]);prev.close();
  }
  const {db,prepareStudyProfiles}=await import('../src/data/db');
  await prepareStudyProfiles();
  const other=new Dexie('lex-player-'+id);await other.open();
  for(const profile of [db,other]){
    expect(await profile.table('cards').count()).toBe(0);expect(await profile.table('reviews').count()).toBe(0);
    expect(await profile.table('kv').get('readArticles')).toBeUndefined();expect(await profile.table('laws').count()).toBe(1);
    expect(await profile.table('kv').get('doutrinaMeta')).toBeDefined();
  }
  expect(items.has('lex.profiles.'+id)).toBe(true);expect(items.has('lex.tjms.'+id+'.'+lesson)).toBe(false);expect(items.has('lex.tjms.principal.prefs')).toBe(true);
  await db.kv.put({key:'readArticles',value:['new']});await prepareStudyProfiles();
  expect((await db.kv.get('readArticles'))?.value).toEqual(['new']);other.close();db.close();vi.unstubAllGlobals();
});
