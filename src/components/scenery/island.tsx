/* Piezas del mundo de aventuras (SVG): árboles, flores, rocas, montañas, nubes, islotes con cascada.
   Todo es decoración: no participa en la lógica del juego. Cada pieza se dibuja con su base en (0,0). */

export type Prop = "tree" | "pine" | "bush" | "rock" | "flowers" | "mushroom" | "tuft";

/** Defs compartidos del mundo (degradados). Se incluyen una sola vez dentro del <svg>. */
export function WorldDefs() {
  return (
    <defs>
      <linearGradient id="w-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#5fc6ff" />
        <stop offset="45%" stopColor="#a9e4ff" />
        <stop offset="78%" stopColor="#e4f6ff" />
        <stop offset="100%" stopColor="#ffeccc" />
      </linearGradient>
      <radialGradient id="w-sun" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor="#fffbe0" stopOpacity="0.95" />
        <stop offset="35%" stopColor="#ffe9a0" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#ffd77a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="w-cloud" cx="0.4" cy="0.3" r="0.8">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="70%" stopColor="#f2faff" />
        <stop offset="100%" stopColor="#cfe7fb" />
      </radialGradient>
      <linearGradient id="w-grass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#a9ec78" />
        <stop offset="100%" stopColor="#5fc455" />
      </linearGradient>
      <linearGradient id="w-earth" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#c08a52" />
        <stop offset="100%" stopColor="#7d5532" />
      </linearGradient>
      <linearGradient id="w-rock" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9c8b82" />
        <stop offset="100%" stopColor="#5b4f58" />
      </linearGradient>
      <linearGradient id="w-sand" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff4d2" />
        <stop offset="100%" stopColor="#f2d38a" />
      </linearGradient>
      <linearGradient id="w-mint" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f2fff7" />
        <stop offset="100%" stopColor="#a6eec3" />
      </linearGradient>
      <linearGradient id="w-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff6b8" />
        <stop offset="100%" stopColor="#ffd43b" />
      </linearGradient>
      <linearGradient id="w-leaf" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#8fe36a" />
        <stop offset="100%" stopColor="#2f9a4a" />
      </linearGradient>
      <linearGradient id="w-pine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#4fbf7a" />
        <stop offset="100%" stopColor="#23805a" />
      </linearGradient>
      <linearGradient id="w-water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e9fbff" />
        <stop offset="100%" stopColor="#7fd8ff" />
      </linearGradient>
      <linearGradient id="w-mist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.85" />
      </linearGradient>
      <filter id="w-haze" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.6" />
      </filter>
      <filter id="w-soft" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" />
      </filter>
    </defs>
  );
}

/** Nube volumétrica: varias esferas con luz arriba y sombra azulada abajo. */
export function Cloud({ s = 1 }: { s?: number }) {
  return (
    <g transform={`scale(${s})`}>
      <ellipse cx="0" cy="14" rx="76" ry="13" fill="#bcd9f3" opacity="0.55" />
      <circle cx="-38" cy="2" r="24" fill="url(#w-cloud)" />
      <circle cx="-8" cy="-12" r="32" fill="url(#w-cloud)" />
      <circle cx="30" cy="-2" r="27" fill="url(#w-cloud)" />
      <circle cx="56" cy="8" r="17" fill="url(#w-cloud)" />
      <ellipse cx="0" cy="12" rx="70" ry="12" fill="url(#w-cloud)" />
      <ellipse cx="-14" cy="-22" rx="20" ry="8" fill="#fff" opacity="0.75" />
    </g>
  );
}

/** Dos capas de montañas suaves con nieve, de ancho W, apoyadas en la línea y0. */
export function Mountains({ w, y0 }: { w: number; y0: number }) {
  const k = w / 1000;
  return (
    <g>
      <g transform={`translate(0 ${y0}) scale(${k} 1)`} opacity="0.9">
        <path
          d="M0 0 L0 -70 Q90 -190 190 -90 Q260 -150 340 -80 Q440 -230 560 -90 Q660 -160 760 -70 Q850 -200 1000 -80 L1000 0 Z"
          fill="#b9c6f4"
        />
        <path d="M440 -150 q22 -34 48 -4 q-24 -12 -48 4 Z" fill="#fff" opacity="0.9" />
        <path d="M90 -150 q18 -26 40 -2 q-20 -10 -40 2 Z" fill="#fff" opacity="0.85" />
        <path d="M850 -150 q18 -24 40 -2 q-20 -10 -40 2 Z" fill="#fff" opacity="0.85" />
      </g>
      <g transform={`translate(0 ${y0 + 6}) scale(${k} 1)`}>
        <path
          d="M0 0 L0 -40 Q120 -130 250 -50 Q360 -120 480 -44 Q600 -110 720 -48 Q840 -120 1000 -40 L1000 0 Z"
          fill="#8fdcae"
        />
        <path
          d="M0 0 L0 -20 Q150 -80 300 -20 Q450 -70 600 -18 Q780 -78 1000 -20 L1000 0 Z"
          fill="#6ccb8c"
        />
      </g>
    </g>
  );
}

/** Islote lejano con árbol y, si quiere, una cascada que cae al vacío. Se dibuja difuminado y pálido. */
export function FarIslet({ s = 1, falls = false }: { s?: number; falls?: boolean }) {
  return (
    <g transform={`scale(${s})`} filter="url(#w-haze)" opacity="0.8">
      {falls && (
        <g>
          <rect x="14" y="14" width="13" height="120" rx="6" fill="url(#w-water)" opacity="0.9" />
          <g className="bd-fall" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.9">
            <line x1="17" y1="20" x2="17" y2="40" strokeDasharray="8 14" />
            <line x1="21" y1="20" x2="21" y2="44" strokeDasharray="10 12" />
            <line x1="25" y1="20" x2="25" y2="38" strokeDasharray="7 15" />
          </g>
          <ellipse className="bd-mist" cx="21" cy="136" rx="26" ry="9" fill="#fff" opacity="0.7" />
        </g>
      )}
      <path d="M-44 8 Q0 18 44 8 L34 46 Q18 78 0 96 Q-18 78 -34 46 Z" fill="url(#w-rock)" />
      <path d="M-44 8 Q-44 -6 0 -6 Q44 -6 44 8 Q0 20 -44 8 Z" fill="url(#w-grass)" />
      <g className="bd-sway" style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}>
        <rect x="-20" y="-30" width="5" height="26" rx="2" fill="#8a5a33" />
        <circle cx="-17" cy="-40" r="16" fill="url(#w-leaf)" />
        <circle cx="-26" cy="-32" r="11" fill="url(#w-leaf)" />
        <circle cx="-8" cy="-34" r="11" fill="url(#w-leaf)" />
      </g>
      <circle cx="14" cy="-2" r="3" fill="#ff7ab8" />
      <circle cx="26" cy="0" r="3" fill="#ffd43b" />
    </g>
  );
}

/** Elemento decorativo que se apoya en el suelo de una casilla de isla. */
export function PropArt({ kind, v }: { kind: Prop; v: number }) {
  const sway = { transformBox: "fill-box" as const, transformOrigin: "50% 100%" };
  const hue = ["#ff7ab8", "#ffd43b", "#ffffff", "#9b8cff", "#ff9a4d"];
  switch (kind) {
    case "tree":
      return (
        <g>
          <ellipse cx="0" cy="2" rx="22" ry="7" fill="#1d4a2a" opacity="0.28" />
          <g className="bd-sway" style={{ ...sway, animationDelay: `${(v % 7) * -0.6}s` }}>
            <rect x="-4.5" y="-30" width="9" height="32" rx="3" fill="#8a5a33" />
            <rect x="-1" y="-30" width="3" height="32" rx="1.5" fill="#b27a47" opacity="0.7" />
            <circle cx="0" cy="-48" r="23" fill="url(#w-leaf)" />
            <circle cx="-17" cy="-36" r="15" fill="url(#w-leaf)" />
            <circle cx="17" cy="-36" r="15" fill="url(#w-leaf)" />
            <circle cx="-6" cy="-56" r="9" fill="#c4f59a" opacity="0.55" />
            {v % 3 === 0 && <circle cx="9" cy="-44" r="3" fill="#ff5d73" />}
            {v % 3 === 0 && <circle cx="-12" cy="-38" r="3" fill="#ff5d73" />}
          </g>
        </g>
      );
    case "pine":
      return (
        <g>
          <ellipse cx="0" cy="2" rx="18" ry="6" fill="#1d4a2a" opacity="0.28" />
          <g className="bd-sway" style={{ ...sway, animationDelay: `${(v % 5) * -0.8}s` }}>
            <rect x="-3.5" y="-12" width="7" height="14" rx="2" fill="#7a4e2a" />
            <path d="M-22 -10 L0 -42 L22 -10 Z" fill="url(#w-pine)" />
            <path d="M-18 -30 L0 -58 L18 -30 Z" fill="url(#w-pine)" />
            <path d="M-13 -48 L0 -72 L13 -48 Z" fill="url(#w-pine)" />
            <path d="M0 -72 L13 -48 L4 -48 Z" fill="#fff" opacity="0.18" />
          </g>
        </g>
      );
    case "bush":
      return (
        <g>
          <ellipse cx="0" cy="2" rx="17" ry="5" fill="#1d4a2a" opacity="0.25" />
          <g className="bd-sway" style={{ ...sway, animationDelay: `${(v % 4) * -0.7}s` }}>
            <circle cx="-9" cy="-7" r="10" fill="url(#w-leaf)" />
            <circle cx="9" cy="-7" r="10" fill="url(#w-leaf)" />
            <circle cx="0" cy="-12" r="11" fill="url(#w-leaf)" />
            <circle cx="3" cy="-14" r="2.6" fill={hue[v % hue.length]} />
            <circle cx="-8" cy="-9" r="2.4" fill={hue[(v + 1) % hue.length]} />
          </g>
        </g>
      );
    case "rock":
      return (
        <g>
          <ellipse cx="0" cy="2" rx="17" ry="5" fill="#1d3a2a" opacity="0.25" />
          <path d="M-15 0 L-11 -13 L-1 -19 L11 -13 L16 0 Z" fill="url(#w-rock)" />
          <path d="M-11 -13 L-1 -19 L3 -10 L-6 -4 Z" fill="#fff" opacity="0.22" />
          <path d="M18 0 L16 -7 L24 -9 L26 0 Z" fill="#8a7e86" />
        </g>
      );
    case "flowers":
      return (
        <g>
          {[-10, 0, 10].map((dx, k) => (
            <g key={k} className="bd-sway" style={{ ...sway, animationDelay: `${k * -0.5}s` }}>
              <line x1={dx} y1="2" x2={dx} y2={-9 - (k % 2) * 4} stroke="#3fa34d" strokeWidth="2" strokeLinecap="round" />
              <circle cx={dx} cy={-12 - (k % 2) * 4} r="4.6" fill={hue[(v + k) % hue.length]} />
              <circle cx={dx} cy={-12 - (k % 2) * 4} r="1.7" fill="#fff4a8" />
            </g>
          ))}
        </g>
      );
    case "mushroom":
      return (
        <g>
          <rect x="-3" y="-7" width="6" height="9" rx="2.5" fill="#fff3e0" />
          <path d="M-11 -6 Q0 -22 11 -6 Z" fill="#ff5d73" />
          <circle cx="-3" cy="-11" r="1.8" fill="#fff" />
          <circle cx="4" cy="-9" r="1.5" fill="#fff" />
        </g>
      );
    default:
      return (
        <g className="bd-sway" style={{ ...sway, animationDelay: `${(v % 6) * -0.4}s` }}>
          <path d="M-9 1 Q-8 -9 -5 -12 Q-5 -4 -3 1 Z" fill="#4fbf5a" />
          <path d="M-2 1 Q0 -12 3 -15 Q3 -5 4 1 Z" fill="#6bd266" />
          <path d="M5 1 Q7 -8 11 -10 Q9 -3 9 1 Z" fill="#4fbf5a" />
        </g>
      );
  }
}
