import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { areaLaws, getArea } from '../src/core/areas';
import { resolveRequirement } from '../src/core/edital';
import type { LawDoc } from '../src/core/types';
import { examCoverageIndex } from '../src/content/examCoverageIndex.generated';
import { searchArticles } from '../src/learn/search';

describe('índices compactos sem perdas', () => {
  it('preserva todos os artigos exigidos e a revisão de cada lei', () => {
    for (const area of ['tjsp', 'tjms', 'tjdft'] as const) {
      for (const law of areaLaws(area)) {
        const row = examCoverageIndex[law];
        if (!row) continue; // lei pendente de importação
        const doc = JSON.parse(readFileSync(new URL('../public/data/laws/' + law + '.json', import.meta.url), 'utf8')) as LawDoc;
        expect(row.sha).toBe(doc.provenance.sha256);
        expect(row.parser).toBe(doc.provenance.parserVersion);
        expect(row.exams[area]).toEqual([...new Set(getArea(area).requirements.filter(req => req.law === law).flatMap(req => resolveRequirement(doc, req).articles))]);
      }
    }
  });
  it('busca sem acentos, limita resultados e não reutiliza texto de versões antigas', () => {
    const original = JSON.parse(readFileSync(new URL('../public/data/laws/cf.json', import.meta.url), 'utf8')) as LawDoc;
    const cold = searchArticles([original], 'constituição', 5);
    expect(cold.length).toBe(5);
    expect(searchArticles([original], 'constituicao', 5)).toEqual(cold);
    const art = original.articles[0];
    const changed = {...original, articles:[{...art, units:[{...art.units[0], t:'palavraextraordinaria'}]}]};
    expect(searchArticles([original], 'palavraextraordinaria')).toHaveLength(0);
    expect(searchArticles([changed], 'palavraextraordinaria')).toHaveLength(1);
    expect(searchArticles([original], 'art. 37 CF')[0]?.art.n).toBe('37');
  });
});
