import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { profileStorageKey } from '../src/data/profiles';
import { readingPage, saveReadingPage } from '../src/data/tjmsContent';

afterEach(() => vi.unstubAllGlobals());

it('preserva a página antiga e permite avançar separadamente em cada edital', () => {
  const values = new Map([[profileStorageKey('tjms.pdf.v2.page.aula'), '9']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  expect(readingPage('tjms', 'aula', 7)).toBe(7);
  expect(readingPage('tjsp', 'aula', 20)).toBe(9);
  expect(readingPage('tjdft', 'aula', 20)).toBe(1);
  saveReadingPage('tjdft', 'aula', 11);
  expect(readingPage('tjdft', 'aula', 20)).toBe(11);
  saveReadingPage('tjsp', 'aula', 14);
  saveReadingPage('tjms', 'aula', 3);
  expect(readingPage('tjsp', 'aula', 20)).toBe(14);
  expect(readingPage('tjms', 'aula', 20)).toBe(3);
  expect(readingPage('tjms', 'outra', 20)).toBe(1);
  expect(values.get(profileStorageKey('tjms.pdf.v2.page.aula'))).toBe('9');
});

it('mantém a leitura disponível quando o armazenamento está bloqueado', () => {
  const blocked = () => { throw new Error('Indisponível'); };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
  saveReadingPage('tjsp', 'aula', 5);
  expect(readingPage('tjsp', 'aula', 20)).toBe(1);
});

it('separa os destaques anteriores uma única vez sem perder o OCR ou alterar outro perfil', async () => {
  const { annotationStore: { marks, words }, markPrefix, ocrPrefix, separateLegacyMarks } = await import('../src/data/pdfAnnotations');
  const shared = {id:'a',page:'highlight.aula.2',text:'Trecho salvo',boxes:[]};
  const other = {...shared,id:'outro',page:'lex.player.outro.highlight.aula.2'};
  await marks.bulkPut([shared,other]);
  await words.put([], shared.page);
  await Promise.all([separateLegacyMarks('aula'), separateLegacyMarks('aula')]);
  const sp = marks.where('page').equals(markPrefix('tjsp','aula')+'2');
  const ms = marks.where('page').equals(markPrefix('tjms','aula')+'2');
  expect(await sp.count()).toBe(1);
  expect(await ms.count()).toBe(1);
  await sp.delete();
  await separateLegacyMarks('aula');
  expect(await sp.count()).toBe(0);
  expect((await ms.first())?.text).toBe('Trecho salvo');
  expect(await marks.get('outro')).toEqual(other);
  expect(await words.get(ocrPrefix('aula')+'2')).toEqual([]);
});
