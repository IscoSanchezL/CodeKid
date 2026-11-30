"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, KeyRound, Lock, LogOut, Pencil, Play, Plus, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FuzzyAvatar } from "@/components/game/fuzzy-avatar";
import { ApiError } from "@/lib/class-api";
import { callFamilyApi, type AgeBand, type Child } from "@/lib/family-api";
import { loadStudentAccess, type Access } from "@/lib/access";
import { summarizeChild, type ChildSummary, type StarRow } from "@/lib/skills";
import { activityLabel } from "@/lib/report";
import { createClient } from "@/lib/supabase/client";
import { levelTitle, useLang, useT } from "@/i18n";
import { LEVELS } from "@/lib/levels";

const BANDS: AgeBand[] = ["7-8", "9-12", "13-16"];
type Notice = { kind: "ok" | "error"; text: string };

export function FamilyPanel() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [me, setMe] = useState<{ name: string } | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [summaries, setSummaries] = useState<Record<string, ChildSummary>>({});
  const [access, setAccess] = useState<Record<string, Access>>({});
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback(
    (e: unknown) => setNotice({ kind: "error", text: e instanceof ApiError ? e.message : t("fam.error") }),
    [t],
  );

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return router.replace("/login");
    const { data: profile } = await supabase.from("profiles").select("role, display_name").eq("id", auth.user.id).maybeSingle();
    if (!profile) return router.replace("/login");
    if (profile.role === "student") return router.replace("/mapa");
    setMe({ name: profile.display_name as string });
    try {
      const { children: list } = await callFamilyApi<{ children: Child[] }>({ action: "list-children" });
      setChildren(list);
      const ids = list.filter((c) => c.status === "active").map((c) => c.id);
      if (ids.length) {
        const { data } = await supabase.from("progress").select("student_id, level, stars, completed_at").in("student_id", ids);
        const by: Record<string, StarRow[]> = {};
        for (const r of (data ?? []) as (StarRow & { student_id: string })[]) (by[r.student_id] ??= []).push(r);
        setSummaries(Object.fromEntries(ids.map((id) => [id, summarizeChild(by[id] ?? [], list.find((c) => c.id === id)?.track)])));
        const acc = await Promise.all(ids.map(async (id) => [id, await loadStudentAccess(id)] as const));
        setAccess(Object.fromEntries(acc.filter((e): e is readonly [string, Access] => e[1] !== null)));
      }
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }, [router, fail]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  const active = children.filter((c) => c.status === "active");
  const archived = children.filter((c) => c.status === "archived");

  if (loading) return <p className="py-10 text-center text-muted">{t("fam.loading")}</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">{t("fam.title")}</h1>
        <div className="flex items-center gap-3">
          {me && <span className="font-semibold text-muted">{t("fam.hello", { name: me.name })}</span>}
          <Button variant="outline" size="sm" onClick={logout}>
            <LogOut aria-hidden className="mr-1.5 h-4 w-4" />
            {t("fam.logout")}
          </Button>
        </div>
      </div>

      {notice && (
        <p role={notice.kind === "error" ? "alert" : "status"} className={`rounded-xl p-3 font-semibold ${notice.kind === "ok" ? "bg-success/15 text-success" : "bg-danger/15 text-danger"}`}>
          {notice.text}
        </p>
      )}

      <section aria-labelledby="fam-children" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="fam-children" className="text-xl font-extrabold">{t("fam.children")}</h2>
          {!adding && (
            <Button size="sm" onClick={() => { setAdding(true); setNotice(null); }}>
              <Plus aria-hidden className="mr-1.5 h-4 w-4" />
              {t("fam.add")}
            </Button>
          )}
        </div>

        {adding && (
          <ChildForm
            busy={busy}
            onCancel={() => setAdding(false)}
            onSubmit={(v) =>
              run(async () => {
                const r = await callFamilyApi<{ child: Child; pin?: string }>({ action: "add-child", ...v });
                setAdding(false);
                setNotice({ kind: "ok", text: `${t("fam.created", { name: r.child.name })}${r.pin ? `. ${t("fam.pinShown", { pin: r.pin })}` : ""}` });
                await load();
              })
            }
          />
        )}

        {active.length === 0 && !adding && <Card className="text-center text-muted">{t("fam.empty")}</Card>}

        <ul className="grid gap-4 lg:grid-cols-2">
          {active.map((c) => (
            <li key={c.id}>
              {editing === c.id ? (
                <ChildForm
                  initial={c}
                  busy={busy}
                  onCancel={() => setEditing(null)}
                  onSubmit={(v) =>
                    run(async () => {
                      await callFamilyApi({ action: "update-child", childId: c.id, name: v.name, ageBand: v.ageBand });
                      setEditing(null);
                      await load();
                    })
                  }
                />
              ) : (
                <ChildCard
                  child={c}
                  summary={summaries[c.id]}
                  access={access[c.id]}
                  lang={lang}
                  busy={busy}
                  playing={playing === c.id}
                  onAskPlay={() => setPlaying(c.id)}
                  onCancelPlay={() => setPlaying(null)}
                  onEdit={() => setEditing(c.id)}
                  onPin={(mode) =>
                    run(async () => {
                      const r = await callFamilyApi<{ pin: string | null }>({ action: "set-pin", childId: c.id, mode });
                      setNotice({ kind: "ok", text: r.pin ? t("fam.pinChanged", { name: c.name, pin: r.pin }) : t("fam.pinRemoved", { name: c.name }) });
                      await load();
                    })
                  }
                  onArchive={() =>
                    run(async () => {
                      await callFamilyApi({ action: "archive-child", childId: c.id });
                      await load();
                    })
                  }
                  onError={fail}
                  onEntered={() => {
                    router.push("/mapa");
                    router.refresh();
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      {archived.length > 0 && (
        <section aria-labelledby="fam-archived" className="flex flex-col gap-3">
          <h2 id="fam-archived" className="text-lg font-extrabold">{t("fam.archivedTitle")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {archived.map((c) => (
              <li key={c.id}>
                <Card className="flex items-center gap-3 p-4 opacity-80">
                  <FuzzyAvatar id={c.id} avatar={c.avatar} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{c.name}</p>
                    <p className="text-xs text-muted">{t("fam.archivedHint")}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await callFamilyApi({ action: "restore-child", childId: c.id });
                        await load();
                      })
                    }
                  >
                    <ArchiveRestore aria-hidden className="mr-1.5 h-4 w-4" />
                    {t("fam.restore")}
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="flex items-center gap-2 font-extrabold"><ShieldCheck aria-hidden className="h-5 w-5 text-brand" />{t("fam.controls")}</h2>
          <p className="mt-2 text-sm text-muted">{t("fam.controlsText")}</p>
        </Card>
        <Card>
          <h2 className="flex items-center gap-2 font-extrabold"><Wallet aria-hidden className="h-5 w-5 text-brand" />{t("fam.billing")}</h2>
          <p className="mt-2 text-sm text-muted">{t("fam.billingText")}</p>
        </Card>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted"><Lock aria-hidden className="h-4 w-4 shrink-0" />{t("fam.privacy")}</p>
    </div>
  );
}

function ChildForm({
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: Child;
  busy: boolean;
  onSubmit: (v: { name: string; ageBand: AgeBand; withPin: boolean }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? "");
  const [band, setBand] = useState<AgeBand | "">(initial?.ageBand ?? "");
  const [pin, setPin] = useState(false);
  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && band) onSubmit({ name, ageBand: band, withPin: pin });
        }}
      >
        <Input label={t("fam.form.name")} name="child-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} required autoComplete="off" />
        <p className="-mt-2 text-xs text-muted">{t("fam.form.nameHint")}</p>
        <fieldset>
          <legend className="mb-2 font-bold">{t("fam.form.age")}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {BANDS.map((b) => (
              <label key={b} className={`flex min-h-[48px] cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 font-semibold ${band === b ? "border-brand bg-brand/10" : "border-border"}`}>
                <input type="radio" name="band" value={b} checked={band === b} onChange={() => setBand(b)} className="accent-[rgb(var(--brand))]" />
                {t(`fam.band.${b}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {!initial && (
          <label className="flex cursor-pointer items-center gap-2 font-semibold">
            <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--brand))]" />
            {t("fam.form.pin")}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || !name.trim() || !band}>{initial ? t("fam.form.save") : t("fam.form.create")}</Button>
          <Button type="button" variant="outline" onClick={onCancel}>{t("fam.cancel")}</Button>
        </div>
      </form>
    </Card>
  );
}

function ChildCard({
  child,
  summary,
  access,
  lang,
  busy,
  playing,
  onAskPlay,
  onCancelPlay,
  onEdit,
  onPin,
  onArchive,
  onError,
  onEntered,
}: {
  child: Child;
  summary: ChildSummary | undefined;
  access?: Access;
  lang: "es" | "en";
  busy: boolean;
  playing: boolean;
  onAskPlay: () => void;
  onCancelPlay: () => void;
  onEdit: () => void;
  onPin: (mode: "random" | "none") => void;
  onArchive: () => void;
  onError: (e: unknown) => void;
  onEntered: () => void;
}) {
  const t = useT();
  const [pin, setPin] = useState("");
  const [needsPin, setNeedsPin] = useState(child.hasPin);
  const [pinError, setPinError] = useState(false);
  const [entering, setEntering] = useState(false);
  const pct = summary && summary.maxStars ? Math.round((summary.stars / summary.maxStars) * 100) : 0;
  const worldName = useMemo(() => (summary ? levelTitle(t, summary.currentWorld, LEVELS[summary.currentWorld - 1]?.title) : ""), [summary, t]);

  async function enter() {
    setEntering(true);
    setPinError(false);
    try {
      const r = await callFamilyApi<{ session: { access_token: string; refresh_token: string } }>({ action: "child-session", childId: child.id, ...(pin ? { pin } : {}) });
      const { error } = await createClient().auth.setSession(r.session);
      if (error) throw error;
      onEntered();
    } catch (e) {
      if (e instanceof ApiError && e.needs === "pin") {
        setNeedsPin(true);
        setPinError(pin.length > 0);
      } else onError(e);
    } finally {
      setEntering(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <FuzzyAvatar id={child.id} avatar={child.avatar} size={64} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl font-extrabold">{child.name}</h3>
          {child.track && <span className="rounded-full bg-brand/15 px-2.5 py-0.5 text-xs font-bold text-brand">{t(`fam.track.${child.track}`)}</span>}
          {access && (
            <span className="ml-1.5 rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-bold text-muted">
              {t(!access.enforced ? "acc.status.off" : !access.allowed ? "acc.status.closed" : access.tiers?.includes("premium") ? "acc.status.open" : "acc.status.free")}
            </span>
          )}
        </div>
        <Button onClick={onAskPlay} disabled={busy || playing}>
          <Play aria-hidden className="mr-1.5 h-4 w-4 fill-current" />
          {t("fam.play")}
        </Button>
      </div>

      {playing && (
        <div className="rounded-xl border border-border bg-surface-2 p-3" role="group" aria-label={t("fam.playConfirm", { name: child.name })}>
          <p className="text-sm">{t("fam.playWarn", { name: child.name })}</p>
          {needsPin && (
            <div className="mt-3 max-w-[12rem]">
              <Input label={t("fam.pinFor", { name: child.name })} name={`pin-${child.id}`} inputMode="numeric" pattern="\d{4}" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoComplete="off" />
              {pinError && <p role="alert" className="mt-1 text-sm font-semibold text-danger">{t("fam.pinWrong")}</p>}
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={enter} disabled={entering || (needsPin && pin.length !== 4)}>{t("fam.playConfirm", { name: child.name })}</Button>
            <Button size="sm" variant="outline" onClick={onCancelPlay}>{t("fam.cancel")}</Button>
          </div>
        </div>
      )}

      {summary && (
        <div>
          {summary.started ? (
            <>
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>{t("fam.now", { world: worldName })}</span>
                <span className="text-muted">{t("fam.stars", { n: summary.stars, max: summary.maxStars })}</span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] to-[#2874ed]" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted">{t("fam.last", { when: activityLabel(summary.lastActivity, new Date(), lang) })}</p>
              <h4 className="mt-3 text-sm font-extrabold">{t("fam.learning")}</h4>
              <ul className="mt-1 space-y-0.5 text-sm">
                {summary.mastered.map((w) => (
                  <li key={w}>{t("skill.mastered")}: {t(`skill.${w}`)}</li>
                ))}
                {summary.growing.map((w) => (
                  <li key={w} className="text-muted">{t("skill.growing")}: {t(`skill.${w}`)}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted">{t("fam.notStarted")}</p>
          )}
          <p className="mt-2 text-xs text-muted">{t("fam.time")}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}><Pencil aria-hidden className="mr-1.5 h-4 w-4" />{t("fam.edit")}</Button>
        <Button size="sm" variant="outline" onClick={() => onPin("random")} disabled={busy}><KeyRound aria-hidden className="mr-1.5 h-4 w-4" />{child.hasPin ? t("fam.changePin") : t("fam.addPin")}</Button>
        {child.hasPin && <Button size="sm" variant="outline" onClick={() => onPin("none")} disabled={busy}>{t("fam.removePin")}</Button>}
        <Button size="sm" variant="outline" onClick={onArchive} disabled={busy}><Archive aria-hidden className="mr-1.5 h-4 w-4" />{t("fam.archive")}</Button>
      </div>
    </Card>
  );
}
