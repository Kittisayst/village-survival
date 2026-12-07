import React from 'react';

/**
 * Richly detailed, animated Lao Highland River Valley dusk diorama for the Title Screen.
 * Pure vector SVG + lightweight GPU-accelerated CSS animations (crisp at any resolution).
 */

/** Deterministic multi-tiered pine tree silhouettes along a ground contour. */
const tieredPines = (
  seed: number,
  count: number,
  from: number,
  to: number,
  groundFn: (x: number) => number,
  size: number
): string =>
  Array.from({ length: count }, (_, i) => {
    const j1 = Math.abs(Math.sin((i + 1) * 12.9898 + seed) * 43758.5453) % 1;
    const j2 = Math.abs(Math.sin((i + 1) * 78.233 + seed * 1.7) * 19341.123) % 1;
    const x = from + ((to - from) * (i + 0.15 + j1 * 0.7)) / count;
    const g = groundFn(x);
    const h = size * (0.62 + j2 * 0.68);
    const w1 = h * 0.44;
    const w2 = h * 0.34;
    const w3 = h * 0.22;
    const y0 = g + 4;
    const y1 = g - h * 0.36;
    const y2 = g - h * 0.66;
    const yTop = g - h;
    return [
      `M${x.toFixed(1)} ${(y1 - h * 0.18).toFixed(1)} L${(x + w1 / 2).toFixed(1)} ${y0.toFixed(1)} L${(x - w1 / 2).toFixed(1)} ${y0.toFixed(1)} Z`,
      `M${x.toFixed(1)} ${(y2 - h * 0.14).toFixed(1)} L${(x + w2 / 2).toFixed(1)} ${(y1 + h * 0.08).toFixed(1)} L${(x - w2 / 2).toFixed(1)} ${(y1 + h * 0.08).toFixed(1)} Z`,
      `M${x.toFixed(1)} ${yTop.toFixed(1)} L${(x + w3 / 2).toFixed(1)} ${(y2 + h * 0.08).toFixed(1)} L${(x - w3 / 2).toFixed(1)} ${(y2 + h * 0.08).toFixed(1)} Z`,
    ].join(' ');
  }).join(' ');

const STARS = Array.from({ length: 34 }, (_, i) => {
  const r1 = Math.abs(Math.sin((i + 1) * 91.7) * 43758.5) % 1;
  const r2 = Math.abs(Math.sin((i + 1) * 37.3) * 19283.1) % 1;
  const r3 = Math.abs(Math.sin((i + 1) * 53.1) * 9812.4) % 1;
  return {
    x: 30 + r1 * 1540,
    y: 18 + r2 * 265,
    r: 1.0 + r3 * 1.9,
    delay: (r1 * 4.5).toFixed(2),
    dur: (2.4 + r2 * 3.2).toFixed(2),
  };
});

const EMBERS = Array.from({ length: 16 }, (_, i) => {
  const r1 = Math.abs(Math.sin((i + 3) * 47.2) * 12345.6) % 1;
  const r2 = Math.abs(Math.sin((i + 7) * 83.9) * 54321.1) % 1;
  return {
    cx: 1148 + r1 * 64,
    cy: 735 - r2 * 22,
    r: 1.8 + r1 * 2.4,
    delay: (i * 0.32).toFixed(2),
    dur: (2.6 + r2 * 2.2).toFixed(2),
    drift: ((r1 - 0.5) * 65).toFixed(1),
  };
});

const FIREFLIES = [
  { x: 165, y: 745, delay: '0s', dur: '5.5s' },
  { x: 265, y: 790, delay: '1.4s', dur: '6.2s' },
  { x: 350, y: 830, delay: '2.6s', dur: '4.8s' },
  { x: 965, y: 775, delay: '0.8s', dur: '5.8s' },
  { x: 1035, y: 735, delay: '2.1s', dur: '6.6s' },
  { x: 1320, y: 750, delay: '3.0s', dur: '5.2s' },
  { x: 1475, y: 725, delay: '1.1s', dur: '6.0s' },
];

const Cloud: React.FC<{ x: number; y: number; s: number; opacity?: number; className?: string }> = ({
  x,
  y,
  s,
  opacity = 0.85,
  className = '',
}) => (
  <g className={className} opacity={opacity}>
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        fill="#d7a89e"
        d="M-10 42 Q18 8 56 20 Q80 -14 128 4 Q168 -6 184 22 Q226 16 254 42 Z"
      />
      <path
        fill="#fde2b2"
        d="M2 42 Q26 16 60 26 Q84 0 126 14 Q164 6 178 28 Q216 24 242 42 Z"
      />
    </g>
  </g>
);

const VillagerSilhouette: React.FC<{
  x: number;
  y: number;
  s: number;
  coat: string;
  female?: boolean;
  holdingStaff?: boolean;
  flip?: boolean;
}> = ({ x, y, s, coat, female = false, holdingStaff = false, flip = false }) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
    {/* Warm rim highlight facing the campfire */}
    <path
      d={
        female
          ? 'M-15 0 L-12 -24 L-9 -42 Q0 -50 9 -42 L13 -24 L16 0 Z'
          : 'M-15 0 L-12 -38 Q0 -50 12 -38 L15 0 Z'
      }
      fill={coat}
    />
    <path
      d="M8 -42 Q14 -24 14 0 L10 0 Q10 -22 6 -40 Z"
      fill="#ffb85c"
      opacity="0.38"
    />
    {/* Head & hair */}
    <circle cx="0" cy="-56" r="10.5" fill="#231815" />
    {female && <circle cx="-7" cy="-65" r="5.5" fill="#1b1210" />}
    <path d="M5 -63 A10.5 10.5 0 0 1 8 -50" fill="none" stroke="#ffbe6b" strokeWidth="2" opacity="0.55" />
    {holdingStaff && (
      <line x1="16" y1="0" x2="22" y2="-76" stroke="#3b2416" strokeWidth="3.5" strokeLinecap="round" />
    )}
  </g>
);

export const TitleArt: React.FC = () => (
  <div className="absolute inset-0 w-full h-full overflow-hidden" aria-hidden="true">
    <style>{`
      @keyframes ta-twinkle {
        0%, 100% { opacity: 0.25; transform: scale(0.85); }
        50% { opacity: 0.95; transform: scale(1.18); }
      }
      @keyframes ta-cloud-slow {
        0% { transform: translateX(-40px); }
        50% { transform: translateX(55px); }
        100% { transform: translateX(-40px); }
      }
      @keyframes ta-cloud-med {
        0% { transform: translateX(45px); }
        50% { transform: translateX(-55px); }
        100% { transform: translateX(45px); }
      }
      @keyframes ta-mist {
        0%, 100% { transform: translateX(-35px); opacity: 0.22; }
        50% { transform: translateX(40px); opacity: 0.36; }
      }
      @keyframes ta-flame-outer {
        0%, 100% { transform: scaleY(1) scaleX(1) skewX(0deg); }
        25% { transform: scaleY(1.08) scaleX(0.95) skewX(-2.5deg); }
        55% { transform: scaleY(0.94) scaleX(1.04) skewX(2.5deg); }
        80% { transform: scaleY(1.05) scaleX(0.98) skewX(-1.5deg); }
      }
      @keyframes ta-flame-inner {
        0%, 100% { transform: scaleY(1) scaleX(1); }
        35% { transform: scaleY(1.12) scaleX(0.92); }
        70% { transform: scaleY(0.90) scaleX(1.06); }
      }
      @keyframes ta-glow-pulse {
        0%, 100% { opacity: 0.82; transform: scale(1); }
        50% { opacity: 1; transform: scale(1.07); }
      }
      @keyframes ta-ember {
        0% { transform: translate(0px, 0px) scale(1); opacity: 0; }
        15% { opacity: 0.95; }
        75% { opacity: 0.7; }
        100% { transform: translate(var(--drift, 20px), -185px) scale(0.25); opacity: 0; }
      }
      @keyframes ta-smoke {
        0% { transform: translate(0px, 0px) scale(0.65); opacity: 0; }
        25% { opacity: 0.38; }
        100% { transform: translate(38px, -110px) scale(1.9); opacity: 0; }
      }
      @keyframes ta-water-shimmer {
        0%, 100% { transform: translateX(-14px); opacity: 0.32; }
        50% { transform: translateX(18px); opacity: 0.62; }
      }
      @keyframes ta-boat-sail {
        0% { transform: translateX(-28px) translateY(0px); }
        25% { transform: translateX(12px) translateY(-2.5px); }
        50% { transform: translateX(52px) translateY(0px); }
        75% { transform: translateX(12px) translateY(2px); }
        100% { transform: translateX(-28px) translateY(0px); }
      }
      @keyframes ta-firefly {
        0%, 100% { transform: translate(0px, 0px); opacity: 0.15; }
        30% { transform: translate(14px, -18px); opacity: 0.95; }
        65% { transform: translate(-12px, -8px); opacity: 0.55; }
      }
      @keyframes ta-birds {
        0% { transform: translate(-90px, 12px); opacity: 0; }
        15% { opacity: 0.7; }
        85% { opacity: 0.7; }
        100% { transform: translate(260px, -38px); opacity: 0; }
      }
      .ta-star { transform-box: fill-box; transform-origin: center; animation: ta-twinkle var(--dur) ease-in-out infinite; animation-delay: var(--delay); }
      .ta-cloud-1 { animation: ta-cloud-slow 38s ease-in-out infinite; }
      .ta-cloud-2 { animation: ta-cloud-med 48s ease-in-out infinite; }
      .ta-mist-1 { animation: ta-mist 24s ease-in-out infinite; }
      .ta-mist-2 { animation: ta-mist 30s ease-in-out infinite reverse; }
      .ta-flame-o { transform-box: fill-box; transform-origin: 50% 100%; animation: ta-flame-outer 1.6s ease-in-out infinite; }
      .ta-flame-i { transform-box: fill-box; transform-origin: 50% 100%; animation: ta-flame-inner 1.15s ease-in-out infinite; }
      .ta-glow { transform-box: fill-box; transform-origin: center; animation: ta-glow-pulse 2.4s ease-in-out infinite; }
      .ta-ember { animation: ta-ember var(--dur) ease-out infinite; animation-delay: var(--delay); }
      .ta-smoke { transform-box: fill-box; transform-origin: center; animation: ta-smoke 5.2s ease-out infinite; }
      .ta-shimmer { animation: ta-water-shimmer 6s ease-in-out infinite; }
      .ta-boat { animation: ta-boat-sail 26s ease-in-out infinite; }
      .ta-firefly { animation: ta-firefly var(--dur) ease-in-out infinite; animation-delay: var(--delay); }
      .ta-birds { animation: ta-birds 22s linear infinite; }
    `}</style>

    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full"
    >
      <defs>
        <linearGradient id="ta-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1d3a" />
          <stop offset="0.32" stopColor="#263b64" />
          <stop offset="0.62" stopColor="#8b627f" />
          <stop offset="0.86" stopColor="#e59b6d" />
          <stop offset="1" stopColor="#fbd192" />
        </linearGradient>
        <radialGradient id="ta-sunset-bloom" cx="0.52" cy="0.62" r="0.46">
          <stop offset="0" stopColor="#ffdd99" stopOpacity="0.65" />
          <stop offset="0.55" stopColor="#f59e62" stopOpacity="0.24" />
          <stop offset="1" stopColor="#f59e62" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ta-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7c6c87" />
          <stop offset="1" stopColor="#c5977c" />
        </linearGradient>
        <linearGradient id="ta-mtn-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f4961" />
          <stop offset="1" stopColor="#7a6462" />
        </linearGradient>
        <linearGradient id="ta-mtn-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#323346" />
          <stop offset="1" stopColor="#494552" />
        </linearGradient>
        <linearGradient id="ta-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0bd82" />
          <stop offset="0.28" stopColor="#946f82" />
          <stop offset="0.68" stopColor="#2e4c70" />
          <stop offset="1" stopColor="#172b47" />
        </linearGradient>
        <radialGradient id="ta-fire-glow">
          <stop offset="0" stopColor="#ffba49" stopOpacity="0.92" />
          <stop offset="0.45" stopColor="#ff7b1f" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff7b1f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ta-lamp-glow">
          <stop offset="0" stopColor="#ffe082" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ff9800" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ta-mist-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde6c4" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fde6c4" stopOpacity="0.5" />
          <stop offset="1" stopColor="#fde6c4" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sky & sunset horizon bloom */}
      <rect width="1600" height="900" fill="url(#ta-sky)" />
      <rect width="1600" height="650" fill="url(#ta-sunset-bloom)" />

      {/* Twinkling starfield */}
      <g>
        {STARS.map((st, idx) => (
          <circle
            key={idx}
            cx={st.x}
            cy={st.y}
            r={st.r}
            fill="#fff8dc"
            className="ta-star"
            style={{ ['--dur' as string]: `${st.dur}s`, ['--delay' as string]: `${st.delay}s` }}
          />
        ))}
      </g>

      {/* Glowing Crescent Moon */}
      <g transform="translate(260 125)">
        <circle cx="0" cy="0" r="56" fill="url(#ta-lamp-glow)" opacity="0.25" />
        <path
          d="M-8 -28 A30 30 0 1 0 26 16 A24 24 0 1 1 -8 -28 Z"
          fill="#fef3c7"
        />
      </g>

      {/* Animated drifting sunset clouds */}
      <Cloud x={75} y={205} s={1.05} opacity={0.78} className="ta-cloud-1" />
      <Cloud x={580} y={135} s={1.55} opacity={0.85} className="ta-cloud-2" />
      <Cloud x={1150} y={210} s={1.25} opacity={0.80} className="ta-cloud-1" />
      <Cloud x={920} y={95} s={0.78} opacity={0.55} className="ta-cloud-2" />

      {/* Distant gliding dusk birds */}
      <g className="ta-birds" fill="none" stroke="#3a2a3d" strokeWidth="2.4" strokeLinecap="round">
        <path d="M520 340 Q528 332 536 340 Q544 332 552 340" />
        <path d="M562 325 Q568 319 574 325 Q580 319 586 325" />
        <path d="M595 348 Q600 343 605 348 Q610 343 615 348" />
        <path d="M542 362 Q547 357 552 362 Q557 357 562 362" />
      </g>

      {/* Layer 1: Far Lao Limestone Karst Peaks */}
      <path
        d="M0 490 L95 405 L165 445 L265 315 L340 375 L445 290 L545 420 L650 385 L770 465 L895 345 L995 395 L1120 250 L1225 320 L1340 245 L1455 340 L1600 285 V630 H0 Z"
        fill="url(#ta-mtn-far)"
      />
      {/* Drifting mountain valley mist */}
      <rect x="-60" y="420" width="1720" height="125" fill="url(#ta-mist-grad)" className="ta-mist-1" />

      {/* Layer 2: Mid-Range Highland Ridges + Pine Silhouettes */}
      <path
        d="M0 530 Q170 405 360 475 Q560 545 780 455 Q1020 365 1260 455 Q1430 510 1600 430 V640 H0 Z"
        fill="url(#ta-mtn-mid)"
      />
      <path
        d={tieredPines(3, 46, 0, 1600, (x) => 475 + Math.sin(x * 0.006) * 42, 62)}
        fill="#3e3b50"
      />
      <rect x="-60" y="510" width="1720" height="110" fill="url(#ta-mist-grad)" className="ta-mist-2" />

      {/* Layer 3: Near Forested Riverbank Ridge */}
      <path
        d="M0 580 Q280 505 600 578 Q940 620 1280 532 Q1460 490 1600 535 V640 H0 Z"
        fill="url(#ta-mtn-near)"
      />
      <path
        d={tieredPines(7, 74, -20, 1620, (x) => 575 + Math.cos(x * 0.005) * 32, 84)}
        fill="#292a38"
      />

      {/* Shimmering Mekong River */}
      <rect y="602" width="1600" height="298" fill="url(#ta-river)" />

      {/* Mirrored pine reflections in water */}
      <path
        d={tieredPines(7, 65, -20, 1620, (x) => 575 + Math.cos(x * 0.005) * 32, 74)}
        fill="#1e2436"
        opacity="0.22"
        transform="translate(0 1215) scale(1 -0.82)"
      />

      {/* Animated golden sunset ripples across the river */}
      <g className="ta-shimmer" stroke="#fde2b2" strokeLinecap="round">
        {[632, 662, 698, 740, 788, 845].map((y, i) => (
          <g key={y} opacity={0.48 - i * 0.04}>
            <path d={`M${110 + i * 135} ${y} h${190 - i * 12}`} strokeWidth={2.5 + (i % 2)} />
            <path d={`M${760 - i * 85} ${y + 12} h${160 + i * 16}`} strokeWidth={2.2} />
            <path d={`M${1120 - i * 60} ${y + 6} h${120}`} strokeWidth={2} />
          </g>
        ))}
      </g>

      {/* Sailing Lao Longtail Trader Boat with glowing lantern */}
      <g className="ta-boat">
        <g transform="translate(650 676)">
          {/* Soft water reflection under boat */}
          <ellipse cx="0" cy="14" rx="54" ry="5" fill="#18273e" opacity="0.55" />
          {/* Curved longtail hull */}
          <path d="M-54 2 Q-40 12 0 12 Q42 12 58 -2 L48 6 Q0 10 -46 6 Z" fill="#1e1722" />
          <path d="M-46 2 L46 2 L40 10 L-40 10 Z" fill="#2a1e28" />
          {/* Woven bamboo arched canopy */}
          <path d="M-24 2 Q-2 -22 20 2 Z" fill="#47332d" />
          {/* Boatman silhouette */}
          <circle cx="-32" cy="-10" r="5" fill="#1b141c" />
          <path d="M-36 2 L-34 -6 L-29 -6 L-27 2 Z" fill="#1b141c" />
          {/* Bow lantern & warm water glint */}
          <circle cx="44" cy="-6" r="20" fill="url(#ta-lamp-glow)" opacity="0.7" />
          <circle cx="44" cy="-6" r="3.2" fill="#ffe58f" />
          <ellipse cx="44" cy="18" rx="14" ry="3" fill="#ffcf70" opacity="0.45" />
        </g>
      </g>

      {/* Left Foreground Shore + Wooden Watchtower + Tall Pines */}
      <path d="M0 900 V685 Q175 692 315 790 Q395 852 490 900 Z" fill="#1b1824" />
      <path d={tieredPines(5, 8, -10, 240, () => 745, 255)} fill="#13111b" />

      {/* Wooden Watchtower silhouette on left ridge */}
      <g transform="translate(268 710)">
        <path d="M-24 45 L-16 -48 M24 45 L16 -48 M-18 -8 L18 -8 M-21 20 L21 20" stroke="#221922" strokeWidth="6" />
        <rect x="-26" y="-66" width="52" height="20" fill="#291e27" />
        <path d="M-34 -66 L0 -96 L34 -66 Z" fill="#3a2325" />
        {/* Warm watchtower brazier lantern */}
        <circle cx="0" cy="-54" r="32" fill="url(#ta-lamp-glow)" opacity="0.65" />
        <circle cx="0" cy="-54" r="5" fill="#ffd970" />
      </g>

      {/* Right Foreground Shore: Village Campfire, Lao Stilt House, Pier & Villagers */}
      <path d="M840 900 Q955 725 1175 712 Q1415 695 1600 632 V900 Z" fill="#1c1824" />

      {/* Small Wooden Pier extending into river from right shore */}
      <g transform="translate(925 752)">
        <rect x="-78" y="0" width="92" height="8" fill="#2c1d1c" />
        <rect x="-68" y="6" width="6" height="26" fill="#1c1315" />
        <rect x="-32" y="6" width="6" height="26" fill="#1c1315" />
        <rect x="2" y="6" width="6" height="26" fill="#1c1315" />
        {/* Pier lantern */}
        <line x1="-66" y1="0" x2="-66" y2="-32" stroke="#2c1d1c" strokeWidth="3.5" />
        <circle cx="-66" cy="-34" r="24" fill="url(#ta-lamp-glow)" opacity="0.65" />
        <circle cx="-66" cy="-34" r="3.5" fill="#ffe082" />
      </g>

      {/* Tall Foreground Pines behind the Village */}
      <path d={tieredPines(11, 10, 1410, 1625, () => 695, 250)} fill="#13111b" />

      {/* Traditional Lao Stilt House with warm glowing windows & rising chimney smoke */}
      <g transform="translate(1385 695)">
        {/* Animated curling smoke puffs from roof vent */}
        <circle cx="38" cy="-102" r="10" fill="#e2d9dc" className="ta-smoke" style={{ animationDelay: '0s' }} />
        <circle cx="42" cy="-106" r="12" fill="#e2d9dc" className="ta-smoke" style={{ animationDelay: '1.7s' }} />
        <circle cx="36" cy="-100" r="9" fill="#e2d9dc" className="ta-smoke" style={{ animationDelay: '3.4s' }} />

        {/* Wooden stilt supports */}
        <rect x="-60" y="-12" width="8" height="30" fill="#1d1418" />
        <rect x="-14" y="-12" width="8" height="30" fill="#1d1418" />
        <rect x="38" y="-12" width="8" height="30" fill="#1d1418" />
        {/* House walls */}
        <path d="M-66 -10 V-80 L0 -126 L66 -80 V-10 Z" fill="#2c2026" />
        {/* Curved Lao roof overhang */}
        <path d="M-84 -72 L0 -136 L84 -72 L70 -60 L0 -112 L-70 -60 Z" fill="#6b3224" />
        <path d="M-84 -72 L0 -136 L84 -72" fill="none" stroke="#a65238" strokeWidth="3" />
        {/* Warm glowing mullioned windows */}
        <circle cx="-20" cy="-46" r="34" fill="url(#ta-lamp-glow)" opacity="0.4" />
        <rect x="-34" y="-60" width="26" height="28" rx="2" fill="#ffd275" />
        <path d="M-21 -60 V-32 M-34 -46 H-8" stroke="#3a2320" strokeWidth="2.5" />
        <rect x="16" y="-56" width="22" height="24" rx="2" fill="#ffc25c" />
        <path d="M27 -56 V-32 M16 -44 H38" stroke="#3a2320" strokeWidth="2.5" />
      </g>

      {/* Hero Village Campfire with animated glow, flickering flames & rising embers */}
      <g>
        <circle cx="1180" cy="744" r="195" fill="url(#ta-fire-glow)" className="ta-glow" />
        {/* Firewood logs & stone ring */}
        <ellipse cx="1180" cy="765" rx="46" ry="12" fill="#2a1c19" />
        <path
          d="M1142 766 L1218 750 M1142 750 L1218 766"
          stroke="#4d2d18"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Animated outer flame */}
        <path
          className="ta-flame-o"
          d="M1180 682 Q1218 725 1198 758 Q1180 776 1162 758 Q1142 730 1168 712 Q1166 734 1180 738 Q1194 714 1180 682 Z"
          fill="#ff8418"
        />
        {/* Animated inner bright core */}
        <path
          className="ta-flame-i"
          d="M1180 715 Q1199 742 1189 758 Q1180 768 1171 758 Q1161 742 1180 715 Z"
          fill="#ffe675"
        />
        {/* Rising glowing embers */}
        {EMBERS.map((e, idx) => (
          <circle
            key={idx}
            cx={e.cx}
            cy={e.cy}
            r={e.r}
            fill={idx % 2 === 0 ? '#ffd54f' : '#ff8a2b'}
            className="ta-ember"
            style={{
              ['--dur' as string]: `${e.dur}s`,
              ['--delay' as string]: `${e.delay}s`,
              ['--drift' as string]: `${e.drift}px`,
            }}
          />
        ))}
      </g>

      {/* Villagers gathered around the warm campfire */}
      <VillagerSilhouette x={1098} y={774} s={1.16} coat="#7c3b28" holdingStaff />
      <VillagerSilhouette x={1265} y={768} s={1.08} coat="#344a31" female flip />
      <VillagerSilhouette x={1048} y={782} s={0.86} coat="#8a5a2c" />

      {/* Warm floating evening fireflies */}
      {FIREFLIES.map((f, idx) => (
        <circle
          key={idx}
          cx={f.x}
          cy={f.y}
          r={2.8}
          fill="#fef08a"
          className="ta-firefly"
          style={{ ['--dur' as string]: f.dur, ['--delay' as string]: f.delay }}
        />
      ))}

      {/* Subtle dark vignette around edges so Title text & buttons pop crisply */}
      <rect
        width="1600"
        height="900"
        fill="none"
        stroke="#070d19"
        strokeWidth="120"
        opacity="0.35"
      />
    </svg>
  </div>
);
