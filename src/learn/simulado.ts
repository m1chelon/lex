import { timeSlice } from './yield';
import { examCards, examReviews, isExam } from './examHistory';
import { validOptions } from './validExercise';
// Simulados: lei seca (5 alternativas), Certo/Errado (estilo CEBRASPE) e casos (estilo FGV).
import type { Article, LawDoc, Unit } from '../core/types';
import { coverage, ensureLaws, getArticle } from '../data/corpus';
import { db, DIMS, kvGet, type Dim } from '../data/db';
import { unitContext, unitPath, type Exercise } from './generators';
import { buildCaseForProvision, buildCaseIdentify, provisionOptions } from './cases';
import { CASE_BANK } from '../content/lawCases';
import { RecentTopics, pickProvisionTarget, questionTargets } from './lawQuestions';
import { provisionUnits } from './provisions';
import type { Mutation } from './mutations';
import { practiceHistory, scopeArticles, scopeLaws, conceptExercise, conceptInScope, type SessionConfig } from './session';
import { areaLaws, EDITAL_TJMS, EDITAL_TJDFT, type AreaId } from '../core/areas';
import { EDITAL } from '../core/sources';
import { topicoLabel } from './plan';
import { loadCalibration, recordAnswer } from './scheduler';
import { fold, normAnswer, hashStr, rng, shuffle } from './text';
import { buildAssertivas, cebraspeTraps, naNorma, statementOf } from './bancas';
import { doctrineExamQuestions } from './doctrineCourses';

export type Estilo = 'leiseca' | 'cebraspe' | 'fgv';
export interface SimOption { id: string; text: string; correct: boolean; why?: string }
export interface Questao {
  id: string; estilo: Estilo; lawId?: string; articleId?: string; unitId?: string; conceptId?: string;
  where?: string; enunciado: string; contexto?: string; contextoLegal?: string; explicacao?: string; texto?: string;
  disciplina?: string; bloco?: string;
  /** Questão vinda de um curso (Português, Informática): chave do cartão no curso, para revisão conjunta. */
  doctrineKey?: string; doctrineCourse?: string;
  options?: SimOption[]; ce?: 'C' | 'E'; mutation?: Mutation; officialText?: string; target?: string; dim?: Dim;
}
export interface Simulado {
  id: string; estilo: Estilo; area?: AreaId; edital?: 'tjsp' | 'tjms' | 'tjdft'; n: number; tempoMin: number | null; createdAt: number; title: string;
  scopeKey?: string;
  timeByQuestion?: Record<string, number>;
  position?: number; questoes: Questao[]; respostas: Record<string, string>; finishedAt?: number; startedAt: number;
}

export const EDITAL_SIMULADO = {
  tjsp: {
    title: 'TJSP · Português, Direito e Informática',
    detail: '16 de Língua Portuguesa, 30 de Direito e 9 de Informática, como na distribuição da última prova. Atualidades, Matemática, Raciocínio Lógico e redação ficam fora deste treino.',
    url: EDITAL.url,
    blocks: [
      { id: 'I', label: 'Língua Portuguesa', n: 16, minimum: 8, course: 'portugues' },
      { id: 'II', label: 'Conhecimentos em Direito', n: 30, minimum: 15 },
      { id: 'III', label: 'Conhecimentos Gerais · Informática', n: 9, minimum: null, course: 'informatica' },
    ],
  },
  tjdft: {
    title: 'TJDFT · Analista — treino por blocos',
    detail: '10 de Português, 10 de legislação básica e 40 de Direito; questões próprias do LEX, não uma reprodução da prova de 2022. O treino inclui normas históricas e exclui a discursiva.',
    url: EDITAL_TJDFT.url,
    blocks: [
      { id: 'Português', label: 'Língua Portuguesa', n: 10, minimum: null, course: 'portugues' },
      { id: 'Conhecimentos Básicos', label: 'Ética e normas internas disponíveis', n: 10, minimum: null },
      { id: 'Conhecimentos Específicos', label: 'Conhecimentos Específicos', n: 40, minimum: 20 },
    ],
  },
  tjms: {
    title: 'TJMS · Blocos jurídicos',
    detail: '5 de Noções de Legislação e 40 de Conhecimentos Específicos. Português e conteúdos sem banco próprio ficam fora.',
    url: EDITAL_TJMS.url,
    blocks: [
      { id: 'Conhecimentos Básicos', label: 'Noções de Legislação', n: 5, minimum: null },
      { id: 'Conhecimentos Específicos', label: 'Conhecimentos Específicos', n: 40, minimum: 20 },
    ],
  },
} as const;

export const editalQuestionCount = (area: 'tjsp' | 'tjms' | 'tjdft') => EDITAL_SIMULADO[area].blocks.reduce((total, block) => total + block.n, 0);

const L = 'ABCDE';

const substantiveContrasts = new Set([
  'vedado', 'vedada', 'vedados', 'vedadas', 'permitido', 'permitida', 'permitidos', 'permitidas',
  'maioria absoluta', 'maioria simples', 'unanimidade', 'dias uteis', 'dias corridos',
  'exclusivamente', 'preferencialmente', 'obrigatoriamente', 'facultativamente',
  'cumulativamente', 'alternativamente', 'superior', 'inferior', 'superiores', 'inferiores',
  'dolo', 'culpa', 'doloso', 'culposo', 'dolosa', 'culposa', 'citacao', 'intimacao',
  'tutela antecipada', 'tutela cautelar', 'tutela da evidencia', 'agravo de instrumento', 'agravo interno',
]);

function alternativesForRule(law: LawDoc, unit: Unit, seed: string, meaningOnly = false): Mutation[] {
  const r = rng(seed);
  return shuffle(questionTargets(law, unit), r)
    .filter(({ target }) => !meaningOnly || target.amount || target.kind === 'excecao' || substantiveContrasts.has(fold(target.text)))
    .sort((a, b) => (b.target.priority ?? 0) - (a.target.priority ?? 0))
    .flatMap(({ target, choices }) => shuffle(choices.slice(0, 6), r).slice(0, 4).map((to) => ({
      text: unit.t.slice(0, target.start) + to + unit.t.slice(target.start + target.text.length),
      from: target.text, to, dim: target.dim, kind: 'sentido',
      note: `A redação oficial usa “${target.text}” neste ponto.`,
    })));
}

function qLeiSeca(law: LawDoc, art: Article, u: Unit, seed: string, recent: RecentTopics): Questao | null {
  const r = rng(seed);
  const where = `${law.short}, ${unitPath(art, u)}`;
  const base = { estilo: 'leiseca' as const, lawId: law.id, articleId: art.id, unitId: u.id, where, officialText: u.t,
    contextoLegal: unitContext(art, u).map(({ t }) => t).join('').trim() || undefined };
  const primary = pickProvisionTarget(law, art, u, 4, seed, recent);
  if (u.t.length <= 360 && (!primary || (!primary.target.amount && r() < 0.65))) {
    const changes = [...new Map(alternativesForRule(law, u, seed).filter(change => normAnswer(change.text) !== normAnswer(u.t)).map((change) => [normAnswer(change.text), change])).values()];
    if (changes.length >= 4) {
      const wrong = shuffle(changes, r).slice(0, 4).map((change, i) => ({ id: `m${i}`, text: change.text, correct: false, why: change.note }));
      const options = shuffle([{ id: 'ok', text: u.t, correct: true, why: 'Corresponde à regra legal.' }, ...wrong], r);
      return { ...base, id: `S:${u.id}:A`, enunciado: `Assinale a alternativa que reproduz a redação do dispositivo indicado ${naNorma(law.short)}.`, options };
    }
  }
  if (!primary || (primary.strong ?? 4) < 4) {
    const excerpts = provisionOptions(law, art, u, seed);
    if (excerpts) return { ...base, id: 'S:' + u.id + ':A', enunciado: 'Qual trecho corresponde a ' + where + '?', options: excerpts };
  }
  if (!primary) return null;
  const { target, choices } = primary;
  const texto = u.t.slice(0, target.start) + '________' + u.t.slice(target.start + target.text.length);
  const options = shuffle([
    { id: 'ok', text: target.text, correct: true, why: 'É a redação do dispositivo.' },
    ...choices.slice(0, 4).map((text, i) => ({ id: `d${i}`, text, correct: false, why: `Neste trecho, ${where} emprega “${target.text}”, em lugar de “${text}”.` })),
  ], r);
  return { ...base, id: `S:${u.id}:B:${target.dim}`, enunciado: 'Qual alternativa completa a regra legal?', texto, options, target: target.text, dim: target.dim };
}

function qCebraspe(law: LawDoc, art: Article, u: Unit, seed: string, recent: RecentTopics): Questao | null {
  const r = rng(seed);
  // Alterna as armadilhas típicas da banca (modal, proibição, ressalva) com as trocas de prazo e termo.
  const traps = shuffle(cebraspeTraps(u), r);
  const rule = alternativesForRule(law, u, seed, true);
  const changes = traps.length && (!rule.length || r() < 0.5) ? [...traps, ...rule] : [...rule, ...traps];
  const change = changes[0];
  // Uma troca puramente lexical pode preservar o sentido da proposição.
  if (!change || /:\s*$/.test(u.t)) {
    const pick = pickProvisionTarget(law, art, u, 1, seed, recent);
    if (!pick) return null;
    const altered = r() < 0.5;
    const {target, choices} = pick;
    const replacement = choices[0];
    const wording = u.t.slice(0, target.start) + replacement + u.t.slice(target.start + target.text.length);
    return { id: `S:${u.id}:CE`, estilo: 'cebraspe', lawId: law.id, articleId: art.id, unitId: u.id,
      where: `${law.short}, ${unitPath(art, u)}`,
      enunciado: 'Julgue se a transcrição do trecho indicado preserva a redação oficial.',
      texto: altered ? wording : u.t, ce: altered ? 'E' : 'C', officialText: u.t,
      target: target.text, dim: target.dim, explicacao: altered
        ? `A transcrição substituiu “${target.text}” por “${replacement}”.`
        : 'O trecho corresponde à redação oficial reproduzida abaixo.' };
  }
  const changed = r() < 0.5;
  return { id: `S:${u.id}:CE`, estilo: 'cebraspe', lawId: law.id, articleId: art.id, unitId: u.id,
    where: `${law.short}, ${unitPath(art, u)}`,
    // Como no CEBRASPE, o item é uma proposição completa: incisos e alíneas trazem o texto que os introduz.
    enunciado: `Com base ${naNorma(law.short)}, julgue o item a seguir.`, texto: statementOf(art, u, changed ? change.text : u.t), ce: changed ? 'E' : 'C',
    mutation: changed ? change : undefined, officialText: u.t, target: change.from, dim: change.dim,
  };
}

async function simulationHistory(area?: AreaId) {
  const cards = isExam(area)
    ? [...examCards((await examReviews(area)).filter(row => row.mode === 'simulado')).values()]
    : await db.cards.where('type').equals('simulado').toArray();
  const studied = new Set(cards.flatMap(({ unitId, fsrs }) => unitId && fsrs.reps ? [unitId] : []));
  return { studied, recent: await practiceHistory(cards, area) };
}

async function collectQuestions(cfg: SessionConfig, estilo: Estilo, n: number, seed: number, excluded = new Set<string>(), fiveChoices = false,
  history?: Awaited<ReturnType<typeof simulationHistory>>) {
  const r = rng(seed);
  const [arts, { studied, recent }] = await Promise.all([
    scopeArticles({ ...cfg, order: 'misturado' }, seed),
    history ?? simulationHistory(cfg.area),
  ]);
  const qs: Questao[] = [];
  const used = new Set(excluded);
  const add = (question: Questao) => {
    if (used.has(question.id) || (fiveChoices && question.options?.length !== 5)) return false;
    used.add(question.id);
    recent.remember({ unitId: question.unitId, answer: question.target });
    qs.push(question);
    return true;
  };
  const casesByArt = new Map<string, typeof CASE_BANK[number]>();
  {
    const laws = new Set(scopeLaws(cfg));
    const scopedArticles = new Set(arts);
    for (const c of shuffle(CASE_BANK.filter((c) => conceptInScope(c, cfg, laws, scopedArticles)), r)) {
      const article = c.refs.map((ref) => `${ref.law}.${ref.art}`).find((id) => scopedArticles.has(id));
      if (article && !casesByArt.has(article)) casesByArt.set(article, c);
    }
  }
  const yieldIfBusy = timeSlice();
  const groups: { law: LawDoc; art: Article; units: Unit[] }[] = [];
  for (const id of arts) {
    if (groups.length % 128 === 0) await yieldIfBusy();
    const hit = getArticle(id);
    if (hit) groups.push({ ...hit, units: shuffle(provisionUnits(hit.art), r) });
  }
  for (const seen of [false, true]) {
    let round = groups.flatMap(({ law, art, units }) => {
      const eligible = units.filter(({ id }) => studied.has(id) === seen);
      return eligible.length ? [{ law, art, units: eligible.values(), ordered: false }] : [];
    });
    while (round.length && qs.length < n) {
      const next = [] as typeof round;
      for (const group of round) {
        if (qs.length >= n) break;
        await yieldIfBusy();
        const { law, art } = group;
        if (!group.ordered) {
          group.units = [...group.units].map((unit) => ({
            unit, priority: casesByArt.has(art.id) && unit.k === 'caput' ? Infinity : Math.max(unit.k === 'pena' ? -1 : 0, ...questionTargets(law, unit).map(({ target }) => target.priority ?? 0)),
          })).sort((a, b) => b.priority - a.priority).map(({ unit }) => unit).values();
          group.ordered = true;
        }
        const step = group.units.next();
        if (step.done) continue;
        const unit = step.value;
        const s = `${seed}:${unit.id}`;
        const concept = unit.k === 'caput' ? casesByArt.get(art.id) : undefined;
        const ref = { lawId: law.id, articleId: art.id, unitId: unit.id, officialText: unit.t, where: `${law.short}, ${unitPath(art, unit)}` };
        if (estilo === 'cebraspe' && concept && rng(s)() < 0.6) {
          const choices = concept.opcoes;
          const answer = choices.find(option => option.correta)!;
          const proposed = rng(s + ':veredito')() < 0.5 ? answer : shuffle(choices.filter(option => !option.correta), r)[0];
          add({ ...ref, id: `S:CE:${concept.id}`, estilo, contexto: concept.situacao,
            enunciado: 'Julgue se a resposta proposta resolve corretamente a situação apresentada.',
            texto: concept.pergunta + '\n\nResposta proposta: ' + proposed.texto,
            ce: proposed.correta ? 'C' : 'E', dim: 'aplicacao',
            officialText: art.units.filter(u => !u.rev).map(u => u.lab + ' ' + u.t).join('\n'),
            explicacao: answer.porque });
        } else if (estilo === 'fgv' || (estilo === 'leiseca' && concept && rng(s + ':aplicar')() < 0.35 && !used.has(`S:C:${concept.id}`))) {
          const authoredId = concept && `S:C:${concept.id}`;
          if (concept && authoredId && !used.has(authoredId) && (!fiveChoices || concept.opcoes.length === 5)) {
            add({ ...ref, id: authoredId, estilo, conceptId: concept.id, enunciado: concept.pergunta, contexto: concept.situacao,
              options: conceptExercise(concept, s).options! });
          } else {
            // Cerca de um terço das questões no formato de assertivas (I, II e III), comum na FGV e na VUNESP.
            const assertivas = rng(`${s}:formato`)() < 0.34 ? buildAssertivas(law, art, unit, s) : null;
            const identify = unit.k === 'caput' && law.id === 'cp' ? buildCaseIdentify(law, art, s) : null;
            const ex = assertivas ? null : identify ?? buildCaseForProvision(law, art, unit, s, recent);
            if (assertivas) add({ ...ref, id: assertivas.id, estilo, dim: 'aplicacao', enunciado: assertivas.enunciado,
              texto: assertivas.texto, officialText: assertivas.officialText, options: assertivas.options });
            else if (ex) add({ ...ref, id: `S:${ex.key}`, estilo, dim: ex.dim, target: ex.answer === unit.t ? undefined : ex.answer, enunciado: ex.prompt,
              contexto: ex.context?.map((c) => c.t).join(' '), texto: ex.stem.map((c) => c.t).join(''), options: ex.options });
          }
        } else {
          const q = estilo === 'cebraspe' ? qCebraspe(law, art, unit, s, recent) : qLeiSeca(law, art, unit, s, recent);
          if (q) add(q);
        }
        next.push(group);
      }
      round = next;
    }
  }
  return shuffle(qs, r).slice(0, n);
}

function tagDisciplines(questions: Questao[], area: AreaId | undefined, focus: string) {
  if (!area || area === 'geral') return questions;
  const cov = coverage(area);
  const topic = focus.startsWith('topico:') ? focus.slice(7) : focus.startsWith('topic-law:') ? focus.split(':').slice(2).join(':') : undefined;
  const items = topic ? cov.items.filter((item) => item.req.topico === topic) : cov.items;
  return questions.map((q) => {
    const id = q.articleId ?? CASE_BANK.find((concept) => concept.id === q.conceptId)?.refs.map((ref) => `${ref.law}.${ref.art}`).find((ref) => cov.byArticle.has(ref));
    if (!id) return q;
    const req = items.find((item) => cov.byArticle.get(id)?.includes(item.req.id))?.req;
    return req ? { ...q, disciplina: req.topico, bloco: req.bloco } : q;
  });
}

function createSimulado(estilo: Estilo, n: number, tempoMin: number | null, questoes: Questao[], area?: AreaId, edital?: Simulado['edital']): Simulado {
  const now = Date.now();
  return { id: `sim${now}-${Math.random().toString(36).slice(2, 7)}`, estilo, area, edital, n, tempoMin, createdAt: now, startedAt: now, title: edital ? EDITAL_SIMULADO[edital].title : '', questoes, respostas: {} };
}

export async function gerarSimulado(cfg: SessionConfig, estilo: Estilo, n: number, tempoMin: number | null): Promise<Simulado> {
  const questions = await collectQuestions(cfg, estilo, n, hashStr(`${Date.now()}`));
  const sim = createSimulado(estilo, n, tempoMin, tagDisciplines(questions, cfg.area, cfg.focus), cfg.area);
  sim.scopeKey = JSON.stringify([cfg.focus, [...new Set(cfg.articleIds)].sort(), cfg.startArticleId ?? '']);
  if (sim.questoes.length) await saveSimulado(sim);
  return sim;
}

export async function gerarSimuladoEdital(area: 'tjsp' | 'tjms' | 'tjdft', tempoMin: number | null): Promise<Simulado> {
  await ensureLaws(areaLaws(area));
  const seed = hashStr(`edital:${area}:${Date.now()}`);
  const used = new Set<string>();
  const cov = coverage(area);
  const questoes: Questao[] = [];
  const history = await simulationHistory(area);
  for (const block of EDITAL_SIMULADO[area].blocks) {
    if ('course' in block && block.course) {
      const disciplina = block.course === 'portugues' ? 'Língua Portuguesa' : 'Informática';
      const items = await doctrineExamQuestions(block.course, block.n, String(seed), undefined, area);
      questoes.push(...items.map((item): Questao => ({
        id: `S:${item.key}`, estilo: 'leiseca', enunciado: item.prompt, options: item.options,
        doctrineKey: item.key, doctrineCourse: block.course, disciplina, bloco: block.id, where: item.module,
      })));
      continue;
    }
    const topics = new Map<string, Set<string>>();
    const blockQuestions: Questao[] = [];
    for (const item of cov.items) {
      if (item.req.bloco !== block.id || !item.articles.length) continue;
      const ids = topics.get(item.req.topico) ?? new Set<string>();
      item.articles.forEach((id) => ids.add(id));
      topics.set(item.req.topico, ids);
    }
    const shuffledTopics = shuffle([...topics], rng(`${seed}:${block.id}`));
    const practice = async (disciplina: string, ids: Set<string>, n: number, cases: boolean) => {
      if (!n) return;
      const cfg: SessionConfig = { area, focus: `topico:${disciplina}`, minutes: 0, mode: 'provar', articleIds: [...ids] };
      const scopeSeed = hashStr(`${seed}:${disciplina}:${blockQuestions.length}`);
      const save = (questions: Questao[]) => questions.forEach((q) => {
        used.add(q.id);
        blockQuestions.push({ ...q, disciplina, bloco: block.id });
      });
      const before = blockQuestions.length;
      if (cases && n >= 3) save(await collectQuestions(cfg, 'fgv', Math.floor(n / 3), scopeSeed, used, true, history));
      save(await collectQuestions(cfg, 'leiseca', n - (blockQuestions.length - before), scopeSeed, used, true, history));
    };
    for (const [idx, [topic, ids]] of shuffledTopics.entries()) {
      const n = Math.floor(block.n / topics.size) + (idx < block.n % topics.size ? 1 : 0);
      await practice(topic, ids, n, (area === 'tjms' || area === 'tjdft') && block.id === 'Conhecimentos Específicos');
    }
    for (const [topic, ids] of shuffledTopics) {
      if (blockQuestions.length >= block.n) break;
      await practice(topic, ids, block.n - blockQuestions.length, false);
    }
    questoes.push(...shuffle(blockQuestions, rng(`${seed}:ordem:${block.id}`)));
  }
  const sim = createSimulado('leiseca', editalQuestionCount(area), tempoMin, questoes, area, area);
  const complete = EDITAL_SIMULADO[area].blocks.every((block) => questoes.filter((q) => q.bloco === block.id).length === block.n);
  if (complete) await saveSimulado(sim);
  return sim;
}

export function desempenhoDisciplinas(s: Simulado) {
  const groups = new Map<string, { topic: string; label: string; certas: number; erradas: number; branco: number; total: number }>();
  for (const q of s.questoes) {
    if (!q.disciplina) continue;
    const group = groups.get(q.disciplina) ?? { topic: q.disciplina, label: topicoLabel(q.disciplina), certas: 0, erradas: 0, branco: 0, total: 0 };
    const answer = s.respostas[q.id];
    const correct = isSimuladoAnswerCorrect(q, answer);
    group.total++;
    if (!answer) group.branco++;
    else if (correct) group.certas++;
    else group.erradas++;
    groups.set(q.disciplina, group);
  }
  const loss = (group: { erradas: number; branco: number }) => group.erradas * (s.estilo === 'cebraspe' ? 2 : 1) + group.branco;
  return [...groups.values()].sort((a, b) => loss(b) - loss(a) || a.certas / a.total - b.certas / b.total);
}

export function isSimuladoAnswerCorrect(question: Questao, answer: string | undefined) {
  if (!answer) return false;
  return question.estilo === 'cebraspe' ? answer === question.ce
    : !!question.options?.some((option) => option.id === answer && option.correct);
}

function simuladoDimension(question: Questao): Dim {
  if (question.dim) return question.dim;
  if (question.conceptId) return 'conceitual';
  if (question.estilo === 'fgv') return 'aplicacao';
  const [, , format, dimension] = question.id.split(':');
  return format === 'B' && (dimension === 'prazos' || dimension === 'penas' || dimension === 'excecoes') ? dimension : 'literal';
}

export function previousSimulado(s: Simulado, history: Simulado[]) {
  // Provas antigas sem identificação do recorte não permitem uma comparação segura.
  if (!s.edital && !s.scopeKey) return;
  return history.filter(p => p.id !== s.id && p.finishedAt && p.finishedAt <= s.startedAt
    && p.area === s.area && p.edital === s.edital && p.estilo === s.estilo
    && p.scopeKey === s.scopeKey && p.questoes.length === s.questoes.length)
    .sort((a,b) => b.finishedAt! - a.finishedAt!)[0];
}

export function simuladoErrors(s: Simulado): Exercise[] {
  return simuladoReview(s, 'errors');
}

export function simuladoReview(s: Simulado, filter: 'errors' | 'blank' | { topic: string }): Exercise[] {
  return s.questoes.flatMap((question): Exercise[] => {
    const given = s.respostas[question.id];
    if (isSimuladoAnswerCorrect(question, given)) return [];
    if (typeof filter === 'object' ? question.disciplina !== filter.topic
      : filter === 'errors' ? !given : !!given) return [];
    const ce = question.estilo === 'cebraspe';
    const options = ce ? (['C', 'E'] as const).map((id) => ({
      id, text: id === 'C' ? 'Certo' : 'Errado', correct: id === question.ce,
      why: question.explicacao ?? question.mutation?.note,
    })) : question.options ?? [];
    const correct = options.find((option) => option.correct);
    if (!correct) return [];
    if (question.doctrineKey && question.doctrineCourse) {
      return [{ key: question.doctrineKey, kind: 'doctrine', family: 'interpretacao', dim: 'conceitual', prompt: question.enunciado,
        stem: [], options, answer: correct.text, expectedMs: 30_000, stage: 1, where: question.where,
        doctrine: { courseId: question.doctrineCourse, module: question.where ?? '', source: '', pages: '' } } satisfies Exercise];
    }
    const expected = correct.text;
    const text = question.texto ?? '';
    const blank = text.indexOf('________');
    const cloze = question.estilo === 'leiseca' && blank >= 0 && question.id.split(':')[2] === 'B';
    const context = [question.contexto, question.contextoLegal].filter(Boolean).join('\n\n');
    return [{
      key: question.conceptId ? `C:${question.conceptId}` : question.id,
      kind: ce ? 'ce' : cloze ? 'cloze-mc' : question.estilo === 'fgv' && question.contexto ? 'case' : 'mc5',
      dim: simuladoDimension(question), family: question.estilo === 'fgv' ? 'interpretacao' : 'literal',
      lawId: question.lawId, articleId: question.articleId, unitId: question.unitId, conceptId: question.conceptId,
      where: question.estilo === 'fgv' ? undefined : question.where,
      prompt: question.enunciado, context: context ? [{ t: context }] : undefined,
      stem: cloze ? [{ t: text.slice(0, blank) }, { t: expected, blank: true }, { t: text.slice(blank + 8) }] : text ? [{ t: text }] : [],
      answer: expected, options, altered: question.mutation,
      expectedMs: 30_000, stage: 1,
    } satisfies Exercise];
  });
}


function simuladoIds(saved: unknown) {
  return [...new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [])];
}

export async function saveSimulado(s: Simulado) {
  await db.transaction('rw', db.kv, async () => {
    const key = `sim:${s.id}`;
    if (await db.kv.get(key)) return;
    await db.kv.put({ key, value: s });
    const list = simuladoIds((await db.kv.get('simulados'))?.value);
    // Não descartar o acesso a uma prova em andamento ao criar a 31ª prova.
    if (!list.includes(s.id)) await db.kv.put({ key: 'simulados', value: [s.id, ...list] });
  });
}

export function simuladoDeadline(s: Simulado) {
  return s.tempoMin && s.tempoMin > 0 ? s.startedAt + s.tempoMin * 60_000 : null;
}

type SimuladoProgress = { position: number } | { questionId: string; optionId: string; displayed?: string };
export interface QuestionTime { questionId: string; ms: number }

function withTime(s: Simulado, elapsed?: QuestionTime) {
  if (!elapsed || !Number.isFinite(elapsed.ms) || elapsed.ms <= 0
      || !s.questoes.some(q => q.id === elapsed.questionId)) return s;
  const times = s.timeByQuestion ?? {};
  const ms = (times[elapsed.questionId] ?? 0) + Math.round(elapsed.ms);
  return { ...s, timeByQuestion: { ...times, [elapsed.questionId]: ms } };
}

function validOption(question: Questao, optionId: string) {
  return question.estilo === 'cebraspe' ? optionId === 'C' || optionId === 'E'
    : question.options?.some((option) => option.id === optionId);
}

export async function updateSimulado(id: string, change: SimuladoProgress | null, elapsed?: QuestionTime) {
  const at = Date.now();
  return db.transaction('rw', db.kv, async () => {
    const key = `sim:${id}`;
    const saved = await loadSimulado(id);
    if (!saved || saved.finishedAt) return;
    const current = withTime(saved, elapsed);
    if (!change) {
      if (current !== saved) await db.kv.put({ key, value: current });
      return;
    }
    const deadline = simuladoDeadline(current);
    if (deadline !== null && at >= deadline) {
      if (current !== saved) await db.kv.put({ key, value: current });
      return;
    }
    if ('position' in change) {
      const { position } = change;
      if (!Number.isInteger(position) || position < 0 || position >= current.questoes.length) return;
      await db.kv.put({ key, value: { ...current, position } });
      return;
    }
    const { questionId, optionId } = change;
    const question = current.questoes.find((item) => item.id === questionId);
    if (!question || !validOption(question, optionId)) return;
    const previous = current.respostas[questionId] ?? '';
    // Dois cliques sobre a mesma tela não devem desmarcar a resposta recém-gravada.
    if (change.displayed !== undefined && change.displayed !== previous) {
      if (current !== saved) await db.kv.put({ key, value: current });
      return previous === optionId ? undefined : 'conflict' as const;
    }
    const value = previous === optionId ? '' : optionId;
    await db.kv.put({ key, value: { ...current, respostas: { ...current.respostas, [questionId]: value } } });
    return undefined;
  });
}

export async function finishSimulado(id: string, elapsed?: QuestionTime): Promise<Simulado> {
  try {
    return await db.transaction('rw', db.kv, db.cards, db.reviews, async () => {
      const existing = await loadSimulado(id);
      if (!existing) throw new Error('Simulado indisponível');
      if (existing.finishedAt) return existing;
      const result = { ...withTime(existing, elapsed), finishedAt: Date.now() };
      // Duas abas podem medir o mesmo intervalo. O crédito total nunca ultrapassa o tempo da prova.
      const available = Math.max(0, Math.min(result.finishedAt, simuladoDeadline(result) ?? Infinity) - result.startedAt);
      const measured = result.questoes.reduce((sum, q) => sum + (result.respostas[q.id] ? result.timeByQuestion?.[q.id] ?? 0 : 0), 0);
      const scale = measured > available ? available / measured : 1;
      for (const question of result.questoes) {
        const given = result.respostas[question.id];
        if (!given) continue;
        const answer = question.options?.find((option) => option.correct);
        const [, , format] = question.id.split(':');
        await recordAnswer({
          exam:result.edital ?? result.area, subject:question.disciplina, cardId: question.doctrineKey ?? (question.conceptId ? `C:${question.conceptId}` : question.id),
          base: question.doctrineKey ? { dim: 'conceitual', type: 'doctrine' }
            : { articleId: question.articleId, unitId: question.unitId, conceptId: question.conceptId, dim: simuladoDimension(question), type: 'simulado' },
          correct: isSimuladoAnswerCorrect(question, given),
          ms: Math.floor((result.timeByQuestion?.[question.id] ?? 0) * scale), expectedMs: 60000, mode: 'simulado', type: 'simulado',
          given: question.estilo === 'cebraspe' ? given : question.options?.find((option) => option.id === given)?.text,
          alternatives: question.options?.filter(o => !o.correct && o.text.length <= 80).map(o => o.text),
          expected: question.estilo === 'cebraspe' ? question.ce : answer?.text, target: question.target ?? question.mutation?.from ?? (format === 'B' ? answer?.text : undefined),
        });
      }
      await db.kv.put({ key: `sim:${id}`, value: result });
      return result;
    });
  } catch (error) {
    await loadCalibration();
    throw error;
  }
}

export function readSavedSimulado(value: unknown, id: string): Simulado | null {
  const saved = value as Simulado | null;
  if (!saved || saved.id !== id || !Array.isArray(saved.questoes) || !saved.questoes.length || !saved.respostas || typeof saved.respostas !== 'object'
    || !['leiseca','cebraspe','fgv'].includes(saved.estilo) || (saved.title != null && typeof saved.title !== 'string')
    || (saved.scopeKey != null && typeof saved.scopeKey !== 'string')
    || Array.isArray(saved.respostas) || !Number.isFinite(saved.startedAt)
    || (saved.tempoMin != null && (!Number.isFinite(saved.tempoMin) || saved.tempoMin < 0))
    || (saved.area !== undefined && !['tjsp','tjms','tjdft','geral'].includes(saved.area))
    || (saved.finishedAt != null && (!Number.isFinite(saved.finishedAt) || saved.finishedAt < saved.startedAt || saved.finishedAt <= 0))
    || (saved.edital !== undefined && saved.edital !== 'tjsp' && saved.edital !== 'tjms' && saved.edital !== 'tjdft')) return null;
  const ids = new Set<string>();
  const respostas: [string, string][] = [];
  const times: [string, number][] = [];
  for (const question of saved.questoes) {
    if (!question || typeof question.id !== 'string' || !question.id.trim() || typeof question.enunciado !== 'string' || !question.enunciado.trim() || ids.has(question.id)) return null;
    if (![question.lawId, question.articleId, question.unitId, question.conceptId, question.explicacao, question.where, question.bloco, question.contexto, question.contextoLegal, question.texto, question.disciplina, question.officialText, question.target,
      question.doctrineKey, question.doctrineCourse,
      question.mutation?.note, question.mutation?.from, question.mutation?.to]
      .every((text) => text == null || typeof text === 'string')) return null;
    if (question.dim != null && !DIMS.some(({ id }) => id === question.dim)) return null;
    if (question.estilo === 'cebraspe') {
      if (question.ce !== 'C' && question.ce !== 'E') return null;
    } else if ((question.estilo !== 'leiseca' && question.estilo !== 'fgv') || !validOptions(question.options)) return null;
    ids.add(question.id);
    const ms = saved.timeByQuestion?.[question.id];
    if (typeof ms === 'number' && Number.isSafeInteger(ms) && ms >= 0) times.push([question.id, ms]);
    const answer = saved.respostas[question.id];
    if (Object.hasOwn(saved.respostas, question.id) && (answer === '' || validOption(question, answer))) respostas.push([question.id, answer]);
  }
  return { ...saved, createdAt: Number.isFinite(saved.createdAt) ? saved.createdAt : saved.startedAt,
    respostas: Object.fromEntries(respostas), timeByQuestion: Object.fromEntries(times) };
}

export async function loadSimulado(id: string): Promise<Simulado | null> {
  return readSavedSimulado(await kvGet(`sim:${id}`, null), id);
}
export async function listSimulados(): Promise<Simulado[]> {
  // O índice das versões antigas só continha 30 IDs. Os registros completos
  // continuam no perfil, inclusive em backups que vieram sem esse índice.
  const rows = await db.kv.where('key').startsWith('sim:').toArray();
  return rows.map(({ key, value }) => readSavedSimulado(value, key.slice(4)))
    .filter((x): x is Simulado => !!x?.questoes.length)
    .sort((a,b) => b.startedAt - a.startedAt);
}

export function corrigir(s: Simulado) {
  let certas = 0, erradas = 0, branco = 0;
  for (const q of s.questoes) {
    const a = s.respostas[q.id];
    if (!a) { branco++; continue; }
    const ok = isSimuladoAnswerCorrect(q, a);
    if (ok) certas++; else erradas++;
  }
  const liquida = s.estilo === 'cebraspe' ? certas - erradas : certas;
  return { certas, erradas, branco, liquida, total: s.questoes.length };
}
export const letra = (i: number) => L[i] ?? String(i + 1);
