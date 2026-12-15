import { fold } from './text';

/** Palavras que, sozinhas, não testam conhecimento da lei. */
const GENERIC = new Set(['nao', 'sem', 'com', 'por', 'para', 'tambem', 'e', 'sao', 'sera', 'serao', 'foi', 'ser', 'ha', 'ter', 'tem', 'esta', 'estao',
  'o', 'a', 'os', 'as', 'um', 'uma', 'lei', 'leis', 'crime', 'crimes', 'caso', 'casos', 'agente', 'agentes', 'fato', 'fatos', 'pais', 'brasil',
  'seguinte', 'seguintes', 'disposto', 'artigo', 'artigos', 'forma', 'pessoa', 'pessoas', 'modo', 'termos', 'termo', 'hipotese',
  'hipoteses', 'paragrafo', 'paragrafos', 'inciso', 'incisos', 'caput', 'cada', 'qual', 'quais', 'onde', 'quando', 'outros', 'outras', 'outro', 'outra', 'bem', 'assim', 'art', 'arts', 'seus', 'suas', 'seu', 'sua', 'nas', 'nos', 'dos', 'das', 'pelos', 'pelas', 'todas', 'todos', 'estas', 'estes', 'aos', 'dessa', 'desse', 'conforme', 'presente', 'respectivo', 'respectiva', 'referido', 'referida', 'mesmo', 'mesma', 'anterior', 'deste', 'desta', 'ainda', 'coisa', 'coisas', 'alguma', 'algum', 'qualquer', 'nem', 'ou', 'salvo', 'alguem', 'ninguem', 'mediante', 'outrem']);

export const isGenericTarget = (text: string) => GENERIC.has(fold(text));

const FUNCTION_WORDS = new Set(['nao', 'pode', 'podem', 'depende', 'deve', 'devem', 'sempre', 'tambem', 'contra', 'sera', 'serao', 'ha', 'foi', 'sao', 'esta', 'como', 'mais', 'menos', 'ja']);
const NOUN_SUFFIX = /(?:ção|ções|são|sões|dade|dades|ncia|ncias|gem|gens|ura|uras|mento|mentos|ismo|tude|ez)$/iu;
const INFINITIVE = /(?:ar|er|ir)(?:-\p{L}+)?$/iu;
const PARTICIPLE = /(?:ad|id)[oa]s?$/iu;
const ADJECTIVE = /(?:al|ais|ente|entes|ante|antes|iv[oa]s?|ic[oa]s?|ári[oa]s?|os[oa]s?|vel|veis)$/iu;

const isCapitalized = (text: string) => /^\p{Lu}/u.test(text);
const plural = (word: string) => /s$/iu.test(word) && word.length > 3 && !/(?:ês|ás|ós|ís|us)$/iu.test(word);

/**
 * A alternativa tem a mesma forma da resposta? Evita alternativas que se denunciam pela
 * classe da palavra (verbo no lugar de substantivo), pelo número ou pela maiúscula.
 */
export function fitsTarget(target: string, choice: string, sentenceStart = false, strict = false) {
  const t = target.trim(), c = choice.trim();
  if (!c || fold(c) === fold(t)) return false;
  const single = !/\s/u.test(t) && /^\p{L}[\p{L}-]*$/u.test(t);
  if (!sentenceStart && /^\p{L}/u.test(t) && /^\p{L}/u.test(c) && isCapitalized(t) !== isCapitalized(c)) return false;
  if (!single) return true;
  const foldedTarget = fold(t);
  if (!FUNCTION_WORDS.has(foldedTarget) && FUNCTION_WORDS.has(fold(c))) return false;
  if (/\s/u.test(c)) return true; // locuções (ex.: "a pedido de") são avaliadas pelo banco de contrastes
  if (NOUN_SUFFIX.test(t) && (INFINITIVE.test(c) || PARTICIPLE.test(c) || /mente$/iu.test(c))) return false;
  // Alternativas geradas (não revisadas) para substantivos abstratos precisam ser substantivos abstratos.
  if (strict && NOUN_SUFFIX.test(t) && !NOUN_SUFFIX.test(c)) return false;
  if (strict && !ADJECTIVE.test(t) && !PARTICIPLE.test(t) && ADJECTIVE.test(c)) return false;
  if (PARTICIPLE.test(t) && !PARTICIPLE.test(c) && !/[oa]s?$/iu.test(c)) return false;
  if (PARTICIPLE.test(t) && NOUN_SUFFIX.test(c)) return false;
  if (INFINITIVE.test(t) && !NOUN_SUFFIX.test(t) && !INFINITIVE.test(c) && t.length > 4) return false;
  if (/mente$/iu.test(t) !== /mente$/iu.test(c)) return false;
  if (/vel$|veis$/iu.test(t) !== /vel$|veis$/iu.test(c)) return false;
  if (plural(t) !== plural(c) && !/\d/u.test(c)) return false;
  return true;
}

// Só impor concordância quando há artigo inequívoco ou contração antes da lacuna.
// Com "de" e "em" sem artigo, nomes de gêneros diferentes também podem encaixar.
const article = /(?:^|[^\p{L}])(o|a|os|as|do|da|dos|das|no|na|nos|nas|ao|aos|à|às|pelo|pela|pelos|pelas|seu|sua|seus|suas|um|uma)\s+$/iu;
export function agreesWithArticle(before: string, answer: string, choice: string) {
  const cue = article.exec(before)?.[1].toLowerCase();
  if (!cue || !/^\p{L}/u.test(choice) || !/^\p{L}/u.test(answer)) return true;
  const first = choice.split(' ')[0];
  const head = answer.split(' ')[0];
  if (plural(head) !== plural(first)) return false;
  const f = /[aà]s?$/u.test(cue);
  if (f && /(?:os?|mentos?|or|ores|ismo|ês|juiz|tribunal|poder)$/iu.test(first)
      && !/(?:ão|ões|ãos)$/iu.test(first)) return false;
  if (!f && /(?:as?|ção|ções|são|sões|dade|dades|ência|ências|gem|gens|tude|tudes|lei|leis)$/iu.test(first)
      && !/(?:emas?|amas?|dia|dias|mapa|colega|guarda|testemunha)$/iu.test(first)) return false;
  return true;
}
