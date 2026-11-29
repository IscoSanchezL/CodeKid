import { ArrowUp, CirclePlus, Compass, CornerUpLeft, CornerUpRight, Hash, Infinity as InfinityIcon, ListOrdered, Package, Play, Puzzle, Repeat, Repeat2, Split, type LucideIcon } from "lucide-react";
import type { BlockType } from "@/engine/types";

/** Aspecto de cada tipo de bloque (icono, texto y colores). */
const LABELS = {
  move: { Icon: ArrowUp, text: "Avanzar", color: "bg-brand text-brand-fg" },
  left: {
    Icon: CornerUpLeft,
    text: "Girar izquierda",
    color: "bg-[#ff9b4a] text-[rgb(8_16_48)]",
  },
  right: { Icon: CornerUpRight, text: "Girar derecha", color: "bg-success text-white" },
  repeat: { Icon: Repeat, text: "Repetir", color: "bg-success text-white" },
  if: { Icon: Split, text: "Si", color: "bg-[#8b5cf6] text-white" },
  while: { Icon: InfinityIcon, text: "Mientras", color: "bg-[#7c3aed] text-white" },
  def: { Icon: Puzzle, text: "Crear bloque", color: "bg-[#0ea5a4] text-white" },
  call: {
    Icon: Play,
    text: "Usar bloque",
    color: "bg-[#14b8a6] text-[rgb(8_16_48)]",
  },
  setvar: { Icon: Package, text: "pasos =", color: "bg-[#ec4899] text-white" },
  addvar: {
    Icon: CirclePlus,
    text: "pasos",
    color: "bg-[#f472b6] text-[rgb(8_16_48)]",
  },
  movevar: {
    Icon: Hash,
    text: "Avanzar «pasos»",
    color: "bg-[#3b82f6] text-white",
  },
  list: {
    Icon: ListOrdered,
    text: "Lista de giros",
    color: "bg-[#f59e0b] text-[rgb(8_16_48)]",
  },
  foreach: {
    Icon: Repeat2,
    text: "Por cada giro",
    color: "bg-[#d97706] text-white",
  },
  turnitem: {
    Icon: Compass,
    text: "Girar según el giro",
    color: "bg-[#fbbf24] text-[rgb(8_16_48)]",
  },
} as const;

export function blockLabel(type: BlockType) {
  return LABELS[type];
}

/** Icono profesional del bloque (Lucide), con el mismo trazo en toda la app. */
export function BlockIcon({ type, className = "h-[1.1em] w-[1.1em]" }: { type: BlockType; className?: string }) {
  const I: LucideIcon = LABELS[type].Icon;
  return <I aria-hidden strokeWidth={2.6} className={className} />;
}
