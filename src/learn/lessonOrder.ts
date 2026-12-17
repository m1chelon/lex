import { romanToInt } from '../core/roman';
import type { LessonInfo } from '../data/tjmsContent';

const natural = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Ordem de estudo por assunto. Não usar o hash do PDF nem a quantidade de questões.
// Referências de ordenação dos índices do LEX. 10000 em diante reserva legislação complementar.
const topics: Record<string, [number, RegExp][]> = {
  'direito administrativo': [
    [0, /principios/],
    [1, /organizacao administrativa/],
    [2, /poderes/],
    [3, /atos administrativos/],
    [4, /agentes publicos/],
    [5, /licitacao|licitacoes/],
    [6, /contratos/],
    [7, /servicos publicos/],
    [8, /parcerias/],
    [9, /bens publicos/],
    [10, /intervencao/],
    [11, /responsabilidade civil/],
    [12, /controle administrativo/],
    [13, /processo administrativo/],
  ],
  'lingua portuguesa': [
    [0, /compreensao|interpretacao/],
    [1, /coesao/],
    [2, /tipologias/],
    [3, /fonetica|ortografia/],
    [4, /formacao de palavras/],
    [5, /classes gramaticais/],
    [6, /periodo simples/],
    [7, /periodo composto/],
    [8, /concordancia/],
  ],
  'legislacao do tjdft': [
    [0, /11[.]697|organizacao judiciaria/],
    [1, /regimento interno/],
    [2, /pgo|provimento geral/],
    [3, /processo judicial eletronico/],
  ],
  'direito constitucional': [
    [0, /teoria da constituicao|poder constituinte/],
    [1, /principios fundamentais/],
    [4, /teoria geral dos direitos/],
    [5, /direitos e deveres|direitos individuais/],
    [6, /direitos sociais/],
    [12, /nacionalidade/],
    [14, /direitos politicos/],
    [17, /partidos politicos/],
    [18, /organizacao politico|organizacao do estado/],
    [37, /administracao publica/],
    [44, /legislativo/],
    [76, /executivo/],
    [92, /judiciario/],
    [127, /funcoes essenciais/],
    [10000, /controle de constitucionalidade/],
  ],
  'direito penal': [
    [0, /principios|fontes/],
    [1, /aplicacao da lei|lei penal/],
    [13, /teoria do crime.*introducao|^teoria do crime$|relacao de causalidade/],
    [14, /fato tipico/],
    [18, /aspectos intermediarios/],
    [20, /teoria do erro/],
    [23, /ilicitude/],
    [25, /culpabilidade/],
    [26, /imputabilidade/],
    [29, /concurso de pessoas/],
    [32, /sancao penal|\bpenas?\b|dosimetria/],
    [69, /concurso de crimes/],
    [96, /medidas de seguranca/],
    [100, /acao penal/],
    [107, /punibilidade/],
    [121, /contra a pessoa|homicidio/],
    [129, /lesoes corporais/],
    [138, /contra a honra/],
    [155, /patrimonio|furto/],
    [157, /roubo/],
    [171, /estelionato/],
    [184, /propriedade imaterial/],
    [197, /organizacao do trabalho/],
    [208, /sentimento religioso/],
    [213, /dignidade sexual/],
    [235, /familia/],
    [250, /incolumidade/],
    [286, /paz publica/],
    [289, /fe publica/],
    [312, /administracao publica|peculato|corrupcao|concussao/],
    [359, /estado democratico/],
    [10000, /crimes hediondos/],
  ],
  'direito processual penal': [
    [1, /principios|aplicacao da lei/],
    [4, /inquerito/],
    [24, /acao penal/],
    [63, /acao civil/],
    [69, /jurisdicao|competencia/],
    [92, /incidentes/],
    [155, /prova/],
    [251, /\bjuiz\b|sujeitos|ministerio publico/],
    [282, /medidas cautelares|prisao em geral/],
    [301, /flagrante/],
    [311, /preventiva/],
    [317, /domiciliar|liberdade provisoria/],
    [351, /citacoes|citacao|intimac/],
    [381, /sentenca/],
    [394, /procedimento comum|processo comum/],
    [406, /\bjuri\b/],
    [503, /procedimento|processo especial/],
    [563, /nulidades/],
    [574, /recursos|apelacao/],
    [647, /habeas corpus/],
    [668, /execucao penal/],
    [10000, /temporaria/],
    [10001, /juizados/],
    [10002, /interceptacao/],
  ],
  'direito civil': [
    [0, /lindb|lei de introducao/],
    [1, /pessoa natural|pessoas naturais/],
    [40, /pessoa juridica|pessoas juridicas/],
    [70, /domicilio/],
    [79, /bens/],
    [104, /fatos|negocios juridicos/],
    [138, /defeitos|invalidade/],
    [189, /prescricao/],
    [233, /obrigacoes/],
    [421, /contratos gerais|teoria geral dos contratos/],
    [481, /contratos em especie/],
    [927, /responsabilidade civil/],
    [1196, /direitos reais|coisas/],
    [1511, /familia/],
    [1784, /sucessoes/],
  ],
  'direito processual civil': [
    [1, /principios|normas fundamentais/],
    [16, /jurisdicao/],
    [42, /competencia/],
    [70, /sujeitos|partes e procuradores/],
    [113, /litisconsorcio/],
    [119, /intervencao de terceiros/],
    [139, /\bjuiz\b/],
    [149, /auxiliares/],
    [182, /advocacia publica/],
    [188, /forma.*atos|^atos processuais|prazos/],
    [236, /comunicacao|citacao|intimacao/],
    [276, /nulidades/],
    [284, /distribuicao/],
    [291, /valor da causa/],
    [294, /tutela/],
    [312, /formacao/],
    [318, /procedimento comum/],
    [319, /peticao inicial/],
    [334, /audiencias/],
    [335, /contestacao/],
    [347, /providencias/],
    [369, /provas/],
    [203, /pronunciamentos/],
    [485, /sentenca e coisa|^sentenca$|coisa julgada/],
    [509, /liquidacao/],
    [513, /cumprimento d[ae] sentenca/],
    [539, /procedimentos especiais/],
    [771, /execucao/],
    [926, /processos nos tribunais/],
    [947, /iac/],
    [966, /acao rescisoria/],
    [976, /irdr/],
    [988, /reclamacao/],
    [994, /recursos|apelacao|agravo/],
  ],
};

const aliases = new Map([
  ['cp','direito penal'], ['cpp','direito processual penal'], ['cpc','direito processual civil'],
  ['cc','direito civil'], ['cf','direito constitucional'], ['processo civil','direito processual civil'],
  ['processo penal','direito processual penal'],
]);

const codes = new Set(aliases.values());

function orderKey(lesson: LessonInfo) {
  const name = plain(lesson.subject).replace(/^nocoes de /, '').replace(/\s*\((cp|cpp|cpc|cc|cf)\)$/, '');
  const subject = aliases.get(name) ?? name;
  const title = plain(lesson.title).replace(/[–—]/g,'-').replace(/\s+/g,' ');
  const code = title.match(/^(?:(?:aula|modulo|licao)\s*(?:n[.º°]*\s*)?)?(\d{1,3}(?:\.\d{1,3})*)(?=\s|[-:)]|$)/);
  const part = title.match(/(?:\s*-?\s*\bparte\s+|\s+-\s+)([ivxlcdm]+|\d+)$/);
  const base = part ? title.slice(0, part.index).trim() : title;
  const number = part ? Number(part[1]) || romanToInt(part[1]) : 0;
  const topic = code ? base.slice(code[0].length).replace(/^[\s:.)-]+/, '') : base;
  const rules = Object.hasOwn(topics,subject) ? topics[subject] : [];
  const anchor = rules.find(([,rule]) => rule.test(topic))?.[0];
  const article = codes.has(subject) && !/\blei\b/.test(topic) && topic.match(/\bart(?:igo)?s?\.?\s*(\d[\d.]*)/);
  const rank = /caderno de questoes|simulado/.test(topic) ? Infinity
    : article ? Number(article[1].replace(/\./g,''))
    : anchor ?? Number.MAX_SAFE_INTEGER;
  return { lesson, subject, code:code?.[1] ?? '', base:topic, number, rank };
}

export function orderLessons(rows: readonly LessonInfo[]) {
  return rows.map(orderKey).sort((a,b) =>
    natural.compare(a.lesson.subject,b.lesson.subject)
    || a.rank - b.rank
    || (codes.has(a.subject) && a.rank < Number.MAX_SAFE_INTEGER ? natural.compare(a.base,b.base) || a.number - b.number : 0)
    || Number(!a.code) - Number(!b.code)
    || natural.compare(a.code,b.code)
    || natural.compare(a.base,b.base)
    || a.number - b.number
    || natural.compare(a.lesson.title,b.lesson.title)
    || a.lesson.id.localeCompare(b.lesson.id)
  ).map(item => item.lesson);
}
