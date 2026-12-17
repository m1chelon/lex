import { SOURCES, type Ramo } from '../core/sources';
import { coverage, getArticle, getLaw, getManifest, lawIdOf } from '../data/corpus';
import { db, type CardRow, type ReviewRow } from '../data/db';
import { cardArticleIds, examCards, examReadings, examReviews, readArticlesFor, reviewConcept, type Exam } from './examHistory';
import { computeMastery } from './mastery';
import { isDue } from './scheduler';

export type Practice = 'review' | 'errors' | 'memory';
type ArticleProgress = {
  id: string;
  seen: boolean;
  firm: boolean;
  due: CardRow[];
  errors: CardRow[];
  answers: ReadonlySet<ReviewRow>;
  mastery?: ReturnType<typeof computeMastery>;
};

export type CourseProgress = Awaited<ReturnType<typeof loadCourseProgress>>;

export function loadCourseProgress(area: 'tjsp' | 'tjms' | 'tjdft') {
  return loadArticleProgress(coverage(area).required, area);
}

async function seenArticleIds() {
  const [cards, read] = await Promise.all([db.cards.toArray(), db.kv.get('readArticles')]);
  const savedArticles = read?.value;
  const seen = new Set<string>(Array.isArray(savedArticles) ? savedArticles.filter((id) => typeof id === 'string') : []);
  for (const card of cards) cardArticleIds(card).forEach((id) => seen.add(id));

  return seen;
}

// As capas mostram somente a quantidade estudada. Não é preciso reconstruir
// o histórico de repetições de cada artigo para abrir a aba de concursos.
export async function loadExamCoverage(includeUnloaded = false) {
  const examCoverageIndex = includeUnloaded ? (await import('../content/examCoverageIndex.generated')).examCoverageIndex : {};
  const manifest = new Map(getManifest()?.laws.map(law => [law.id, law]));
  const readings = await examReadings();
  const now = Date.now();
  const count = async (area: Exam) => {
    const required = new Set(coverage(area).required);
    for (const [id, row] of Object.entries(examCoverageIndex)) {
      if (getLaw(id)) continue; // inclui importações manuais e versões efetivamente instaladas
      const entry = manifest.get(id);
      if (entry?.status === 'ok' && entry.provenance?.sha256 === row.sha && entry.provenance.parserVersion === row.parser) {
        for (const article of row.exams[area] ?? []) required.add(article);
      }
    }
    const articles = readings[area];
    for (const row of await examReviews(area, now)) {
      for (const id of cardArticleIds({ articleId: row.articleId, conceptId: reviewConcept(row) })) articles.add(id);
    }
    let seen = 0;
    for (const id of articles) if (required.has(id)) seen++;
    return { seen, total: required.size };
  };
  const [tjsp, tjms, tjdft] = await Promise.all([count('tjsp'), count('tjms'), count('tjdft')]);
  return { tjsp, tjms, tjdft };
}

export async function loadBranchCoverage() {
  const seen = await seenArticleIds();
  const seenByLaw = new Map<string, number>();
  for (const id of seen) {
    const lawId = lawIdOf(id);
    if (getLaw(lawId)) {
      const article = getArticle(id)?.art;
      if (!article || article.rev) continue;
    }
    seenByLaw.set(lawId, (seenByLaw.get(lawId) ?? 0) + 1);
  }

  // O manifesto mantém o total da matéria mesmo antes de baixar todas as leis.
  const manifest = new Map(getManifest()?.laws.map((law) => [law.id, law]));
  const branches = new Map<Ramo, { seen: number; total: number }>();
  for (const { id, ramo } of SOURCES) {
    if (!ramo) continue;
    const entry = manifest.get(id);
    const published = entry?.status === 'ok' ? (entry.articles ?? entry.stats?.articles ?? 0) - (entry.stats?.revoked ?? 0) : 0;
    const total = getLaw(id)?.articles.filter(({ rev }) => !rev).length ?? published;
    if (total <= 0) continue;
    const row = branches.get(ramo) ?? { seen: 0, total: 0 };
    row.seen += Math.min(seenByLaw.get(id) ?? 0, total);
    row.total += total;
    branches.set(ramo, row);
  }
  return branches;
}

export async function loadArticleProgress(required?: ReadonlySet<string>, exam?: Exam) {
  const now = new Date();
  const [globalCards, reviews, seen] = await Promise.all([
    exam ? undefined : db.cards.toArray(),
    exam ? examReviews(exam, +now) : db.reviews.where('at').belowOrEqual(+now).toArray(),
    readArticlesFor(exam),
  ]);
  const cards = globalCards ?? examCards(reviews.filter(r => r.articleId || reviewConcept(r))).values();
  const latest = new Map<string, ReviewRow>();
  const byCard = new Map<string, ReviewRow[]>();
  const byArticle = new Map<string, CardRow[]>();
  for (const answer of reviews) {
    const history = byCard.get(answer.cardId);
    if (history) history.push(answer);
    else byCard.set(answer.cardId, [answer]);
    if ((latest.get(answer.cardId)?.at ?? -1) <= answer.at) latest.set(answer.cardId, answer);
  }
  for (const card of cards) {
    for (const id of new Set(cardArticleIds(card))) {
      if (required && !required.has(id)) continue;
      const list = byArticle.get(id);
      if (list) list.push(card);
      else byArticle.set(id, [card]);
    }
  }
  const articles = new Map<string, ArticleProgress>();
  const noAnswers = new Set<ReviewRow>();
  const empty: CardRow[] = [];
  for (const id of required ?? new Set([...seen, ...byArticle.keys()])) {
    const scoped = byArticle.get(id);
    if (!scoped) {
      articles.set(id, { id, seen: seen.has(id), firm: false, due: empty, errors: empty, answers: noAnswers });
      continue;
    }
    const progress = computeMastery(id, scoped, now);
    articles.set(id, {
      id,
      seen: true, mastery: progress,
      firm: progress.level >= 3,
      due: scoped.filter((c) => isDue(c.fsrs, now)),
      errors: scoped.filter((c) => latest.get(c.id)?.correct === false),
      answers: new Set(scoped.flatMap((c) => byCard.get(c.id) ?? [])),
    });
  }
  return articles;
}

export function courseStats(progress: CourseProgress, ids: Iterable<string>) {
  const articles: ArticleProgress[] = [];
  const answers = new Set<ReviewRow>();
  let seen = 0;
  let firm = 0;
  for (const id of ids) {
    const entry = progress.get(id);
    if (!entry) continue;
    articles.push(entry);
    entry.answers.forEach((answer) => answers.add(answer));
    if (entry.seen) seen++;
    if (entry.firm) firm++;
  }
  let correct = 0;
  const first = new Map<string, ReviewRow>();
  answers.forEach((answer) => {
    if (answer.correct) correct++;
    if ((first.get(answer.cardId)?.at ?? Infinity) > answer.at) first.set(answer.cardId, answer);
  });
  const firstCorrect = [...first.values()].filter(({ correct }) => correct).length;
  return { articles, seen, firm, correct, wrong: answers.size - correct, firstCorrect, firstTotal: first.size };
}

export function practiceArticles(articles: ArticleProgress[], practice: Practice) {
  if (practice === 'review') return articles.filter((a) => a.due.length).sort((a, b) => b.due.length - a.due.length);
  if (practice === 'errors') return articles.filter((a) => a.errors.length).sort((a, b) => b.errors.length - a.errors.length);
  return articles.filter((a) => !a.firm).sort((a, b) => Number(b.seen) - Number(a.seen));
}
