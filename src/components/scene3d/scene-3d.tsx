"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Level, Snapshot } from "@/engine/types";
import type { FuzzyVariant, Outfit } from "@/components/game/fuzzy";
import { planetOf } from "@/lib/levels";
import { biomeFor } from "./biomes";
import { createScene, type SceneApi, type SceneInput } from "./scene";

type Props = {
  level: Level;
  snapshots: Snapshot[];
  index: number;
  celebrate: boolean;
  variant: FuzzyVariant;
  outfit?: Outfit;
  onFail: () => void;
};

/** Escena 3D del tablero. Recibe lo mismo que el tablero SVG y solo lo dibuja. */
export default function Scene3D({ level, snapshots, index, celebrate, variant, outfit, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<SceneApi | null>(null);
  const input = useRef<SceneInput>({ snapshots, index, celebrate });
  input.current = { snapshots, index, celebrate };
  const outfitKey = JSON.stringify(outfit ?? {});
  const robot = useRef({ variant, outfit });
  robot.current = { variant, outfit };
  const biome = useMemo(() => biomeFor(planetOf(level.level)), [level.level]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    try {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      api.current = createScene(el, level, biome, () => input.current, robot.current, { calm, onFail });
    } catch (e) {
      console.error("No se pudo crear la escena 3D", e);
      onFail();
    }
    return () => {
      api.current?.dispose();
      api.current = null;
    };
    // El mundo se reconstruye solo al cambiar de reto; el robot, al cambiar de personaje o traje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, biome]);

  useEffect(() => {
    api.current?.setRobot(robot.current.variant, robot.current.outfit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, outfitKey]);

  return <div ref={host} className="absolute inset-0" style={{ background: `linear-gradient(180deg,${biome.sky[0]},${biome.sky[2]})` }} />;
}
