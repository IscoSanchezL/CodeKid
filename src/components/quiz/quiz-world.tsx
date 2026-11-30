"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Star } from "lucide-react";
import { Card } from "@/components/ui/card";
import { quizOf } from "@/engine/quiz";
import { loadProgress, progressKey, type ProgressMap } from "@/lib/progress";
import { challengeTitle, useT } from "@/i18n";

/** Lista de actividades de un mundo de respuesta (21-25). Todas están abiertas: no hay estrellas que reunir antes. */
export function QuizWorld({ level }: { level: number }) {
  const t = useT();
  const [progress, setProgress] = useState<ProgressMap>({});
  useEffect(() => {
    let alive = true;
    void loadProgress().then((p) => alive && setProgress(p));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section aria-labelledby="qw-title">
      <h1 id="qw-title" className="text-3xl font-extrabold sm:text-4xl">{t(`qw.${level}.title`)}</h1>
      <p className="mt-1 text-lg text-muted">{t(`qw.${level}.text`)}</p>
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {quizOf(level).map((q) => {
          const stars = progress[progressKey(q.level, q.challenge)] ?? 0;
          return (
            <li key={q.challenge}>
              <Link href={`/nivel/${q.level}/${q.challenge}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/40">
                <Card className="flex min-h-[96px] items-center gap-4 p-4 transition-transform hover:-translate-y-0.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-xl font-extrabold text-brand-fg" aria-hidden>
                    {stars > 0 ? <Check className="h-6 w-6" strokeWidth={3.5} /> : q.challenge}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-extrabold">{challengeTitle(t, q.level, q.challenge, q.title)}</span>
                    <span className="mt-0.5 flex gap-0.5 text-warn" aria-label={t("stars.aria", { n: stars })}>
                      {[1, 2, 3].map((i) => <Star key={i} aria-hidden className={`h-5 w-5 ${i <= stars ? "" : "opacity-25"}`} fill="currentColor" strokeWidth={1.5} />)}
                    </span>
                  </span>
                </Card>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
