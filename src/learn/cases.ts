// Questões de APLICAÇÃO / caso (estilo FGV), separadas da literalidade.
// Montadas a partir do texto oficial: o caso descreve a conduta exatamente como no tipo penal,
// e as alternativas são rubricas/penas REAIS de outros dispositivos do mesmo diploma.
import type { Article, LawDoc, Unit } from '../core/types';
import { canTrainArticle, clozeStem, contextualAlternatives, findTargets, unitContext, whereOf, type Exercise, type Option } from './generators';
import { pickProvisionTarget, type RecentTopics } from './lawQuestions';
import { relatedProvisions } from './provisions';
import { normAnswer, rng, shuffle } from './text';

const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Heitor', 'Inês', 'João', 'Larissa', 'Marcos', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sílvia', 'Tiago'];
const CONTEXTOS = [
  'Durante uma correição, apurou-se que {nome} praticou exatamente a conduta descrita a seguir:',
  'Em inquérito policial instaurado na comarca, ficou demonstrado que {nome} realizou a seguinte conduta:',
  'Ao analisar os autos, o juiz constatou que a conduta atribuída a {nome} corresponde, sem nenhum acréscimo, à seguinte descrição:',
  'Segundo a denúncia oferecida pelo Ministério Público, {nome} teria praticado esta conduta:',
];

// Quando só há opções de preenchimento fracas, usar redações reais de dispositivos
// próximos. A referência vem na pergunta e a correção localiza cada alternativa.
export function provisionOptions(law: LawDoc, art: Article, unit: Unit, seed: string): Option[] | undefined {
  if (unit.t.length > 300 || unit.k === 'txt') return;
  const random = rng('trechos:' + unit.id + ':' + seed);
  const original = normAnswer(unit.t);
  const seen = new Set([original]);
  const peers = shuffle(relatedProvisions(law, art, unit), random)
    .filter(part => part.unit.t.length <= 300 && part.unit.k !== 'txt' && part.unit.id !== unit.parent)
    .sort((a, b) => Number(b.unit.k === unit.k) - Number(a.unit.k === unit.k)
      || Number(b.art === art) - Number(a.art === art));
  const wrong: Option[] = [];
  for (const part of peers) {
    const key = normAnswer(part.unit.t);
    if (!key || seen.has(key) || original.includes(key) || key.includes(original)) continue;
    seen.add(key);
    wrong.push({ id: 'd' + wrong.length, text: part.unit.t, correct: false,
      why: 'Este trecho pertence a ' + whereOf(law, part.art, part.unit) + '.' });
    if (wrong.length === 4) break;
  }
  if (wrong.length < 4) return;
  return shuffle([{ id: 'ok', text: unit.t, correct: true, why: 'É a redação de ' + whereOf(law, art, unit) + '.' }, ...wrong], random);
}

export function buildCaseForProvision(law: LawDoc, art: Article, unit: Unit, seed: string, recent?: RecentTopics): Exercise | null {
  const pick = pickProvisionTarget(law, art, unit, 4, seed, recent);
  const r = rng('caso:' + unit.id + ':' + seed);
  const name = NOMES[Math.floor(r() * NOMES.length)];
  const where = whereOf(law, art, unit);
  const options = !pick || (pick.strong ?? 4) < 4 ? provisionOptions(law, art, unit, seed) : undefined;
  if (options) {
    return {
      key: 'CPR:' + unit.id, kind: 'case', family: 'interpretacao', dim: unit.k === 'pena' ? 'penas' : 'aplicacao',
      lawId: law.id, articleId: art.id, unitId: unit.id, stage: 1, where,
      prompt: 'Qual trecho corresponde à referência indicada?',
      context: [{ t: name + ' precisa corrigir uma citação. A referência é ' + where + '.' }],
      stem: unitContext(art, unit), answer: unit.t, options, expectedMs: 40_000,
    };
  }
  if (!pick) return null;
  const { target, choices } = pick;
  const situations = [
    name + ' revisa uma minuta e precisa conferir a expressão usada em ' + where + '.',
    'Ao comparar duas transcrições, ' + name + ' encontrou uma divergência no trecho destacado.',
    'Uma citação ficou incompleta no parecer de ' + name + '. Confira a redação de ' + where + '.',
  ];
  const situation = unit.k === 'pena'
    ? 'Ao examinar a condenação de ' + name + ', a defesa precisa conferir a sanção prevista no dispositivo.'
    : target.amount?.kind === 'prazo' ? name + ' precisa conferir o período previsto na norma antes de concluir o cálculo.'
    : target.amount ? name + ' encontrou valores divergentes e precisa conferir o parâmetro previsto na norma.'
      : situations[Math.floor(r() * situations.length)];
  const stem = [...unitContext(art, unit), ...clozeStem(art, unit, [target])].map((part) =>
    part.blank ? { t: '________' } : part);
  return {
    key: `CPR:${unit.id}`, kind: 'case', family: 'interpretacao', dim: unit.k === 'pena' ? 'penas' : 'aplicacao',
    lawId: law.id, articleId: art.id, unitId: unit.id, stage: 1, where: whereOf(law, art, unit),
    prompt: 'Qual expressão completa o trecho exatamente como consta no dispositivo?',
    context: [{ t: situation }], stem, answer: target.text, expectedMs: 36_000, priority: target.priority,
    options: shuffle([
      { id: 'ok', text: target.text, correct: true, why: 'É a previsão expressa para a situação descrita.' },
      ...choices.slice(0, 4).map((text, i) => ({
        id: `d${i}`, text, correct: false, why: `O dispositivo usa “${target.text}” nesse ponto.`,
      })),
    ], r),
  };
}

function caputOf(art: Article) { return art.units.find((u) => u.k === 'caput' && u.t && !u.rev)?.t; }
const eligible = (a: Article) => !!a.rub && canTrainArticle(a) && (caputOf(a)?.length ?? 0) > 30;

function legalTerms(art: Article) {
  return new Set(normAnswer(`${art.rub ?? ''} ${caputOf(art) ?? ''}`).split(' ').filter((term) => term.length >= 6));
}

/** Identificação do crime/instituto a partir da conduta descrita (5 alternativas). */
export function buildCaseIdentify(law: LawDoc, art: Article, seed = ''): Exercise | null {
  if (!eligible(art)) return null;
  const caput = caputOf(art)!;
  if (normAnswer(caput).includes(normAnswer(art.rub!))) return null;
  const r = rng(`CI:${art.id}:${seed}`);
  const idx = law.articles.indexOf(art);
  const terms = legalTerms(art);
  const related = law.articles.slice(Math.max(0, idx - 40), idx + 41).filter((a) => eligible(a) && normAnswer(a.rub!) !== normAnswer(art.rub!));
  const prioritized = shuffle(related, r).map((candidate) => ({
    title: candidate.rub!,
    score: (art.h && art.h === candidate.h ? 4 : 0) + [...legalTerms(candidate)].filter((term) => terms.has(term)).length,
  })).sort((a, b) => b.score - a.score);
  const ds = [...new Map(prioritized.map(({ title }) => [normAnswer(title), title])).values()].slice(0, 4);
  if (ds.length < 4) return null;
  const nome = NOMES[Math.floor(r() * NOMES.length)];
  const ctx = CONTEXTOS[Math.floor(r() * CONTEXTOS.length)].replace('{nome}', nome);
  const options: Option[] = shuffle([{ id: 'ok', text: art.rub!, correct: true, why: `É a conduta descrita no ${art.lab} (${art.rub}).` }, ...ds.map((d, i) => ({ id: `d${i}`, text: d, correct: false, why: `“${d}” é outro dispositivo do ${law.short}, com elementos diferentes.` }))], r);
  return {
    key: `CI:${art.id}`, kind: 'case', dim: 'aplicacao', family: 'interpretacao', lawId: law.id, articleId: art.id, stage: 1,
    prompt: `Considerando o ${law.short}, a conduta de ${nome} corresponde a:`,
    context: [{ t: ctx }], stem: [{ t: `“${caput.replace(/:\s*$/, '')}”` }], options, answer: art.rub!, expectedMs: 45000,
    where: `${law.short} · ${art.lab}`,
  };
}

/** Pena cominada, com alternativas que variam a faixa, a espécie ou a cumulação. */
export function buildCasePena(law: LawDoc, art: Article, seed = ''): Exercise | null {
  if (!eligible(art)) return null;
  const unit = art.units.find((u) => u.k === 'pena' && u.t && !u.rev);
  const target = unit && findTargets(unit).find((item) => item.kind === 'pena');
  if (!target) return null;
  const pena = target.text;
  const r = rng(`CP:${art.id}:${seed}`);
  const ds = contextualAlternatives(law, target).slice(0, 4);
  if (ds.length < 4) return null;
  const nome = NOMES[Math.floor(r() * NOMES.length)];
  const options: Option[] = shuffle([{ id: 'ok', text: pena, correct: true, why: `Preceito secundário do ${art.lab} (${art.rub}).` }, ...ds.map((d, i) => ({ id: `d${i}`, text: d, correct: false, why: 'Essa combinação de espécie, faixa ou multa não é a prevista neste dispositivo.' }))], r);
  return {
    key: `CP:${art.id}`, kind: 'case', dim: 'penas', family: 'interpretacao', lawId: law.id, articleId: art.id, stage: 1,
    prompt: `${nome} foi condenado(a) por ${art.rub!.toLowerCase().startsWith('crime') ? '' : 'crime de '}${art.rub} (${law.short}, ${art.lab}), na forma simples. A pena cominada em abstrato é:`,
    stem: [], options, answer: pena, expectedMs: 40000, where: `${law.short} · ${art.lab}`,
  };
}
