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
