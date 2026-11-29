"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FuzzyAvatar } from "@/components/game/fuzzy-avatar";
import { CHALLENGES } from "@/engine/levels";
import type { Student } from "@/lib/class-api";
import {
  activityLabel,
  buildReport,
  cellKey,
  toCsv,
  type AttemptRow,
  type Challenge,
  type ProfileRow,
  type ProgressRow,
  type StudentReport,
} from "@/lib/report";
import { createClient } from "@/lib/supabase/client";
import { challengeTitle, TX, useLang, useT, type TFn } from "@/i18n";
import { Hand, Star, X } from "lucide-react";

const CATALOG: Challenge[] = CHALLENGES.map((c) => ({
  level: c.level,
  challenge: c.challenge,
  title: c.title,
  par: c.par,
}));

type Ledger = { delta: number; reason: string; created_at: string };

/** Motivo de un movimiento de monedas. En la base de datos se guarda en español («compra:Flor»); aquí solo se muestra. */
function reasonLabel(r: string, t: TFn): string {
  if (r.startsWith("compra:")) {
    const id = r.slice(7);
    return t("p.bought", { item: t(`item.${id}`) === `item.${id}` ? id : t(`item.${id}`) });
  }
  if (r.startsWith("diario:")) return t("p.daily", { date: r.slice(7) });
  if (r.startsWith("reto:")) return t("p.challengeDone", { id: r.slice(5) });
  return r;
}

function Stars({ n }: { n: number }) {
  const t = useT();
  return (
    <span aria-label={t("p.stars", { n })} className="whitespace-nowrap">
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? "text-warn" : "text-border"}>
          <Star aria-hidden className="inline h-[1em] w-[1em] align-[-0.12em]" fill="currentColor" strokeWidth={1.5} />
        </span>
      ))}
    </span>
  );
}

export function ProgressPanel({
  classroomId,
  students,
  className,
}: {
  classroomId: string;
  students: Student[];
  className: string;
}) {
  const t = useT();
  const lang = useLang();
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [ledger, setLedger] = useState<Ledger[] | null>(null);
  const [now, setNow] = useState(() => new Date());

  const ids = useMemo(() => students.map((s) => s.id), [students]);

  const load = useCallback(async () => {
    if (ids.length === 0) {
      setProgress([]);
      setAttempts([]);
      setProfiles([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const [p, a, pr] = await Promise.all([
      supabase
        .from("progress")
        .select(
          "student_id, level, challenge, stars, attempts, best_blocks, completed_at",
        )
        .in("student_id", ids),
      supabase
        .from("challenge_attempts")
        .select("student_id, level, challenge, failures, last_attempt_at")
        .in("student_id", ids),
      supabase
        .from("profiles")
        .select("id, coins, streak_days, last_play_date")
        .in("id", ids),
    ]);
    if (p.error || a.error || pr.error)
      setError("No se pudo cargar el progreso. Inténtalo de nuevo.");
    setProgress((p.data ?? []) as ProgressRow[]);
    setAttempts((a.data ?? []) as AttemptRow[]);
    setProfiles((pr.data ?? []) as ProfileRow[]);
    setNow(new Date());
    setLoading(false);
  }, [ids]);

  useEffect(() => {
    void load();
  }, [load, classroomId]);

  useEffect(() => {
    setOpenId(null);
  }, [classroomId]);

  useEffect(() => {
    setLedger(null);
    if (!openId) return;
    let alive = true;
    void (async () => {
      const { data } = await createClient()
        .from("coin_ledger")
        .select("delta, reason, created_at")
        .eq("student_id", openId)
        .order("created_at", { ascending: false })
        .limit(15);
      if (alive) setLedger((data ?? []) as Ledger[]);
    })();
    return () => {
      alive = false;
    };
  }, [openId]);

  const { rows, summary } = useMemo(
    () =>
      buildReport(
        students.map((s) => ({ id: s.id, name: s.name })),
        progress,
        attempts,
        profiles,
        CATALOG,
        now,
      ),
    [students, progress, attempts, profiles, now],
  );

  const open = rows.find((r) => r.id === openId) ?? null;
  const needHelp = rows.filter((r) => r.help);

  function exportCsv() {
    const blob = new Blob(["﻿" + toCsv(rows, CATALOG, now, lang)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${t("r.file")}-${className.replace(/\W+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (students.length === 0)
    return (
      <Card className="text-center text-muted">
        {t("p.addStudents")}
      </Card>
    );

  const stat = (label: string, value: string, tone = "") => (
    <div className="rounded-xl bg-surface-2 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">{t("p.progressOf", { name: className })}</h2>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
            >
              {loading ? t("p.updating") : t("p.update")}
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              {t("p.csv")}
            </Button>
          </div>
        </div>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-danger/10 p-3 text-sm font-medium text-danger"
          >
            <TX text={error} />
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stat(t("p.avg"), `${summary.avgPct}%`, "text-brand")}
          {stat(
            t("p.starsLabel"),
            `${summary.totalStars}/${summary.maxStars}`,
            "text-warn",
          )}
          {stat(
            t("p.activeWeek"),
            `${summary.activeWeek}/${summary.students}`,
          )}
          {stat(t("p.notStarted"), String(summary.notStarted))}
        </div>
      </Card>

      {needHelp.length > 0 && (
        <Card className="border-2 border-warn/60">
          <h3 className="font-bold">
            {t("p.approach", { n: needHelp.length })}
          </h3>
          <ul className="mt-2 divide-y divide-border">
            {needHelp.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-2 py-2 text-sm"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(r.id)}
                  className="font-bold text-brand"
                >
                  {r.name}
                </button>
                <span className="text-muted"><TX text={r.help ?? ""} /></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <h3 className="mb-2 font-bold">{t("p.starsPerChallenge")}</h3>
        <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 bg-surface p-2 text-left">{t("p.student")}</th>
              {CATALOG.map((c) => (
                <th
                  key={cellKey(c.level, c.challenge)}
                  title={challengeTitle(t, c.level, c.challenge, c.title)}
                  className="p-1 text-center font-mono text-xs text-muted"
                >
                  {c.level}-{c.challenge}
                </th>
              ))}
              <th className="p-2 text-right">{t("p.total")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.id === openId ? "bg-brand/10" : ""}>
                <td className="sticky left-0 bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setOpenId(r.id === openId ? null : r.id)}
                    className="flex items-center gap-2 text-left font-semibold"
                  >
                    <FuzzyAvatar
                      id={r.id}
                      avatar={students.find((s) => s.id === r.id)?.avatar}
                      size={28}
                    />
                    {r.name}
                  </button>
                </td>
                {CATALOG.map((c) => {
                  const cell = r.cells[cellKey(c.level, c.challenge)];
                  const label = cell.done
                    ? t("p.cellStars", { n: cell.stars })
                    : cell.failures
                      ? t("p.cellFails", { n: cell.failures })
                      : t("p.cellNone");
                  return (
                    <td
                      key={cellKey(c.level, c.challenge)}
                      title={`${challengeTitle(t, c.level, c.challenge, c.title)}: ${label}`}
                      className="p-1 text-center"
                    >
                      <span
                        aria-label={label}
                        className={`grid h-8 place-items-center rounded-lg text-xs font-bold ${
                          cell.done
                            ? cell.stars === 3
                              ? "bg-success/25 text-success"
                              : "bg-warn/20 text-warn"
                            : cell.failures
                              ? "bg-danger/15 text-danger"
                              : "bg-surface-2 text-muted"
                        }`}
                      >
                        {cell.done
                          ? <>{cell.stars}<Star aria-hidden className="inline h-[0.9em] w-[0.9em]" fill="currentColor" strokeWidth={1.5} /></>
                          : cell.failures
                            ? <><X aria-hidden className="inline h-[0.9em] w-[0.9em]" strokeWidth={3} />{cell.failures}</>
                            : "·"}
                      </span>
                    </td>
                  );
                })}
                <td className="p-2 text-right font-bold">
                  {r.stars}/{r.maxStars}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">
          {t("p.legend")}
        </p>
      </Card>

      {open && (
        <StudentDetail
          r={open}
          avatar={students.find((s) => s.id === open.id)?.avatar}
          ledger={ledger}
          now={now}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

function StudentDetail({
  r,
  avatar,
  ledger,
  now,
  onClose,
}: {
  r: StudentReport;
  avatar?: Record<string, string>;
  ledger: Ledger[] | null;
  now: Date;
  onClose: () => void;
}) {
  const t = useT();
  const lang = useLang();
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <FuzzyAvatar id={r.id} avatar={avatar} size={56} />
        <div className="flex-1">
          <h3 className="text-lg font-extrabold">{r.name}</h3>
          <p className="text-sm text-muted">
            {t("p.lastActivity", {
              when: activityLabel(r.lastActivity, now, lang),
              streak: r.streak,
              days: r.streak === 1 ? t("p.day") : t("p.days"),
              coins: r.coins,
            })}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t("p.close")}
        </Button>
      </div>
      {r.help && (
        <p className="mt-3 rounded-xl bg-warn/15 p-2 text-sm font-medium">
          <Hand aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" strokeWidth={2.4} /> <TX text={r.help} />
        </p>
      )}

      <div
        className="mt-3 h-3 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-valuenow={r.pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-brand" style={{ width: `${r.pct}%` }} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {t("p.summary", { done: r.completed, total: r.total, stars: r.stars, max: r.maxStars, fails: r.failures })}
      </p>

      <h4 className="mt-4 font-bold">{t("p.challenges")}</h4>
      <ul className="divide-y divide-border text-sm">
        {CATALOG.map((c) => {
          const cell = r.cells[cellKey(c.level, c.challenge)];
          return (
            <li
              key={cellKey(c.level, c.challenge)}
              className="flex flex-wrap items-center gap-x-3 py-1.5"
            >
              <span className="w-10 font-mono text-xs text-muted">
                {c.level}-{c.challenge}
              </span>
              <span className="min-w-[8rem] flex-1">{challengeTitle(t, c.level, c.challenge, c.title)}</span>
              {cell.done ? (
                <Stars n={cell.stars} />
              ) : (
                <span className="text-muted">
                  {cell.failures ? t("p.notPassed") : t("p.cellNone")}
                </span>
              )}
              <span className="w-28 text-right text-xs text-muted">
                {cell.done && cell.blocks != null
                  ? t("p.blocksOf", { n: cell.blocks, par: c.par })
                  : ""}
                {cell.failures ? t("p.failsN", { n: cell.failures }) : ""}
              </span>
            </li>
          );
        })}
      </ul>

      <h4 className="mt-4 font-bold">{t("p.coinsTitle")}</h4>
      {ledger === null ? (
        <p className="text-sm text-muted">{t("t.loading")}</p>
      ) : ledger.length === 0 ? (
        <p className="text-sm text-muted">{t("p.noMoves")}</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {ledger.map((l, i) => (
            <li key={i} className="flex justify-between gap-3 py-1">
              <span>{reasonLabel(l.reason, t)}</span>
              <span
                className={`font-bold ${l.delta >= 0 ? "text-success" : "text-danger"}`}
              >
                {l.delta > 0 ? "+" : ""}
                {l.delta}
              </span>
              <span className="w-20 text-right text-xs text-muted">
                {activityLabel(new Date(l.created_at), now, lang)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
