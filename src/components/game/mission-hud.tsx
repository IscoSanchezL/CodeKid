"use client";

import { Coins, Flag, Puzzle, Star } from "lucide-react";
import { activityOf } from "@/catalog/activities";
import { TRACKS } from "@/catalog/tracks";
import { countBlocks } from "@/engine/program";
import type { Block, Level, RunResult } from "@/engine/types";
import { useT } from "@/i18n";

/**
 * Panel de misiones sobre el escenario (como en un videojuego): las tres estrellas dicen qué hay que hacer
 * (llegar, usar pocos bloques, recoger las monedas) y se encienden al terminar. Solo lee el programa y el resultado.
 */
export function MissionHud({ level, program, result }: { level: Level; program: Block[]; result: RunResult | null }) {
  const t = useT();
  const used = countBlocks(program);
  const coinsTotal = level.rows.join("").split("*").length - 1;
  const done = result?.status === "win";
  const over = used > level.par;
  const track = activityOf(level.level, level.challenge)?.track;

  const goals = [
    { key: "goal", icon: Flag, label: t("hud.goal"), lit: done, tone: "ok" },
    { key: "blocks", icon: Puzzle, label: t("hud.blocks", { n: used, par: level.par }), lit: !!done && (result?.blocks ?? 99) <= level.par, tone: over ? "warn" : "ok" },
    ...(coinsTotal > 0
      ? [{ key: "coins", icon: Coins, label: t("hud.coins", { got: result?.coinsCollected ?? 0, total: coinsTotal }), lit: !!done && result?.coinsCollected === result?.coinsTotal, tone: "ok" }]
      : []),
  ];

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col gap-1.5 max-lg:left-2 max-lg:top-2">
      {track && (
        <span className="hud-chip w-fit" style={{ "--hud-accent": TRACKS[track].accent } as React.CSSProperties}>
          <span aria-hidden className="hud-dot" />
          <b>{t(`trk.${track}.name`)}</b>
          <span className="max-sm:hidden opacity-80">· {t(`trk.${track}.ages`)}</span>
        </span>
      )}
      <ul aria-label={t("hud.title")} className="flex flex-col gap-1.5 max-sm:flex-row max-sm:flex-wrap max-sm:gap-1">
        {goals.map((g) => (
          <li key={g.key} className="hud-goal" data-lit={g.lit} data-tone={g.tone}>
            <Star aria-hidden className="hud-star h-4 w-4" strokeWidth={2.4} />
            <g.icon aria-hidden className="h-3.5 w-3.5 opacity-80" strokeWidth={2.6} />
            <span className={`max-sm:text-[11px] ${g.key === "goal" ? "max-sm:sr-only" : ""}`}>{g.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
