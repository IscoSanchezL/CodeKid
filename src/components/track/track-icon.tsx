import { Cog, Cpu, Telescope, type LucideIcon } from "lucide-react";
import type { TrackId } from "@/catalog/tracks";

/** Un símbolo por nivel: lupa tecnológica (Exploradores), engranaje (Creadores) y chip (Innovadores). */
const ICON: Record<TrackId, LucideIcon> = { explorers: Telescope, creators: Cog, innovators: Cpu };

export function TrackIcon({ track, className = "h-6 w-6" }: { track: TrackId; className?: string }) {
  const I = ICON[track];
  return <I aria-hidden className={className} strokeWidth={2.2} />;
}
