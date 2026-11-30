"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { UserBar } from "@/components/brand/user-bar";
import { useEquippedLook } from "@/avatar/use-equipped-look";
import { ISLAND_COUNT, islandStatus, tallLayout, type IslandStatus } from "@/components/scene3d/archipelago-layout";
import type { ArchApi } from "@/components/scene3d/archipelago";
import { PLAYABLE_LEVELS } from "@/engine/levels";
import { levelTitle, useT } from "@/i18n";
import { sfx } from "@/lib/audio";
import { ADV_OFFSET, LEVELS } from "@/lib/levels";
import { PASS_STARS, maxStars } from "@/lib/unlock";
import { LevelStars } from "./level-stars";
import { MapStateProvider, useMapState } from "./use-current-level";
import { StarsTotal } from "./stars-total";
import { ArrowLeft, Lock, LockOpen, Medal, Play, ShoppingBag, Star, Zap } from "lucide-react";
import { TrackBar } from "@/components/track/track-bar";
import { TrackIcon } from "@/components/track/track-icon";
import { useTrack } from "@/components/track/use-track";
import { primaryWorlds } from "@/catalog/activities";
import type { TrackId } from "@/catalog/tracks";

const KEY = "codekid:map:rocket";

/** ¿La plataforma está en modo oscuro? Sigue el botón de tema (data-theme) o, si no hay elección, el del sistema. */
function useDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const read = () => {
      const a = document.documentElement.getAttribute("data-theme");
      setDark(a === "dark" || (a !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", read);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", read);
    };
  }, []);
  return dark;
}

function canWebGL(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("2d")) return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Archipiélago de diez mundos flotantes: cada mundo es una isla 3D con su bioma, unidas por una ruta de piedras luminosas. */
export function WorldMap() {
  return (
    <MapStateProvider>
      <Archipelago />
    </MapStateProvider>
  );
}

function Archipelago() {
  const t = useT();
  const router = useRouter();
  const state = useMapState();
  const look = useEquippedLook();
  const dark = useDark();
  const darkRef = useRef(dark);
  const boxRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [api, setApi] = useState<ArchApi | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  const [width, setWidth] = useState(1100);
  const [toast, setToast] = useState(false);
  const [hello, setHello] = useState(true);
  const busy = useRef(false);
  const [hoverLabel, setHoverLabel] = useState<number | null>(null);

  const { track } = useTrack();
  const pathWorlds = useMemo(() => new Set(track ? primaryWorlds(track) : []), [track]);
  const tall = width < 900;
  const statuses: IslandStatus[] = useMemo(
    () =>
      LEVELS.map((l) => {
        const exists = PLAYABLE_LEVELS.includes(l.id);
        const isOpen = exists && (state.unlocked.has(l.id) || !state.ready) && (state.ready || l.id === 1);
        return islandStatus({ exists, open: isOpen, current: isOpen && state.current === l.id, done: isOpen && state.done.has(l.id) });
      }),
    [state.unlocked, state.ready, state.current, state.done],
  );
  const current = state.ready ? state.current : null;

  useEffect(() => setGl(canWebGL()), []);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const upd = () => setWidth(el.clientWidth);
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lookRef = useRef(look);
  const picked = useRef<(i: number) => void>(() => {});
  const hovered = useRef<(i: number | null) => void>(() => {});

  // Escena 3D (carga diferida: Three.js solo se descarga aquí); se rehace al cambiar de composición o de personaje
  useEffect(() => {
    if (!gl || !hostRef.current) return;
    let dead = false;
    let made: ArchApi | null = null;
    import("@/components/scene3d/archipelago")
      .then(({ createArchipelago }) => {
        if (dead || !hostRef.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        made = createArchipelago(
          hostRef.current,
          { look: lookRef.current },
          { calm, tall, onFail: () => setGl(false), onPick: (i) => picked.current(i), onHover: (i) => hovered.current(i), onArrive: () => sfx("win"), night: darkRef.current },
        );
        setApi(made);
      })
      .catch((e) => {
        console.error("No se pudo crear el archipiélago 3D", e);
        setGl(false);
      });
    return () => {
      dead = true;
      made?.dispose();
      setApi(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, tall]);

  // Equipar algo en la tienda cambia el personaje del mapa sin rehacer la escena
  useEffect(() => {
    darkRef.current = dark;
    api?.setNight(dark);
  }, [api, dark]);

  useEffect(() => {
    lookRef.current = look;
    api?.setLook(look);
  }, [api, look]);

  // Estados reales (progreso) → escena; y el viaje del robot cuando se abre un mundo nuevo
  const traveled = useRef(false);
  useEffect(() => {
    if (!api) return;
    api.setStates(statuses, current);
    if (!state.ready || current === null || traveled.current) return;
    traveled.current = true;
    let last: number | null = null;
    try {
      const raw = window.localStorage.getItem(KEY);
      last = raw ? Number(raw) : null;
      window.localStorage.setItem(KEY, String(current));
    } catch {
      last = null;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (last && last < current && last >= 1 && !reduce) {
      const id = window.setTimeout(() => {
        sfx("launch");
        api.travel(last! - 1, current - 1);
        setToast(true);
        window.setTimeout(() => setToast(false), 4800);
      }, 1700);
      return () => window.clearTimeout(id);
    }
  }, [api, statuses, current, state.ready]);

  useEffect(() => {
    api?.setLabels(gl ? labelRefs.current : null);
    api?.setBubble(gl ? bubbleRef.current : null);
  }, [api, gl]);

  useEffect(() => {
    const id = window.setTimeout(() => setHello(false), 9000);
    return () => window.clearTimeout(id);
  }, []);

  // En móvil, la pantalla se coloca sobre el mundo actual
  useEffect(() => {
    if (!api || !tall || !state.ready || current === null) return;
    const id = window.setTimeout(() => labelRefs.current[current - 1]?.scrollIntoView({ block: "center", behavior: "smooth" }), 1500);
    return () => window.clearTimeout(id);
  }, [api, tall, state.ready, current]);

  const go = (i: number) => {
    if (!api || busy.current) return;
    busy.current = true;
    sfx("click");
    api.select(i).then(() => router.push(`/nivel/${i + 1}`));
    window.setTimeout(() => (busy.current = false), 2500);
  };
  picked.current = go;
  hovered.current = (i) => setHoverLabel(i);

  const stageH = tall ? Math.round(Math.min(width * tallLayout().ratio, 2300)) : undefined;
  const floating = gl !== false;
  const title = levelTitle(t, current ?? 1, LEVELS[(current ?? 1) - 1].title);

  return (
    <div ref={boxRef}>
      <TrackBar />
      <div className="sticky top-2 z-20 flex items-start justify-between gap-2 pb-3">
        <Link href="/" aria-label={t("map.home")} className="ar-hud grid h-11 w-11 place-items-center rounded-full text-xl font-black text-white">
          <ArrowLeft aria-hidden className="h-5 w-5" strokeWidth={3} />
        </Link>
        <div className="ar-hud hidden rounded-full px-6 py-1.5 text-center font-extrabold leading-tight text-white md:block">
          {t("map.galaxy")}
          <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.25em] text-amber-200">{t("map.choose")}</span>
        </div>
        <div className="ar-hud flex flex-wrap items-center justify-end gap-2 rounded-3xl px-3 py-1.5 text-sm text-white sm:gap-3">
          <Link href="/tienda" className="btn-gloss inline-flex min-h-[40px] items-center rounded-full bg-gradient-to-b from-[#ffd75e] to-[#ffb800] px-3 py-1 font-extrabold text-[#0b1440] shadow-[0_2px_0_#b98600]">
            <ShoppingBag aria-hidden className="mr-1.5 h-4 w-4" strokeWidth={2.6} />{t("map.shop")}
          </Link>
          <StarsTotal />
          <UserBar />
        </div>
      </div>

      {floating && (
        <div
          className={`ar-stage ${tall ? "ar-tall" : "ar-wide"}`}
          style={stageH ? { height: stageH } : undefined}
          role="group"
          aria-label={t("map.archAria")}
        >
          <div ref={hostRef} className="absolute inset-0" />
          {toast && (
            <div className="mw-toast" role="status">
              <b aria-hidden><LockOpen className="h-5 w-5" strokeWidth={2.4} /></b>
              {t("map.newWorld")}
            </div>
          )}
          {hello && api && !toast && (
            <div ref={bubbleRef} className="ar-bubble" aria-hidden>
              {t("map.robotSay", { title })}
            </div>
          )}
          <ol className="m-0 list-none p-0">
            {LEVELS.slice(0, ISLAND_COUNT).map((l, i) => (
              <li
                key={l.id}
                ref={(el) => {
                  labelRefs.current[i] = el;
                }}
                className="ar-anchor"
              >
                <WorldLabel level={l.id} status={statuses[i]} path={pathWorlds.has(l.id) ? track : null} hover={hoverLabel === i} onPick={(e) => {
                  if (!api || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  go(i);
                }} onHover={(on) => api?.setHover(on ? i : null)} />
              </li>
            ))}
          </ol>
        </div>
      )}
      {!floating && (
        <ol className="rise-stagger grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("map.archAria")}>
          {LEVELS.slice(0, ISLAND_COUNT).map((l, i) => (
            <li key={l.id}>
              <WorldLabel level={l.id} status={statuses[i]} path={pathWorlds.has(l.id) ? track : null} wide />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Etiqueta de un mundo: número, nombre y estado. Es un enlace a /nivel/{n}; el modo avanzado sigue siendo un botón aparte. */
function WorldLabel({
  level,
  status,
  hover,
  wide,
  path,
  onPick,
  onHover,
}: {
  level: number;
  status: IslandStatus;
  hover?: boolean;
  wide?: boolean;
  /** Nivel educativo para el que este mundo es «tu camino» (null = ninguno). */
  path?: TrackId | null;
  onPick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onHover?: (on: boolean) => void;
}) {
  const t = useT();
  const { done, stars } = useMapState();
  const meta = LEVELS[level - 1];
  const name = levelTitle(t, level, meta.title);
  const exists = PLAYABLE_LEVELS.includes(level);
  const locked = status === "locked";
  const statusText = locked ? (exists ? t("map.locked", { n: PASS_STARS }) : t("map.soon")) : status === "current" ? t("map.here") : status === "done" ? t("map.cleared") : t("map.play");
  const advLevel = level + ADV_OFFSET;
  const advStars = stars(advLevel);
  const advDone = advStars >= Math.min(PASS_STARS, maxStars(advLevel));
  const showAdv = !locked && done.has(level) && PLAYABLE_LEVELS.includes(advLevel);

  const body = (
    <>
      <span className="ar-badge" aria-hidden>
        {locked ? <Lock className="h-[1em] w-[1em]" strokeWidth={2.6} /> : status === "done" ? <Star className="h-[1em] w-[1em]" fill="currentColor" strokeWidth={1.5} /> : level}
      </span>
      <span className="ar-main">
        <span className="ar-name">
          {name}
          {path && <TrackIcon track={path} className="ml-1 inline h-3.5 w-3.5 align-[-2px] opacity-80" />}
        </span>
        {locked ? <span className="ar-chip">{statusText}</span> : status === "current" ? <span className="ar-chip ar-go"><Play aria-hidden className="mr-1 inline h-3 w-3 fill-current" />{t("map.play")}</span> : <LevelStars level={level} />}
      </span>
    </>
  );
  const aria = t("map.worldAria", { n: level, title: name, status: statusText });
  return (
    <div className={`ar-wrap ${wide ? "ar-listed" : ""}`} data-hover={hover ? "1" : undefined}>
      {locked ? (
        <div className="ar-label" data-status={status} role="group" aria-label={aria} aria-disabled="true">
          {body}
        </div>
      ) : (
        <Link
          href={`/nivel/${level}`}
          className="ar-label"
          data-status={status}
          aria-label={aria}
          onClick={onPick}
          onMouseEnter={() => onHover?.(true)}
          onMouseLeave={() => onHover?.(false)}
          onFocus={() => onHover?.(true)}
          onBlur={() => onHover?.(false)}
        >
          {body}
        </Link>
      )}
      {showAdv && (
        <Link
          href={`/nivel/${advLevel}`}
          aria-label={t("map.advAria", { title: name, n: advStars })}
          title={t("map.advTitle", { n: advStars })}
          className={`ar-adv ${advDone ? "is-done" : ""}`}
        >
          {advDone ? <Medal aria-hidden className="h-[1em] w-[1em]" strokeWidth={2.4} /> : <Zap aria-hidden className="h-[1em] w-[1em]" strokeWidth={2.4} />}
        </Link>
      )}
    </div>
  );
}
