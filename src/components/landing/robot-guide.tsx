import { T } from "@/i18n/t";

/**
 * El robot oficial de CodeKid como guía de la portada: aparece junto a cada sección «diciendo» un mensaje corto.
 * Es decorativo (la información importante ya está en el texto de la sección).
 */
export function RobotGuide({
  k,
  side = "left",
  size = 150,
  className = "",
}: {
  /** Clave del texto del globo (i18n). */
  k: string;
  side?: "left" | "right";
  size?: number;
  className?: string;
}) {
  return (
    <div className={`robot-guide flex items-end gap-3 ${side === "right" ? "flex-row-reverse" : ""} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/codekid-robot.png"
        alt=""
        aria-hidden
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`cosmos-float shrink-0 drop-shadow-[0_14px_22px_rgba(34,211,238,0.35)] ${side === "right" ? "-scale-x-100" : ""}`}
        draggable={false}
      />
      <p className={`robot-say mb-7 max-w-[17rem] ${side === "right" ? "robot-say-r" : "robot-say-l"}`}>
        <T k={k} />
      </p>
    </div>
  );
}
