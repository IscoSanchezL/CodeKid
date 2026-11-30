import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { UserBar } from "@/components/brand/user-bar";
import { Player } from "@/components/game/player";
import { AccessGate } from "@/components/access/access-gate";
import { LevelGate } from "@/components/map/level-gate";
import { challengesOf, CHALLENGES, getChallenge } from "@/engine/levels";
import { QuizPlayer } from "@/components/quiz/quiz-player";
import { getQuiz, QUIZ } from "@/engine/quiz";
import { T } from "@/i18n/t";
import Link from "next/link";
import { ChallengeCrumb, ChallengeHeading } from "@/components/map/level-heading";

type Params = { nivel: string; reto: string };

export function generateStaticParams(): Params[] {
  return [...CHALLENGES, ...QUIZ].map((c) => ({
    nivel: String(c.level),
    reto: String(c.challenge),
  }));
}

export function generateMetadata({ params }: { params: Params }): Metadata {
  const q = getQuiz(Number(params.nivel), Number(params.reto));
  if (q) return { title: q.title };
  const c = getChallenge(Number(params.nivel), Number(params.reto));
  return { title: c ? `${c.title} · Nivel ${c.level}` : "Reto" };
}

export default function RetoPage({ params }: { params: Params }) {
  const quiz = getQuiz(Number(params.nivel), Number(params.reto));
  if (quiz) {
    return (
      <>
        <header className="topbar">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
            <Logo href="/mapa" />
            <div className="flex items-center gap-4">
              <Link href={`/nivel/${quiz.level}`} className="hidden min-h-[44px] items-center text-sm font-semibold text-muted hover:text-fg sm:inline-flex">
                <T k="quiz.world" />
              </Link>
              <UserBar />
            </div>
          </div>
        </header>
        <main className="rise mx-auto w-full max-w-5xl px-4 py-5">
          <h1 className="mb-4 text-center text-2xl font-extrabold sm:text-3xl">
            <T k={`ch.${quiz.level}.${quiz.challenge}.title`} />
          </h1>
          <AccessGate level={quiz.level} challenge={quiz.challenge}>
            <QuizPlayer key={`${quiz.level}-${quiz.challenge}`} quiz={quiz} />
          </AccessGate>
        </main>
      </>
    );
  }
  const level = getChallenge(Number(params.nivel), Number(params.reto));
  if (!level) notFound();

  return (
    <>
      <header className="topbar">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <Logo href="/mapa" />
          <div className="flex items-center gap-4">
            <p className="hidden text-sm font-medium text-muted sm:block">
              <ChallengeCrumb level={level.level} />
            </p>
            <UserBar />
          </div>
        </div>
      </header>
      <main className="rise mx-auto flex w-full max-w-[1400px] flex-col gap-2 px-4 py-3 lg:h-[calc(100dvh-62px)]">
        <ChallengeHeading level={level.level} challenge={level.challenge} title={level.title} />
        <LevelGate level={level.level}>
          <AccessGate level={level.level} challenge={level.challenge}>
            <Player level={level} total={challengesOf(level.level).length} />
          </AccessGate>
        </LevelGate>
      </main>
    </>
  );
}
