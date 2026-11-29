"use client";

import { useEffect, useState } from "react";
import { loadProgress, progressKey } from "@/lib/progress";
import { useT } from "@/i18n";
import { Star } from "lucide-react";

export function StarsBadge({ level, challenge }: { level: number; challenge: number }) {
  const [stars, setStars] = useState(0);
  const t = useT();

  useEffect(() => {
    let alive = true;
    loadProgress().then((all) => {
      if (alive) setStars(all[progressKey(level, challenge)] ?? 0);
    });
    return () => {
      alive = false;
    };
  }, [level, challenge]);

  return (
    <span aria-label={t("stars.aria", { n: stars })} className="text-lg tracking-tight text-warn">
      {Array.from({ length: 3 }, (_, i) => (
        <Star key={i} aria-hidden className={`inline h-[1em] w-[1em] ${i < stars ? "" : "opacity-25"}`} fill="currentColor" strokeWidth={1.5} />
      ))}
    </span>
  );
}
