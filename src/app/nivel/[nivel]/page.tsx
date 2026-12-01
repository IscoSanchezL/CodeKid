import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { SceneShell } from "@/components/brand/scene-shell";
import { UserBar } from "@/components/brand/user-bar";
import { LevelGate } from "@/components/map/level-gate";
import { challengesOf, PLAYABLE_LEVELS } from "@/engine/levels";
import { QuizWorld } from "@/components/quiz/quiz-world";
import { isQuizLevel, QUIZ_LEVELS } from "@/engine/quiz";
import { PlanetChoice } from "@/components/map/planet-choice";
import { LevelHeading } from "@/components/map/level-heading";
import { LevelWorld } from "@/components/map/level-world";
import { T } from "@/i18n/t";
import { levelMeta } from "@/lib/levels";

type Params = { nivel: string };

export function generateStaticParams(): Params[] {
  return [...PLAYABLE_LEVELS, ...QUIZ_LEVELS].map((n) => ({ nivel: String(n) }));
}

export function generateMetadata({ params }: { params: Params }): Metadata {
  const n = Number(params.nivel);
  if (isQuizLevel(n)) return { title: "Actividades" };
  const meta = levelMeta(n);
  return { title: meta ? `Nivel ${meta.id}: ${meta.title}` : "Nivel" };
}

export default function NivelPage({ params }: { params: Params }) {
  const n = Number(params.nivel);
  const quiz = isQuizLevel(n);
  const meta = levelMeta(n);
  const list = challengesOf(n);
  if (!quiz && (!meta || list.length === 0)) notFound();

  return (
    <SceneShell>
      <header className="topbar">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Logo href="/mapa" />
          <div className="flex items-center gap-4">
            <Link
              href="/mapa"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold text-fg/80 hover:text-fg"
            >
              <T k="nav.map" />
            </Link>
            <UserBar />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4">
        {quiz ? (
          <QuizWorld level={n} />
        ) : (
          <>
            <LevelHeading level={n} />
            <LevelWorld
              level={n}
              challenges={list.map((c) => ({ challenge: c.challenge, title: c.title }))}
            />
            <LevelGate level={n}>
              <PlanetChoice level={n} />
            </LevelGate>
          </>
        )}
      </main>
    </SceneShell>
  );
}
