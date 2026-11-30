import type { Sym } from "@/engine/quiz";
import { useT } from "@/i18n";

const FILL = { red: "#ef4444", blue: "#3b82f6", green: "#22c55e", yellow: "#facc15", purple: "#8b5cf6", orange: "#fb923c" } as const;
const SCALE = { 1: 0.55, 2: 0.78, 3: 1 } as const;

/** Contorno de cada figura en un cuadro de 100×100. */
function Path({ shape }: { shape: Sym["shape"] }) {
  switch (shape) {
    case "circle":
      return <circle cx="50" cy="50" r="40" />;
    case "square":
      return <rect x="12" y="12" width="76" height="76" rx="8" />;
    case "triangle":
      return <path d="M50 10 L92 86 H8 Z" strokeLinejoin="round" />;
    case "star":
      return <path d="M50 8 L61 38 L93 39 L67 59 L77 90 L50 71 L23 90 L33 59 L7 39 L39 38 Z" strokeLinejoin="round" />;
    case "heart":
      return <path d="M50 88 C10 58 6 30 28 18 C40 12 50 22 50 30 C50 22 60 12 72 18 C94 30 90 58 50 88 Z" strokeLinejoin="round" />;
    case "diamond":
      return <path d="M50 6 L92 50 L50 94 L8 50 Z" strokeLinejoin="round" />;
  }
}

/** Figura de color (nunca emojis): se describe con texto para lectores de pantalla. */
export function ShapeIcon({ sym, size = 56, unknown = false }: { sym?: Sym; size?: number; unknown?: boolean }) {
  const t = useT();
  if (unknown || !sym) {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={t("quiz.unknown")}>
        <rect x="12" y="12" width="76" height="76" rx="14" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="10 8" opacity="0.6" />
        <text x="50" y="66" textAnchor="middle" fontSize="48" fontWeight="800" fill="currentColor" opacity="0.7">?</text>
      </svg>
    );
  }
  const k = SCALE[sym.size ?? 3];
  const label = `${t(`quiz.shape.${sym.shape}`)} ${t(`quiz.color.${sym.color}`)}${sym.size ? ` ${t(`quiz.size.${sym.size}`)}` : ""}`;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label}>
      <g transform={`translate(${50 - 50 * k} ${50 - 50 * k}) scale(${k})`} fill={FILL[sym.color]} stroke="rgba(0,0,0,0.35)" strokeWidth="4">
        <Path shape={sym.shape} />
      </g>
    </svg>
  );
}
