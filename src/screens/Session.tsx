import { scheduleSync } from '../data/cloudSync';
import { ProgressReport } from '../ui/ProgressReport';
import { ScoreCard } from '../ui/ScoreCard';
import { historyKey, mergeScores, modeKey, streakMessage, type Score } from '../learn/highlights';
import { fitWord, playSound } from '../ui/feedback';
import { Award, ClockRing, ModeArt, Sparks, XPTokens } from '../ui/GameArt';
import { recordReading } from '../learn/calendar';
import { SOURCES } from '../core/sources';
import { doctrineLabel, doctrineQuestion } from '../learn/doctrineCourses';
import { reviewMarkId, setReviewMark } from '../learn/reviewQueue';
import { TucaLoading } from '../ui/TucaLoading';
import { trapNote } from '../content/traps';
import { isDue, latestCardReview, regradeAsGuess } from '../learn/scheduler';
import { sessionPoints } from '../learn/career';
import { motion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BLITZ_SECONDS, blitzDeadline, buildSession, canConsultStudySource, extendSession, finishSession, isStudyQuestion, loadSequence, loadSession, pendingSessionErrors, questionCheckpoint, requireCurrentSession, resumeSession, saveSession, saveSessionDraft, SessionConflict, sessionDeadline, sessionInProgress, type SessionConfig, type SessionState } from '../learn/session';
import { contextChain, findTargets, shuffledOrderItems, type Exercise, type Seg } from '../learn/generators';
import { GUIDED_MEMORY_SECONDS, savePlan, type Plan } from '../learn/plan';
import { recordAnswer, markSeen } from '../learn/scheduler';
import { checkTyped, fold } from '../learn/text';
import { db, kvGet, type CardRow } from '../data/db';
import { getArticle, getLaw, getUnit, articleTitle } from '../data/corpus';
import { historyArticleStatus, sessionArticleStatus } from '../learn/articleStatus';
import { LawStatusGrid, LawStatusStrip, StatusLegend } from '../ui/LawStatusMap';
import { findLawConcept } from '../content/lawCases';
import { TIPO_LABEL } from '../content/types';
import { nav } from '../ui/nav';
import { CType, Progress, Segmented, Sheet, spring, toast, useAsync } from '../ui/primitives';
import { optionDiffs, withDiff } from '../ui/optionDiff';
import { haptic, isLowPerformance, reducedMotion, setSettings, useSettings } from '../ui/settings';
import { IClose, ICheck, IX, IChevR, IFlame, IBolt, IText, ILock } from '../ui/icons';
import { Mascot, MascotQuestion } from '../ui/Mascot';
import type { CapiReaction } from '../ui/capi';
import { LegalReference } from '../ui/LegalReference';
import { ArticleView, TermText, UnitView } from '../ui/LawText';
import { openTerm } from '../ui/termStore';
import { LEVELS, RefLine, TermBody } from './TermSheet';
import { LessonPlayer } from './Lesson';
import { useVerification, verItem } from '../data/verification';
import { getTerm } from '../learn/terms';
import { getPlannerTask, plannerProgress, plannerTaskKey, recordPlannerExercise } from '../learn/planner';
import { wordDiff } from '../learn/diff';
import { DoctrineQuestion } from './DoctrineQuestion';

type Answer = { correct: boolean | null; given?: string; optionId?: string; tokenIndex?: number; doctrineChoices?: string[]; capiReaction?: CapiReaction };

/** Rótulo do artigo ("Art. 296") ganha destaque animado para o jogador saber onde está. */
const ART_TAG = /^\s*Art\.\s/u;

function Segs({ segs, blankContent, lawId, terms }: { segs: Seg[]; blankContent?: React.ReactNode; lawId?: string; terms: boolean }) {
  const seen = new Set<string>();
  return (
    <>
      {segs.map((s, i) => s.blank ? <span key={i} className="blank">{blankContent ?? ' '}</span>
        : s.strong ? <strong key={i} className={ART_TAG.test(s.t) ? 'art-tag' : undefined}>{s.t}</strong>
        : <span key={i}>{terms ? <TermText text={s.t} onTerm={openTerm} seen={seen} lawId={lawId} /> : s.t}</span>)}
    </>
  );
}

function Official({ ex, highlight }: { ex: Exercise; highlight?: string }) {
  const hit = ex.articleId ? getArticle(ex.articleId) : null;
  if (!hit) return null;
  const units = ex.unitId ? hit.art.units.filter((u) => u.id === ex.unitId) : hit.art.units.filter((u) => u.t).slice(0, 8);
  const companion = ex.companionUnitId ? getUnit(ex.companionUnitId) : undefined;
  return (
    <div className="law-art" style={{ padding: 14 }}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <CType k="oficial" />
        <button className="xsmall gold" onClick={() => nav.push({ name: 'article', id: hit.art.id, unitId: ex.unitId })}>{articleTitle(hit.law.id, hit.art)} ›</button>
      </div>
      <div className="law" style={{ fontSize: 16 }}>
        {units.map((u) => {
          if (!highlight || !u.t.includes(highlight)) return <UnitView key={u.id} u={u} lawId={hit.law.id} showNotes={false} />;
          const i = u.t.indexOf(highlight);
          return (
            <div key={u.id} className={`law-unit k-${u.k}`}>
              {u.k !== 'caput' && <span className="law-lab">{u.lab} –</span>}
              {u.k === 'caput' && <span className="law-lab">{hit.art.lab}</span>}{' '}
              <span>{u.t.slice(0, i)}<span className="law-hl">{highlight}</span>{u.t.slice(i + highlight.length)}</span>
            </div>
          );
        })}
        {companion && <>
          <p className="small muted">{articleTitle(companion.law.id, companion.art)}</p>
          <UnitView u={companion.unit} lawId={companion.law.id} showNotes={false} />
        </>}
      </div>
      <div className="xsmall faint" style={{ marginTop: 6 }}>{hit.law.provenance.sourceName} · {hit.law.provenance.versionLabel}</div>
    </div>
  );
}

function KindBadge({ ex }: { ex: Exercise }) {
  const fam = ex.doctrine ? doctrineLabel(ex.doctrine.courseId) : { literal: 'Literalidade', interpretacao: 'Interpretação', leitura: 'Leitura guiada', microaula: 'Microaula', glossario: 'Dicionário' }[ex.family];
  const c = ex.conceptId ? findLawConcept(ex.conceptId) : null;
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <span className={`badge ${ex.family === 'interpretacao' ? 'badge-muted' : 'badge-gold'}`}>{fam}</span>
      {ex.practice && <span className="badge badge-muted">{{ revisao: 'Revisão', revanche: 'Revanche', nova: 'Questão nova' }[ex.practice]}</span>}
      {c && <span className="badge badge-muted">{TIPO_LABEL[c.tipo]}</span>}
      {ex.kind === 'case' && <span className="badge badge-muted">Caso prático</span>}
      {ex.kind === 'spot' && <span className="badge badge-muted">Encontre o erro</span>}
      {ex.kind === 'cloze-multi' && <span className="badge badge-muted">{ex.dim === 'penas' ? 'Pena' : (ex.blanks?.length ?? 0) === 1 ? "1 lacuna" : `${ex.blanks?.length ?? 0} lacunas`}</span>}
      {ex.family === 'literal' && ex.kind !== 'spot' && ex.kind !== 'cloze-multi' && <span className="badge badge-muted">{{ literal: 'texto exato', prazos: 'prazos', penas: 'penas', excecoes: 'exceções', conceitual: 'conceitos', aplicacao: 'aplicação' }[ex.dim]}</span>}
    </div>
  );
}

export function OptionList({ options, answered, chosen, onPick }: { options: NonNullable<Exercise['options']>; answered: boolean; chosen?: string; onPick: (id: string) => void }) {
  // Depois da resposta, destaca o que muda entre alternativas quase iguais.
  const diff = answered ? optionDiffs(options.map((o) => o.text)) : null;
  const render = (text: string) => withDiff(text, diff);
  return (
    <div className="study-options" role="radiogroup" aria-label="Alternativas">
      {options.map((o, i) => {
        const cls = answered ? (o.correct ? 'correct' : chosen === o.id ? 'wrong' : 'dim') : '';
        return (
          <button key={o.id} role="radio" aria-checked={chosen === o.id} className={`opt ${cls}`} disabled={answered} onClick={() => onPick(o.id)}>
            <span className="opt-key">{answered ? (o.correct ? <ICheck size={15} /> : chosen === o.id ? <IX size={15} /> : String.fromCharCode(65 + i)) : String.fromCharCode(65 + i)}</span>
            <span className="grow">{render(o.text)}</span>
          </button>
        );
      })}
    </div>
  );
}

function ExerciseView({ ex, mode, onAnswer, answer, feedback, onInspect, draft, onDraft }: {
  draft: string[]; onDraft: (words: string[]) => void;
  ex: Exercise; mode: string; onAnswer: (a: Answer) => void; answer: Answer | null; feedback: React.ReactNode;
  onInspect: (reading: boolean) => void;
}) {
  const typed = draft[0] ?? '';
  const order = draft;
  const terms = mode !== 'provar' && canConsultStudySource(ex, answer?.correct);
  const lawId = ex.lawId;
  const answered = !!answer;
  const selected = answer?.optionId ?? ex.options?.find((option) => option.text === answer?.given)?.id;
  const shuffledOrder = useMemo(() => shuffledOrderItems(ex), [ex]);

  const pick = (id: string) => {
    if (answered) return;
    const o = ex.options!.find((x) => x.id === id)!;
    onAnswer({ correct: o.correct, given: o.text, optionId: id });
  };

  if (ex.kind === 'read') {
    const hit = ex.articleId ? getArticle(ex.articleId) : null;
    if (!hit) return null;
    return (
      <div className="stack" style={{ gap: 14 }}>
        <p className="small muted">{ex.prompt}</p>
        <div className="law-art">
          <div className="row between" style={{ marginBottom: 10 }}><CType k="oficial" /><span className="xsmall gold">{articleTitle(hit.law.id, hit.art)}</span></div>
          <ArticleView art={hit.art} onTerm={openTerm} showNotes={false} focus={ex.readingFocus} />
          <div className="xsmall faint" style={{ marginTop: 8 }}>{hit.law.provenance.sourceName} · {hit.law.provenance.versionLabel}</div>
        </div>
      </div>
    );
  }
  if (ex.kind === 'term') {
    return <TermBody id={ex.termId!} />;
  }
  if (ex.kind === 'doctrine' && ex.doctrine) {
    const selectedOption = ex.options?.find((item) => item.id === selected);
    const correctOption = ex.options?.find((item) => item.correct);
    return (
      <div className="stack" style={{ gap: 14 }}>
        <MascotQuestion text={ex.prompt} />
        <OptionList options={ex.options!} answered={answered} chosen={selected} onPick={pick} />
        {answered && <details className="contest-panel answer-explanation" open={!!selectedOption && !selectedOption.correct} onToggle={(event) => onInspect(event.currentTarget.open)}>
          <summary>Ver explicação</summary>
          <h3 className="title-s">Por que essa resposta?</h3>
          <p>{correctOption?.why}</p>
          {selectedOption?.why && !selectedOption.correct && <p className="small muted"><strong>{selectedOption.text}</strong> · {selectedOption.why}</p>}
        </details>}
        {feedback}
      </div>
    );
  }
  if (ex.kind === 'case') {
    return (
      <div className="stack" style={{ gap: 14 }}>
        <div className="card elev">
          <CType k="hipotetico" />
          {ex.context?.length ? <p style={{ marginTop: 8, lineHeight: 1.55 }}>{ex.context.map((c) => c.t).join(' ')}</p> : null}
          {ex.stem.length ? <p className="law" style={{ marginTop: 8, fontSize: 16, whiteSpace: 'pre-line' }}><Segs segs={ex.stem} terms={false} /></p> : null}
        </div>
        <MascotQuestion text={ex.prompt} />
        <OptionList options={ex.options!} answered={answered} chosen={selected} onPick={pick} />
        {feedback}
        {answered && (
          <details className="contest-panel answer-explanation" open={!ex.options!.find((o) => o.id === selected)?.correct} onToggle={(event) => onInspect(event.currentTarget.open)}>
            <summary>Ver explicação</summary>
            {ex.options!.map((o, i) => <div key={o.id} className="small" style={{ lineHeight: 1.45, color: o.correct ? 'var(--ok)' : 'var(--text-2)' }}><strong>{String.fromCharCode(65 + i)}.</strong> {o.why}</div>)}
            <Official ex={ex} />
          </details>
        )}
      </div>
    );
  }
  if (ex.kind === 'concept') {
    const c = ex.conceptId ? findLawConcept(ex.conceptId) : undefined;
    return (
      <div className="stack" style={{ gap: 14 }}>
        {c?.situacao && (
          <div className="card elev">
            <CType k="hipotetico" />
            <p style={{ marginTop: 8, lineHeight: 1.55 }}>{terms ? <TermText text={c.situacao} onTerm={openTerm} seen={new Set()} /> : c.situacao}</p>
          </div>
        )}
        <MascotQuestion text={ex.prompt} />
        <OptionList options={ex.options!} answered={answered} chosen={selected} onPick={pick} />
        {feedback}
        {answered && (
          <details className="contest-panel answer-explanation" open={!ex.options!.find((o) => o.id === selected)?.correct} onToggle={(event) => onInspect(event.currentTarget.open)}>
            <summary>Ver explicação</summary>
            <CType k="interpretacao" />
            {ex.options!.map((o, i) => (
              <div key={o.id} className="small" style={{ lineHeight: 1.45, color: o.correct ? 'var(--ok)' : 'var(--text-2)' }}>
                <strong>{String.fromCharCode(65 + i)}.</strong> {o.why}
              </div>
            ))}
            {c && <ConceptRefs id={c.id} />}
          </details>
        )}
      </div>
    );
  }
  if (ex.kind === 'tf') {
    const isAltered = ex.answer === 'F';
    return (
      <div className="stack" style={{ gap: 14 }}>
        <MascotQuestion text={ex.prompt} />
        <div className="law-art law">
          {ex.context?.length ? <div className="muted" style={{ fontSize: '0.92em', marginBottom: 10, whiteSpace: 'pre-line' }}><Segs segs={ex.context} lawId={lawId} terms={false} /></div> : null}
          {ex.stem.map((s, i) => <span key={i} className={[answered && s.altered ? 'altered' : '', s.strong && ART_TAG.test(s.t) ? 'art-tag' : ''].join(' ').trim() || undefined} style={s.strong ? { fontWeight: 680 } : undefined}>{s.t}</span>)}
        </div>
        {!answered ? (
          <div className="row law-check" style={{ gap: 10 }}>
            <button className="btn btn-quiet grow" onClick={() => onAnswer({ correct: !isAltered, given: 'V' })}>Igual à lei</button>
            <button className="btn btn-quiet grow" onClick={() => onAnswer({ correct: isAltered, given: 'F' })}>Há alteração</button>
          </div>
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            {feedback}
            <Official ex={ex} highlight={isAltered ? ex.altered?.from : undefined} />
          </div>
        )}
      </div>
    );
  }
  if (ex.kind === 'order') {
    const displayedOrder = answer?.given?.split('|') ?? order;
    return (
      <div className="stack" style={{ gap: 12 }}>
        <MascotQuestion text={ex.prompt} />
        {ex.context?.length ? <div className="law-art law" style={{ fontSize: 15.5 }}><Segs segs={ex.context} lawId={lawId} terms={terms} /></div> : null}
        <div className="stack order-options" style={{ gap: 8 }}>
          {shuffledOrder.map((it) => {
            const pos = displayedOrder.indexOf(it.id);
            const right = answered ? ex.orderItems!.findIndex((x) => x.id === it.id) : -1;
            return (
              <button key={it.id} className={`opt ${answered ? (pos === right ? 'correct' : 'wrong') : ''}`} disabled={answered || pos >= 0}
                onClick={() => { haptic('soft'); const next = [...order, it.id]; if (next.length < ex.orderItems!.length) onDraft(next); else onAnswer({ correct: next.join('|') === ex.answer, given: next.join('|') }); }}>
                <span className="opt-key">{pos >= 0 ? pos + 1 : '·'}</span>
                <span className="grow" style={{ fontSize: 15 }}>{answered ? <><strong>{it.lab} – </strong></> : null}{it.t}</span>
              </button>
            );
          })}
        </div>
        {!answered && order.length > 0 && <button className="btn btn-sm btn-ghost" onClick={() => onDraft([])}>Recomeçar</button>}
        {feedback}
        {answered && <Official ex={ex} />}
      </div>
    );
  }
  if (ex.kind === 'spot') return <SpotView ex={ex} answer={answer} onAnswer={onAnswer} lawId={lawId} feedback={feedback} />;
  if (ex.kind === 'cloze-multi') return <MultiView ex={ex} draft={draft} onDraft={onDraft} given={answer?.given} answered={answered} onAnswer={onAnswer} feedback={feedback} />;
  // cloze-mc, cloze-type, which-article, rubric
  const blankShown = ex.kind === 'cloze-type' && answered ? (answer?.correct ? ex.answer : answer?.given || '—') : ex.kind === 'cloze-mc' && answered ? ex.answer : undefined;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <MascotQuestion text={ex.prompt} />
      <div className="law-art law" style={{ whiteSpace: 'pre-line' }}>
        {ex.context?.length ? <div className="muted" style={{ fontSize: '0.92em', marginBottom: 10, whiteSpace: 'pre-line' }}><Segs segs={ex.context} lawId={lawId} terms={terms} /></div> : null}
        <Segs segs={ex.stem} lawId={lawId} terms={terms && ex.kind !== 'which-article' && ex.kind !== 'rubric'} blankContent={blankShown} />
      </div>
      {ex.kind === 'cloze-type' ? (
        !answered ? (
          <form className="stack" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); const r = checkTyped(typed, ex.answer!); onAnswer({ correct: r.ok, given: typed }); }}>
            <input className="input" autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Digite a lacuna" value={typed} maxLength={500} onChange={(e) => onDraft([e.target.value])} aria-label="Resposta" />
            <button className="btn btn-primary btn-block" type="submit" disabled={!typed.trim()}>Verificar</button>
          </form>
        ) : (
          <div className="stack" style={{ gap: 10 }}>
            {feedback}
            <Official ex={ex} highlight={ex.answer} />
          </div>
        )
      ) : (
        <>
          <OptionList options={ex.options!} answered={answered} chosen={selected} onPick={pick} />
          {feedback}
          {answered && <Official ex={ex} highlight={ex.kind === 'cloze-mc' ? ex.answer : ex.altered?.from} />}
        </>
      )}
    </div>
  );
}

function ConceptRefs({ id }: { id: string }) {
  const ver = useVerification();
  const c = findLawConcept(id)!;
  const vi = verItem(ver, 'exercicio', id);
  if (!c.refs.length) return null;
  return <div className="card" style={{ padding: '6px 14px' }}><div className="caps" style={{ margin: '6px 0 2px' }}>Fundamentação</div>{c.refs.map((r, i) => <RefLine key={i} r={r} status={vi?.refs[i]?.status} />)}</div>;
}

function Summary({ s, onClose, onNext }: { s: SessionState; onClose: () => void; onNext: (cfg: SessionConfig, retryItems?: Exercise[]) => void }) {
  const previous = useAsync(async () => {
    const last = mergeScores(await kvGet<Score[]>(historyKey, [])).find(r => r.id !== s.id && r.mode === modeKey(s.config) && r.total > 0 && r.at <= s.startedAt);
    return last ? Math.round(100 * last.hits / last.total) : undefined;
  }, [s.id]);
  const graded = s.results.filter((r) => r.correct !== null);
  const ok = graded.filter((r) => r.correct).length;
  const wrong = pendingSessionErrors(s);
  const missed = wrong.length;
  const summaryMap = useMemo(() => sessionArticleStatus(s), [s]);
  const resultTitle = missed ? `${missed} ${missed === 1 ? 'ponto' : 'pontos'} para revisar`
    : graded.length ? `${ok} ${ok === 1 ? 'acerto' : 'acertos'} no treino`
      : s.results.length ? 'Estudo concluído' : 'Sessão encerrada';
  const ms = s.results.reduce((a, r) => a + Math.max(0, Math.min(r.ms, 120000)), 0);
  const duration = ms < 60_000 ? `${Math.floor(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`;
  const followup = useAsync(async () => {
    const { config } = s;
    if (config.planner) {
      const task = await getPlannerTask(plannerTaskKey(config.planner.day, config.planner.goal));
      if (task && plannerProgress(task, config.planner.goal.target).remaining.length) {
        return { label: 'Continuar meta de hoje', config: { ...config, minutes: 15, planner: { ...config.planner, quick: false } } };
      }
      return null;
    }
    if (config.activity === 'doctrine' && config.doctrine?.filter === 'study') return { label: 'Continuar curso', config };
    const next = await loadSequence(config);
    if (!next) return null;
    const hit = getArticle(next.articleId);
    return { label: `Continuar de ${hit ? articleTitle(hit.law.id, hit.art) : next.articleId}`,
      config: { ...config, startArticleId: next.articleId, sequenceSkip: next.practiced, backfillThrough: next.config?.backfillThrough } };
  }, [s.id]);
  const pct = graded.length ? ok / graded.length : 0;
  const points = useAsync(() => sessionPoints(s), [s.id]);
  const { gained = 0, before, after } = points ?? {};
  const promoted = !!before && !!after && after.rank > before.rank;
  const advanced = !!before && !!after && before.sub !== after.sub && !promoted;
  useEffect(() => {
    if (promoted || advanced) { playSound('award'); haptic('award'); }
  }, [promoted, advanced]);
  let best = 0, run = 0;
  for (const r of s.results) { if (r.correct === null) continue; run = r.correct ? run + 1 : 0; best = Math.max(best, run); }
  const blitz = !!s.config.blitz;
  const prev = s.previousBlitzBest ?? 0;
  const record = { prev, isNew: s.previousBlitzBest != null && ok > prev };
  const avg = graded.length ? (graded.reduce((a, r) => a + Math.min(r.ms, BLITZ_SECONDS * 1000), 0) / graded.length / 1000).toFixed(1).replace('.', ',') : '0';
  return (
    <div className="stack" style={{ gap: 16, paddingTop: 20 }}>
      <div className="result-stage" style={{ textAlign: 'center' }}>
        <div className="row" style={{ justifyContent: 'center', alignItems: 'flex-end', gap: 4 }}>
          <motion.div initial={reducedMotion() ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} style={{ display: 'inline-grid', placeItems: 'center', position: 'relative' }}>
            <div className="orb-glow" style={{ inset: '-20%' }} />
            <Mascot mood={pct >= 0.6 ? 'cheer' : pct >= 0.4 ? 'happy' : 'think'} size={118} />
          </motion.div>
          {promoted || advanced || best >= 3 || (graded.length >= 3 && pct >= .8) || record?.isNew ? <Award key={String(promoted)} promotion={promoted} /> : <Gavel />}
        </div>
        <div className="caps" style={{ marginTop: 6 }}>{blitz ? 'Relâmpago' : s.timedOut ? 'Tempo esgotado' : 'Resultado do treino'}</div>
        {blitz && <div className={`blitz-score${record.isNew ? ' new' : ''}`}><IBolt size={18} /> {ok} de {graded.length}{record.isNew ? ' · novo recorde!' : ` · recorde: ${record.prev}`}</div>}
        <h1 className="display" style={{ marginTop: 4, fontSize: 32 }}>{resultTitle}</h1>
        {gained > 0 && <div className="xp-gain"><XPTokens />+<CountUp to={gained} /> pontos</div>}
        {(promoted || advanced) && after && (
          <motion.div className="promo" initial={reducedMotion() ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.9 }}>
            <span className="caps" style={{ color: '#fff' }}>{promoted ? 'Promoção!' : 'Novo nível!'}</span>
            <strong>{before?.name} {before?.sub} → {after.name} {after.sub}</strong>
          </motion.div>
        )}
        <p className="muted" style={{ marginTop: 6 }}>{blitz ? `${avg} s por resposta` : duration} · {s.results.length} {s.results.length === 1 ? 'atividade' : 'atividades'}{best >= 3 ? ` · melhor sequência: ${best}` : ''}</p>
        {wrong[0] && <p className="bubble summary-tip">Capi sugere revisar {wrong[0].where || (wrong[0].articleId && getArticle(wrong[0].articleId)?.art.lab) || 'as questões em que você errou'}.</p>}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <div className="card grow" style={{ textAlign: 'center' }}><div className="title-l">{graded.length ? Math.round((ok / graded.length) * 100) : 0}%</div><div className="xsmall muted">acertos</div></div>
        <div className="card grow" style={{ textAlign: 'center' }}><div className="title-l">{ok}</div><div className="xsmall muted">{ok === 1 ? 'correta' : 'corretas'}</div></div>
        <div className="card grow" style={{ textAlign: 'center' }}><div className="title-l">{missed}</div><div className="xsmall muted">a revisar</div></div>
      </div>
      <ScoreCard answers={graded.map(r=>!!r.correct)} previous={previous} label={blitz ? 'Relâmpago' : 'Resultado do treino'}
        complete={!s.timedOut && !!s.results.length && s.results.length >= s.items.length} />
      <ProgressReport session={s} />
      {summaryMap.order.length > 1 && (
        <section className="card stack" style={{ gap: 10 }} aria-label="Mapa da legislação desta sessão">
          <div className="caps">Mapa da legislação</div>
          <StatusLegend />
          <LawStatusGrid ids={summaryMap.order} status={summaryMap.status} />
        </section>
      )}
      {wrong.length > 0 && (
        <div className="list">
          <div className="caps" style={{ padding: '12px 16px 4px' }}>Revise estes pontos</div>
          {wrong.filter((w, i, arr) => arr.findIndex((x) => (x.where ?? x.key) === (w.where ?? w.key)) === i).slice(0, 8).map((w) => {
            const a = w.articleId ? getArticle(w.articleId) : null;
            const doctrine = doctrineQuestion(w.key);
            const c = w.conceptId ? findLawConcept(w.conceptId) : null;
            return (
              <button key={w.key} className="list-item" disabled={!a && !doctrine} onClick={() => {
                if (a) nav.push({ name: 'article', id: a.art.id, unitId: w.unitId });
                else if (doctrine) nav.push({ name: 'doutrina-curso', id: doctrine.course.id });
              }}>
                <div className="grow small">{w.where ?? (a ? articleTitle(a.law.id, a.art) : c ? c.pergunta : w.prompt)}</div>
                {(a || doctrine) && <IChevR className="chev" />}
              </button>
            );
          })}
        </div>
      )}
      <div className="answer-dock summary-dock">
        {!!wrong.length && <button className="btn btn-primary btn-block" onClick={() => onNext({
          area: s.config.area, focus: s.config.focus, mode: s.config.mode, minutes: 0, title: 'Revisão dos erros', activity: 'retry',
        }, wrong)}>Refazer {wrong.length} {wrong.length === 1 ? 'erro' : 'erros'} agora</button>}
        {followup && <button className={`btn btn-block ${wrong.length ? 'btn-quiet' : 'btn-primary'}`} onClick={() => onNext(followup.config)}>{followup.label}</button>}
        <button className={`btn btn-block ${wrong.length || followup ? 'btn-quiet' : 'btn-primary'}`} onClick={onClose}>Concluir</button>
      </div>
    </div>
  );
}

export function Timer({ startedAt, deadline, onTimeout }: { startedAt: number; deadline: number | null; onTimeout?: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const remaining = deadline === null ? null : Math.ceil((deadline - now) / 1000);
  const fired = useRef(false);
  useEffect(() => { if (remaining !== null && remaining <= 0 && !fired.current) { fired.current = true; onTimeout?.(); } }, [remaining, onTimeout]);
  const v = remaining !== null ? Math.max(0, remaining) : elapsed;
  const mm = String(Math.floor(v / 60)).padStart(2, '0'), ss = String(v % 60).padStart(2, '0');
  return <span className={`timer glass${remaining !== null && remaining <= 60 ? ' low' : ''}`} role="timer" aria-label={remaining !== null ? `Tempo restante ${mm}:${ss}` : `Tempo decorrido ${mm}:${ss}`}><ClockRing elapsed={elapsed} remaining={remaining} duration={((deadline ?? startedAt) - startedAt) / 1000} /> {mm}:{ss}</span>;
}

/** Relâmpago: anel de 10 s por questão; ao zerar, conta como erro. */
const BLITZ_TIMEOUT: Answer = { correct: false, given: '(tempo esgotado)' };

function BlitzClock({ deadline, onTimeout }: { deadline: number; onTimeout: () => void }) {
  const [initialMs] = useState(() => Math.max(0, deadline - Date.now()));
  const [left, setLeft] = useState(Math.ceil(initialMs / 1000));
  const fn = useRef(onTimeout); fn.current = onTimeout;
  useEffect(() => {
    let previous = BLITZ_SECONDS;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (remaining > 0 && remaining <= 3 && remaining < previous) haptic('soft');
      previous = remaining;
      setLeft(remaining);
    };
    tick();
    const i = setInterval(tick, 250);
    const t = setTimeout(() => fn.current(), Math.max(0, deadline - Date.now()));
    return () => { clearInterval(i); clearTimeout(t); };
  }, [deadline]);
  return (
    <span className={`blitz-clock${left <= 3 ? ' low' : ''}`} role="timer" aria-label={`${left} segundos`}>
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" className="bc-track" /><circle cx="18" cy="18" r="15.5" className="bc-ring" style={{ animationDuration: `${BLITZ_SECONDS}s`, animationDelay: `${initialMs - BLITZ_SECONDS * 1000}ms` }} /></svg>
      <b>{left}</b>
    </span>
  );
}

export function SessionScreen({ active, resume, config, plan, retryItems }: {
  active: boolean; resume?: boolean; config?: SessionConfig; plan?: Plan; retryItems?: readonly Exercise[];
}) {
  const [s, setS] = useState<SessionState | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [seconds, setSeconds] = useState(3);
  const [autoPaused, setAutoPaused] = useState(false);
  const [levelSheet, setLevelSheet] = useState(false);
  const [mapSheet, setMapSheet] = useState(false);
  const [mapScope, setMapScope] = useState<'sessao' | 'lei'>('sessao');
  const [lawSheet, setLawSheet] = useState(false);
  const [readingExplanation, setReadingExplanation] = useState(false);
  const settings = useSettings();
  const shownAt = useRef(Date.now());
  const [err, setErr] = useState<string | null>(null);
  const [previous, setPrevious] = useState<SessionState | null>(null);

  const opening = useRef<Promise<{ state: SessionState | null; interrupted?: boolean }>>();
  const acting = useRef(false);
  const questionBody = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const [timeExpired, setTimeExpired] = useState(false);
  const openSaved = async () => {
    const saved = await resumeSession();
    const item = saved?.items[saved.index];
    if (!saved || !item || saved.results.length <= saved.index || saved.results.at(-1)?.key !== item.key) return saved;
    let next = { ...saved, index: saved.index + 1, draft: undefined, previewSecond: undefined, questionMs: undefined } as SessionState;
    if (next.config.blitz) next.blitzStartedAt = Date.now();
    if (next.config.infinite && next.index >= next.items.length - 3) next = await extendSession(next);
    if (next.index >= next.items.length) return finishSession(next, false, { expected: saved });
    await saveSession(next, saved);
    return next;
  };
  const openNew = async (options: SessionConfig, interrupted?: SessionState) => {
    const next = await buildSession(options, false, retryItems);
    if (!next.items.length) return next;
    // A confirmação vale só para o treino que foi mostrado ao jogador.
    if (interrupted) await finishSession(interrupted, false, { expected: interrupted, replacement: next });
    else await saveSession(next, null);
    if (plan) savePlan(plan);
    return next;
  };
  const show = (st: SessionState | null) => {
    if (!st?.items.length) {
      setErr(st?.config.planner ? 'Sem atividades pendentes na meta de hoje.' : 'Nenhuma atividade disponível neste recorte. Escolha outro conteúdo ou modo.');
      return;
    }
    setS(st);
    const now = Date.now();
    shownAt.current = st.config.blitz && st.blitzStartedAt != null
      ? Math.min(st.blitzStartedAt, now) : now - (st.questionMs ?? 0);
  };
  useEffect(() => {
    let mounted = true;
    opening.current ??= resume ? openSaved().then((state) => ({ state })) : (async () => {
      const saved = await loadSession();
      if (sessionInProgress(saved)) return { state: saved, interrupted: true };
      return { state: config ? await openNew(config) : null };
    })();
    void opening.current.then(({ state, interrupted }) => {
      if (!mounted) return;
      if (interrupted && state) setPrevious(state);
      else show(state);
    }).catch((error) => {
      if (!mounted) return;
      if (!(error instanceof SessionConflict)) console.error(error);
      setErr(error instanceof SessionConflict ? error.message : 'Não foi possível montar a sessão.');
    });
    return () => { mounted = false; };
  }, [resume, config]);

  const chooseSession = async (keep: boolean) => {
    if (!previous || acting.current) return;
    acting.current = true;
    try {
      show(keep ? await openSaved() : config ? await openNew(config, previous) : null);
      setPrevious(null);
    } catch (error) {
      if (!(error instanceof SessionConflict)) console.error(error);
      if (error instanceof SessionConflict) {
        setPrevious(null);
        setErr(error.message);
      } else toast('Não foi possível abrir o treino. Sua sessão anterior continua salva.');
    } finally { acting.current = false; }
  };

  const ex = s && s.index < s.items.length ? s.items[s.index] : null;
  const previewKey = s?.config.mode === 'memorizar-guiada' && ex?.kind === 'cloze-multi' && !answer ? `${s.id}:${s.index}` : null;
  const [preview, setPreview] = useState<{ key: string; second: number } | null>(null);
  const previewSecond = preview && preview.key === previewKey ? preview.second : s?.previewSecond ?? (s?.draft?.length ? GUIDED_MEMORY_SECONDS + 1 : 1);
  const previewArticle = previewKey && ex?.articleId ? getArticle(ex.articleId)?.art : undefined;
  const previewCompanion = previewArticle && ex?.companionUnitId ? getUnit(ex.companionUnitId) : undefined;
  const readingPreview = !!previewArticle && previewSecond <= GUIDED_MEMORY_SECONDS;
  const previewUnits = useMemo(() => {
    const unit = previewArticle?.units.find(({ id }) => id === ex?.unitId);
    return previewArticle && unit ? new Set([...contextChain(previewArticle, unit).map(({ id }) => id), unit.id]) : undefined;
  }, [previewArticle, ex?.unitId]);
  const previewClock = useRef({ key: '', elapsed: 0 });
  const canRead = active && !lawSheet && !levelSheet && !mapSheet;
  useEffect(() => {
    if (!canRead || !readingPreview || !previewKey) return;
    if (previewClock.current.key !== previewKey) {
      previewClock.current = { key: previewKey, elapsed: ((s?.previewSecond ?? 1) - 1) * 1000 };
    }
    const clock = previewClock.current;
    let started: number | undefined;
    let timer: number;
    const stop = () => {
      window.clearTimeout(timer);
      if (started !== undefined) clock.elapsed += performance.now() - started;
      started = undefined;
    };
    const tick = () => {
      if (started === undefined || document.hidden) return;
      const elapsed = clock.elapsed + performance.now() - started;
      const second = Math.floor(elapsed / 1000) + 1;
      if (second > GUIDED_MEMORY_SECONDS) {
        shownAt.current = Date.now();
        questionBody.current?.scrollTo({ top: 0 });
        setPreview({ key: previewKey, second: GUIDED_MEMORY_SECONDS + 1 });
      } else {
        setPreview({ key: previewKey, second });
        timer = window.setTimeout(tick, second * 1000 - elapsed);
      }
    };
    const visibility = () => {
      stop();
      if (!document.hidden) { started = performance.now(); tick(); }
    };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => { stop(); document.removeEventListener('visibilitychange', visibility); };
  }, [canRead, previewKey, readingPreview, s?.previewSecond]);
  const skipPreview = () => {
    if (!previewKey) return;
    haptic('soft');
    shownAt.current = Date.now();
    questionBody.current?.scrollTo({ top: 0 });
    setPreview({ key: previewKey, second: GUIDED_MEMORY_SECONDS + 1 });
  };
  const taskId = s?.config.planner && plannerTaskKey(s.config.planner.day, s.config.planner.goal);
  useLayoutEffect(() => { questionBody.current?.scrollTo({ top: 0 }); }, [ex?.key, s?.index]);
  useEffect(() => {
    if (!lawSheet) return;
    const frame = requestAnimationFrame(() => reader.current?.querySelector('.law-unit.selected')?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [lawSheet]);

  // O limite da sessão continua correndo. Só o tempo efetivo da resposta
  // participa da meta e da avaliação de velocidade. O Relâmpago tem prazo próprio.
  useEffect(() => {
    if (!ex || answer || s?.config.blitz || readingPreview) return;
    let hiddenAt: number | undefined;
    const visibility = () => {
      const now = Date.now();
      if (document.hidden) hiddenAt ??= now;
      else if (hiddenAt !== undefined) {
        shownAt.current += Math.max(0, now - Math.max(hiddenAt, shownAt.current));
        hiddenAt = undefined;
      }
    };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [ex, s?.index, answer, readingPreview, s?.config.blitz]);

  const draftTimer = useRef<number>();
  const pendingDraft = useRef<{ before: SessionState; draft: string[] }>();
  const writingDraft = useRef<Promise<void>>();
  const flushDraft = useCallback(() => {
    window.clearTimeout(draftTimer.current);
    const pending = pendingDraft.current;
    pendingDraft.current = undefined;
    if (pending) {
      writingDraft.current = saveSessionDraft(pending.before, pending.draft).catch(error => {
        toast(error instanceof SessionConflict ? error.message : 'Não foi possível salvar o rascunho.');
      });
    }
    return writingDraft.current;
  }, []);
  useEffect(() => {
    const saveWhenHidden = () => { if (document.hidden) flushDraft(); };
    document.addEventListener('visibilitychange', saveWhenHidden);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      document.removeEventListener('visibilitychange', saveWhenHidden);
      window.removeEventListener('pagehide', flushDraft);
      flushDraft();
    };
  }, [flushDraft]);
  const updateDraft = useCallback((draft: string[]) => {
    if (!s || acting.current) return;
    const { id, index } = s;
    window.clearTimeout(draftTimer.current);
    setS((current) => current?.id === id && current.index === index ? { ...current, draft } : current);
    // Várias teclas podem chegar antes da gravação. Compare com o último valor enviado ao banco.
    pendingDraft.current = { before: pendingDraft.current?.before ?? s, draft };
    if (s.items[index]?.kind === 'cloze-type') draftTimer.current = window.setTimeout(flushDraft, 250);
    else flushDraft();
  }, [s, flushDraft]);

  const prevCard = useRef<CardRow | undefined>(undefined);
  const reviewId = useRef<number>();
  const [guess, setGuess] = useState<'sabia' | 'chutei' | null>(null);
  useEffect(() => setGuess(null), [ex?.key, s?.index]);
  const submit = useCallback(async (response: Answer) => {
    if (!s || !ex || answer || acting.current) return;
    const now = Date.now();
    const deadline = sessionDeadline(s);
    if (deadline !== null && now >= deadline) {
      setTimeExpired(true);
      return;
    }
    const a = s.config.blitz && now >= blitzDeadline(shownAt.current) ? BLITZ_TIMEOUT : response;
    acting.current = true;
    const streak = trailing(s.results) + 1;
    const award = a.correct && streakMessage(streak);
    if (award) { playSound('award',streak); haptic('award'); }
    else if (a.correct != null) playSound(a.correct ? 'correct' : 'stamp', streak);
    if (!award) haptic(a.correct ? 'ok' : a.correct === false ? 'bad' : 'tap');
    const elapsed = Math.max(0, now - shownAt.current);
    const ms = s.config.blitz ? Math.min(elapsed, BLITZ_SECONDS * 1000) : elapsed;
    const base = { articleId: ex.articleId, unitId: ex.unitId, conceptId: ex.conceptId, dim: ex.dim, type: ex.kind };
    const next: SessionState = { ...s, draft: undefined, questionMs: undefined, previewSecond: undefined, results: [...s.results, { key: ex.key, correct: a.correct, ms }] };
    let capiReaction: CapiReaction | undefined;
    try {
      await flushDraft();
      reviewId.current = undefined;
      prevCard.current = undefined;
      await db.transaction('rw', db.cards, db.reviews, db.kv, async () => {
        await requireCurrentSession(s);
        const submitted = a.given?.split(' | ') ?? [];
        const missedBlank = ex.blanks?.find((blank, i) => fold(blank.answer) !== fold(submitted[i] ?? ''));
        if (a.correct !== null) {
          if (a.correct) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const [latest, firstToday] = await Promise.all([
              latestCardReview(ex.key),
              db.reviews.where('at').aboveOrEqual(today.getTime()).filter((review) => review.correct).first(),
            ]);
            capiReaction = latest?.correct === false ? 'recovered' : firstToday ? 'correct' : 'first';
          }
          const { area, focus } = s.config;
          const subject = ex.key.startsWith('G:') ? 'Língua Portuguesa' : ex.doctrine ? doctrineLabel(ex.doctrine.courseId)
            : focus.startsWith('topico:') ? focus.slice(7) : focus.startsWith('topic-law:') ? focus.split(':').slice(2).join(':') : undefined;
          const recorded = await recordAnswer({ exam:area, subject, cardId: ex.key, base, correct: !!a.correct, ms, expectedMs: ex.expectedMs, mode: s.config.mode, type: ex.kind,
            alternatives: ex.blanks?.flatMap(b => b.options.filter(o => o !== b.answer))
              ?? ex.options?.filter(o => !o.correct && o.text.length <= 80).map(o => o.text),
            given: a.given, expected: ex.answer, target: missedBlank?.answer ?? ex.altered?.from ?? ex.stem.find((part) => part.blank)?.t });
          prevCard.current = recorded.previous;
          reviewId.current = recorded.reviewId;
          next.results[next.results.length - 1].reviewId = recorded.reviewId;
          if (taskId) await recordPlannerExercise(taskId, ex.key);
        }
        await db.kv.put({ key: 'session', value: next });
      });
      setS(next);
      setSeconds(3);
      setAutoPaused(false);
      setReadingExplanation(false);
      setAnswer({ ...a, capiReaction });
    } catch (error) {
      if (!(error instanceof SessionConflict)) console.error(error);
      reviewId.current = undefined;
      toast(error instanceof SessionConflict ? error.message : 'Não foi possível salvar a resposta. Tente de novo.');
    } finally { acting.current = false; }
  }, [s, ex, answer, taskId, flushDraft]);

  const advance = useCallback(async () => {
    if (!s || !ex || acting.current || (isStudyQuestion(ex) && !answer)) return;
    acting.current = true;
    haptic('tap');
    try {
      const results = answer ? s.results : [...s.results, { key: ex.key, correct: null, ms: Math.max(0, Date.now() - shownAt.current) }];
      let next: SessionState = { ...s, results, draft: undefined, questionMs: undefined, previewSecond: undefined, index: s.index + 1 };
      if (s.config.blitz) next.blitzStartedAt = Date.now();
      if (s.config.infinite && next.index >= next.items.length - 3) {
        try { next = await extendSession(next); } catch { /* Ainda pode haver questões disponíveis. */ }
      }
      const done = next.index >= next.items.length;
      if (!answer) {
        await db.transaction('rw', db.cards, db.kv, async () => {
          await requireCurrentSession(s);
          if (ex.kind === 'read' && ex.articleId) {
            const read = await kvGet<string[]>('readArticles', []);
            await db.kv.put({ key: 'readArticles', value: [...new Set([...read, ex.articleId])] });
            const hit = getArticle(ex.articleId);
            if(hit){
              const {area,focus} = s.config;
              const subject = focus.startsWith('topico:') ? focus.slice(7) : focus.startsWith('topic-law:')
                ? focus.split(':').slice(2).join(':') : SOURCES.find(l=>l.id===hit.law.id)?.ramo ?? hit.law.id;
              await recordReading(area ?? 'geral', ex.articleId, subject.replace(/^\d+\.\s*/,''), articleTitle(hit.law.id,hit.art));
            }
            for (const unit of hit?.art.units ?? []) for (const dim of new Set(findTargets(unit).map((target) => target.dim))) {
              const key = `L:${unit.id}:${dim}`;
              await markSeen(key, { articleId: ex.articleId, unitId: unit.id, dim, type: 'read' });
              const card = await db.cards.get(key);
              if (card && card.stage < 1) await db.cards.update(key, { stage: 1 });
            }
          }
          if (ex.kind === 'term' && ex.termId) {
            const seen = await kvGet<string[]>('termsIntroduced', []);
            await db.kv.put({ key: 'termsIntroduced', value: [...new Set([...seen, ex.termId])] });
          }
          if (ex.kind === 'lesson' && ex.lessonId) {
            const lessons = await kvGet<string[]>('lessonsDone', []);
            await db.kv.put({ key: 'lessonsDone', value: [...new Set([...lessons, ex.lessonId])] });
          }
          if (taskId) await recordPlannerExercise(taskId, ex.key);
          if (!done) await saveSession(next);
        });
      } else if (!done) await saveSession(next, s);
      if (done) next = await finishSession(next, false, { expected: s });
      setS(next);
      setAnswer(null);
      setLawSheet(false);
      setReadingExplanation(false);
      shownAt.current = next.blitzStartedAt ?? Date.now();
    } catch (error) {
      toast(error instanceof SessionConflict ? error.message : 'Não foi possível avançar no treino. Tente de novo.');
      setAutoPaused(true);
    } finally { acting.current = false; }
  }, [s, ex, answer, taskId]);

  const end = useCallback(async (timedOut = false) => {
    if (!s || s.finishedAt || acting.current) return;
    acting.current = true;
    try {
      await flushDraft();
      setS(await finishSession(s, timedOut, { expected: s }));
      setAnswer(null);
    } catch (error) {
      toast(error instanceof SessionConflict ? error.message : 'Não foi possível encerrar o treino. Tente de novo.');
    } finally {
      acting.current = false;
    }
  }, [s, flushDraft]);
  useEffect(() => { if (timeExpired) void end(true); }, [timeExpired, end]);

  useEffect(() => {
    if (!active || !answer?.correct || autoPaused || levelSheet || lawSheet || readingExplanation) return;
    let tick: number;
    const schedule = () => {
      window.clearTimeout(tick);
      if (!document.hidden) tick = window.setTimeout(() => {
        if (document.hidden) return;
        if (seconds === 1) void advance();
        else setSeconds(seconds - 1);
      }, 1000);
    };
    schedule();
    document.addEventListener('visibilitychange',schedule);
    return () => { window.clearTimeout(tick); document.removeEventListener('visibilitychange',schedule); };
  }, [active, answer, autoPaused, levelSheet, lawSheet, readingExplanation, seconds, advance]);
  useLayoutEffect(() => {
    const body = questionBody.current;
    const verdict = body?.querySelector('.answer-feedback .verdict');
    if (!answer || !body || !verdict) return;
    const reveal = (initial: boolean) => {
      const frame = body.getBoundingClientRect(), result = verdict.getBoundingClientRect();
      // On rotation, leave the reader in the explanation if they scrolled past the verdict.
      if (!initial && result.top < frame.top) return;
      if (result.top < frame.top + 32 || result.bottom > frame.bottom) {
        body.scrollTop += result.top - frame.top - 36;
      }
    };
    reveal(true);
    const observer = new ResizeObserver(() => reveal(false));
    observer.observe(body);
    return () => observer.disconnect();
  }, [answer]);

  const close = async () => {
    if (acting.current) return;
    haptic('soft');
    acting.current = true;
    try {
      if (s && !s.finishedAt) {
        const pausedAt = Date.now();
        await flushDraft();
        await saveSession({ ...s, pausedAt, questionMs: Math.max(0, pausedAt - shownAt.current),
          previewSecond: previewKey ? previewSecond : undefined }, s);
        scheduleSync(0);
      }
      nav.back();
    } catch (error) {
      if (error instanceof SessionConflict) { toast(error.message); nav.back(); }
      else toast('Não foi possível pausar o treino. Tente de novo.');
    } finally {
      acting.current = false;
    }
  };
  // Mapa da legislação: resultado desta sessão por artigo e, na aba "Lei inteira", o histórico.
  const sessionMap = useMemo(() => s ? sessionArticleStatus(s) : null, [s?.items, s?.results]); // eslint-disable-line
  const mapLawId = ex?.lawId ?? (sessionMap?.order[0]?.split('.')[0]);
  const lawIds = useMemo(() => {
    const law = mapLawId ? getLaw(mapLawId) : undefined;
    return law ? law.articles.filter((a) => !a.rev).map((a) => a.id) : [];
  }, [mapLawId]);
  const lawStatus = useAsync(() => mapSheet && mapScope === 'lei' ? historyArticleStatus(lawIds) : Promise.resolve(undefined), [mapSheet, mapScope, lawIds, s?.results.length]);
  if (err) return <div className="stack" style={{ paddingTop: 40 }}>
    <div className="empty" role="status">{err}</div>
    {config?.activity === 'daily' && <button className="btn btn-primary" onClick={() => nav.replace({ name: 'jogar', adjust: true })}>Escolher outro treino</button>}
    <button className="btn btn-quiet" onClick={close}>Voltar</button>
  </div>;
  if (previous) return (
    <div className="stack" style={{ paddingTop: 40 }}>
      <h1 className="title-m">Você tem uma sessão em andamento</h1>
      <p className="small muted">Começar um novo treino encerra a sessão anterior. Suas respostas registradas ficam no histórico.</p>
      <button className="btn btn-primary" onClick={() => void chooseSession(false)}>{config?.title ? `Começar ${config.title}` : 'Encerrar a anterior e começar'}</button>
      <button className="btn btn-quiet" onClick={() => void chooseSession(true)}>Retomar treino anterior</button>
      {/* Voltar leva de novo à escolha do treino (o Jogar foi substituído por esta tela). */}
      <button className="btn btn-quiet" onClick={() => { haptic('soft'); nav.replace({ name: 'jogar', adjust: true }); }}>Voltar à escolha do treino</button>
    </div>
  );
  if (!s) return <TucaLoading msg="Montando sua sessão" full />;
  if (!ex) return <Summary s={s}
    onClose={async () => {
      try { await saveSession(null, s); }
      catch (error) {
        if (!(error instanceof SessionConflict)) { toast('Não foi possível limpar o resumo. Tente de novo.'); return; }
      }
      await close();
    }}
    onNext={(next, retry) => nav.replace({ name: 'session', config: next, retryItems: retry })} />;

  const progress = s.config.infinite ? (s.index % 20) / 20 : s.index / s.items.length;
  const question = s.items.slice(0, s.index + 1).filter(isStudyQuestion).length;
  const total = s.items.filter(isStudyQuestion).length;
  const showMap = !!sessionMap && sessionMap.order.length > 1 && !ex.doctrine && !settings.studyFocus;
  const position = isStudyQuestion(ex) ? `Questão ${question}${s.config.infinite ? '' : ` de ${total}`}` : `Etapa ${s.index + 1}`;
  const checkpoint = isStudyQuestion(ex) ? questionCheckpoint(question, s.config.infinite ? undefined : total, !!answer && answer.correct !== null) : null;
  const needsContinue = !!answer || ex.kind === 'read' || ex.kind === 'term';
  const article = ex.articleId ? getArticle(ex.articleId) : undefined;
  const where = ex.where ?? (article ? articleTitle(article.law.id, article.art) : undefined);
  const canConsult = !!article && canConsultStudySource(ex, answer?.correct);
  const countdownPaused = autoPaused || lawSheet || levelSheet || readingExplanation;
  const feedback = answer && answer.correct !== null && (
    <div className="stack answer-feedback">
      <TucaReact correct={answer.correct} reaction={answer.capiReaction} combo={answer.correct ? trailing(s.results) : 0}
        method={ex.doctrineParts ? undefined : ex.kind === 'cloze-type' ? 'Sem alternativas' : ex.options || ex.kind === 'cloze-multi' || ex.kind === 'tf' ? 'Com alternativas' : undefined}
        review={ex.practice === 'revisao' || ex.practice === 'revanche' || !!(prevCard.current?.fsrs.reps && isDue(prevCard.current.fsrs))}
        confidence={answer.correct && reviewId.current !== undefined && !s.config.blitz ? { value: guess, onPick: (v) => {
          if (guess !== null) return;
          setGuess(v);
          haptic('soft');
          if (v === 'chutei') void regradeAsGuess(prevCard.current, ex.key, reviewId.current).catch(() => toast('Não foi possível salvar o chute.'));
        } } : undefined} />
      {!ex.doctrine && <AnswerCorrection ex={ex} answer={answer} />}
      {!s.config.blitz && reviewId.current !== undefined && <SaveReview key={ex.key} cardId={ex.key} />}
    </div>
  );

  return (
    <div className="ex-wrap study-layout" data-preview={readingPreview || undefined} data-outcome={answer?.correct == null ? undefined : answer.correct ? "ok" : "bad"}>
      <header className="question-head">
        <div className="row question-toolbar">
          <button className="icon-btn glass" aria-label="Pausar e voltar" onClick={close}><IClose /></button>
          <div className="question-progress"><span className="small muted">{position}</span><Progress value={progress} /></div>
          {s.config.blitz ? (answer ? <span className="blitz-clock done"><IBolt size={16} /></span> : <BlitzClock key={ex.key + s.index} deadline={blitzDeadline(shownAt.current)} onTimeout={() => void submit(BLITZ_TIMEOUT)} />) : <Timer startedAt={s.startedAt} deadline={sessionDeadline(s)} onTimeout={() => setTimeExpired(true)} />}
          <button className="btn btn-quiet btn-sm focus-toggle" aria-label="Modo foco" aria-pressed={settings.studyFocus} onClick={() => setSettings({ studyFocus: !settings.studyFocus })}>Foco</button>
          {s.config.mode !== 'provar' && !s.config.blitz && <button className="icon-btn glass" onClick={() => setLevelSheet(true)} aria-label="Opções de leitura"><IText size={19} /></button>}
        </div>
        {readingPreview && (
          <div className="row memory-clock">
            <span className="memory-clock-face" role="timer" aria-label={`Segundo ${previewSecond} de ${GUIDED_MEMORY_SECONDS}`}
              style={{ '--clock-fill': `${previewSecond * 100 / GUIDED_MEMORY_SECONDS}%` } as CSSProperties}>
              <span aria-hidden="true"><b key={previewSecond}>{previewSecond}</b></span>
            </span>
            <span className="small"><ModeArt mode="memorizar-guiada" /> Memorize o trecho</span>
          </div>
        )}
        {checkpoint && !readingPreview && <p className="question-checkpoint small" role="status">
          <strong>Bloco {checkpoint.block}</strong>
          {checkpoint.remaining === 0 ? ' concluído' : checkpoint.remaining === 1 ? ' · falta 1 questão' : ` · faltam ${checkpoint.remaining} questões`}
        </p>}
        {where && (!answer && ex.kind === 'which-article' ? null : ex.doctrine
          ? <p className="question-module"><span className="muted">{doctrineLabel(ex.doctrine.courseId)}</span> · {where}</p>
          : <div className="question-reference">
            <LegalReference key={where + ':' + (ex.unitId ?? '')} where={where} unitId={ex.unitId} onOpen={canConsult ? () => {
              setAutoPaused(true);
              setLawSheet(true);
            } : undefined} />
            {article && !canConsult && !readingPreview && <span className="reference-lock"><ILock size={14} /> Texto após responder</span>}
          </div>)}
        {showMap && <LawStatusStrip ids={sessionMap!.order} status={sessionMap!.status} current={ex.articleId} onOpen={() => { setAutoPaused(true); setMapSheet(true); }} />}
        {canConsult && article && answer && !settings.studyFocus && <details className="study-reference-pane" onToggle={e=>{ if (e.currentTarget.open) setAutoPaused(true); }}>
          <summary>Texto legal ao lado</summary>
          <ArticleView art={article.art} selectedUnit={ex.unitId} showNotes={false}/>
        </details>}
        <div className="study-keys">
          {!readingPreview && !answer && ex.kind === 'cloze-multi' && <span><kbd>1–9</kbd> Escolher pela numeração</span>}
          {!answer && ex.kind === 'order' && <span><kbd>1–{ex.orderItems?.length}</kbd> Selecionar inciso</span>}
          {!answer && ex.kind === 'tf' && <span><kbd>1</kbd> Igual à lei · <kbd>2</kbd> Há alteração</span>}
          {!readingPreview && !answer && ex.options && !ex.doctrineParts && <span><kbd>1–{ex.options.length}</kbd> Selecionar alternativa</span>}
          {(readingPreview || needsContinue) && <span><kbd>{settings.bindings.advance}</kbd> Avançar</span>}
          <span><kbd>{settings.bindings.pause}</kbd> Pausar e voltar</span>
        </div>
      </header>
      <div className="question-body" ref={questionBody}>
        <div key={`${s.index}:${ex.key}:${readingPreview}`} className="stack question-content" data-blitz={s.config.blitz || undefined}>
          {readingPreview && previewArticle ? (
            <section className="law-art stack" aria-label="Leitura antes das lacunas">
              {/* Só o trecho da questão: o dispositivo e o caput/inciso que o introduz, não o artigo inteiro. */}
              <ArticleView art={previewArticle} showNotes={false} selectedUnit={ex.unitId} only={previewUnits} />
              {previewCompanion && previewCompanion.art.id !== previewArticle.id && (
                <div className="law">
                  <div className="law-lab">{articleTitle(previewCompanion.law.id, previewCompanion.art)}</div>
                  <UnitView u={previewCompanion.unit} lawId={previewCompanion.law.id} showNotes={false} />
                </div>
              )}
            </section>
          ) : ex.kind === 'lesson' ? (
            <LessonPlayer id={ex.lessonId!} onDone={advance} embedded />
          ) : ex.doctrineParts ? (
            <>
              <DoctrineQuestion parts={ex.doctrineParts} draft={s.draft ?? []} result={answer?.doctrineChoices}
                active={active && !lawSheet && !levelSheet} onDraft={updateDraft} onInspect={setReadingExplanation}
                onAnswer={(correct, choices) => void submit({
                  correct, doctrineChoices: choices,
                  given: choices.map((id, i) => ex.doctrineParts?.[i].options.find((option) => option.id === id)?.text ?? '').join(' | '),
                })} />
              {feedback}
            </>
          ) : (
            <>
              <KindBadge ex={ex} />
              <ExerciseView ex={ex} draft={s.draft ?? []} onDraft={updateDraft} mode={s.config.mode} onAnswer={submit} answer={answer} feedback={feedback}
                onInspect={setReadingExplanation} />
            </>
          )}
        </div>
      </div>
      {ex.kind !== 'lesson' && (
        <footer className="answer-dock">
          {answer?.correct && <div className="auto-countdown">
            <span className="row" role="timer" aria-label={countdownPaused ? 'Avanço automático pausado' : `Avanço automático em ${seconds} segundos`}>
              <span className="auto-clock" data-seconds={seconds} aria-hidden="true">{countdownPaused ? 'Ⅱ' : seconds}</span>
              {countdownPaused ? 'Avanço pausado' : 'Avanço automático'}
            </span>
            <button className="btn btn-quiet btn-sm" onClick={() => setAutoPaused(!autoPaused)}>{autoPaused ? 'Retomar avanço' : 'Pausar avanço'}</button>
          </div>}
          {readingPreview && <button className="btn btn-primary btn-block" onClick={skipPreview}>Já memorizei</button>}
          {needsContinue && <button className="btn btn-primary btn-block" onClick={advance}>{!s.config.infinite && s.index + 1 >= s.items.length ? 'Ver resumo' : ex.kind === 'read' || ex.kind === 'term' ? 'Entendi' : 'Próxima questão'}</button>}
          <button className="exit-link" onClick={() => void end()}>Encerrar e ver resumo</button>
        </footer>
      )}
      {canConsult && article && <Sheet key={s.index + ':' + ex.key} open={lawSheet} onClose={() => setLawSheet(false)} label="Consultar texto legal" tall>
        <div ref={reader} className="stack legal-peek">
          <div className="row between"><h2 className="title-m">{articleTitle(article.law.id, article.art)}</h2>
            <button className="btn btn-quiet btn-sm" onClick={() => setLawSheet(false)}>Voltar à pergunta</button></div>
          <ArticleView art={article.art} selectedUnit={ex.unitId} highlights={ex.unitId ? new Set([ex.unitId]) : undefined} showNotes={false} />
          <p className="small muted">{article.law.provenance.sourceName} · {article.law.provenance.versionLabel}</p>
        </div>
      </Sheet>}
      {sessionMap && <Sheet open={mapSheet} onClose={() => setMapSheet(false)} label="Mapa da legislação" tall>
        <div className="stack">
          <h2 className="title-m">Mapa da legislação</h2>
          <Segmented label="Mostrar" value={mapScope} options={[{ id: 'sessao', label: 'Nesta sessão' }, { id: 'lei', label: `Lei inteira${mapLawId && getLaw(mapLawId) ? ` (${getLaw(mapLawId)!.short})` : ''}` }]} onChange={setMapScope} />
          <StatusLegend />
          {mapScope === 'sessao'
            ? <LawStatusGrid ids={sessionMap.order} status={sessionMap.status} current={ex.articleId} />
            : lawStatus ? <LawStatusGrid ids={lawIds} status={lawStatus} current={ex.articleId} /> : <p className="small muted">Carregando…</p>}
          <p className="small muted">{mapScope === 'sessao' ? 'Cores pelas respostas desta sessão.' : 'Cores pela última resposta de cada questão, em todos os treinos.'}</p>
        </div>
      </Sheet>}
      <Sheet open={levelSheet} onClose={() => setLevelSheet(false)} label="Opções de leitura">
        <div className="stack">
          <h2 className="title-m">Opções de leitura</h2>
          <Segmented label="Tamanho da letra" value={settings.textSize} options={[{ id: 'm', label: 'Padrão' }, { id: 'l', label: 'Grande' }, { id: 'xl', label: 'Maior' }]} onChange={(textSize) => setSettings({ textSize })} />
          <h3 className="title-s">Nível de explicação</h3>
          <Segmented label="Nível" value={settings.level} options={LEVELS} onChange={(l) => setSettings({ level: l })} />
          {LEVELS.map((l) => <p key={l.id} className="small muted"><strong style={{ color: 'var(--text)' }}>{l.label}:</strong> {{ simples: 'explicação curta, para quem nunca estudou Direito.', tecnico: 'conceito jurídico com fundamentação e distinções.', concurso: 'diferenças, exceções e pontos cobrados em prova.' }[l.id]}</p>)}
        </div>
      </Sheet>
    </div>
  );
}
void getTerm;

/** Acertos seguidos no fim da lista de resultados. */
function trailing(results: SessionState['results']) {
  let n = 0;
  for (let i = results.length - 1; i >= 0; i--) { const r = results[i]; if (r.correct === null) continue; if (!r.correct) break; n++; }
  return n;
}

export function TucaReact({ correct, reaction, combo, method, review, confidence }: { correct: boolean; reaction?: CapiReaction; combo: number; method?: string; review: boolean; confidence?: { value: 'sabia' | 'chutei' | null; onPick: (v: 'sabia' | 'chutei') => void } }) {
  const milestone = streakMessage(combo);
  const mood = milestone && combo>=20 ? 'proud' : reaction === 'recovered' ? 'proud' : correct ? 'cheer' : 'sad';
  const say = confidence?.value === 'chutei'
    ? 'Vou trazer esta questão mais cedo na revisão.'
    : [method, correct && (review || reaction === 'recovered') ? 'Acertou na revisão' : null].filter(Boolean).join(' · ');
  return (
    <div data-milestone={milestone ? combo : undefined} className={`tuca-react verdict ${correct ? 'ok' : 'bad'}`} role="status">
      {correct && <Sparks count={Math.min(20, 6 + combo * 2)} />}
      <Mascot mood={mood} size={58} reaction={reaction ?? (correct ? 'correct' : 'incorrect')} />
      <Stamp ok={correct} />
      <div className="grow">
        <div className="row" style={{ gap: 6 }}>{correct ? <ICheck size={18} /> : <IX size={18} />}<strong>{correct ? 'Correto' : 'Não foi dessa vez'}</strong>{combo >= 3 && <span className="combo" data-streak={combo >= 50 ? 50 : combo >= 20 ? 20 : combo >= 10 ? 10 : combo >= 5 ? 5 : 3}><IFlame size={13} /> {combo}</span>}</div>
        {milestone && <strong className="streak-message">{milestone}</strong>}
        {say && <div className="say" style={{ color: 'var(--text)' }}>{say}</div>}
        {confidence && (
          <div className="row" style={{ gap: 6, marginTop: 6 }} role="group" aria-label="Você tinha certeza?">
            <span className="xsmall muted">Tinha certeza?</span>
            <button className="conf" disabled={confidence.value !== null} aria-pressed={confidence.value === 'sabia'} onClick={() => confidence.onPick('sabia')}>Sabia</button>
            <button className="conf" disabled={confidence.value !== null} aria-pressed={confidence.value === 'chutei'} onClick={() => confidence.onPick('chutei')}>Chutei</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** "Encontre o erro": cada palavra é tocável; a trocada é a resposta. */
function SpotView({ ex, answer, onAnswer, lawId, feedback }: { ex: Exercise; answer: Answer | null; onAnswer: (a: Answer) => void; lawId?: string; feedback: React.ReactNode }) {
  const answered = !!answer;
  const tapped = answer?.tokenIndex;
  const tokens = useMemo(() => {
    const out: { t: string; alt?: boolean; lab?: boolean }[] = [];
    for (const sg of ex.stem) {
      if (sg.strong) { out.push({ t: sg.t, lab: true }); continue; }
      for (const part of sg.t.split(/(\s+)/)) if (part) out.push({ t: part, alt: sg.altered });
    }
    return out;
  }, [ex.key]); // eslint-disable-line
  const tap = (i: number) => { if (answered) return; onAnswer({ correct: !!tokens[i].alt, given: tokens[i].t, tokenIndex: i }); };
  return (
    <div className="stack" style={{ gap: 14 }}>
      <MascotQuestion text={ex.prompt} />
      {ex.context?.length ? <div className="law-art law muted" style={{ fontSize: '0.92em', whiteSpace: 'pre-line' }}><Segs segs={ex.context} lawId={lawId} terms={false} /></div> : null}
      <div className="law-art law spot-text">
        {tokens.map((tk, i) => tk.lab ? <strong key={i}>{tk.t}</strong> : /^\s+$/.test(tk.t) ? <span key={i}>{tk.t}</span> : (
          <button key={i} className={`spot-w${answered && tk.alt ? ' is-alt' : ''}${answered && tapped === i && !tk.alt ? ' is-wrong' : ''}${!answered && tapped === i ? ' is-tapped' : ''}`} onClick={() => tap(i)} disabled={answered}>
            {tk.t}{answered && tk.alt && !tokens[i + 1]?.alt && <span className="spot-fix"> {ex.altered?.from}</span>}
          </button>
        ))}
      </div>
      {feedback}
      {answered && <Official ex={ex} highlight={ex.altered?.from} />}
    </div>
  );
}

/** Várias lacunas: preencha uma por vez, tocando nas alternativas. */
function MultiView({ ex, answered, onAnswer, feedback, draft, onDraft, given }: {
  draft: string[]; onDraft: (words: string[]) => void; given?: string; ex: Exercise; answered: boolean; onAnswer: (a: Answer) => void; feedback: React.ReactNode }) {
  const filled = answered ? given?.split(' | ') ?? [] : draft;
  const blanks = ex.blanks ?? [];
  const cur = filled.length;
  const choose = (w: string) => {
    if (answered) return;
    haptic('soft');
    const next = [...filled, w];
    if (next.length < blanks.length) onDraft(next);
    if (next.length === blanks.length) onAnswer({ correct: next.every((x, i) => fold(x) === fold(blanks[i].answer)), given: next.join(' | ') });
  };
  let bi = -1;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <MascotQuestion text={ex.prompt} />
      {ex.context?.length ? <div className="law-art law muted" style={{ fontSize: '0.92em', whiteSpace: 'pre-line' }}>{ex.context.map((c, i) => c.strong ? <strong key={i} className={ART_TAG.test(c.t) ? 'art-tag' : undefined}>{c.t}</strong> : <span key={i}>{c.t}</span>)}</div> : null}
      <div className="law-art law" style={ex.companionUnitId ? { whiteSpace: 'pre-line' } : undefined}>
        {ex.stem.map((sg, i) => {
          if (sg.strong) return <strong key={i}>{sg.t}</strong>;
          if (!sg.blank) return <span key={i}>{sg.t}</span>;
          bi++;
          const v = filled[bi]; const ok = answered && v !== undefined && fold(v) === fold(blanks[bi].answer);
          return <span key={i} aria-label={`Lacuna ${bi + 1}${v ? `: ${v}` : ''}`} data-filled={v !== undefined || undefined} className={`mblank${bi === cur && !answered ? ' current' : ''}${answered ? (ok ? ' ok' : ' bad') : ''}`}><sup>{bi + 1}</sup>{v ?? '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0'}{answered && !ok && <span className="mfix"> {blanks[bi].answer}</span>}</span>;
        })}
      </div>
      {!answered && blanks[cur] && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="xsmall muted">Lacuna {cur + 1} de {blanks.length}</div>
          <div className="chips memory-choices" key={cur}>{blanks[cur].options.map((o, i) => <button key={o} className="chip" style={{ fontSize: 15, minHeight: 42 }} onClick={e => { fitWord(e.currentTarget); playSound("glass"); choose(o); }}>{i < 9 && <kbd className="choice-key" aria-hidden="true" data-key={i + 1} />}{o}</button>)}</div>
        </div>
      )}
      {!answered && cur > 0 && <button className="btn btn-sm btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onDraft(filled.slice(0, -1))}>Desfazer</button>}
      {feedback}
      {answered && <Official ex={ex} />}
    </div>
  );
}

function SaveReview({ cardId }: { cardId: string }) {
  const [saved, setSaved] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void db.marks.get(reviewMarkId(cardId)).then((mark) => { if (active) setSaved(!!mark); }).catch(() => {});
    return () => { active = false; };
  }, [cardId]);
  return (
    <button className="btn btn-quiet save-review" aria-pressed={saved} disabled={busy || saved === undefined} onClick={async () => {
      setBusy(true);
      try { await setReviewMark(cardId, !saved); setSaved(!saved); }
      catch { toast('Não foi possível atualizar sua lista de revisão'); }
      finally { setBusy(false); }
    }}>{saved ? 'Salva para revisão' : 'Salvar para revisar'}</button>
  );
}

function AnswerCorrection({ ex, answer }: { ex: Exercise; answer: Answer }) {
  if (ex.kind === 'cloze-multi' && ex.blanks) {
    const given = (answer.given ?? '').split(' | ');
    const errors = ex.blanks.flatMap((blank, i) => {
      const entered = given[i]?.trim() || 'Em branco';
      if (fold(entered) === fold(blank.answer)) return [];
      const diff = wordDiff(entered,blank.answer);
      const note = trapNote(blank.answer,entered);
      return [<section key={i} className="blank-compare">
        <strong>Lacuna {i+1}</strong>
        <p>Sua resposta · {diff.map((part,k)=>part.op==='add'?null:part.op==='del'?<del key={k}>{part.t}</del>:part.t)}</p>
        <p>A lei diz · {diff.map((part,k)=>part.op==='del'?null:part.op==='add'?<mark className="answer-change" key={k}>{part.t}</mark>:part.t)}</p>
        {note && <small>{note.texto}</small>}
      </section>];
    });
    return errors.length ? <div className="trap-card small">{errors}</div> : null;
  }
  const timedOut = answer.given === '(tempo esgotado)';
  const option = ex.options?.find((o) => o.correct);
  const wrongExplanation = !answer.correct && ex.options?.find((o) => o.id === answer.optionId)?.why;
  let right = option?.text ?? ex.answer ?? '';
  let given = timedOut ? 'Tempo esgotado' : answer.given?.trim() || 'Em branco';
  let change = '';
  let note: ReturnType<typeof trapNote>;
  let label = ex.family === 'literal' && ex.articleId ? 'A lei diz' : 'Resposta esperada';
  if (ex.kind === 'which-article') label = 'Dispositivo correto';
  if (ex.kind === 'rubric') label = 'Rubrica correta';
  if (ex.kind === 'ce') label = 'Gabarito';
  if (ex.kind === 'tf' || ex.kind === 'spot') {
    if (ex.kind === 'tf') {
      given = answer.given === 'V' ? 'Igual à lei' : answer.given === 'F' ? 'Há alteração' : given;
      right = ex.altered?.from ?? 'O trecho está igual à lei';
    } else {
      right = ex.altered?.from ?? '';
    }
    if (ex.altered) {
      change = `O enunciado trazia “${ex.altered.to}”.`;
      note = trapNote(ex.altered.from, ex.altered.to);
    }
  } else if (ex.kind === 'order') {
    const order = (answer.given ?? '').split('|');
    const index = ex.orderItems?.findIndex((item, i) => item.id !== order[i]) ?? -1;
    if (index < 0) return null;
    right = ex.orderItems![index].t;
    given = ex.orderItems?.find((item) => item.id === order[index])?.t ?? given;
    label = `Na posição ${index + 1}`;
  }
  if (!right) return null;
  if (ex.family === 'literal' && !timedOut && !answer.correct) {
    if (!ex.altered && ex.kind !== 'tf' && ex.kind !== 'order') note = trapNote(right, given);
    if (!change && ex.kind !== 'tf' && ex.kind !== 'ce' && ex.kind !== 'order' && !note) {
      const hasNegation = (value: string) => /\b(?:nao|nunca|nem)\b/.test(fold(value));
      if (hasNegation(right) !== hasNegation(given)) change = 'A negação inverte o sentido deste trecho.';
      else if (ex.dim === 'prazos') change = 'O prazo depende do número e da unidade de tempo do dispositivo.';
      else if (ex.dim === 'excecoes') change = 'A expressão indica em que condição a regra do artigo se aplica.';
      else change = 'Confira a redação no trecho destacado abaixo.';
    }
  }
  const explanation = [change, note?.texto ?? (wrongExplanation || option?.why)].filter(Boolean).join(' ');
  const comparison = ex.kind === 'ce' ? '' : ex.altered?.to ?? (ex.kind === 'tf' || ex.kind === 'spot' ? '' : given);
  const diff = ex.family === 'literal' && !timedOut && comparison && fold(comparison) !== fold(right)
    ? wordDiff(comparison, right) : [];
  return (
    <div className="trap-card small">
      {(!answer.correct || ex.kind === 'tf' || ex.kind === 'spot' || fold(given) !== fold(right)) && <p><strong>Sua resposta</strong> · {comparison === given && diff.length ? diff.map((part,k)=>part.op==='add'?null:part.op==='del'?<del key={k}>{part.t}</del>:part.t) : given}</p>}
      <p><strong>{label}</strong> · {diff.length ? diff.map((part, index) => part.op === 'del' ? null
        : part.op === 'add' ? <mark className="answer-change" key={index}>{part.t}</mark> : <span key={index}>{part.t}</span>) : right}</p>
      {explanation && <p className="muted"><strong>O que muda</strong> · {explanation}</p>}
    </div>
  );
}

/** Carimbo de decisão: DEFERIDO (acerto, com faíscas) ou INDEFERIDO (erro). */
function Stamp({ ok }: { ok: boolean }) {
  const rm = reducedMotion() || isLowPerformance();
  return (
    <div className={`stamp ${ok ? 'ok' : 'bad'}`} aria-hidden="true">
      <motion.span className="stamp-ink" initial={rm ? false : { scale: 1.4, opacity: 0, rotate: -7 }} animate={{ scale: 1, opacity: 1, rotate: -12 }}
        transition={rm ? { duration: 0 } : { type: 'spring', stiffness: 490, damping: 28 }}>{ok ? 'DEFERIDO' : 'INDEFERIDO'}</motion.span>
      {ok && !rm && Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <motion.i key={i} className="spark" initial={{ x: 0, y: 0, opacity: 0, scale: .6 }}
          animate={{ x: Math.cos(a) * 40, y: Math.sin(a) * 25, opacity: [0, 1, 0], scale: .35 }}
          transition={{ duration: .52, delay: .1, ease: 'easeOut' }} />;
      })}
    </div>
  );
}

/** Martelo que bate no fim da sessão. */
function Gavel() {
  const rm = reducedMotion() || isLowPerformance();
  return (
    <div className="gavel-wrap" aria-hidden="true">
      <motion.svg width="92" height="92" viewBox="0 0 92 92" initial={rm ? false : { rotate: -42 }}
        animate={{ rotate: rm ? 0 : [-42, 5, -3, 0] }}
        transition={rm ? { duration: 0 } : { duration: .65, times: [0, .54, .78, 1], ease: 'easeIn' }}
        style={{ originX: '78%', originY: '78%' }}>
        <defs><linearGradient id="gw" x1="0" x2="1"><stop offset="0" stopColor="#a8714a" /><stop offset="1" stopColor="#6b4329" /></linearGradient></defs>
        <g transform="rotate(-40 46 46)"><rect x="18" y="26" width="44" height="20" rx="5" fill="url(#gw)" /><rect x="14" y="24" width="8" height="24" rx="2.5" fill="#f1d99a" /><rect x="58" y="24" width="8" height="24" rx="2.5" fill="#f1d99a" /><rect x="37" y="44" width="7" height="40" rx="3" fill="#7a4d30" /></g>
      </motion.svg>
      <motion.div className="gavel-base" initial={rm ? false : { scaleX: 0.6, opacity: 0 }} animate={{ scaleX: 1, opacity: 1 }} transition={{ delay: 0.45 }} />
      {!rm && <motion.div className="gavel-bang" initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ delay: 0.42, duration: 0.6 }} />}
    </div>
  );
}

function CountUp({ to }: { to: number }) {
  const instant = reducedMotion() || isLowPerformance();
  const [v, setV] = useState(instant ? to : 0);
  useEffect(() => {
    if (instant) { setV(to); return; }
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    let raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [instant, to]);
  return <>{v.toLocaleString('pt-BR')}</>;
}
