// Utilidades de texto: normalização, RNG determinístico, comparação de respostas digitadas.
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const normAnswer = (s: string) => fold(s).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed: string | number) {
  let a = typeof seed === 'number' ? seed : hashStr(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(arr: T[], r: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function lev(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// Só parênteses que repetem um numeral por extenso são equivalentes.
const numberWords = /^(?:e|zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|catorze|quatorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzent[oa]s|trezent[oa]s|quatrocent[oa]s|quinhent[oa]s|seiscent[oa]s|setecent[oa]s|oitocent[oa]s|novecent[oa]s|mil)$/;
const decimalForm = (value: string) => value.includes(',') ? value.replace(/0+$/, '').replace(/,$/, '') : value;
const typedForm = (s: string) => fold(s)
  .replace(/(^|[\s([:])[−-]\s*(?=(?:r\$\s*)?\d)/g, '$1menos ')
  .replace(/r\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?(?![\d.,]\d)/g, (_, whole: string, cents = '') => {
    const value = decimalForm(whole.replace(/\./g, '') + cents);
    return value + (value === '1' ? ' real ' : ' reais ');
  })
  .replace(/(\d+(?:,\d+)?)\s*%/g, (_, value: string) => decimalForm(value) + ' por cento ')
  .replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?=,\d)/g, value => value.replace(/\./g, ''))
  .replace(/(?<=\d)\s*\/\s*(?=\d)/g, '/')
  .split(/((?<=\d)[,./:](?=\d))/)
  .map((part, index) => index % 2 ? part : part.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' '))
  .join('').trim();
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function checkTyped(given: string, expected: string): { ok: boolean; close: boolean } {
  const g = typedForm(given), e = typedForm(expected);
  if (!g) return { ok: false, close: false };
  if (g === e) return { ok: true, close: false };
  // Marcadores sobrevivem à normalização de pontuação e permitem misturar os formatos em uma mesma resposta.
  const pairs: { digits: string; words: string }[] = [];
  const withSlots = expected.replace(/(?<![\p{L}\p{N}.,/])((?:[Rr]\$\s*)?\d+(?:[.,]\d+)*(?:\s*\/\s*\d+|\s*%)?)\s*\(([^()]+)\)/gu, (part, digits: string, written: string) => {
    const words = typedForm(written);
    const percent = digits.includes('%');
    const currency = /^[Rr]\$/.test(digits);
    const cardinal = (phrase: string) => phrase.split(' ').every(word => numberWords.test(word));
    if (currency) {
      // Aceita a forma monetária completa ou sua leitura por extenso, conservando os centavos.
      const amount = words.match(/^(.+?) (?:de )?rea(?:l|is)(?: e (.+?) centavos?)?$/);
      if (!amount || !cardinal(amount[1].replace(/\b(?:milhao|milhoes|bilhao|bilhoes)\b/g, 'mil'))
        || (amount[2] && !cardinal(amount[2]))) return part;
      pairs.push({ digits: typedForm(digits), words });
      return ` lexnumeralslot${pairs.length} `;
    }
    const numericWords = percent ? words.replace(/ por cento$/, '') : words;
    if (percent && digits.includes(',') && words !== numericWords) {
      const decimal = numericWords.match(/^(?:(.+?) inteiros? e )?(.+?) (?:decimos?|centesimos?|milesimos?)$/)
        ?? numericWords.match(/^(.+?) virgula (.+)$/);
      if ((numericWords === 'meio' && /^0,50*\s*%$/.test(digits))
        || (decimal && (!decimal[1] || cardinal(decimal[1])) && cardinal(decimal[2]))) {
        pairs.push({ digits: typedForm(digits), words });
        return ` lexnumeralslot${pairs.length} `;
      }
    }
    const ordinal = /^(?:meio|terco|quarto|quinto|sexto|oitavo|decimo)s?$/;
    const valid = digits.includes('/')
      ? words === 'metade' || (/^\S+ \S+$/.test(words) && numberWords.test(words.split(' ')[0]) && ordinal.test(words.split(' ')[1]))
      : cardinal(numericWords);
    if (!valid || (percent && numericWords === words)) return part;
    pairs.push({ digits: typedForm(digits), words });
    return ` lexnumeralslot${pairs.length} `;
  });
  if (pairs.length) {
    const pattern = escaped(typedForm(withSlots)).replace(/lexnumeralslot(\d+)/g, (_, index: string) => {
      const slot = pairs[Number(index) - 1];
      if (!slot) return _;
      const { digits, words } = slot;
      return `(?:${escaped(digits)}(?: ${escaped(words)})?|${escaped(words)})`;
    });
    if (new RegExp(`^${pattern}$`).test(g)) return { ok: true, close: false };
  }
  return { ok: false, close: 1 - lev(g, e) / Math.max(g.length, e.length) >= 0.7 };
}
