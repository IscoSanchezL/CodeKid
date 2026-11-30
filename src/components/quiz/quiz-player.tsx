"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Coins, Flag, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BlockIcon, blockLabel } from "@/components/game/program-editor";
import { useWallet } from "@/components/shop/use-wallet";
import { checkAnswer, quizOf, type Cmd, type PredictQ, type Quiz, type QuizAnswer, type SpatialQ } from "@/engine/quiz";
import type { Block, Dir } from "@/engine/types";
import { toCode } from "@/lib/codegen";
import { sfx } from "@/lib/audio";
import { saveResult } from "@/lib/progress";
import { submitAnswer, SubmitError, type Reward } from "@/lib/wallet";
import { useLang, useT } from "@/i18n";
import { ShapeIcon } from "./shapes";

const DIR_ICON = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft] as const;
const starsLocal = (wrong: number) => (wrong === 0 ? 3 : wrong <= 2 ? 2 : 1);

/* ── Tablero cuadrado: se usa en orientación y en «¿dónde termina?» ─────────────────────────── */
function Board({ cols, rows, start, startDir, pick, onPick, disabled }: { cols: number; rows: number; start: { x: number; y: number }; startDir: Dir; pick: { x: number; y: number } | null; onPick: (c: { x: number; y: number }) => void; disabled: boolean }) {
  const t = useT();
  const Arrow = DIR_ICON[startDir];
  return (
    <div role="group" aria-label={t("quiz.start")} className="mx-auto grid w-full max-w-[22rem] gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: rows * cols }, (_, i) => {
        const x = i % cols;
        const y = Math.floor(i / cols);
        const isStart = x === start.x && y === start.y;
        const selected = pick?.x === x && pick?.y === y;
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={`${x + 1}, ${y + 1}${isStart ? ` · ${t("quiz.start")}` : ""}${selected ? ` · ${t("quiz.selected")}` : ""}`}
            aria-pressed={selected}
            onClick={() => onPick({ x, y })}
            className={`relative grid aspect-square min-h-[40px] place-items-center rounded-lg border-2 transition-colors ${selected ? "border-brand bg-brand/25" : "border-border bg-surface-2 hover:bg-brand/10"}`}
          >
            {isStart && (
              <span className="grid h-3/4 w-3/4 place-items-center rounded-full bg-brand text-brand-fg shadow">
                <Arrow aria-hidden className="h-3/5 w-3/5" strokeWidth={3} />
              </span>
            )}
            {selected && !isStart && <Flag aria-hidden className="h-1/2 w-1/2 text-brand" strokeWidth={3} />}
          </button>
        );
      })}
    </div>
  );
}

/* ── Programa en bloques (solo lectura) ─────────────────────────────────────────────────────── */
function StaticBlocks({ blocks }: { blocks: Block[] }) {
  const t = useT();
  return (
    <ul className="flex flex-col gap-1.5">
      {blocks.map((b) => {
        const l = blockLabel(b.type);
        return (
          <li key={b.id}>
            <div className={`flex w-fit items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-bold ${l.color}`}>
              <BlockIcon type={b.type} />
              {t(`block.${b.type}`)}
              {b.type === "repeat" && <span className="rounded bg-black/20 px-1.5 text-xs">{t("block.times", { n: b.times })}</span>}
            </div>
            {"body" in b && b.body.length > 0 && (
              <div className="ml-4 mt-1.5 border-l-2 border-dashed border-border pl-3">
                <StaticBlocks blocks={b.body} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ── Jugador ─────────────────────────────────────────────────────────────────────────────────── */
export function QuizPlayer({ quiz }: { quiz: Quiz }) {
  const t = useT();
  const lang = useLang();
  const { wallet, ready } = useWallet();
  const [status, setStatus] = useState<"idle" | "checking" | "wrong" | "right">("idle");
  const [wrong, setWrong] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ stars: number; reward: Reward | null } | null>(null);

  const [choice, setChoice] = useState<number | null>(null);
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [held, setHeld] = useState<string | null>(null);

  const total = quizOf(quiz.level).length;
  const nextHref = quiz.challenge < total ? `/nivel/${quiz.level}/${quiz.challenge + 1}` : `/nivel/${quiz.level}`;

  const answer = useMemo<QuizAnswer | null>(() => {
    if (quiz.kind === "pattern") return choice;
    if (quiz.kind === "classify") return Object.keys(assigned).length === quiz.items.length ? assigned : null;
    if (quiz.kind === "spatial" && quiz.ask === "dir") return choice;
    return cell;
  }, [quiz, choice, cell, assigned]);

  const submit = useCallback(async () => {
    if (answer === null || status === "checking" || status === "right") return;
    setStatus("checking");
    setError(null);
    try {
      if (!wallet) {
        // Sin sesión: se comprueba aquí y el progreso queda en este navegador (como los retos de robot).
        const ok = checkAnswer(quiz, answer);
        if (ok) {
          const stars = starsLocal(wrong);
          await saveResult(quiz.level, quiz.challenge, stars, 0);
          setResult({ stars, reward: null });
          setStatus("right");
          sfx("win");
        } else {
          setWrong((n) => n + 1);
          setStatus("wrong");
          sfx("bump");
        }
        return;
      }
      const r = await submitAnswer(quiz.level, quiz.challenge, answer);
      if (r.correct) {
        setResult({ stars: r.stars, reward: r.reward });
        setStatus("right");
        sfx("win");
      } else {
        setWrong((n) => n + 1);
        setStatus("wrong");
        sfx("bump");
      }
    } catch (e) {
      setStatus("idle");
      setError(e instanceof SubmitError && e.status !== 0 ? e.message : t("quiz.netError"));
    }
  }, [answer, status, wallet, quiz, wrong, t]);

  const reset = () => {
    setStatus("idle");
    setError(null);
  };
  const locked = status === "checking" || status === "right";

  const spatial = quiz.kind === "spatial" ? (quiz as SpatialQ) : null;
  const predict = quiz.kind === "predict" ? (quiz as PredictQ) : null;
  const prompt =
    quiz.kind === "pattern" ? t("quiz.p.pattern")
    : quiz.kind === "classify" ? t("quiz.p.classify")
    : spatial?.ask === "dir" ? t("quiz.p.spatialDir", { dir: t(`quiz.dir.${spatial.dir}`) })
    : spatial ? t("quiz.p.spatialCell")
    : predict?.show === "js" ? t("quiz.p.predictJs") : t("quiz.p.predictBlocks");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Card className="flex flex-col gap-5">
        <p className="text-lg font-bold sm:text-xl">{prompt}</p>

        {quiz.kind === "pattern" && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-surface-2 p-4">
              {quiz.sequence.map((s, i) => <ShapeIcon key={i} sym={s} size={60} />)}
              <ShapeIcon unknown size={60} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              {quiz.options.map((o, i) => (
                <button key={i} type="button" disabled={locked} onClick={() => { setChoice(i); reset(); }} aria-pressed={choice === i}
                  className={`grid min-h-[88px] place-items-center rounded-2xl border-4 transition-colors ${choice === i ? "border-brand bg-brand/15" : "border-border bg-surface hover:bg-surface-2"}`}>
                  <ShapeIcon sym={o} size={64} />
                </button>
              ))}
            </div>
          </>
        )}

        {quiz.kind === "classify" && (
          <>
            <div className="flex min-h-[80px] flex-wrap items-center justify-center gap-2 rounded-2xl bg-surface-2 p-3" aria-label={t("quiz.assigned", { n: Object.keys(assigned).length, total: quiz.items.length })}>
              {quiz.items.filter((it) => !assigned[it.id]).map((it) => (
                <button key={it.id} type="button" disabled={locked} aria-pressed={held === it.id} onClick={() => { setHeld(held === it.id ? null : it.id); reset(); }}
                  className={`rounded-xl border-4 p-1 ${held === it.id ? "border-brand bg-brand/15" : "border-transparent hover:bg-surface"}`}>
                  <ShapeIcon sym={it.sym} size={56} />
                </button>
              ))}
            </div>
            <div className={`grid gap-3 ${quiz.groups.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              {quiz.groups.map((g) => (
                <div key={g} className="rounded-2xl border-4 border-dashed border-border p-3">
                  <button type="button" disabled={locked || !held} onClick={() => { if (held) { setAssigned((a) => ({ ...a, [held]: g })); setHeld(null); reset(); } }}
                    className="mb-2 w-full rounded-xl bg-brand px-3 py-2 font-extrabold text-brand-fg disabled:opacity-50">
                    {t(`quiz.g.${g}`)}
                  </button>
                  <div className="flex min-h-[64px] flex-wrap justify-center gap-1">
                    {quiz.items.filter((it) => assigned[it.id] === g).map((it) => (
                      <button key={it.id} type="button" disabled={locked} aria-label={`${t(`quiz.shape.${it.sym.shape}`)} ${t(`quiz.color.${it.sym.color}`)}`}
                        onClick={() => { setAssigned((a) => { const n = { ...a }; delete n[it.id]; return n; }); reset(); }} className="rounded-lg p-0.5 hover:bg-surface-2">
                        <ShapeIcon sym={it.sym} size={48} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {spatial && (
          <>
            <ol className="flex flex-wrap items-center justify-center gap-2" aria-label="Órdenes">
              {spatial.commands.map((c: Cmd, i) => (
                <li key={i} className="flex items-center gap-1.5 rounded-xl bg-brand/15 px-3 py-2 font-bold">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-brand text-xs text-brand-fg">{i + 1}</span>
                  {c === "F" ? <ArrowUp aria-hidden className="h-5 w-5" strokeWidth={3} /> : c === "L" ? <RotateCcw aria-hidden className="h-5 w-5" strokeWidth={3} /> : <RotateCcw aria-hidden className="h-5 w-5 -scale-x-100" strokeWidth={3} />}
                  <span className="text-sm">{t(`quiz.cmd.${c}`)}</span>
                </li>
              ))}
            </ol>
            {spatial.ask === "dir" ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {([0, 1, 2, 3] as Dir[]).map((d) => {
                  const A = DIR_ICON[d];
                  return (
                    <button key={d} type="button" disabled={locked} aria-pressed={choice === d} onClick={() => { setChoice(d); reset(); }}
                      className={`flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-4 font-extrabold ${choice === d ? "border-brand bg-brand/15" : "border-border bg-surface hover:bg-surface-2"}`}>
                      <A aria-hidden className="h-8 w-8" strokeWidth={3} />
                      {t(`quiz.dirBtn.${d}`)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <Board cols={spatial.size} rows={spatial.size} start={spatial.start} startDir={spatial.dir} pick={cell} onPick={(c) => { setCell(c); reset(); }} disabled={locked} />
            )}
            {spatial.ask === "dir" && (
              <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-brand text-brand-fg shadow" aria-hidden>
                {(() => { const A = DIR_ICON[spatial.dir]; return <A className="h-12 w-12" strokeWidth={3} />; })()}
              </div>
            )}
          </>
        )}

        {predict && (
          <>
            <div className="rounded-2xl bg-surface-2 p-4">
              {predict.show === "js" ? (
                <pre className="overflow-x-auto font-mono text-sm leading-relaxed" aria-label="Código">{toCode(predict.program, "js", lang)}</pre>
              ) : (
                <StaticBlocks blocks={predict.program} />
              )}
            </div>
            <Board cols={predict.rows[0].length} rows={predict.rows.length} start={predictStart(predict)} startDir={predict.startDir} pick={cell} onPick={(c) => { setCell(c); reset(); }} disabled={locked} />
          </>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" variant="go" onClick={submit} disabled={answer === null || locked}>
            <Check aria-hidden className="mr-2 h-5 w-5" strokeWidth={3} />
            {t("quiz.check")}
          </Button>
          {status === "wrong" && <p role="status" className="font-bold text-warn">{t("quiz.again")}</p>}
          {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
        </div>
      </Card>

      {status === "right" && result && (
        <Card role="status" className="win-card text-center">
          <p className="text-grad text-3xl font-extrabold">{t("quiz.good")}</p>
          <p className="mt-2 flex justify-center gap-1 text-warn" aria-label={t("stars.aria", { n: result.stars })}>
            {[1, 2, 3].map((i) => <Star key={i} aria-hidden className={`h-9 w-9 ${i <= result.stars ? "pop-star" : "opacity-25"}`} fill="currentColor" strokeWidth={1.5} />)}
          </p>
          {result.reward && (result.reward.coins + result.reward.bonus > 0) && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-2xl font-extrabold text-warn">
              <Coins aria-hidden className="h-6 w-6" strokeWidth={2.4} />+{result.reward.coins + result.reward.bonus}
            </p>
          )}
          {ready && !wallet && <p className="mt-2 text-sm text-muted">{t("quiz.tryGuest")}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link href={nextHref} className="inline-flex min-h-[48px] items-center rounded-xl bg-brand px-5 py-2 font-extrabold text-brand-fg">
              {quiz.challenge < total ? t("quiz.next") : t("quiz.back")}
            </Link>
            <Link href={`/nivel/${quiz.level}`} className="inline-flex min-h-[48px] items-center rounded-xl border border-border px-5 py-2 font-bold">{t("quiz.world")}</Link>
          </div>
        </Card>
      )}
    </div>
  );
}

function predictStart(q: PredictQ): { x: number; y: number } {
  for (let y = 0; y < q.rows.length; y++) {
    const x = q.rows[y].indexOf("S");
    if (x >= 0) return { x, y };
  }
  return { x: 0, y: 0 };
}

