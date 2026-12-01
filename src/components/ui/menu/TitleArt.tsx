import React from 'react';

// Original artwork: a village campfire by a lake at dusk, drawn in flat layers

/** A row of pine silhouettes standing on `ground`, deterministic for a given seed. */
const pines = (seed: number, count: number, from: number, to: number, ground: number, size: number) =>
  Array.from({ length: count }, (_, i) => {
    const jitter = Math.abs(Math.sin((i + 1) * 12.9898 + seed) * 43758.5453) % 1;
    const x = from + ((to - from) * i) / count + jitter * ((to - from) / count);
    const h = size * (0.6 + jitter * 0.7);
    const w = h * 0.38;
    return `M${x} ${ground - h} L${x + w / 2} ${ground} L${x - w / 2} ${ground} Z`;
  }).join(' ');

const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    fill="#fbe3b4"
    d="M0 40 Q20 10 55 22 Q75 -8 120 6 Q160 -2 172 24 Q215 20 240 40 Z"
  />
);

const Person: React.FC<{ x: number; y: number; s: number; coat: string }> = ({ x, y, s, coat }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-16 0 L-11 -40 Q0 -52 11 -40 L16 0 Z" fill={coat} />
    <circle cx="0" cy="-56" r="11" fill="#2b1d18" />
  </g>
);

export const TitleArt: React.FC = () => (
  <svg
    viewBox="0 0 1600 900"
    preserveAspectRatio="xMidYMid slice"
    className="absolute inset-0 w-full h-full"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#163a66" />
        <stop offset="0.6" stopColor="#8a7391" />
        <stop offset="1" stopColor="#f3c58c" />
      </linearGradient>
      <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#e8c694" />
        <stop offset="1" stopColor="#2c5578" />
      </linearGradient>
      <radialGradient id="glow">
        <stop offset="0" stopColor="#ffb347" stopOpacity="0.9" />
        <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
      </radialGradient>
    </defs>

    <rect width="1600" height="900" fill="url(#sky)" />
    <Cloud x={90} y={230} s={1.1} />
    <Cloud x={640} y={150} s={1.6} />
    <Cloud x={1180} y={240} s={1.3} />

    <path d="M0 470 Q220 320 470 440 Q700 530 900 420 Q1170 250 1600 330 V620 H0 Z" fill="#b99a63" />
    <path d={pines(3, 40, 900, 1600, 470, 60)} fill="#4d4a55" />
    <path d="M0 540 Q300 450 640 560 Q960 620 1250 500 Q1450 430 1600 470 V640 H0 Z" fill="#8f7a5c" />
    <path d={pines(7, 90, -20, 1620, 610, 90)} fill="#3a3c4a" />

    <rect y="605" width="1600" height="295" fill="url(#lake)" />
    <path d={pines(7, 90, -20, 1620, 610, 90)} fill="#3a3c4a" opacity="0.22" transform="translate(0 1220) scale(1 -1)" />
    {[660, 700, 748, 806, 866].map((y, i) => (
      <path key={y} d={`M${120 + i * 190} ${y} h${220 - i * 18} M${900 - i * 120} ${y + 14} h${150 + i * 14}`} stroke="#fbe3b4" strokeWidth="3" opacity="0.45" />
    ))}

    {/* Near shore with the village campfire */}
    <path d="M860 900 Q960 730 1180 720 Q1420 700 1600 640 V900 Z" fill="#241f2b" />
    <path d={pines(11, 9, 1420, 1620, 700, 270)} fill="#1a1722" />
    <path d="M0 900 V690 Q180 700 300 800 Q380 860 460 900 Z" fill="#241f2b" />
    <path d={pines(5, 6, 0, 210, 760, 300)} fill="#1a1722" />

    {/* A hut */}
    <path d="M1330 700 V630 L1390 585 L1450 630 V700 Z" fill="#33262a" />
    <path d="M1316 638 L1390 578 L1464 638 L1450 650 L1390 602 L1330 650 Z" fill="#6d3324" />
    <rect x="1378" y="650" width="24" height="30" fill="#ffc766" />

    <circle cx="1180" cy="745" r="170" fill="url(#glow)" />
    <path d="M1180 690 Q1214 728 1196 757 Q1180 774 1164 757 Q1146 732 1170 716 Q1168 736 1180 740 Q1192 718 1180 690 Z" fill="#ff8a1f" />
    <path d="M1180 722 Q1196 744 1188 757 Q1180 766 1172 757 Q1164 744 1180 722 Z" fill="#ffe066" />
    <path d="M1146 764 L1214 750 M1146 750 L1214 764" stroke="#4a2c17" strokeWidth="10" strokeLinecap="round" />

    <Person x={1103} y={772} s={1.15} coat="#7a3b26" />
    <Person x={1262} y={768} s={1.05} coat="#35492f" />
    <Person x={1058} y={778} s={0.8} coat="#8a5a2c" />
  </svg>
);
