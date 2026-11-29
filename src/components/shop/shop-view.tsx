"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { lookFromAvatar, applyItem } from "@/avatar/look";
import type { StageApi } from "@/components/avatar3d/avatar-stage";
import { disposeThumbs, getThumb } from "@/components/avatar3d/thumbs";
import { Fuzzy, type FuzzyVariant } from "@/components/game/fuzzy";
import { CATALOG, itemById, itemsOf, SLOT_KEY, SLOTS, type ShopItem, type Slot } from "@/shop/catalog";
import { buyItem, equipItem, loadDeal, loadPrices, priceWithDiscount, type Deal } from "@/lib/wallet";
import { useWallet } from "./use-wallet";
import { translateText, useLang, useT } from "@/i18n";
import { Check, Coins, Eye, Flame, Heart, RotateCcw, RotateCw, ShoppingBag, Sparkles } from "lucide-react";
import { Backpack, Gem, Glasses, GraduationCap, Palette, PawPrint, Shirt, Wand2, type LucideIcon } from "lucide-react";

const SLOT_ICON: Record<Slot, LucideIcon> = {
  suit: Shirt,
  color: Palette,
  hat: GraduationCap,
  glasses: Glasses,
  neck: Gem,
  pack: Backpack,
  gear: Wand2,
  pet: PawPrint,
  fx: Sparkles,
};

const RARITY_STYLE: Record<ShopItem["rarity"], string> = {
  comun: "bg-white/15 text-white",
  raro: "bg-[#7c3aed] text-white",
  epico: "bg-[#f59e0b] text-[rgb(8_16_48)]",
  legendario: "bg-gradient-to-r from-fuchsia-500 via-amber-300 to-cyan-300 text-[rgb(8_16_48)]",
};

const WISH_KEY = "codekid:wishlist:v1";

/** Objetivos de ahorro: se guardan en este dispositivo, por alumno (no tocan la base de datos). */
function useWishlist(userId: string | undefined) {
  const [ids, setIds] = useState<string[]>([]);
  const key = userId ? `${WISH_KEY}:${userId}` : null;
  useEffect(() => {
    if (!key) return;
    try {
      const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]") as unknown;
      setIds(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && !!itemById(x)) : []);
    } catch {
      setIds([]);
    }
  }, [key]);
  const toggle = useCallback(
    (id: string) => {
      setIds((cur) => {
        const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-6);
        try {
          if (key) window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* sin almacenamiento: los objetivos solo duran esta visita */
        }
        return next;
      });
    },
    [key],
  );
  return { ids, toggle };
}

/** Barra de ahorro: cuánto llevas, cuánto cuesta y cuánto falta. */
function Savings({ coins, price, compact }: { coins: number; price: number; compact?: boolean }) {
  const t = useT();
  const pct = price <= 0 ? 100 : Math.min(100, Math.round((coins / price) * 100));
  const missing = Math.max(0, price - coins);
  return (
    <div>
      <div className="h-3.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={price} aria-valuenow={Math.min(coins, price)}>
        <div className={`h-full rounded-full transition-[width] duration-700 ${missing === 0 ? "bg-gradient-to-r from-emerald-300 to-emerald-500" : "bg-gradient-to-r from-amber-300 to-orange-500"}`} style={{ width: `${pct}%` }} />
      </div>
      {!compact && (
        <p className="mt-1.5 text-sm font-semibold text-white/85">
          {missing === 0 ? t("shop.ready") : <>{t("shop.have", { a: coins, b: price })} · {t("shop.missing1")}<strong>{missing}</strong>{t("shop.missing2").trim()}</>}
        </p>
      )}
    </div>
  );
}

/** Miniatura 3D del artículo (un render real de Fuzzy con la prenda), con la figura SVG mientras se genera. */
function Thumb({ item, variant }: { item: ShopItem; variant: FuzzyVariant }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const base = { variant };
    void getThumb(applyItem(base, item.slot, item.id)).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [item, variant]);
  const t = useT();
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={t("shop.thumbAria", { name: t(`item.${item.id}`) })} width={150} height={150} className="h-[120px] w-[120px] object-contain drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)] sm:h-[140px] sm:w-[140px]" draggable={false} />
  ) : (
    <div className="grid h-[120px] w-[120px] place-items-center opacity-60 sm:h-[140px] sm:w-[140px]">
      <Fuzzy variant={variant} size={70} mood="happy" />
    </div>
  );
}

/**
 * Tienda «Avatar Lab»: tu personaje 3D en una plataforma de exhibición donde se prueba cada artículo al instante.
 * La compra y el equipamiento siguen siendo las funciones del servidor (buy_item / equip_item); la vista previa no guarda nada.
 */
export function ShopView() {
  const t = useT();
  const lang = useLang();
  const { wallet, ready } = useWallet();
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [deal, setDeal] = useState<Deal | null>(null);
  const [slot, setSlot] = useState<Slot>("hat");
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [showBefore, setShowBefore] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [api, setApi] = useState<StageApi | null>(null);
  const [glFailed, setGlFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const yaw = useRef(0);
  const wish = useWishlist(wallet?.id);

  useEffect(() => {
    void loadPrices().then(setPrices).catch(() => undefined);
    void loadDeal().then(setDeal).catch(() => undefined);
    return () => disposeThumbs();
  }, []);

  const isStudent = ready && !!wallet && wallet.role === "student";
  // Escena 3D del laboratorio (carga diferida)
  useEffect(() => {
    if (!isStudent || !host.current) return;
    let dead = false;
    let made: StageApi | null = null;
    import("@/components/avatar3d/avatar-stage")
      .then(({ createAvatarStage }) => {
        if (dead || !host.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        made = createAvatarStage(host.current, { calm, onFail: () => setGlFailed(true) });
        setApi(made);
      })
      .catch(() => setGlFailed(true));
    return () => {
      dead = true;
      made?.dispose();
      setApi(null);
    };
  }, [isStudent]);

  const owned = useMemo(() => new Set(wallet?.owned ?? []), [wallet]);
  const priceOf = useCallback(
    (item: ShopItem) => {
      const base = prices[item.id] ?? item.price;
      return deal && deal.itemId === item.id ? priceWithDiscount(base, deal.discount) : base;
    },
    [prices, deal],
  );
  const have = (item: ShopItem) => item.price === 0 || owned.has(item.id);
  const equippedId = (item: ShopItem) => {
    const v = wallet?.avatar[SLOT_KEY[item.slot]];
    return item.slot === "color" ? (v ? `color-${v}` : null) : v;
  };
  const isEquipped = (item: ShopItem) => equippedId(item) === item.id;

  const dealItem = deal ? itemById(deal.itemId) : null;
  const selected = picked ? (itemById(picked) ?? null) : null;
  const list = itemsOf(slot).filter((i) => !onlyOwned || have(i));

  // Aspecto equipado (lo guardado) y aspecto de prueba (lo guardado + el artículo elegido, solo en pantalla)
  const equippedLook = useMemo(() => (wallet ? lookFromAvatar(wallet.avatar, wallet.id) : null), [wallet]);
  const shownLook = useMemo(() => {
    if (!equippedLook) return null;
    return selected && !showBefore ? applyItem(equippedLook, selected.slot, selected.id) : equippedLook;
  }, [equippedLook, selected, showBefore]);
  useEffect(() => {
    if (api && shownLook) void api.setLook(shownLook, { quiet: false });
  }, [api, shownLook]);

  const goals = wish.ids.map((id) => itemById(id)).filter((i): i is ShopItem => !!i && !have(i));

  if (!ready) return <p className="py-20 text-center text-muted">{t("shop.loading")}</p>;
  if (!wallet || wallet.role !== "student") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <p className="text-5xl" aria-hidden>
          <ShoppingBag aria-hidden className="mx-auto h-14 w-14" strokeWidth={1.8} />
        </p>
        <h1 className="mt-2 text-2xl font-extrabold">{t("shop.studentsOnly")}</h1>
        <p className="mt-2 text-muted">{t("shop.studentsOnlyText")}</p>
        <Button className="mt-4" onClick={() => (window.location.href = "/clase")}>
          {t("shop.enterClass")}
        </Button>
      </Card>
    );
  }

  async function buy(item: ShopItem) {
    setBusy(true);
    setMessage(null);
    try {
      await buyItem(item.id);
      await equipItem(item.slot, item.id); // al comprar, se lo pone
      setMessage({ kind: "ok", text: t("shop.bought", { name: t(`item.${item.id}`) }) });
      api?.celebrate();
    } catch (e) {
      setMessage({ kind: "error", text: translateText(lang, e instanceof Error ? e.message : t("shop.errBuy")) });
    } finally {
      setBusy(false);
    }
  }

  async function toggleEquip(item: ShopItem) {
    setBusy(true);
    setMessage(null);
    try {
      await equipItem(item.slot, isEquipped(item) && item.slot !== "color" ? null : item.id);
    } catch (e) {
      setMessage({ kind: "error", text: translateText(lang, e instanceof Error ? e.message : t("shop.errEquip")) });
    } finally {
      setBusy(false);
    }
  }

  function turn(by: number) {
    yaw.current += by;
    api?.turnTo(yaw.current);
  }

  const wishing = (id: string) => wish.ids.includes(id);
  const price = selected ? priceOf(selected) : 0;
  const missing = selected ? Math.max(0, price - wallet.coins) : 0;
  const myVariant = (equippedLook?.variant ?? "cyan") as FuzzyVariant;

  return (
    <div data-theme="dark" className="-mx-4 rounded-[2rem] bg-gradient-to-b from-[#0a1650] via-[#0c1b5c] to-[#08133f] px-4 py-5 text-white shadow-[0_30px_80px_-30px_rgba(40,80,255,0.6)] sm:mx-0 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-200/80">CodeKid · Avatar Lab</p>
          <h1 className="text-3xl font-extrabold">{t("shop.title")}</h1>
        </div>
        <p className="coin-badge flex items-center gap-2 rounded-full border-2 border-amber-200/80 bg-gradient-to-b from-[#ffe27a] to-[#ffb000] px-5 py-2 text-xl font-black text-[#3b2a00] shadow-[0_4px_0_#b57a00,0_0_28px_rgba(255,200,60,0.55)]" aria-label={t("shop.coinsAria", { n: wallet.coins })}>
          <Coins aria-hidden className="h-6 w-6" strokeWidth={2.4} />
          {wallet.coins}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* ── Laboratorio ── */}
        <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
          <div className="relative h-[56vh] min-h-[360px] overflow-hidden rounded-3xl border-4 border-white/80 shadow-[0_0_50px_-10px_rgba(94,160,255,0.7)] lg:h-[560px]" role="group" aria-label={t("shop.stageAria")}>
            <div ref={host} className="absolute inset-0" />
            {glFailed && (
              <div className="absolute inset-0 grid place-items-center bg-[#0b1a4a]">
                <Fuzzy variant={myVariant} outfit={{ hat: shownLook?.hat ?? undefined, glasses: shownLook?.glasses ?? undefined, neck: shownLook?.neck ?? undefined }} size={220} mood="happy" />
              </div>
            )}
            {selected && (
              <button
                type="button"
                onClick={() => setShowBefore((v) => !v)}
                aria-pressed={showBefore}
                className="absolute right-3 top-3 rounded-full bg-white/90 px-4 py-2 text-sm font-extrabold text-[#0b1440] shadow-lg"
              >
                {showBefore ? <Eye aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" strokeWidth={2.6} /> : <Sparkles aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" strokeWidth={2.6} />}{showBefore ? t("shop.before") : t("shop.after")}
              </button>
            )}
            <p className="pointer-events-none absolute left-3 top-3 max-w-[60%] rounded-full bg-black/40 px-3 py-1.5 text-sm font-bold backdrop-blur">
              {selected && !showBefore ? t("shop.trying", { name: t(`item.${selected.id}`) }) : t("shop.friends")}
            </p>
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
              <button type="button" onClick={() => turn(-Math.PI / 3)} aria-label={`${t("shop.rotate")} ←`} className="grid h-12 w-12 place-items-center rounded-full bg-white/90 text-xl font-black text-[#0b1440] shadow-lg">
                <RotateCcw aria-hidden className="h-5 w-5" strokeWidth={2.8} />
              </button>
              <button type="button" onClick={() => turn(Math.PI / 3)} aria-label={`${t("shop.rotate")} →`} className="grid h-12 w-12 place-items-center rounded-full bg-white/90 text-xl font-black text-[#0b1440] shadow-lg">
                <RotateCw aria-hidden className="h-5 w-5" strokeWidth={2.8} />
              </button>
            </div>
          </div>

          {selected ? (
            <div className="rounded-3xl border border-white/20 bg-white/10 p-4 backdrop-blur">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xl font-extrabold">{t(`item.${selected.id}`)}</p>
                  <span className={`mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-bold ${RARITY_STYLE[selected.rarity]}`}>{t(`rarity.${selected.rarity}`)}</span>
                </div>
                {!have(selected) && (
                  <button
                    type="button"
                    onClick={() => wish.toggle(selected.id)}
                    aria-pressed={wishing(selected.id)}
                    className={`rounded-full px-3 py-2 text-sm font-bold ${wishing(selected.id) ? "bg-pink-500 text-white" : "bg-white/15 text-white"}`}
                  >
                    <Heart aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" fill={wishing(selected.id) ? "currentColor" : "none"} strokeWidth={2.4} />{wishing(selected.id) ? t("shop.wishOn") : t("shop.wish")}
                  </button>
                )}
              </div>
              {have(selected) ? (
                <Button className="mt-3 w-full" variant={isEquipped(selected) ? "secondary" : "go"} disabled={busy} onClick={() => toggleEquip(selected)}>
                  {isEquipped(selected) ? (selected.slot === "color" ? t("shop.alreadyWearing") : t("shop.takeOff")) : t("shop.putOn")}
                </Button>
              ) : (
                <>
                  <div className="mt-3">
                    <Savings coins={wallet.coins} price={price} />
                  </div>
                  <Button className="mt-3 w-full" variant="go" disabled={busy || missing > 0} onClick={() => buy(selected)}>
                    {t("shop.buy", { price })}
                  </Button>
                  {missing > 0 && (
                    <p className="mt-2 text-sm text-white/80">
                      {t("shop.earn")}{" "}
                      <Link href="/mapa" className="font-bold text-cyan-200 underline">
                        {t("shop.play")}
                      </Link>
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <p className="rounded-3xl border border-white/20 bg-white/10 p-4 text-center text-sm text-white/85 backdrop-blur">{t("shop.tapItem")}</p>
          )}
        </aside>

        {/* ── Catálogo ── */}
        <section className="flex flex-col gap-4">
          {dealItem && deal && (
            <button
              type="button"
              onClick={() => {
                setSlot(dealItem.slot);
                setPicked(dealItem.id);
              }}
              className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#ff4d6d] to-[#ff8a3d] p-3 text-left text-white shadow-card"
            >
              <Flame aria-hidden className="h-8 w-8 shrink-0" strokeWidth={2.2} />
              <span className="flex-1">
                <span className="block text-sm font-bold uppercase tracking-wide">{t("shop.deal")}</span>
                <span className="font-extrabold">
                  {t(`item.${dealItem.id}`)}: <s className="opacity-70">{prices[dealItem.id] ?? dealItem.price}</s> {priceOf(dealItem)} <Coins aria-hidden className="inline h-[1em] w-[1em] align-[-0.12em]" strokeWidth={2.4} /> (−{deal.discount} %)
                </span>
              </span>
            </button>
          )}

          {message && (
            <p role={message.kind === "error" ? "alert" : "status"} className={`rounded-xl p-3 text-sm font-semibold ${message.kind === "ok" ? "bg-emerald-400/20 text-emerald-100" : "bg-red-400/20 text-red-100"}`}>
              {message.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t("shop.categories")}>
            {SLOTS.map((s) => (
              <button
                key={s.slot}
                role="tab"
                type="button"
                aria-selected={slot === s.slot}
                onClick={() => setSlot(s.slot)}
                className={`flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 font-extrabold shadow-[0_4px_0_0_rgba(0,0,0,0.3)] transition ${slot === s.slot ? "bg-gradient-to-b from-cyan-300 to-cyan-500 text-[#06204a] shadow-[0_4px_0_0_#0b7fa6,0_0_22px_rgba(94,227,255,0.6)]" : "bg-white/10 text-white hover:bg-white/20"}`}
              >
                {(() => { const I = SLOT_ICON[s.slot]; return <I aria-hidden className="h-5 w-5" strokeWidth={2.4} />; })()} {t(`slot.${s.slot}`)}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={onlyOwned} onChange={(e) => setOnlyOwned(e.target.checked)} className="h-4 w-4" />
              {t("shop.onlyOwned")}
            </label>
          </div>

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.map((item) => {
              const mine = have(item);
              const p = priceOf(item);
              const afford = wallet.coins >= p;
              const isDeal = deal?.itemId === item.id;
              return (
                <li key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(item.id);
                      setShowBefore(false);
                    }}
                    aria-pressed={picked === item.id}
                    className={`group relative flex w-full flex-col items-center gap-1 overflow-hidden rounded-3xl border-2 p-3 text-center transition hover:-translate-y-1 ${
                      item.rarity === "epico" ? "border-amber-300/80 bg-gradient-to-b from-[#3a2a08] to-[#1b1340] shadow-[0_0_28px_-6px_rgba(255,197,36,0.7)]" : item.rarity === "raro" ? "border-violet-400/70 bg-gradient-to-b from-[#2a1a66] to-[#141a52] shadow-[0_0_22px_-6px_rgba(124,58,237,0.7)]" : "border-white/15 bg-gradient-to-b from-white/12 to-white/5"
                    } ${picked === item.id ? "ring-4 ring-cyan-300" : ""}`}
                  >
                    {isDeal && <span className="absolute left-2 top-2 z-10 rounded-full bg-[#ff4d6d] px-2 py-0.5 text-xs font-extrabold text-white shadow">−{deal?.discount}%</span>}
                    <Thumb item={item} variant={myVariant} />
                    <span className="text-sm font-extrabold leading-tight">{t(`item.${item.id}`)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${RARITY_STYLE[item.rarity]}`}>{t(`rarity.${item.rarity}`)}</span>
                    {mine ? (
                      <span className="flex items-center gap-1 text-sm font-bold text-emerald-300"><Check aria-hidden className="h-4 w-4" strokeWidth={3} />{isEquipped(item) ? t("shop.worn") : t("shop.mine")}</span>
                    ) : (
                      <span className={`w-full text-sm font-extrabold ${afford ? "" : "text-white/70"}`}>
                        <Coins aria-hidden className="mr-1 inline h-4 w-4 align-[-3px]" strokeWidth={2.4} />{p}
                        {isDeal && <s className="ml-1 text-xs opacity-60">{prices[item.id] ?? item.price}</s>}
                        {!afford && <Savings coins={wallet.coins} price={p} compact />}
                      </span>
                    )}
                  </button>
                  {!mine && (
                    <button
                      type="button"
                      onClick={() => wish.toggle(item.id)}
                      aria-pressed={wishing(item.id)}
                      aria-label={`${wishing(item.id) ? t("shop.wishOn") : t("shop.wish")}: ${t(`item.${item.id}`)}`}
                      className={`absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-full text-lg ${wishing(item.id) ? "bg-pink-500 text-white" : "bg-black/35 text-white/90"}`}
                    >
                      <Heart aria-hidden className="h-5 w-5" fill={wishing(item.id) ? "currentColor" : "none"} strokeWidth={2.4} />
                    </button>
                  )}
                </li>
              );
            })}
            {list.length === 0 && <li className="col-span-full text-sm text-white/70">{t("shop.nothing")}</li>}
          </ul>

          <div className="rounded-3xl border border-white/20 bg-white/10 p-4">
            <h2 className="flex items-center gap-2 text-lg font-extrabold"><Heart aria-hidden className="h-5 w-5" fill="currentColor" strokeWidth={2} />{t("shop.goals")}</h2>
            {goals.length === 0 ? (
              <p className="mt-1 text-sm text-white/75">{t("shop.goalsHint")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-3">
                {goals.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSlot(g.slot);
                        setPicked(g.id);
                      }}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2 text-sm font-extrabold">
                          <span className="truncate">{t(`item.${g.id}`)}</span>
                          <span className="flex items-center gap-1"><Coins aria-hidden className="h-4 w-4" strokeWidth={2.4} />{priceOf(g)}</span>
                        </span>
                        <Savings coins={wallet.coins} price={priceOf(g)} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export const TOTAL_ITEMS = CATALOG.length;
