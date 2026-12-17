import ear from '../assets/game/ear.webp';
import body from '../assets/game/body.webp';
import paw from '../assets/game/paw.webp';
import capi from '../assets/game/capi.webp';
import type { Period } from './ambient';
import { CAPI_ITEMS, DEFAULT_CAPI_LOOK, type CapiGender, type CapiLook, type CapiSlot } from '../content/capiCatalog';
import { CapiClothing, CapiGear } from './CapiWardrobeArt';
import type { CapiScene, CapiReaction, Mood, Ritual } from './capi';

const LIGHT = {
  manha: { halo: '#8ecaff', fur: '#cf986e', rim: '#bcd7ff' },
  tarde: { halo: '#ff9a52', fur: '#d09a6e', rim: '#f8b579' },
  noite: { halo: '#9b8bff', fur: '#c98f69', rim: '#b5a8f7' },
  madrugada: { halo: '#7287e5', fur: '#c38a65', rim: '#99acef' },
};

const FUR_OUTLINE = '#582f21';
const MOUTH: Record<Mood, string> = {
  happy: 'M25 54q2.8 5.2 7 1.3 5.7 4.2 8.4-.9',
  cheer: 'M25 53q7 4 16-.4c-2 8-13 9.1-16 .4Z',
  think: 'M28 55q5.5 1.8 9.9-.2',
  sad: 'M26 57q6.6-5.7 13.3-1.2',
  sleep: 'M29 54q2.5 3 5.6.8',
  grumpy: 'M25.7 57.1q2.6-4.3 7.4-2.4 4.8-2.2 7.1.5',
  proud: 'M25 53.7q7 6.2 15.5-.4',
};

export function CapybaraArt({ id, mood, period, look, gender, scene, animated, idle, reaction, portrait }: {
  id: string; mood: Mood; period: Period; look: CapiLook; gender: CapiGender; scene: CapiScene; animated: boolean; idle?: boolean;
  reaction?: CapiReaction; portrait?: boolean;
}) {
  const { effect, ritual, wind, rain } = scene;
  const suit = CAPI_ITEMS[look.suit ?? DEFAULT_CAPI_LOOK.suit!];
  const gear = (slot: CapiSlot) => {
    const item = look[slot] && CAPI_ITEMS[look[slot]!];
    return item ? <g className={animated ? 'capi-gear-' + slot : undefined}>
      <CapiGear item={item} id={id + '-' + slot} />
    </g> : null;
  };
  const feminine = gender === 'feminino';
  const tone = LIGHT[period];
  const rainy = effect === 'rain' || effect === 'storm';
  const cold = effect === 'cold' || effect === 'snow';
  const night = period === 'noite' || period === 'madrugada';
  const closedEye = mood === 'sleep' || mood === 'cheer';
  const pupilX = mood === 'think' ? 72 : mood === 'grumpy' ? 69 : 70;
  const pupilY = mood === 'think' || mood === 'proud' ? 32 : 34;
  const ref = (name: string) => 'url(#' + id + '-' + name + ')';

  return <>
    <defs>
      <radialGradient id={id + '-iris'} cx=".42" cy=".32" r=".72">
        <stop stopColor="#422a24" /><stop offset=".6" stopColor="#201a2c" /><stop offset=".88" stopColor="#91502a" /><stop offset="1" stopColor="#24132a" />
      </radialGradient>
      <radialGradient id={id + '-halo'}>
        <stop stopColor={tone.halo} stopOpacity=".28" />
        <stop offset="1" stopColor={tone.halo} stopOpacity="0" />
      </radialGradient>
      {rainy && <linearGradient id={id + '-umbrella'} x2=".5" y2="1">
        <stop stopColor="#c4cdff" />
        <stop offset="1" stopColor={effect === 'storm' ? '#596fc0' : '#8090ec'} />
      </linearGradient>}
    </defs>
    <circle cx="60" cy="63" r="55" fill={ref('halo')} />
    {!portrait && !effect && night && <g fill={tone.rim} opacity=".78">
      <path d="M105 12c-3 7 1 14 8 15-5 3-12 0-13-5-1-4 1-8 5-10Z" />
      <circle cx="97" cy="14" r="1" /><circle cx="114" cy="16" r="1" />
    </g>}
    {!portrait && !effect && !night && <path d={period === 'manha' ? 'M10 25h12m-10-3a4 4 0 0 1 8 0m-4-8v-3' : 'M105 9v4m0 14v4m-10-11h4m12 0h4m-6 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'}
      stroke={tone.rim} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".72" />}
    {effect === 'fog' && <g className={animated ? 'capi-fog' : undefined} stroke="#d0ddeb" strokeWidth="2.4" strokeLinecap="round" opacity=".65">
      <path d="M6 35h17m-20 6h12m83-3h18m-23 5h16M3 70h14m81-12h17" />
    </g>}
    {effect === 'cloud' && <path className={animated ? 'capi-cloud' : undefined}
      d="M98 35h11a3 3 0 0 0 0-6 4 4 0 0 0-7.6.4A3 3 0 1 0 98 35Z" fill="#d1dcf4" opacity=".8" />}
    {effect === 'sun' && <g className={animated ? 'capi-sun' : undefined} stroke="#ffe0a4" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="103" cy="30" r="4" fill="#ffd48a" /><path d="M103 21v2m0 14v2m-9-9h2m14 0h2m-15-6 1.2 1.2m9.5 9.5 1.1 1.1m0-12-1.1 1.2m-9.5 9.5-1.2 1.2" />
    </g>}
    {effect === 'snow' && <g className={animated ? 'capi-snowfall' : undefined} fill="#e7f4ff" opacity=".86">
      <circle cx="11" cy="23" r="1.7" /><circle cx="9" cy="48" r="1.45" />
      <circle cx="27" cy="14" r="1.2" /><circle cx="108" cy="31" r="1.8" />
      <circle cx="101" cy="52" r="1.3" /><circle cx="113" cy="69" r="1.8" />
    </g>}

    <ellipse cx="61" cy="111" rx="38" ry="5" fill="#11152d" opacity=".35" />
    <g className={animated && cold ? 'capi-shiver' : undefined}>
      <g className={idle ? 'capi-idle' : undefined}>
        <image href={body} x="-3" y="-3" width="126" height="126" />
        {[false,true].map(right => <g key={String(right)} transform={right ? 'translate(120 0) scale(-1 1)' : undefined}>
          <image className={idle && !look.hands && !look.carry ? 'capi-paw' : undefined} href={paw} x="-3" y="-3" width="126" height="126" />
        </g>)}
        {gear('legs')}
        <CapiClothing item={suit} id={id + '-outfit'} neckCovered={!!look.neck && CAPI_ITEMS[look.neck].model !== 'pin'} />
        {gear('shoes')}
        {gear('waist')}
        {gear('neck')}
        {gear('hands')}
        {gear('watch')}

        <g className={idle ? 'capi-head' : undefined}>
          <g className={idle ? 'capi-twitch' : undefined}><image href={ear} x="-3" y="-3" width="126" height="126" /></g>
          <g transform="translate(32 4)"><g className={idle ? 'capi-twitch far' : undefined}><image href={ear} x="-3" y="-3" width="126" height="126" /></g></g>
          <image href={capi} x="-3" y="-3" width="126" height="126" />
          <path d="M30.7 41.6q-1.25 7.2 1.25 12.95" fill="none" stroke={FUR_OUTLINE} strokeWidth="1.4" strokeLinecap="round" />
          <path d={MOUTH[mood]} fill={mood === 'cheer' ? FUR_OUTLINE : 'none'} stroke={FUR_OUTLINE}
            strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
          {mood === 'cheer' && <path d="M29.7 56.7q3.8-1.6 8-.8-.9 2.2-4 2.5-2.45.1-4-1.7Z" fill="#ff8e95" />}
          <ellipse cx="77.3" cy="45" rx="4.35" ry="2.45" fill="#ff9398" opacity=".9" />
          {closedEye ? <path
            d={mood === 'sleep' ? 'M64 34q6 6.5 12 0' : 'M64 36q6-7 12 0'}
            fill="none" stroke={FUR_OUTLINE} strokeWidth="2" strokeLinecap="round" />
            : <g className={idle ? 'tuca-blink' : undefined}>
              <circle cx="70" cy="34" r="7.8" fill="#fffdf9" stroke={FUR_OUTLINE} strokeWidth="1.55" />
              <g className={idle ? 'capi-gaze' : undefined}>
                <circle cx={pupilX} cy={pupilY} r="5.4" fill={ref('iris')} />
                <circle cx={pupilX - 2.55} cy={pupilY - 2.8} r="2.03" fill="#fff" />
                <circle cx={pupilX + 2.4} cy={pupilY + 2.2} r="1.05" fill="#fff" />
              </g>
            </g>}
          {mood === 'think' && <path d="M65.6 24.3q4.5-3.1 9.2-1.4" fill="none" stroke={FUR_OUTLINE} strokeWidth="1.4" strokeLinecap="round" />}
          {mood === 'sad' && <path d="M65 24.1q5 2 10.5.6" fill="none" stroke={FUR_OUTLINE} strokeWidth="1.4" strokeLinecap="round" />}
          {mood === 'grumpy' && <path d="M64.1 26.1q5.2-.7 12.7-3.9" fill="none" stroke={FUR_OUTLINE} strokeWidth="2.1" strokeLinecap="round" />}
          {mood === 'proud' && <path d="M63.8 24.3q5.5-3.8 11.9-1.4" fill="none" stroke={FUR_OUTLINE} strokeWidth="1.5" strokeLinecap="round" />}
          {feminine && <>
            <path d="M40 17.3q12-6 27-4.4 7 1 11 5.1-18-4.1-30 4.3l2.2-3.9q-5.8 2.6-11.3 2.6Z"
              fill="#8e5b46" opacity=".89" />
            {!closedEye && <path d="M76 28.9q4.5-.6 5.5-2.5m-4.5 5q4.3 0 5.5-1.6"
              fill="none" stroke={FUR_OUTLINE} strokeWidth="1.45" strokeLinecap="round" />}
          </>}
          {gear('glasses')}
          {gear('ears')}
          {gear('head')}
        </g>
        {!rainy && !ritual && gear('carry')}
        {!reaction && ritual && <RegionalRitual ritual={ritual} animated={animated && mood !== 'sleep'} />}
      </g>
    </g>

    {cold && <g className={animated ? 'capi-breath' : undefined} fill="none" stroke="#e4f3fd" strokeWidth="1.4" strokeLinecap="round" opacity=".62">
      <path d="M19 51q-6-3-9 .4m8 3.2q-5-1.3-8 .6m3.3 3q-3-.1-5.2 1" />
    </g>}
    {(effect === 'warm' || effect === 'sun') && <path className={animated ? 'capi-sweat' : undefined}
      d="M83 45c-3.3 4.2-3.9 6.2-1.2 7.2 2.8 1.1 4.4-1.9 1.2-7.2Z"
      fill="#addef3" stroke="#6c9cbf" strokeWidth=".65" opacity=".75" />}
    {rainy && <g data-prop="umbrella" className={animated ? (wind || rain === 'heavy' ? 'tuca-umbrella capi-umbrella-wind' : 'tuca-umbrella') : undefined}>
      <path d="M105 89 94 17m11 72q2 8-4 7" stroke="#bac6ee" strokeWidth="2.3" strokeLinecap="round" fill="none" />
      <path d="M51 21Q81-12 114 18c-6-3-12-3-17 1-5-3-11-3-17 1-6-3-11-3-16 1-4-3-9-3-13 0Z"
        fill={ref('umbrella')} stroke="#bec7ff" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M81 5q-11 5-17 16M81 5l-1 15m1-15q10 4 16 14" fill="none" stroke="#4f61ae" strokeWidth="1.15" />
      {effect === 'storm' && <path d="m13 58-4 8h4l-2 7 8-11h-5l3-4Z" fill="#fce39c" />}
    </g>}
    {rainy && <path className={animated ? 'capi-raindrops' : undefined}
      d="M11 32l-3 6m7 14-3 6m99-20-3 6m6 14-3 6" stroke="#a9ddff" strokeWidth="1.8" strokeLinecap="round" />}
    {reaction && <ReactionProp reaction={reaction} animated={animated} />}
    {mood === 'cheer' && <path className={animated ? 'tuca-twinkle' : undefined} d="m104 44 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#ffe3a2" />}
    {mood === 'think' && <text x="8" y="32" fill={tone.rim} fontSize="16" fontWeight="800">?</text>}
    {mood === 'sleep' && <text className={idle ? 'capi-sleep' : undefined} x="11" y="24" fill={tone.rim} fontSize="11" fontWeight="800">z z</text>}
  </>;
}

function RegionalRitual({ ritual, animated }: { ritual: Ritual; animated: boolean }) {
  if (ritual === 'acai') return <g className={animated ? 'capi-snack' : undefined}>
    <path d="M64 88h28q-3 15-14 15-11 0-14-15Z" fill="#8c6199" stroke="#d7a4da" strokeWidth="1.2" />
    <ellipse cx="78" cy="88" rx="14" ry="3.7" fill="#432847" stroke="#d7a4da" strokeWidth="1" />
    <path d="m77 88 10-13m-14 13 1 .1m9-1 1 .1m-4 2 1 .1" stroke="#f1cf87" strokeWidth="1.5" strokeLinecap="round" />
    <ellipse cx="67" cy="95" rx="5" ry="3.5" fill="#b67b55" />
  </g>;
  return <g className={animated ? 'capi-sip' : undefined}>
    {ritual === 'terere'
      ? <><path d="M73 85h18l-3 16q-4 4-12 0Z" fill="#aa784c" stroke="#ebc583" strokeWidth="1.2" /><path d="M75 96q5 3 14 0" stroke="#e7c386" strokeWidth="1.6" fill="none" /></>
      : <path d="M72 85h20l-3 5q4 8-2 11-7 3-12 0-5-4 0-11Z" fill="#9b612f" stroke="#eac88f" strokeWidth="1.2" />}
    <ellipse cx="82" cy="85" rx="10" ry="3" fill={ritual === 'terere' ? '#7da78c' : '#8f9d54'} stroke="#dfc392" strokeWidth="1" />
    <path d="m84 85 3-13 3-2" stroke="#e7e4d8" strokeWidth="1.65" fill="none" strokeLinecap="round" />
    <ellipse cx="74" cy="94" rx="5" ry="3.6" fill="#b67b55" />
    {ritual === 'chimarrao' ? <path className={animated ? 'capi-steam' : undefined} d="M79 80q-4-3 0-7t0-7m6 12q-3-4 0-7" fill="none" stroke="#fff1d8" strokeOpacity=".72" strokeWidth="1.1" strokeLinecap="round" />
      : <path d="M78 92l1 3m6-4 1 2" stroke="#d2f5ed" strokeWidth="1.2" strokeLinecap="round" />}
  </g>;
}

function ReactionProp({ reaction, animated }: { reaction: CapiReaction; animated: boolean }) {
  if (reaction === 'first') return <g className={animated ? 'capi-high-five' : undefined}>
    <path d="M37 92q-14 2-18-12" stroke="#a26748" strokeWidth="7" fill="none" strokeLinecap="round" />
    <ellipse cx="18" cy="77" rx="6" ry="8" fill="#e3a874" stroke="#88583e" strokeWidth="1" />
    <path d="m8 71-2-3m12-3v-4m9 9 3-2" stroke="#ffe3a2" strokeWidth="1.7" strokeLinecap="round" />
  </g>;
  if (reaction !== 'incorrect' && reaction !== 'recovered') return null;
  return <g transform="rotate(-10 86 95)">
    <rect x="71" y="88" width="30" height="16" rx="3" fill="#5c6489" stroke="#cad4eb" strokeWidth="1.2" />
    <path d="M86 90v12m-10-9h7m6 0h8m-8 3h6" stroke="#dbe2f4" strokeWidth="1.15" opacity=".7" />
    <path className={animated ? 'capi-bookmark' : undefined} d="M82 85h5v12l-2.5-2L82 97Z" fill="#ffcf79" data-remove={reaction === 'recovered' || undefined} />
  </g>;
}
