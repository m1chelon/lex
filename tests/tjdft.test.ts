import 'fake-indexeddb/auto';
import { afterAll, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { areaLaws, getArea } from '../src/core/areas';
import { SOURCES } from '../src/core/sources';
import { ensureLaws, coverage, getManifest } from '../src/data/corpus';
import { databases, lessonStorageKey } from '../src/data/tjmsContent';
import { courseTopics, isPlanScope, planToConfig } from '../src/learn/plan';
import { editalQuestionCount, gerarSimuladoEdital } from '../src/learn/simulado';
import { searchCatalog } from '../src/learn/search';
import { readActivity } from '../src/learn/calendar';

afterAll(() => vi.unstubAllGlobals());

it('registra o edital do TJDFT, suas disciplinas, fontes, percurso e busca', () => {
  expect(getArea('tjdft').edital?.id).toBe('tjdft-2022');
  expect(courseTopics('tjdft').length).toBe(11);
  expect(areaLaws('tjdft').every(id => SOURCES.some(s => s.id === id))).toBe(true);
  expect(areaLaws('tjdft')).toContain('l11697');
  expect(searchCatalog('TJDFT').contestResults[0]?.id).toBe('tjdft');
  const scope = {kind:'curso' as const, area:'tjdft' as const};
  expect(isPlanScope(scope)).toBe(true);
  expect(planToConfig({scope,mode:'memorizar',minutes:10}).area).toBe('tjdft');
  expect(databases.tjdft.name).not.toBe(databases.tjms.name);
  expect(lessonStorageKey('aula','tjdft')).not.toBe(lessonStorageKey('aula','tjsp'));
  expect(editalQuestionCount('tjdft')).toBe(60);
  const item={day:'2026-12-16',exam:'tjdft',subject:'Direito Civil',title:'Aula',track:'Conteúdo',id:'aula',attempts:1,hits:1,retries:0,recovered:0,pages:[2]};
  expect(readActivity('calendar.activity.2026-12-16.tjdft.aula',item)).toEqual(item);
});

it('gera simulado com a distribuição 10/10/40 a partir das normas disponíveis', async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(new URL(`../public/${url}`, import.meta.url), 'utf8')));
  await ensureLaws(areaLaws('tjdft'));
  const {required,items}=coverage('tjdft');
  expect(required.size).toBeGreaterThan(1000);
  expect(new Set(areaLaws('tjdft')).size).toBe(68);
  expect(items.filter(i=>i.missing.length || !i.articles.length).map(i=>i.req.law)).toEqual([]);
  expect(items.find(i=>i.req.law==='ritjdft')?.articles).toContain('ritjdft.463');
  expect(items.find(i=>i.req.law==='tjdftpje')?.articles).toContain('tjdftpje.60');
  expect(areaLaws('tjdft').every(id=>getManifest()?.laws.some(m=>m.id===id))).toBe(true);
  const sim=await gerarSimuladoEdital('tjdft',null);
  expect(sim.questoes.length).toBe(60);
  expect(sim.questoes.filter(q=>q.bloco==='Português')).toHaveLength(10);
  expect(sim.questoes.filter(q=>q.bloco==='Conhecimentos Básicos')).toHaveLength(10);
  expect(sim.questoes.filter(q=>q.bloco==='Conhecimentos Específicos')).toHaveLength(40);
  expect(new Set(sim.questoes.map(q=>q.id)).size).toBe(60);
}, 30000);
