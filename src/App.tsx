import { StudyRoom } from './screens/StudyRoom';
import { useAtmosphere } from './ui/feedback';
import './styles/liquid.css';
import './styles/crystal.css';
import './styles/atelier.css';
import './styles/platform.css';
import './styles/experience.css';
import './styles/lex.css';
import { usePlatform } from './ui/platform';
import { useGlassReflections } from './ui/GameArt';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { AnimatePresence, motion, useDragControls, useIsPresent, type HTMLMotionProps, type PanInfo } from 'motion/react';
import { lazy, memo, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { initCorpus, prepareCorpus } from './data/corpus';
import { hasPrimaryProgress } from './data/db';
import { activeProfile, PRIMARY_PROFILE_ID, primaryHasName, primaryHasPreferences } from './data/profiles';
import { CapiWardrobe } from './ui/CapiWardrobe';
import { loadCalibration } from './learn/scheduler';
import { nav, useNav, type Route, type Tab } from './ui/nav';
import { SelectionPill } from './ui/SelectionPill';
import { Toaster, useAsync } from './ui/primitives';
import { haptic, isLowPerformance, reducedMotion, useSettings } from './ui/settings';
import { Mascot } from './ui/Mascot';
import { TucaLoading } from './ui/TucaLoading';
import { Constellation } from './ui/Constellation';
import { startAmbient } from './ui/ambient';
import { PomodoroIsland } from './ui/Pomodoro';
import { Tour } from './ui/Tour';
import { WeatherLayer } from './ui/WeatherLayer';
import { ICalendar, IBook, IClipboard, IHome, IPlay, IScale, IUser } from './ui/icons';
import { loadSession } from './learn/session';
import { TermSheet } from './screens/TermSheet';
import { Home } from './screens/Home';
import { VadeHome, RamoScreen, LawLibraryScreen, LawScreen, ArticleScreen, SearchScreen, FavoritesScreen } from './screens/Vade';
import { Me } from './screens/Me';
import { SessionScreen } from './screens/Session';
import { LessonScreen } from './screens/Lesson';
import { ConceptsScreen } from './screens/Concepts';
import { SimuladoConfig, SimuladoRun } from './screens/Simulado';
import { ForestScreen } from './screens/Forest';
import { JogarScreen } from './screens/Jogar';
import { ConcursosScreen, CursoScreen } from './screens/Cursos';
import { DoctrineCatalog, DoctrineCourseScreen } from './screens/DoctrineCourses';
import { StudyCalendar } from './screens/StudyCalendar';
import { FirstProfileScreen, ProfilesScreen } from './screens/Profiles';

const CompareScreen = lazy(() => import('./screens/Compare').then(m => ({ default: m.CompareScreen })));

const GlossaryScreen = lazy(() => import('./screens/Glossary').then(m => ({ default: m.GlossaryScreen })));

const AdminScreen = lazy(() => import('./screens/Admin').then(m => ({ default: m.AdminScreen })));

const PontoScreen = lazy(() => import('./screens/Ponto').then(m => ({ default: m.PontoScreen })));

const LegalScreen = lazy(() => import('./screens/Legal').then(m => ({ default: m.LegalScreen })));

const PlannerScreen = lazy(() => import('./screens/Planner').then(m => ({ default: m.PlannerScreen })));

const CapiShop = lazy(() => import('./screens/CapiShop').then(m => ({ default: m.CapiShop })));

const TjmsContent = lazy(() => import('./screens/TjmsContent').then(m => ({ default: m.TjmsContent })));

const TABS: { id: Tab; label: string; Icon: (p: { size?: number }) => JSX.Element }[] = [
  { id: 'home', label: 'Início', Icon: IHome },
  { id: 'calendar', label: 'Calendário', Icon: ICalendar },
  { id: 'direito', label: 'Leis', Icon: IScale },
  { id: 'cursos', label: 'Concursos', Icon: IClipboard },
  { id: 'formacao', label: 'Cursos', Icon: IBook },
];

const TabScreen = memo(function TabScreen({ tab, active }: { tab: Tab; active: boolean }) {
  switch (tab) {
    case 'calendar': return <StudyCalendar root/>;
    case 'home': return <Home />;
    case 'direito': return <VadeHome active={active} />;
    case 'cursos': return <ConcursosScreen active={active} />;
    case 'formacao': return <DoctrineCatalog active={active} />;
    case 'map': return <StudyCalendar root initialView="progress"/>;
    case 'me': return <Me />;
  }
});

function RouteScreen({ r, active }: { r: Route; active: boolean }) {
  // A animação pode reter a tela depois de sair da pilha. Desmonte imediatamente
  // os relógios e os controles para que não respondam ou gravem em segundo plano.
  const present = useIsPresent();
  if (!present && (r.name === 'session' || r.name === 'simulado-run' || r.name === 'jogar')) return null;
  switch (r.name) {
    case 'law': return <LawScreen area={r.area} id={r.id} headingId={r.headingId} />;
    case 'ramo': return <RamoScreen ramo={r.ramo} />;
    case 'biblioteca': return <LawLibraryScreen />;
    case 'article': return <ArticleScreen area={r.area} id={r.id} unitId={r.unitId} />;
    case 'session': return <SessionScreen active={active} resume={r.resume} config={r.config} plan={r.plan} retryItems={r.retryItems} />;
    case 'lesson': return <LessonScreen id={r.id} />;
    case 'compare': return <CompareScreen id={r.id} />;
    case 'glossary': return <GlossaryScreen />;
    case 'concepts': return <ConceptsScreen topic={r.topic} />;
    case 'admin': return <AdminScreen />;
    case 'search': return <SearchScreen q={r.q} lawId={r.lawId} />;
    case 'favorites': return <FavoritesScreen />;
    case 'simulado': return <SimuladoConfig area={r.area} focus={r.focus} />;
    case 'jogar': return <JogarScreen scope={r.scope} mode={r.mode} adjust={r.adjust} />;
    case 'doutrina-curso': return <DoctrineCourseScreen area={r.area} active={active} id={r.id} moduleId={r.moduleId} />;
    case 'planned-lesson': return <TjmsContent exam={r.exam} launch={r}/>;
    case 'calendar': return <StudyCalendar initialExam={r.exam} initialView={r.view}/>;
    case 'planner': return <PlannerRoute active={active} />;
    case 'room': return <StudyRoom />;
    case 'capi-shop': return <CapiShop />;
    case 'perfis': return <ProfilesScreen />;
    case 'curso': return <CursoScreen id={r.id} active={active} />;
    case 'simulado-run': return <SimuladoRun id={r.id} />;
    case 'forest': return <ForestScreen />;
    case 'ponto': return <PontoScreen />;
    case 'legal': return <LegalScreen doc={r.doc} />;
  }
}

function PlannerRoute({ active }: { active: boolean }) {
  const pending = useAsync(loadSession, [active]);
  return <PlannerScreen pending={pending} />;
}

// AnimatePresence mantém a tela antiga montada durante a saída. Só a tela
// atual deve receber foco, gestos ou atalhos, inclusive em trocas rápidas.
function Screen({ active, leaving, style, ...props }: HTMLMotionProps<'main'> & { active: boolean; leaving?: boolean }) {
  const present = useIsPresent();
  const ref = useRef<HTMLElement>(null);
  const hidden = !active || !present || !!leaving;
  useLayoutEffect(() => {
    if (ref.current) ref.current.inert = hidden;
  }, [hidden]);
  return <motion.main {...props} ref={ref} aria-hidden={hidden || undefined}
    style={{ ...style, display: active ? undefined : 'none', pointerEvents: hidden ? 'none' : undefined }} />;
}

// Evita acumular catálogos, observadores e efeitos de vidro ao tocar em
// várias abas antes do fim da transição. As chaves preservam a aba que volta.
function TabPanels({ tab, covered, quiet, dir, variants }: {
  tab: Tab; covered: boolean; quiet: boolean; dir: number; variants: HTMLMotionProps<'main'>['variants'];
}) {
  const [pages, setPages] = useState<Tab[]>([tab]);
  const current = pages[pages.length - 1];
  if (tab !== current || ((quiet || covered) && pages.length > 1)) {
    setPages(quiet || covered ? [tab] : [current, tab]);
    return null;
  }
  return pages.map(id => (
    <Screen key={id} active={!covered} leaving={id !== tab} id={`lex-tab-${id}`}
      tabIndex={-1} className="screen" data-section={id} custom={dir}
      variants={variants} initial={quiet ? false : 'initial'}
      animate={covered ? 'covered' : id === tab ? 'animate' : 'exit'} exit="exit"
      onAnimationComplete={phase => {
        if (phase === 'exit' && id !== tab) setPages(prev => prev.length > 1 && prev[0] === id ? prev.slice(1) : prev);
      }}>
      <div className="wrap"><ErrorBoundary onBack={() => nav.tab('home')}><TabScreen tab={id} active={!covered && id === tab} /></ErrorBoundary></div>
    </Screen>
  ));
}

function TabBar({ tab }: { tab: Tab }) {
  const selected = tab === 'map' ? 'calendar' : tab;
  const tabBtn = ({ id, label, Icon }: (typeof TABS)[number]) => (
    <button key={id} className="tab" data-tour={`tab-${id}`} aria-current={selected === id ? 'page' : undefined} onClick={() => { haptic('soft'); nav.tab(id); }}>
      <Icon size={24} />
      <span className="tab-label">{label}</span>
    </button>
  );
  return (
    <nav className="tabbar-wrap" aria-label="Navegação principal">
      <div className="tabbar glass fab-bar">
        <SelectionPill className="tab-pill" value={selected} />
        <div className="nav-brand"><span className="nav-mark"><IScale size={21} /></span><span>LEX</span></div>
        {TABS.slice(0, 3).map(tabBtn)}
        <button className="tab fab" data-tour="play" onClick={quickPlay}>
          <span className="fab-btn"><IPlay size={24} /></span>
          <span className="tab-label fab-label">Jogar</span>
        </button>
        {TABS.slice(3).map(tabBtn)}
        <button className="tab nav-profile" aria-current={tab === 'me' ? 'page' : undefined} onClick={() => { haptic('soft'); nav.tab('me'); }}>
          <IUser size={21} /><span className="tab-label">Perfil</span>
        </button>
      </div>
    </nav>
  );
}

/** Abre o treino com as últimas escolhas. */
function quickPlay() {
  haptic('ok');
  nav.push({ name: 'jogar' });
}

export function App() {
  useGlassReflections();
  useAtmosphere();
  usePlatform();
  const [needsProfile] = useState(() => activeProfile.id === PRIMARY_PROFILE_ID && !primaryHasName());
  const preserve = useAsync(() => needsProfile
    ? primaryHasPreferences() ? Promise.resolve(true) : hasPrimaryProgress().catch(() => false)
    : Promise.resolve(false), [needsProfile]);

  if (needsProfile) {
    if (preserve === undefined) return <Splash msg="Preparando seu perfil…" />;
    return <div className="app"><AmbientBackdrop /><FirstProfileScreen preserve={!!preserve} /></div>;
  }
  return <CapiWardrobe><StudyApp /></CapiWardrobe>;
}

function StudyApp() {
  const [ready, setReady] = useState(false);
  const { tab, stack, dir } = useNav();
  const settings = useSettings();
  const backGesture = useDragControls();
  const raf = useRef(0);
  const lastY = useRef(0);
  const ambient = useRef<HTMLDivElement>(null);
  const lastParallax = useRef(0);
  useEffect(() => {
    lastY.current = 0;
    delete document.documentElement.dataset.reading;
  }, [stack, tab, settings.motion]);
  const onScroll = (e: React.UIEvent) => {
    const el = e.target as HTMLElement;
    if (!el.classList?.contains('screen') || raf.current || reducedMotion() || isLowPerformance()) return;
    if (el.dataset.route === 'article' || el.dataset.route === 'law') {
      const y = el.scrollTop;
      if (Math.abs(y - lastY.current) > 8 || y < 30) {
        document.documentElement.dataset.reading = y > 90 && y > lastY.current && y + el.clientHeight < el.scrollHeight - 20 ? 'true' : 'false';
        lastY.current = y;
      }
    }
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      // A variável só afeta o fundo: não invalida estilos de toda a interface.
      const y = Math.round(Math.min(1200, el.scrollTop || 0) / 8) * 8;
      if (lastParallax.current !== y) {
        lastParallax.current = y;
        ambient.current?.style.setProperty('--sy', String(y));
      }
    });
  };

  useEffect(() => {
    let active = true;
    startAmbient();
    const downloadActiveArea = () => {
      void initCorpus().catch((error: unknown) => console.error(error));
    };
    window.addEventListener('online', downloadActiveArea);
    void (async () => {
      await Promise.all([
        loadCalibration().catch(() => {}),
        prepareCorpus().catch((error: unknown) => console.error(error)),
      ]);
      if (!active) return;
      setReady(true);
      if (navigator.onLine) downloadActiveArea();
    })();
    return () => {
      active = false;
      window.removeEventListener('online', downloadActiveArea);
    };
  }, []);

  const top = stack[stack.length - 1];
  const mainId = top ? `lex-route-${stack.length - 1}-${top.name}` : `lex-tab-${tab}`;
  const sessionBelow = stack.map((route) => route.name).lastIndexOf('session');
  const routeIndexes = stack.flatMap((route, index) => index === stack.length - 1 || index === sessionBelow
    || ['curso', 'doutrina-curso', 'search', 'planner', 'ramo'].includes(route.name) ? [index] : []);
  const keepCatalog = tab === 'formacao' || tab === 'cursos' || tab === 'direito';
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    lastParallax.current = 0;
    ambient.current?.style.setProperty('--sy', '0');
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; };
  }, [tab, top]);
  const inSession = top?.name === 'session' || top?.name === 'lesson' || top?.name === 'simulado-run' || top?.name === 'jogar';
  const studying = top?.name === 'session' || top?.name === 'simulado-run' || top?.name === 'lesson';
  useLayoutEffect(() => {
    if (studying) document.documentElement.dataset.study = '1';
    return () => { delete document.documentElement.dataset.study; };
  }, [studying]);
  const rm = reducedMotion() || isLowPerformance() || (studying && settings.studyFocus);
  const modal = (r?: Route) => !!r && (r.name === 'session' || r.name === 'lesson' || r.name === 'simulado-run' || r.name === 'jogar');
  const ease = [.22, .61, .25, 1] as const;
  const enter = rm ? { duration: 0 } : { duration: .36, ease, opacity: { duration: .25, ease: 'easeOut' as const } };
  const leave = { duration: rm ? 0 : .19, ease: 'easeOut' as const };
  const rail = matchMedia('(min-width: 900px), (min-width: 640px) and (max-height: 500px)').matches;
  const shift = (px: number) => ({ x: rail ? 0 : px, y: rail ? px : 0 });
  const tabV = {
    initial: (d: number) => ({ opacity: 0, ...shift(d * 12) }),
    animate: { opacity: 1, x: 0, y: 0, transition: enter },
    covered: { opacity: 0, x: 0, y: 0, transition: { duration: 0 } },
    exit: (d: number) => ({ opacity: 0, ...shift(rm ? 0 : d * -6), transition: leave }),
  };
  const pushV = {
    initial: (d: number) => ({ opacity: 0, x: modal(top) ? 0 : d * 16, y: modal(top) ? 14 : 0 }),
    animate: { x: 0, y: 0, opacity: 1, transition: enter },
    exit: (d: number) => ({ x: rm || modal(top) ? 0 : d * -9, y: !rm && modal(top) ? 9 : 0, opacity: 0, transition: leave }),
  };

  if (!ready) return <Splash msg="Preparando seu estudo…" />;

  return (
    <div className={`app${inSession ? '' : ' has-tabbar'}${studying ? ' study-ambient' : ''}${studying && settings.studyFocus ? ' focus-study' : ''}`} onScrollCapture={onScroll}>
      <AmbientBackdrop ambientRef={ambient} quiet={rm || (studying && settings.motion !== 'full')} />
      <a href={`#${mainId}`} className="skip-link" onClick={(event) => {
        event.preventDefault();
        document.getElementById(mainId)?.focus({ preventScroll: true });
      }}>Pular para o conteúdo</a>
      <AnimatePresence initial={false} custom={dir}>
        {(!top || keepCatalog) && (
          <TabPanels key="tabs" tab={tab} covered={!!top} quiet={rm} dir={dir} variants={tabV} />
        )}
        {routeIndexes.map((index) => {
          const route = stack[index];
          const active = route === top;
          const isModal = modal(route);
          return (
            <Screen active={active}
              key={`r-${index + 1}-${route.name}-${'id' in route ? route.id : ''}-${route.name === 'session' ? route.reenter ?? '' : ''}${route.name === 'jogar' ? JSON.stringify([route.scope, route.mode, route.adjust]) : ''}`}
              id={`lex-route-${index}-${route.name}`}
              tabIndex={-1}
              data-route={route.name}
              className={`screen pushed${isModal ? ' modal' : ''}`}
              style={{ paddingBottom: isModal ? 0 : undefined }}
              custom={dir} variants={pushV} initial={rm ? false : 'initial'} animate="animate" exit="exit"
              drag={active && !isModal && !rm ? 'x' : false} dragControls={active && !isModal && !rm ? backGesture : undefined} dragListener={false}
              dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.5 }}
              onPointerDown={(event) => {
                if (!active || isModal || rm || event.pointerType !== 'touch') return;
                const edge = event.currentTarget.getBoundingClientRect().left;
                const control = event.target instanceof Element && event.target.closest('button, a, input, select, textarea, [role="region"]');
                if (event.clientX - edge <= 20 && !control) backGesture.start(event);
              }}
              onDragEnd={(_e: unknown, i: PanInfo) => { if (active && (i.offset.x > 120 || i.velocity.x > 700)) { haptic('soft'); nav.back(); } }}
            >
              <div className="wrap" style={isModal ? { height: '100%' } : undefined}><ErrorBoundary onBack={() => nav.back()}><Suspense fallback={<TucaLoading msg="Abrindo tela" />}><RouteScreen r={route} active={active} /></Suspense></ErrorBoundary></div>
            </Screen>
          );
        })}
      </AnimatePresence>
      {!inSession && <TabBar tab={tab} />}
      <TermSheet />
      <Tour onFinish={() => quickPlay()} />
      <PomodoroIsland />
      <Toaster />
    </div>
  );
}

const AmbientBackdrop = memo(function AmbientBackdrop({ ambientRef, quiet }: { quiet?: boolean; ambientRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div className="ambient" data-quiet={quiet || undefined} ref={ambientRef} aria-hidden="true">
      <div className="sky" />
      <div className="sky-sun" />
      <div className="sky-moon" />
      <div className="sky-stars" />
      <div className="sky-clouds"><i /><i /><i /></div>
      <div className="sky-flash" />
      <div className="period-glow" />
      <Constellation />
      <div className="stars" />
      <div className="stars s2" />
      <WeatherLayer quiet={quiet} />
      <div className="ambient-shade" />
    </div>
  );
});

/** Abertura animada: o ícone da Capi sobe com brilho, "LEX" surge letra a letra. */
function Splash({ msg }: { msg: string }) {
  const rm = reducedMotion();
  return (
    <div className="app splash" style={{ display: 'grid', placeItems: 'center' }}>
      <AmbientBackdrop />
      <div style={{ textAlign: 'center', position: 'relative' }} role="status" aria-label={`LEX. ${msg}`}>
        <motion.div className="splash-icon" initial={rm ? false : { scale: 0.6, opacity: 0, y: 24 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
          <Mascot size={112} decorative still />
        </motion.div>
        <div className="splash-word" aria-hidden="true">
          {'LEX'.split('').map((c, i) => <motion.span key={i} initial={rm ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.12, duration: 0.4 }}>{c}</motion.span>)}
        </div>
        <motion.div className="small muted" initial={rm ? false : { opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: 0.8 }}>Direito, um artigo por vez</motion.div>
        <div className="splash-bar"><div /></div>
        <div className="xsmall faint" style={{ marginTop: 10, minHeight: 16 }}>{msg}</div>
      </div>
    </div>
  );
}
