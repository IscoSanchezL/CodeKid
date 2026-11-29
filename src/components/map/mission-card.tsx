"use client";

import Link from "next/link";
import { forwardRef } from "react";
import { useT } from "@/i18n";
import { ChallengeName } from "./level-heading";
import type { MissionStatus } from "@/components/scene3d/mission-map";
import { Check, Lock, Minus, Play, Star } from "lucide-react";

export type MissionCardProps = {
  level: number;
  challenge: number;
  title: string;
  stars: number;
  status: MissionStatus;
  /** Estrellas recién ganadas: aparecen con una animación de premio. */
  fresh?: boolean;
  /** Si se pasa, se llama antes de navegar (la animación del robot); debe llamar a preventDefault para detener el enlace. */
  onPick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onHover?: (on: boolean) => void;
  compact?: boolean;
  /** Estrellas ganadas en esta visita: sube un «+N ★» sobre la tarjeta. */
  gain?: number;
  /** Esta es la elegida (el robot va hacia ella) o hay otra elegida (esta se atenúa). */
  pick?: "chosen" | "other" | null;
};

const ICON: Record<MissionStatus, React.ReactNode> = {
  locked: <Minus className="h-3 w-3" strokeWidth={3} />,
  new: <Play className="h-3 w-3 fill-current" strokeWidth={2} />,
  next: <Play className="h-3 w-3 fill-current" strokeWidth={2} />,
  done: <Check className="h-3 w-3" strokeWidth={3.4} />,
  perfect: <Star className="h-3 w-3 fill-current" strokeWidth={1.5} />,
};
const LABEL: Record<MissionStatus, string> = {
  locked: "mission.locked",
  new: "mission.new",
  next: "mission.next",
  done: "mission.done",
  perfect: "mission.perfect",
};

/**
 * Tarjeta de misión (un reto). Es un enlace normal a /nivel/{nivel}/{reto}: el estado solo cambia su aspecto.
 * Material de «piedra y cristal» con borde grueso, brillo y un color por estado.
 */
export const MissionCard = forwardRef<HTMLDivElement, MissionCardProps>(function MissionCard(
  { level, challenge, title, stars, status, fresh, onPick, onHover, compact, gain, pick },
  ref,
) {
  const t = useT();
  const locked = status === "locked";
  const statusText = t(LABEL[status]);
  const body = (
    <>
      <span className="mc-badge" aria-hidden>
        {locked ? <span className="mc-lock"><Lock className="h-5 w-5" strokeWidth={2.4} /></span> : <span className="mc-badge-n">{challenge}</span>}
      </span>
      <span className="mc-main">
        <span className="mc-title">
          <ChallengeName level={level} challenge={challenge} title={title} />
        </span>
        <span className="mc-stars" aria-hidden>
          {[0, 1, 2].map((k) => (
            <span key={k} className={`mc-star ${k < stars ? "on" : ""} ${fresh && k < stars ? "fresh" : ""}`} style={{ animationDelay: `${k * 0.18}s` }}>
              <Star className="h-full w-full" fill="currentColor" strokeWidth={1.2} />
            </span>
          ))}
        </span>
        <span className="mc-chip">
          <span className="mc-chip-i" aria-hidden>
            {ICON[status]}
          </span>
          {status === "new" ? t("mission.play") : statusText}
        </span>
      </span>
    </>
  );
  const aria = t("mission.cardAria", { n: challenge, title, status: statusText, stars });
  return (
    <div ref={ref} className={`mc-wrap ${compact ? "mc-compact" : ""}`} data-pick={pick ?? undefined}>
      {!!gain && (
        <span className="mc-gain" aria-hidden>
          +{gain} <Star className="inline h-3 w-3" fill="currentColor" strokeWidth={1.5} />
        </span>
      )}
      {locked ? (
        <div className="mc" data-status={status} aria-label={aria} aria-disabled="true" role="group">
          {body}
        </div>
      ) : (
        <Link
          href={`/nivel/${level}/${challenge}`}
          className="mc"
          data-status={status}
          data-pick={pick ?? undefined}
          aria-label={aria}
          onClick={onPick}
          onMouseEnter={() => onHover?.(true)}
          onMouseLeave={() => onHover?.(false)}
          onFocus={() => onHover?.(true)}
          onBlur={() => onHover?.(false)}
        >
          {body}
        </Link>
      )}
    </div>
  );
});
