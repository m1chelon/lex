import { ModeArt } from '../ui/GameArt';
import { TucaLoading } from "../ui/TucaLoading";
// Treino por edital e acesso à legislação por matéria.
import { liveQuery } from 'dexie';
import { CatalogCard, CatalogSearch, Library } from '../ui/Catalog';
import { fold } from '../learn/text';
import { Fragment, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { areaLaws, getArea } from '../core/areas';
import { SOURCES } from '../core/sources';
import { articleTitle, coverage, ensureLaws, getArticle, getLaw, getManifest } from '../data/corpus';
import { COURSE_NAME, courseTopics, topicoLabel, usePlan } from '../learn/plan';
import { courseStats, loadCourseProgress, loadExamCoverage, practiceArticles, type CourseProgress, type Practice } from '../learn/courseProgress';
import { loadSession, recentSequences } from '../learn/session';
import { CourseCover } from '../ui/CourseCover';
import { Flag } from '../ui/Flags';
import { TINT } from '../ui/IconTile';
import { lawStyle, SubjectGlyph } from '../ui/ramo';
import { useAmbient } from '../ui/ambient';
import { nav } from '../ui/nav';
import { PageHeader, SectionHeader, toast, useAsync } from '../ui/primitives';
import { haptic, setSettings } from '../ui/settings';
import { IStudy, IBrain, IColumns, IClipboard, IProgressChart, ICalendar, IChevR, IExternal, IHistory, IMap, IPlay, ISearch, ITrophy, IX } from '../ui/icons';
import { useCorpusVersion } from '../data/useCorpusVersion';
import { coveragePercent, StudyMetrics } from '../ui/StudyMetrics';
import { editalSubject } from '../content/editalBasico';
import { EditalSubjectCard } from './EditalSubject';

const TjmsContent = lazy(() => import("./TjmsContent").then(m => ({ default: m.TjmsContent })));

export function ConcursosScreen({ active }: { active: boolean }) {
  const version = useCorpusVersion();
  const plan = usePlan();
  const [query, setQuery] = useState('');
  const term = fold(query.trim());
  const exams = (['tjsp', 'tjms', 'tjdft'] as const).filter(id =>
    fold([COURSE_NAME[id], getArea(id).title, getArea(id).edital?.orgao, getArea(id).subtitle, ...courseTopics(id).map(item => item.topico)].join(' ')).includes(term));
  const showGeneral = fold('Sem edital Direito em geral qualquer lei ou matéria').includes(term);
  const general = plan?.scope.kind === 'geral' ? plan.scope : { kind: 'geral' as const, ramo: 'Constitucional' as const };
  const [coverageByArea, setCoverage] = useState<Partial<Record<'tjsp' | 'tjms' | 'tjdft', { seen: number; total: number }>>>({});
  useEffect(() => {
    if (!active) return;
    const sub = liveQuery(() => loadExamCoverage(true)).subscribe({ next: setCoverage, error: () => {} });
    return () => sub.unsubscribe();
  }, [active, version]);
  return (
    <div className="stack tab-content">
      <SectionHeader title="Concursos" description="Escolha o edital do seu concurso: o treino segue as leis que ele cobra." icon={<span className="section-icon contests"><ModeArt mode="hammer" /></span>}
        right={<button className="icon-btn glass" aria-label="Buscar no LEX" onClick={() => nav.push({ name: 'search' })}><ISearch size={20} /></button>} />
      <CatalogSearch label="Buscar concurso ou cargo" query={query} change={setQuery} />
      <Library>
        {exams.map(id => {
          const progress = coverageByArea[id];
          return <CatalogCard key={id} kind={id} title={COURSE_NAME[id]}
            active={plan?.scope.kind === 'curso' && plan.scope.area === id}
            icon={<Flag area={id} width={26} rounded={4} wave />}
            seen={progress?.seen} total={progress?.total}
            subtitle={progress?.total ? coveragePercent(progress.seen, progress.total) + ' da legislação praticada' : courseTopics(id).length + ' disciplinas de legislação'}
            onOpen={() => nav.push({ name: 'curso', id })} />;
        })}
        {showGeneral && <CatalogCard kind="geral" title="Sem edital" subtitle="Escolha uma lei ou matéria"
          icon={<Flag area="geral" width={26} rounded={4} wave />}
          onOpen={() => nav.push({ name: 'jogar', scope: general, adjust: true })} />}
      </Library>
      {!exams.length && !showGeneral && <p role="status">Nenhum concurso encontrado. Tente TJSP, TJMS ou TJDFT.</p>}
    </div>
  );
}

const PRACTICE = {
  review: { title: 'Revisar', detail: 'Artigos com revisão vencida', Icon: IHistory },
  errors: { title: 'Refazer erros', detail: 'Artigos com erro na última tentativa de algum exercício', Icon: IX },
  memory: { title: 'Memorizar', detail: 'Artigos sem literalidade firme', Icon: IBrain },
} as const;

const COURSE_BLOCKS: Record<string, string> = {
  I: 'Bloco I · Língua Portuguesa',
  II: 'Bloco II · Conhecimentos em Direito',
  III: 'Bloco III · Conhecimentos Gerais',
};

export function CursoScreen({ id, active }: { id: 'tjsp' | 'tjms' | 'tjdft'; active: boolean }) {
  const [query, setQuery] = useState('');
  const [trilha, setTrilha] = useState<'lei' | 'conteudo'>('lei');
  const version = useCorpusVersion();
  const { now } = useAmbient();
  const a = getArea(id);
  const cov = coverage(id);
  const manifest = getManifest();
  const nextSequence = useAsync(async () => (await recentSequences()).find(({ config }) => config.area === id) ?? null, [id, active]);
  const pending = useAsync(loadSession, [active]);
  const unfinished = pending && !pending.finishedAt && pending.index < pending.items.length;
  const resumeHere = unfinished && pending.config.area === id;
  const nextArticle = nextSequence && getArticle(nextSequence.articleId);
  const [progress, setProgress] = useState<CourseProgress | null>(null);
  const [chosen, setActivity] = useState<Practice>();
  const [limit, setLimit] = useState(3);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [checklist, setChecklist] = useState<{ topico: string; filter: 'pending' | 'seen' | 'review'; limit: number }>();
  useEffect(() => {
    let active = true;
    void ensureLaws(areaLaws(id)).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  useEffect(() => {
    if (!active || trilha !== 'lei' || loading) return;
    const subscription = liveQuery(() => loadCourseProgress(id)).subscribe({
      next: (data) => { setProgress(data); setStatsError(false); },
      error: (error) => { console.error(error); setStatsError(true); },
    });
    return () => subscription.unsubscribe();
  }, [id, active, loading, trilha, version, Math.floor(now.getTime() / 60_000)]);
  const stats = useMemo(() => progress ? courseStats(progress, cov.required) : null, [progress, cov]);
  const queues = useMemo(() => ({
    review: practiceArticles(stats?.articles ?? [], 'review'),
    errors: practiceArticles(stats?.articles ?? [], 'errors'),
    memory: practiceArticles(stats?.articles ?? [], 'memory'),
  }), [stats]);
  // Filtrar a lista ou abrir um checklist não deve recalcular o edital inteiro.
  const byTopic = useMemo(() => {
    const groups = new Map<string, Set<string>>();
    for (const item of cov.items) {
      const ids = groups.get(item.req.topico) ?? new Set<string>();
      item.articles.forEach(article => ids.add(article));
      groups.set(item.req.topico, ids);
    }
    return new Map([...groups].map(([topic, ids]) => {
      const subject = progress && courseStats(progress, ids);
      const reviewCount = subject?.articles.reduce((count, entry) =>
        count + Number(!!(entry.due.length || entry.errors.length)), 0) ?? 0;
      return [topic, { total: ids.size, subject, reviewCount }];
    }));
  }, [cov, progress]);
  const activity = chosen ?? (queues.review.length ? 'review' : queues.errors.length ? 'errors' : 'memory');
  const selected = queues[activity];
  const train = (topico?: string, law?: string) => { haptic('ok'); nav.push({ name: 'jogar', scope: { kind: 'curso', area: id, topico, law }, mode: 'memorizar' }); };
  const practice = (target?: string) => {
    const entries = target ? selected.filter((entry) => entry.id === target) : selected;
    if (!entries.length) return;
    haptic('ok');
    const config = { area: id, mode: 'memorizar' as const, focus: 'auto', minutes: 10, order: 'linear' as const, title: PRACTICE[activity].title };
    if (activity !== 'memory') {
      const field = activity === 'review' ? 'due' : 'errors';
      const practiceCardIds = [...new Set(entries.flatMap((entry) => entry[field].map((card) => card.id)))].slice(0, 12);
      nav.push({ name: 'session', config: { ...config, activity: 'review', practiceCardIds } });
      return;
    }
    nav.push({ name: 'session', config: {
      ...config,
      articleIds: entries.slice(0, 64).map((entry) => entry.id),
    } });
  };
  const openLaw = async (law: string) => {
    if (!getLaw(law)) await ensureLaws([law]);
    if (!getLaw(law)) { toast('Norma indisponível neste aparelho'); return; }
    nav.push({ name: 'law', id: law, area: id });
  };
  const studied = stats?.seen ?? 0;
  const count = cov.required.size;
  const totalAnswers = (stats?.correct ?? 0) + (stats?.wrong ?? 0);
  const available = areaLaws(id).filter((law) => !getLaw(law)).length;
  const term = fold(query.trim());
  const subjects = [
    { topico: 'Língua Portuguesa', bloco: id === 'tjsp' ? 'I' : 'Conhecimentos Básicos', laws: [] },
    ...courseTopics(id),
    ...(id === 'tjsp' ? [
      ...['Matemática', 'Informática', 'Raciocínio Lógico'].map((topico) => ({ topico, bloco: 'III', laws: [] })),
      { topico: 'Redação', bloco: 'Prova discursiva', laws: [] },
    ] : []),
  ].filter(d => !term || fold(d.topico).includes(term) || d.laws.some(id => {
    const source = SOURCES.find(item => item.id === id);
    return fold([id, source?.short, source?.title].join(' ')).includes(term);
  }));
  return (
    <div className="stack contest-detail">
      <PageHeader title={COURSE_NAME[id]} sub={a.subtitle} right={<Flag area={id} width={36} rounded={5} wave />} />

      <div className="row" style={{flexWrap:'wrap'}}>{([['month','Calendário',ICalendar],['plan','Planejar semana',IClipboard],['stats','Raio X',IProgressChart]] as const).map(([view,label,Icon])=><button className="btn btn-sm" key={view} onClick={()=>nav.push({name:'calendar',exam:id,view})}><Icon size={16}/>{label}</button>)}</div>
      <div className="tj-paths" role="group" aria-label={'Trilhas do '+id.toUpperCase()}>
        <button className="tj-path" aria-pressed={trilha === 'lei'} onClick={() => setTrilha('lei')}><span className="tj-path-icon"><IColumns size={24}/></span><span><strong>Trilha da Lei Seca</strong><small>Artigos e memorização</small></span></button>
        <button className="tj-path" aria-pressed={trilha === 'conteudo'} onClick={() => setTrilha('conteudo')}><span className="tj-path-icon"><IStudy size={24}/></span><span><strong>Trilha de Conteúdo</strong><small>Aulas e questões</small></span></button>
      </div>
      {trilha === 'conteudo' ? <Suspense fallback={<TucaLoading msg="Abrindo conteúdo" />}><TjmsContent key={id} exam={id} /></Suspense> : <>
      <section className="contest-cover-header" aria-label="Seu próximo treino">
        <CourseCover kind={id} />
        <div className="contest-cover-copy">
          <strong>{resumeHere ? 'Sessão em andamento' : nextArticle ? `A seguir · ${articleTitle(nextArticle.law.id, nextArticle.art)}` : 'Comece pela lei seca do edital ou escolha uma disciplina'}</strong>
          {resumeHere ? <button className="catalog-primary" onClick={() => nav.push({ name: 'session', resume: true })}><IPlay size={17} /> Retomar sessão</button>
            : nextSequence && nextArticle && !unfinished ? <button className="catalog-primary" onClick={() => nav.push({ name: 'session', config: { ...nextSequence.config, startArticleId: nextSequence.articleId, sequenceSkip: nextSequence.practiced } })}><IPlay size={17} /> Continuar do artigo</button>
            : <a className="catalog-primary" href="#contest-subjects">Escolher disciplina</a>}
        </div>
      </section>

      <button className="pill-cta" onClick={() => train()}>Treinar legislação do edital<span className="go"><IPlay size={16} /></span></button>
      <div className="row">
        <button className="btn btn-quiet grow" onClick={() => { haptic('tap'); setSettings({ area: id }); nav.tab('map'); }}><IMap size={17} /> Mapa do edital</button>
        <button className="btn btn-quiet grow" onClick={() => { haptic('tap'); nav.push({ name: 'jogar', scope: { kind: 'curso', area: id }, mode: 'simulado' }); }}><ITrophy size={17} /> Simulado</button>
      </div>

      <section className="contest-panel" aria-labelledby="contest-progress">
        <div className="row between">
          <h2 className="title-m heading-with-icon" id="contest-progress"><IProgressChart size={19} />Seu desempenho</h2>
          {totalAnswers > 0 && <span className="contest-rate">{Math.round((stats!.correct / totalAnswers) * 100)}% de acerto</span>}
        </div>
        {statsError ? <p className="small muted" role="status">Histórico indisponível neste aparelho.</p> : loading || !stats ? <p className="small muted" role="status">Carregando o progresso do edital…</p> : (
          <>
            <div className="contest-metrics">
              <div><strong className="contest-right">{stats.correct}</strong><span>Acertos</span></div>
              <div><strong className="contest-wrong">{stats.wrong}</strong><span>Erros</span></div>
              <div><strong>{stats.firm}</strong><span>Literalidade firme</span></div>
            </div>
            <div className="contest-coverage">
              <label htmlFor="contest-coverage"><strong>{coveragePercent(studied, count)}</strong> · {studied.toLocaleString('pt-BR')} de {count.toLocaleString('pt-BR')} artigos estudados</label>
              <progress id="contest-coverage" value={studied} max={Math.max(1, count)} />
              {available > 0 && <p className="xsmall muted">{available} {available === 1 ? 'norma indisponível no aparelho' : 'normas indisponíveis no aparelho'}</p>}
              <p className="xsmall muted">Só contam as leituras guiadas e as questões feitas neste concurso.</p>
            </div>
          </>
        )}
      </section>

      {a.edital && (
        <section className="contest-panel" aria-labelledby="contest-edital">
          <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <h2 className="title-m heading-with-icon" id="contest-edital"><IClipboard size={19} /> Cobertura do edital</h2>
            <a className="btn btn-sm btn-quiet" href={a.edital.url} target="_blank" rel="noreferrer"><IExternal size={15} /> Edital oficial</a>
          </div>
          {id === 'tjsp' ? <>
            <p className="small muted">O treino cobre os recortes de Direito e do Estatuto da Pessoa com Deficiência previstos no Anexo VIII, além de Língua Portuguesa e Informática, com questões por tópico do edital.</p>
            <details>
              <summary className="small">Data de corte da legislação</summary>
              <p className="small muted">{a.edital.regra}</p>
              <p className="small muted">O Regimento Interno do app inclui os Assentos 597/2026 e 598/2026, posteriores ao edital. O Tomo I das Normas da Corregedoria usa a compilação de 22/10/2026.</p>
            </details>
          </> : id === 'tjdft' ? <>
            <p className="small muted">Referência: Edital 01/2022, com a 3ª retificação, cargo de Analista Judiciário – Área Judiciária, sem especialidade. A prova tinha 10 questões de Português, 10 de ética e normas internas e 40 de Direito.</p>
            <p className="small muted">A trilha reúne textos compilados com alterações posteriores à prova e versões históricas, inclusive de normas revogadas. Confira a fonte e a data de cada norma. As apostilas e os gabaritos seguem suas edições originais.</p>
          </> : <>
            <p className="small muted">O treino de lei seca usa os textos integrais das normas associadas às disciplinas do Anexo I, conforme o edital com a 2ª retificação.</p>
            <p className="small muted">O programa da FGV também inclui doutrina e jurisprudência além da lei seca. Língua Portuguesa tem curso próprio de questões.</p>
          </>}
        </section>
      )}

      {!loading && stats && !statsError && (
        <section className="contest-panel" aria-labelledby="contest-practice">
          <h2 className="title-m" id="contest-practice">O que treinar</h2>
          <div className="contest-queues" role="group" aria-label="Tipo de prática">
            {(Object.keys(PRACTICE) as Practice[]).map((key) => {
              const { title, Icon } = PRACTICE[key];
              return (
                <button key={key} aria-pressed={key === activity} onClick={() => { setActivity(key); setLimit(3); }}>
                  <Icon size={17} /><strong>{queues[key].length.toLocaleString('pt-BR')}</strong><span>{title}</span>
                </button>
              );
            })}
          </div>
          <p className="small muted">{PRACTICE[activity].detail}</p>
          {selected.length ? (
            <>
              <button className="btn btn-primary btn-block" onClick={() => practice()}><IPlay size={17} /> {activity === 'review' ? 'Iniciar revisão' : activity === 'errors' ? 'Treinar pontos fracos' : 'Praticar lei seca'}</button>
              <div className="list">
                {selected.slice(0, limit).map((entry) => {
                  const hit = getArticle(entry.id);
                  if (!hit) return null;
                  const label = activity === 'review' ? `${entry.due.length} a revisar` : activity === 'errors' ? `${entry.errors.length} ${entry.errors.length === 1 ? 'exercício com erro recente' : 'exercícios com erro recente'}` : entry.seen ? 'Em memorização' : 'Não iniciado';
                  return (
                    <button key={entry.id} className="list-item" onClick={() => practice(entry.id)}>
                      <span className="grow"><strong>{articleTitle(hit.law.id, hit.art)}</strong><small className="muted">{label}</small></span><IPlay size={15} />
                    </button>
                  );
                })}
              </div>
              {selected.length > limit && <button className="btn btn-quiet btn-block" onClick={() => setLimit(limit + 8)}>Mostrar mais artigos</button>}
            </>
          ) : <p className="contest-empty">{activity === 'review' ? 'Você está em dia com as revisões.' : activity === 'errors' ? 'Nenhum erro recente para reforçar.' : 'Nenhum artigo pendente de memorização.'}</p>}
        </section>
      )}

      <section className="stack" aria-labelledby="contest-subjects">
        <h2 className="title-m" id="contest-subjects">Disciplinas</h2>
        <CatalogSearch label="Buscar disciplina ou norma" query={query} change={setQuery} />
        {!subjects.length && <p role="status">Nenhuma disciplina encontrada neste edital.</p>}
        {subjects.map((d, index) => {
          const title = topicoLabel(d.topico);
          const hasPractice = d.laws.length > 0;
          const { total = 0, subject, reviewCount = 0 } = byTopic.get(d.topico) ?? {};
          const pct = total ? (subject?.seen ?? 0) / total : 0;
          const activeChecklist = checklist?.topico === d.topico ? checklist : undefined;
          const pendingCount = total - (subject?.seen ?? 0);
          const rows = activeChecklist && subject ? subject.articles.filter(entry =>
            activeChecklist.filter === 'pending' ? !entry.seen
              : activeChecklist.filter === 'review' ? entry.due.length || entry.errors.length : entry.seen) : [];
          const openChecklist = (filter: NonNullable<typeof checklist>['filter']) => setChecklist(
            activeChecklist?.filter === filter ? undefined : { topico: d.topico, filter, limit: 8 },
          );
          const linked = editalSubject(id, d.topico);
          if (linked) return (
            <Fragment key={d.topico}>
              {subjects[index - 1]?.bloco !== d.bloco && <h3 className="contest-block-title">{COURSE_BLOCKS[d.bloco] ?? d.bloco}</h3>}
              <EditalSubjectCard active={active} area={id} subject={linked} />
            </Fragment>
          );
          return (
            <Fragment key={d.topico}>
            {subjects[index - 1]?.bloco !== d.bloco && <h3 className="contest-block-title">{COURSE_BLOCKS[d.bloco] ?? d.bloco}</h3>}
            <section className="contest-panel contest-subject">
              <div className="row between contest-subject-head">
                <SubjectGlyph title={title} law={d.laws[0]} />
                <div className="grow">
                  <h4 className="title-s">{title}</h4>
                  <p className="xsmall muted">{hasPractice ? `${subject?.seen ?? 0} de ${total.toLocaleString('pt-BR')} artigos estudados` : 'Ainda sem exercícios no LEX'}</p>
                  {d.topico === 'Atualidades — item 2' && <p className="xsmall muted">Estatuto da Pessoa com Deficiência. Notícias ainda sem treino.</p>}
                </div>
                {hasPractice && <button className="btn btn-sm btn-primary" aria-label={`Treinar ${title}`} disabled={!total} onClick={() => train(d.topico)}><IPlay size={14} /> Treinar</button>}
              </div>
              {hasPractice && <progress aria-label={`Cobertura de ${title}`} value={pct} />}
              {subject && <>
                <StudyMetrics seen={subject.seen} total={total} correct={subject.firstCorrect} attempts={subject.firstTotal} label="Cobertura da disciplina" />
                <div className="chips" role="group" aria-label={`Checklist de ${topicoLabel(d.topico)}`}>
                  <button className="chip" aria-pressed={activeChecklist?.filter === 'pending'} onClick={() => openChecklist('pending')}>{subject.seen ? `Pendentes ${pendingCount}` : `Ver ${pendingCount} artigos`}</button>
                  {subject.seen > 0 && <button className="chip" aria-pressed={activeChecklist?.filter === 'seen'} onClick={() => openChecklist('seen')}>Praticados {subject.seen}</button>}
                  {reviewCount > 0 && <button className="chip" aria-pressed={activeChecklist?.filter === 'review'} onClick={() => openChecklist('review')}>A revisar {reviewCount}</button>}
                </div>
                {activeChecklist && <div className="stack contest-checklist">
                  {rows.length ? <>
                    {activeChecklist.filter !== 'seen' && <button className="btn btn-quiet" onClick={() => nav.push({ name: 'session', config: {
                      area: id, focus: 'auto', mode: 'memorizar', minutes: 10, order: 'linear', title: topicoLabel(d.topico),
                      articleIds: rows.map((entry) => entry.id),
                      ...(activeChecklist.filter === 'review' ? { activity: 'review' as const,
                        practiceCardIds: [...new Set(rows.flatMap((entry) => [...entry.errors, ...entry.due].map((card) => card.id)))].slice(0, 12) } : {}),
                    } })}><IPlay size={16} /> {activeChecklist.filter === 'pending' ? 'Treinar artigos pendentes' : 'Revisar esta disciplina'}</button>}
                    <div className="list">{rows.slice(0, activeChecklist.limit).map((entry) => {
                      const hit = getArticle(entry.id);
                      return <button className="list-item" key={entry.id} onClick={() => nav.push({ name: 'article', id: entry.id, area: id })}>
                        <span className="grow">{hit ? articleTitle(hit.law.id, hit.art) : entry.id}</span><IChevR size={16} />
                      </button>;
                    })}</div>
                    {rows.length > activeChecklist.limit && <button className="btn btn-quiet" onClick={() => setChecklist({ ...activeChecklist, limit: activeChecklist.limit + 12 })}>Mostrar mais artigos</button>}
                  </> : <p className="small muted" role="status">Nenhum artigo neste filtro.</p>}
                </div>}
              </>}
              {hasPractice && <details>
                <summary>Normas do edital ({d.laws.length})</summary>
                <div className="list">
                  {d.laws.map((law) => {
                    const s = SOURCES.find((x) => x.id === law);
                    const st = lawStyle(law);
                    const ok = !!getLaw(law) || manifest?.laws.some((m) => m.id === law && m.status === 'ok');
                    return (
                      <div key={law} className="contest-law">
                        <button className="list-item grow" disabled={!ok} onClick={() => void openLaw(law)}>
                          <span className="law-glyph sm" style={{ '--tint': TINT[st.color] } as React.CSSProperties}>{st.icon(16)}</span>
                          <span className="grow"><strong>{s?.short ?? law}</strong><small className="muted">{ok ? s?.title : 'Aguardando importação'}</small></span>
                          <IChevR className="chev" />
                        </button>
                        {ok && <button className="icon-btn" aria-label={`Treinar ${s?.short ?? law} em ${topicoLabel(d.topico)}`} onClick={() => train(d.topico, law)}><IPlay size={16} /></button>}
                      </div>
                    );
                  })}
                </div>
              </details>}
            </section>
            </Fragment>
          );
        })}
      </section>
      </>}
    </div>
  );
}
