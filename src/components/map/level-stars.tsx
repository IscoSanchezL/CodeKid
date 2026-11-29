"use client";

import { useEffect, useMemo, useState } from "react";
import { challengesOf } from "@/engine/levels";
import { loadProgress, progressKey } from "@/lib/progress";
import { Star } from "lucide-react";

/** Estrellas ganadas en un nivel, p. ej. «★ 7/15». */
export function LevelStars({ level }: { level: number }) {
  const list = useMemo(() => challengesOf(level), [level]);
  const [stars, setStars] = useState(0);

  useEffect(() => {
    let alive = true;
    loadProgress().then((all) => {
      if (alive)
        setStars(
          list.reduce(
            (n, c) => n + (all[progressKey(c.level, c.challenge)] ?? 0),
            0,
          ),
        );
    });
    return () => {
      alive = false;
    };
  }, [list]);

  return (
    <span className="text-sm font-bold text-warn drop-shadow-sm">
      <Star aria-hidden className="mr-0.5 inline h-[0.9em] w-[0.9em] align-[-1px]" fill="currentColor" strokeWidth={1.5} />{stars}/{list.length * 3}
    </span>
  );
}
