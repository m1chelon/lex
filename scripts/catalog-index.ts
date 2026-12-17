// Índice compacto dos IDs exigidos nos editais: evita baixar o texto integral
// de todos os concursos apenas para mostrar as três capas.
import { readFileSync, writeFileSync } from 'node:fs';
import { areaLaws, getArea } from '../src/core/areas';
import { resolveRequirement } from '../src/core/edital';
import type { LawDoc } from '../src/core/types';

const index: Record<string, {sha: string; parser: string; exams: Record<string, string[]>}> = {};
for (const area of ['tjsp', 'tjms', 'tjdft'] as const) {
  for (const law of areaLaws(area)) {
    let doc: LawDoc;
    try { doc = JSON.parse(readFileSync(new URL('../public/data/laws/' + law + '.json', import.meta.url), 'utf8')); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    const row = index[law] ??= {sha: doc.provenance.sha256, parser: doc.provenance.parserVersion, exams: {}};
    row.exams[area] = [...new Set(getArea(area).requirements.filter(req => req.law === law)
      .flatMap(req => resolveRequirement(doc, req).articles))];
  }
}
writeFileSync(new URL('../src/content/examCoverageIndex.generated.ts', import.meta.url),
  '// Gerado por scripts/catalog-index.ts. Não editar manualmente.\nexport const examCoverageIndex: Record<string, {sha: string; parser: string; exams: Record<string, string[]>}> = ' + JSON.stringify(index) + ';\n');
