import type { ReviewRow } from '../data/db';
import type { Article, LawDoc, Unit } from '../core/types';
import { buildRead, canTrainArticle, clozeStem, contextualAlternatives, findTargets, literalPrompt, unitContext, whereOf, type Exercise, type Target } from './generators';
import { contextualTargets, hasProvisionText, provisionUnits, shortAnswer, type QuestionTarget } from './provisions';
import { legalContrastsOf } from './synonyms';
import { amountAlternatives, findLegalAmounts } from './thresholds';
import { fold, normAnswer, rng, shuffle } from './text';
import { agreesWithArticle, isGenericTarget } from './blankQuality';
import { phraseTargets, topicKey } from './contrasts';

const REVIEWED = `
cf.1.cpt|união indissolúvel|união dissolúvel|associação confederativa|aliança federativa
cf.1.cpt|Estado democrático de direito|Estado unitário de direito|Estado democrático de fato|Estado confederado de direito
cf.1.pu|representantes eleitos|representantes nomeados|delegados designados|representantes concursados
cf.1.pu|diretamente|indiretamente|subsidiariamente|mediante delegação
cp.3.cpt|excepcional|especial|ordinária|complementar
cp.3.cpt|temporária|permanente|transitória|supletiva
cp.3.cpt|durante|antes de|depois de|fora de
cp.293.cpt|Falsificar|Adulterar|Suprimir|Utilizar
cp.293.cpt|fabricando-os|importando-os|adquirindo-os|recebendo-os
cp.293.cpt|alterando-os|ocultando-os|destruindo-os|transportando-os
cp.293.i1|controle tributário|controle aduaneiro|registro administrativo|controle postal
cp.293.i1|arrecadação|fiscalização|restituição|compensação
l12850.1.p1|estruturalmente ordenada|eventualmente reunida|hierarquicamente subordinada|formalmente registrada
l12850.1.p1|divisão de tarefas|identidade de funções|subordinação funcional|alternância de funções
l12850.1.p1|transnacional|interestadual|intermunicipal|regional
res850.9.i1|processamentos digitais|processamentos físicos|atendimentos presenciais|atividades externas|audiências presenciais
res850.9.i2|imediatamente superior|imediatamente inferior|mais próximo|exatamente igual
res850.9.i2|Presidência do Tribunal de Justiça|Corregedoria Geral da Justiça|Vice-Presidência do Tribunal|Presidência da Seção
res850.9.i3|gabinetes|cartórios|juizados especiais|secretarias
res850.9.i3|imediatamente superior|imediatamente inferior|mais próximo|exatamente igual
ritjsp.10.p1|convocar|realizar|homologar|anular
cf.37.i16.b|qualquer natureza|natureza técnica|natureza científica|natureza administrativa|natureza permanente
cf.5.i54|devido processo legal|contraditório|juízo natural|duplo grau de jurisdição
cf.5.i54|liberdade|cidadania|nacionalidade|intimidade
cpc.300.cpt|probabilidade do direito|certeza do direito|verossimilhança dos fatos|prova incontroversa
cpc.300.cpt|perigo de dano|dano consumado|risco abstrato|prejuízo irreversível
cpp.240.p1|fundadas razões|fundadas suspeitas|indícios razoáveis|informações anônimas|alegações verossímeis
cpp.240.p1|autorizarem|recomendarem|exigirem|limitarem
cpp.240.p2|fundada suspeita|informação anônima|dúvida razoável|mera suspeita|denúncia formal
cpp.312.cpt|ordem pública|segurança nacional|ordem tributária|segurança jurídica
cpp.312.cpt|instrução criminal|execução provisória|investigação preliminar|instrução civil
`.trim().split('\n');

const reviewed = new Map<string, string[][]>();
for (const line of REVIEWED) {
  const [id, ...parts] = line.split('|');
  reviewed.set(id, [...reviewed.get(id) ?? [], parts]);
}

const prompts = [
  'Escolha os termos que completam o dispositivo.',
  'Preencha as lacunas com a redação exata da lei.',
  'Complete os trechos destacados.',
];
const overlap = (a: Target, b: Target) => a.start < b.start + b.text.length && b.start < a.start + a.text.length;

function exactTarget(unit: Unit, answer: string, choices: string[], priority: number): Target | undefined {
  const start = unit.t.indexOf(answer);
  if (start < 0 || unit.t.indexOf(answer, start + answer.length) >= 0) return;
  return { text: answer, start, choices, dim: 'literal', priority };
}

const cachedTargets = new WeakMap<LawDoc, WeakMap<Unit, QuestionTarget[]>>();

export function questionTargets(law: LawDoc, unit: Unit): QuestionTarget[] {
  let byUnit = cachedTargets.get(law);
  if (!byUnit) {
    byUnit = new WeakMap();
    cachedTargets.set(law, byUnit);
  }
  const cached = byUnit.get(unit);
  if (cached) return cached;
  if (!hasProvisionText(unit) || unit.k === 'pena') return [];
  const authored = (reviewed.get(unit.id) ?? []).flatMap(([answer, ...choices]) => exactTarget(unit, answer, choices, 6) ?? []);
  const extracted = findTargets(unit).filter((target) => target.kind !== 'pena');
  const additional = [...unit.t.matchAll(/[\p{L}][\p{L}-]+/gu)].flatMap((match): Target[] => {
    const choices = [...legalContrastsOf(match[0], unit.t)];
    if (choices.length < 2 || choices.some((choice) => /\d/.test(choice)) || /^(?:pode|podem|poderao?|dois|duas|tres|quatro|cinco|seis|quinze|noventa|metade)$/u.test(fold(match[0]))) return [];
    return [{ text: match[0], start: match.index, dim: 'literal', choices, priority: 1 }];
  });
  const inlineSanction = /(?:^|[.;–:]\s*)(?:Pena\s*[-–:]|reclusão,\s*de |detenção,\s*de )|\b(?:incorre|incorrerá)\s+na\s+pena\s+de\b/iu.exec(unit.t);
  const phrases = phraseTargets(unit.t);
  const candidates = [...authored, ...phrases, ...extracted, ...additional]
    .filter((target) => !inlineSanction || target.start < inlineSanction.index)
    // Palavras genéricas não viram lacuna, salvo quando revisadas manualmente.
    .filter((target) => target.priority === 6 || target.amount || !isGenericTarget(target.text))
    // Uma palavra já coberta por expressão de 2 palavras (ex.: "privada" em "propriedade privada") cede lugar a ela.
    .filter((target) => target.priority === 6 || phrases.includes(target) || !phrases.some((phrase) => overlap(phrase, target) && (target.priority ?? 0) < 3));
  const positions = new Set<string>();
  const targets = candidates.flatMap((target) => {
    const point = `${target.start}:${target.text}`;
    if (!shortAnswer(target.text) || positions.has(point) || (target.priority !== 6 && authored.some((entry) => overlap(entry, target)))) return [];
    const sentenceStart = target.start === 0 || /[.:;]\s*$/u.test(unit.t.slice(0, target.start));
    // Alternativas dos bancos revisados mantêm-se; só se exige a mesma maiúscula/minúscula da resposta.
    const prefix = unit.t.slice(0, target.start);
    const choices = contextualAlternatives(law, target, unit.t).filter((choice) => shortAnswer(choice)
      && (target.priority === 6 || target.amount || agreesWithArticle(prefix, target.text, choice))
      && (sentenceStart || !/^\p{L}/u.test(choice) || /^\p{Lu}/u.test(choice) === /^\p{Lu}/u.test(target.text)));
    if (!choices.length) return [];
    positions.add(point);
    return [{ target, choices }];
  });
  byUnit.set(unit, targets);
  return targets;
}

function sanctionTargets(unit: Unit): QuestionTarget[] {
  const amounts: QuestionTarget[] = findLegalAmounts(unit.t).map((amount) => ({
    target: { text: amount.text, start: amount.start, dim: 'penas', amount, priority: 4 },
    choices: amountAlternatives(amount),
  }));
  const species = /\b(?:reclusão|detenção|prisão simples)\b/iu.exec(unit.t);
  if (species) amounts.unshift({
    target: { text: species[0], start: species.index, dim: 'penas' },
    choices: ['reclusão', 'detenção', 'prisão simples'].filter((kind) => fold(species[0]) !== fold(kind)),
  });
  return amounts.filter(({ target, choices }) => shortAnswer(target.text) && choices.length);
}

const mainTargets = (law: LawDoc, unit: Unit) => unit.k === 'pena' ? sanctionTargets(unit) : questionTargets(law, unit);


// Only the current profile contributes. Keep recent mistakes for spaced practice,
// but avoid rehearsing the same high-frequency term across unrelated provisions.
export class RecentTopics {
  private window: string[][] = [];
  private focus = new Map<string, number>();
  private exposure = new Map<string, number>();
  private shown = new Map<string, number>();
  learn(rows: ReviewRow[], now = Date.now()) {
    const day = 86400000;
    // Rows are newest first. An older miss never takes priority over a later success.
    for (const row of rows) {
      if (!row.unitId || !Number.isFinite(row.at)) continue;
      const age = Math.max(0, (now - row.at) / day);
      const weight = Math.pow(.5, age / 18);
      const terms = row.type === 'cloze-multi' ? (typeof row.expected === 'string' ? row.expected.split(' | ') : []) : [row.target ?? row.expected];
      const given = typeof row.given === 'string' ? row.given.split(' | ') : [];
      terms?.forEach((text, i) => {
        if (typeof text !== 'string' || !text || !shortAnswer(text)) return;
        const key = topicKey(text), id = row.unitId + ':' + key;
        const miss = row.guessed || (!row.correct && (row.type !== 'cloze-multi' || fold(given?.[i] ?? '') !== fold(text)));
        if (!this.focus.has(id)) this.focus.set(id, miss && age >= 1 ? 9 * weight : -6 * weight);
        this.exposure.set(key, (this.exposure.get(key) ?? 0) + weight);
      });
      if (Array.isArray(row.alternatives)) for (const option of row.alternatives) {
        if (typeof option !== 'string') continue;
        const key = normAnswer(option);
        this.shown.set(key, (this.shown.get(key) ?? 0) + weight);
      }
    }
    return this;
  }
  adjust(key: string, unit: string) {
    const focus = this.focus.get(unit + ':' + key) ?? 0;
    return focus - Math.min(9, 3 * Math.log2(1 + (this.exposure.get(key) ?? 0)));
  }
  rotate(options: string[]) {
    const cost = (text: string) => this.shown.get(normAnswer(text)) ?? 0;
    return this.shown.size ? options.sort((a,b) => cost(a) - cost(b)) : options;
  }
  private previous = new Map<string, string[]>();
  constructor(history: Iterable<{ unitId?: string; lastBlanks?: string[] }> = []) {
    for (const { unitId, lastBlanks } of history) {
      if (unitId && Array.isArray(lastBlanks)) this.previous.set(unitId, lastBlanks.filter(t => typeof t === 'string').map(topicKey));
    }
  }
  remember(ex: Pick<Exercise, 'unitId' | 'answer' | 'blanks'>) {
    if (!ex.unitId || !ex.answer || (!ex.blanks && !shortAnswer(ex.answer))) return;
    const keys = ex.blanks?.map(b => topicKey(b.answer)) ?? [topicKey(ex.answer)];
    this.window.push(keys);
    this.previous.set(ex.unitId, keys);
    if (this.window.length > 8) this.window.shift();
  }
  has(key: string, unitId: string) {
    return this.previous.get(unitId)?.includes(key) || this.window.some(row => row.includes(key));
  }
}

const frequency = new WeakMap<Article, Map<string, number>>();
function articleFrequency(art: Article) {
  let counts = frequency.get(art);
  if (counts) return counts;
  counts = new Map<string, number>();
  for (const u of provisionUnits(art)) {
    for (const word of new Set((u.t.match(/[\p{L}-]+/gu) ?? []).map(topicKey))) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  frequency.set(art, counts);
  return counts;
}

const common = /^(?:federal|estadual|municipal|distrital|public[oa]|privad[oa]|servidor|cargo|emprego|direito|social|poder|judicial|administrativ[oa]|administracao|diret[oa]|indiret[oa]|servico|prazo|previst[oa]|estabelecid[oa]|podera|poderao|devera|deverao|podem|pode|deve|devem|concurso publico|cargo efetivo)$/u;
const content = /(?:ções|ção|são|sões|dades?|ências?|âncias?|mentos?|uras?|tudes?|agem|agens|ez|ias?|mente)$/iu;

function ranked(law: LawDoc, art: Article, unit: Unit, seed: string, needed: number, recent?: RecentTopics, dim?: Target['dim']) {
  const r = rng('foco:' + unit.id + ':' + seed);
  const main = mainTargets(law, unit);
  const counts = articleFrequency(art);
  const options = [...main];
  // Os recortes automáticos nunca devem separar o numeral de sua unidade ou do valor por extenso.
  if (unit.k !== 'pena' || !main.some(entry => entry.choices.length >= needed)) {
    for (const entry of contextualTargets(law, art, unit)) {
      if (!main.some(({ target, choices }) => overlap(target, entry.target) && (target.amount || choices.length >= needed))) options.push(entry);
    }
  }
  const scored = options.flatMap((entry, i) => {
    const { target, strong, choices } = entry;
    if (choices.length < needed || (dim && target.dim !== dim)) return [];
    const key = topicKey(target.text);
    const plain = i >= main.length;
    const specific = target.amount || target.priority === 6 || (unit.k === 'pena' && !plain);
    const weak = plain && (!strong || strong < needed);
    const repeated = (counts.get(key) ?? 0) - 1;
    const position = unit.t.slice(0, target.start);
    const citation = /(?:arts?\.|§|n[.°º]|lei)\s*$/iu.test(position);
    const echoed = unit.t.toLowerCase().indexOf(target.text.toLowerCase(), target.start + target.text.length) >= 0
      || position.toLowerCase().includes(target.text.toLowerCase());
    // O sorteio soma menos de 8. Na primeira passagem, ele não deve trocar um limite
    // numérico por uma expressão de prioridade 20. O histórico ainda pode mudar o foco.
    let score = target.amount ? 28 : target.priority === 6 ? 20 : unit.k === 'pena' ? 18
      : plain ? (content.test(target.text) ? 4 : 1) : target.priority === 3 ? 10 : 7;
    if (!specific) {
      if (isGenericTarget(target.text) || citation || (plain && /^(?:\d|[IVXLCDM]+$)/u.test(target.text))) score -= 22;
      if (common.test(key)) score -= 8;
      if (/^(?:deixar|relativ[oa]|diretamente|referid[oa]|decorrente|determinad[oa]|possivel|ulterior|nosso|consequente|qualquer)$/u.test(key)) score -= 7;
      if (key === 'recurso' && !/(?:apelação|agravo|interpos|recorr|tribunal|cabível)/iu.test(unit.t)) score -= 5;
      if (/Distrito\s+$/u.test(position) && key === 'federal') score -= 18;
      if (/^(?:dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cento|mil)$/u.test(fold(target.text))) score -= 18;
      if (['uniao', 'estado', 'municipio', 'distrito', 'constituicao'].includes(key)) score -= 6;
      if (weak) score -= 10;
      if (echoed) score -= 8;
      if (repeated >= 2) score -= Math.min(6, repeated);
      if (recent?.has(key, unit.id)) score -= 11;
      if (choices.length < 2 && target.dim !== 'excecoes') score -= 2;
    }
    const adjustment = recent?.adjust(key, unit.id) ?? 0;
    // Preserve priority of legal deadlines and curated contrasts.
    score += specific ? Math.max(-5, adjustment) : adjustment;
    return [{ entry, score, rank: score + r() * 8 }];
  });
  return scored.sort((a, b) => b.rank - a.rank);
}

function distractors(entry: QuestionTarget, needed: number, r: () => number, recent?: RecentTopics, excluded = new Set<string>()) {
  const pool = entry.choices.filter(c => !excluded.has(normAnswer(c)));
  // Conservar a precedência das alternativas compatíveis e dos valores mais próximos.
  const strong = entry.choices.slice(0, entry.strong ?? entry.choices.length).filter(c => !excluded.has(normAnswer(c)));
  const best = strong.length >= needed ? strong : pool;
  const candidates = best.slice(0, entry.target.amount ? 6 : 7);
  // Manter os dois limites próximos evita que o valor correto seja sempre um extremo.
  if (entry.target.amount) return [...shuffle(candidates.slice(0, 2), r), ...shuffle(candidates.slice(2), r)];
  const mixed = shuffle(candidates, r);
  return recent?.rotate(mixed) ?? mixed;
}

export function pickProvisionTarget(law: LawDoc, art: Article, unit: Unit, choicesNeeded = 1, seed = '', recent?: RecentTopics, dim?: Target['dim']): QuestionTarget | undefined {
  if (!canTrainArticle(art) || !hasProvisionText(unit)) return;
  const top = ranked(law, art, unit, seed, choicesNeeded, recent, dim)[0]?.entry;
  return top ? { ...top, choices: distractors(top, choicesNeeded, rng(unit.id + ':' + seed), recent) } : undefined;
}

function briefStem(art: Article, unit: Unit, target: Target) {
  const [label, before, blank, after] = clozeStem(art, unit, [target]);
  const words = (text: string) => text.match(/\S+/gu) ?? [];
  const head = words(before.t);
  const tail = words(after.t);
  const room = Math.max(12, 36 - words(label.t).length - words(blank.t).length);
  if (head.length + tail.length <= room) return [label, before, blank, after];
  const left = Math.min(head.length, Math.max(Math.floor(room / 3), room - tail.length));
  const right = room - left;
  return [
    label,
    head.length > left ? { t: '… ' + head.slice(-left).join(' ') + ' ' } : before,
    blank,
    tail.length > right ? { t: ' ' + tail.slice(0, right).join(' ') + ' …' } : after,
  ];
}

export function buildMemory(law: LawDoc, art: Article, unit: Unit, stage: number, seed: string, quick = false, recent?: RecentTopics, retryTarget?: string): Exercise | null {
  if (!canTrainArticle(art) || !hasProvisionText(unit)) return null;
  const r = rng(`lacunas:${unit.id}:${seed}`);
  const main = mainTargets(law, unit);
  const chosen: QuestionTarget[] = [];
  const wordCount = (text: string) => text.match(/[\p{L}\d]+/gu)?.length ?? 0;
  const length = wordCount(unit.t);
  const budget = unit.k === 'pena' ? Infinity : Math.max(1, Math.floor(length * 0.4));
  const goal = quick ? 1 : unit.k === 'pena' || length >= 18 ? 3 : 2;
  let hidden = 0;
  const candidates = ranked(law, art, unit, seed, 1, recent);
  if (retryTarget) {
    const index = candidates.findIndex(({ entry }) => entry.target.text === retryTarget);
    if (index > 0) candidates.unshift(...candidates.splice(index, 1));
  }
  for (const { entry, score } of candidates) {
    if (chosen.length >= goal) break;
    const { target } = entry;
    const size = wordCount(target.text);
    // É melhor manter o contexto visível do que completar a cota com palavras de apoio.
    if (chosen.length && (score < 5 || hidden + size > budget)) continue;
    if (chosen.length === 2 && score < 15 && r() < 0.45) break;
    if (chosen.some(other => overlap(other.target, target) || topicKey(other.target.text) === topicKey(target.text))) continue;
    const group = [...chosen, entry];
    const answers = new Set(group.map(e => normAnswer(e.target.text)));
    if (group.some(e => !e.choices.some(c => !answers.has(normAnswer(c))))) continue;
    chosen.push(entry);
    hidden += size;
  }
  if (!chosen.length) return null;
  const dim = unit.k === 'pena' ? 'penas' : main.length && main.every(({ target }) => target.dim === 'prazos') ? 'prazos' : 'literal';
  const key = `L:${unit.id}:${dim}`;
  const base = { key, lawId: law.id, articleId: art.id, unitId: unit.id, dim: dim as Target['dim'], family: 'literal' as const,
    stage, where: whereOf(law, art, unit), priority: chosen[0].target.priority ?? 1 };
  if (quick) {
    const [{ target }] = chosen;
    const choices = distractors(chosen[0], 1, r, recent);
    const options = shuffle([{ id: 'ok', text: target.text, correct: true },
      ...choices.slice(0, 3).map((text, i) => ({ id: `d${i}`, text, correct: false }))], r);
    return { ...base, stem: briefStem(art, unit, target), kind: 'cloze-mc', prompt: literalPrompt(target), answer: target.text, options, expectedMs: 10_000 };
  }
  chosen.sort((a, b) => a.target.start - b.target.start);
  const stem = clozeStem(art, unit, chosen.map(({ target }) => target));
  const answers = new Set(chosen.map(({ target }) => normAnswer(target.text)));
  const blanks = chosen.map(entry => ({
    answer: entry.target.text,
    options: shuffle([entry.target.text, ...distractors(entry, 1, r, recent, answers).slice(0, 4)], r),
  }));
  return { ...base, stem, context: unitContext(art, unit), kind: 'cloze-multi', blanks,
    prompt: unit.k === 'pena' ? 'Complete os elementos da sanção.' : prompts[Math.floor(r() * prompts.length)], answer: blanks.map(({ answer }) => answer).join(' | '),
    expectedMs: blanks.length * 12_000 };
}

export function buildPenaltyQuestion(law: LawDoc, art: Article, unit: Unit, seed: string): Exercise | null {
  return unit.k === 'pena' ? buildMemory(law, art, unit, 1, seed) : null;
}

export function buildProvisionTyped(law: LawDoc, art: Article, unit: Unit, stage: number, seed = '', recent?: RecentTopics, dim?: Target['dim']): Exercise | null {
  const pick = pickProvisionTarget(law, art, unit, 1, seed, recent, dim);
  if (!pick) return null;
  const { target } = pick;
  return { key: `L:${unit.id}:${target.dim}`, kind: 'cloze-type', family: 'literal', dim: target.dim,
    lawId: law.id, articleId: art.id, unitId: unit.id, where: whereOf(law, art, unit), stage,
    prompt: literalPrompt(target), stem: clozeStem(art, unit, [target]), context: unitContext(art, unit),
    answer: target.text, expectedMs: 25_000, priority: target.priority };
}

export function buildGuidedRead(law: LawDoc, art: Article, checks?: Exercise[]) {
  const focus = checks?.flatMap(ex => ex.unitId && ex.answer ? [{ unitId: ex.unitId, text: ex.answer }] : []) ?? provisionUnits(art).flatMap((unit) => {
    const pick = pickProvisionTarget(law, art, unit);
    return pick ? [{ unitId: unit.id, text: pick.target.text }] : [];
  });
  return { ...buildRead(law, art), prompt: focus.length
    ? 'Leia o artigo e repare nos pontos destacados.'
    : 'Leia o artigo e identifique a regra e a quem ela se aplica.',
    readingFocus: focus, expectedMs: Math.max(15_000, Math.min(100_000, art.units.reduce((sum, unit) => sum + unit.t.length, 0) * 55)) };
}
