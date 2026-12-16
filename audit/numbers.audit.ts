import 'fake-indexeddb/auto';
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { areaLaws } from '../src/core/areas';
import { coverage, ensureLaws, getArticle, initCorpus } from '../src/data/corpus';
import { amountAlternatives, findLegalAmounts, type LegalAmount } from '../src/learn/thresholds';
import { checkTyped } from '../src/learn/text';

it('aceita algarismos sem a repetição por extenso e rejeita alternativas numéricas', async () => {
  vi.stubGlobal('fetch', async (url:string) => new Response(await readFile(new URL('../public/'+url, import.meta.url), 'utf8')));
  try {
    await initCorpus();
    await ensureLaws([...new Set([...areaLaws('tjms'), ...areaLaws('tjsp')])]);
    const amounts = new Map<string, LegalAmount>();
    for (const id of new Set([...coverage('tjms').required, ...coverage('tjsp').required])) {
      for (const unit of getArticle(id)?.art.units ?? []) {
        for (const amount of findLegalAmounts(unit.t)) amounts.set(amount.text, amount);
      }
    }
    expect(amounts.size).toBeGreaterThan(0);
    let wrong = 0;
    for (const amount of amounts.values()) {
      const short = amount.text.replace(/\s*\([^()]+\)/, '');
      expect(checkTyped(short, amount.text).ok, amount.text).toBe(true);
      for (const alternative of amountAlternatives(amount)) {
        expect(checkTyped(alternative, amount.text).ok, [alternative, amount.text].join(' / ')).toBe(false);
        wrong++;
      }
    }
    console.log(amounts.size, 'expressões verificadas,', wrong, 'alternativas incorretas rejeitadas');
  } finally { vi.unstubAllGlobals(); }
});
