"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWallet } from "@/components/shop/use-wallet";
import type { FuzzyVariant } from "@/components/game/fuzzy";
import { biomeFor } from "@/components/scene3d/biomes";
import { missionStatus, nextMission, planNovelty } from "@/components/scene3d/mission-map";
import type { LevelSceneApi } from "@/components/scene3d/level-scene";
import { useT } from "@/i18n";
import { planetOf } from "@/lib/levels";
import { sfx } from "@/lib/audio";
import { progressKey } from "@/lib/progress";
import { unlockedLevels } from "@/lib/unlock";
import { MissionCard } from "./mission-card";
import { useMapProgress } from "./use-current-level";
import { LockOpen, Trophy } from "lucide-react";

type Challenge = { challenge: number; title: string };

const SEEN_KEY = "codekid:seen-stars:v1";
const SEEN_PLANET = "codekid:seen-planet:v1";

function canWebGL(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("2d")) return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Selección de misiones: la isla 3D del bioma del planeta con una tarjeta anclada a cada pedestal (pantallas grandes)
 * o un banner 3D con las tarjetas debajo (móvil). Sin WebGL, solo las tarjetas. El progreso y los desbloqueos salen
 * de los mismos datos de siempre; las tarjetas son enlaces a las mismas rutas.
 */
export function LevelWorld({ level, challenges }: { level: number; challenges: Challenge[] }) {
  const t = useT();
  const router = useRouter();
  const state = useMapProgress();
  const { wallet } = useWallet();
  const biome = useMemo(() => biomeFor(planetOf(level)), [level]);
  const hostRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [api, setApi] = useState<LevelSceneApi | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  const [wide, setWide] = useState(true);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const [gains, setGains] = useState<Record<number, number>>({});
  const [toast, setToast] = useState<"unlock" | "passed" | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const fanfare = useRef<"unlock" | "passed" | null>(null);
  const busy = useRef(false);

  const open = state.ready && state.unlocked.has(level);
  const stars = useMemo(() => challenges.map((c) => state.progress[progressKey(level, c.challenge)] ?? 0), [challenges, level, state.progress]);
  const next = nextMission(stars);
  const statuses = useMemo(() => stars.map((s, i) => missionStatus(s, open || !state.ready, i === next)), [stars, open, state.ready, next]);

  useEffect(() => setGl(canWebGL()), []);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const upd = () => setWide(el.clientWidth >= 760);
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escena 3D (carga diferida: Three.js solo se descarga en esta pantalla)
  const variant = (wallet?.avatar.variant as FuzzyVariant | undefined) ?? "cyan";
  const outfit = { hat: wallet?.avatar.hat, glasses: wallet?.avatar.glasses, neck: wallet?.avatar.neck };
  const outfitKey = JSON.stringify(outfit);
  useEffect(() => {
    if (!gl || !hostRef.current) return;
    let dead = false;
    let made: LevelSceneApi | null = null;
    import("@/components/scene3d/level-scene")
      .then(({ createLevelScene }) => {
        if (dead || !hostRef.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        made = createLevelScene(hostRef.current, level, biome, { variant, outfit }, { calm, onFail: () => setGl(false) });
        setApi(made);
      })
      .catch((e) => {
        console.error("No se pudo crear la isla 3D", e);
        setGl(false);
      });
    return () => {
      dead = true;
      made?.dispose();
      setApi(null);
    };
    // La isla se rehace al cambiar de nivel o de personaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, level, biome, variant, outfitKey]);

  // Novedades desde la última visita (solo lo que SUBIÓ): estrellas nuevas, mundo recién abierto, planeta superado
  useEffect(() => {
    if (!state.ready) return;
    try {
      const read = (k: string) => JSON.parse(window.localStorage.getItem(k) ?? "{}") as Record<string, number>;
      const planets = read(SEEN_PLANET);
      const n = planNovelty({
        seenStars: read(SEEN_KEY),
        seenPlanet: planets[String(level)],
        keys: challenges.map((c) => progressKey(level, c.challenge)),
        stars,
        earned: unlockedLevels(state.progress, false).has(level),
        passed: state.done.has(level),
      });
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(n.seenStars));
      planets[String(level)] = n.seenPlanet;
      window.localStorage.setItem(SEEN_PLANET, JSON.stringify(planets));
      setFresh(new Set(n.starsUp.map((s) => s.index)));
      setGains(Object.fromEntries(n.starsUp.map((s) => [s.index, s.gained])));
      fanfare.current = n.passedNow ? "passed" : n.unlock ? "unlock" : null;
      setToast(fanfare.current);
    } catch {
      /* sin almacenamiento: simplemente no hay celebración */
    }
    // solo al terminar de cargar el progreso
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ready, level]);

  // Sonidos de premio (una vez por visita, cuando la isla ya existe)
  const played = useRef(false);
  useEffect(() => {
    if (!api || played.current) return;
    if (fanfare.current) {
      played.current = true;
      api.fanfare(fanfare.current);
      window.setTimeout(() => sfx("win"), 300);
    } else if (fresh.size) {
      played.current = true;
      window.setTimeout(() => sfx("star"), 450);
    }
  }, [api, fresh, toast]);

  useEffect(() => {
    api?.setStates(
      statuses.map((status, i) => ({ status, stars: stars[i] })),
      next,
      [...fresh],
    );
  }, [api, statuses, stars, next, fresh]);

  useEffect(() => {
    api?.setCards(gl && wide ? cardRefs.current : null);
  }, [api, gl, wide, challenges.length]);

  const pick = (i: number) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!api || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setChosen(i);
    api.setHover(i);
    sfx("click");
    const href = (e.currentTarget as HTMLAnchorElement).getAttribute("href") ?? "/mapa";
    api.select(i).then(() => router.push(href));
    window.setTimeout(() => {
      busy.current = false;
      setChosen(null);
    }, 2500);
  };

  const cards = challenges.map((c, i) => (
    <MissionCard
      key={c.challenge}
      ref={(el) => {
        cardRefs.current[i] = el;
      }}
      level={level}
      challenge={c.challenge}
      title={c.title}
      stars={stars[i]}
      status={statuses[i]}
      fresh={fresh.has(i)}
      gain={gains[i]}
      pick={chosen === null ? null : chosen === i ? "chosen" : "other"}
      onPick={pick(i)}
      onHover={(on) => api?.setHover(on ? i : null)}
      compact={!(gl && wide)}
    />
  ));
  const floating = !!gl && wide;

  return (
    <div ref={boxRef} className="mt-5">
      {gl !== false ? (
        <div
          className={`mw-stage ${floating ? "mw-wide" : "mw-banner"}`}
          style={{ background: `linear-gradient(180deg, ${biome.sky[0]}, ${biome.sky[2]})` }}
          role="group"
          aria-label={t("mission.worldAria", { name: biome.name })}
        >
          <div ref={hostRef} className="absolute inset-0" />
          {toast && (
            <div className="mw-toast" role="status">
              <b aria-hidden>{toast === "passed" ? <Trophy className="h-5 w-5" strokeWidth={2.4} /> : <LockOpen className="h-5 w-5" strokeWidth={2.4} />}</b>
              {t(toast === "passed" ? "mission.passed" : "mission.unlocked")}
            </div>
          )}
          {floating && (
            <ol className="m-0 list-none p-0">
              {cards.map((c, i) => (
                <li key={i} className="mw-anchor">
                  {c}
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : null}
      {!floating && (
        <ol className="rise-stagger mt-4 grid list-none gap-3 p-0 sm:grid-cols-2" aria-label={t("mission.listAria")}>
          {cards.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
