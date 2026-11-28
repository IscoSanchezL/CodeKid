"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseLevel } from "@/engine/interpreter";
import type { Level, Snapshot } from "@/engine/types";
import { SkyPiece, type SkyKind } from "@/components/scenery/sky";
import { Cloud, FarIslet, Mountains, PropArt, WorldDefs, type Prop } from "@/components/scenery/island";
import { Fuzzy, type FuzzyVariant, type Outfit } from "./fuzzy";
import { useT } from "@/i18n";
import { biomeFor } from "@/components/scene3d/biomes";
import { planetOf } from "@/lib/levels";

const T = 64; // lado de una casilla (px)

const hash = (x: number, y: number, seed: number) =>
  Math.abs(Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453) % 1;

/** Mide el contenedor para que el escenario siempre lo llene por completo. */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, size };
}

const STAR =
  "M0 -15 L4.4 -5 L15 -4.6 L6.9 2.4 L9.3 13 L0 7.4 L-9.3 13 L-6.9 2.4 L-15 -4.6 L-4.4 -5 Z";

function Flag() {
  const cols = 4;
  const rows = 3;
  const size = 6.5;
  return (
    <g>
      <ellipse cx="0" cy="2" rx="12" ry="4" fill="#000" opacity="0.18" />
      <rect x="-1.8" y="-46" width="3.6" height="48" rx="1.5" fill="#eef2f7" />
      <circle cx="0" cy="-47" r="4" fill="#ffc524" />
      <g className="bd-wave" style={{ transformOrigin: "2px -40px" }}>
        <rect
          x="2"
          y="-44"
          width={cols * size}
          height={rows * size}
          fill="#fff"
          stroke="#1f2937"
          strokeWidth="1"
        />
        {Array.from({ length: cols * rows }, (_, k) => {
          const cx = k % cols;
          const cy = Math.floor(k / cols);
          return (cx + cy) % 2 === 0 ? (
            <rect
              key={k}
              x={2 + cx * size}
              y={-44 + cy * size}
              width={size}
              height={size}
              fill="#1f2937"
            />
          ) : null;
        })}
      </g>
    </g>
  );
}

type Props = {
  level: Level;
  snapshots: Snapshot[];
  index: number;
  celebrate?: boolean;
  variant?: FuzzyVariant;
  outfit?: Outfit;
};

function BoardSvg({
  level,
  snapshots,
  index,
  celebrate = false,
  variant = "cyan",
  outfit,
}: Props) {
  const t = useT();
  const map = useMemo(() => parseLevel(level), [level]);
  const cols = map.width;
  const rows = map.height;
  const { ref, size } = useBox();
  // El escenario se ensancha o alarga para tener la misma forma que su contenedor (el cielo llena todo)
  const baseW = Math.max(cols + 3, 7) * T;
  const baseH = Math.max(rows + 3.6, 5.6) * T;
  const aspect = size.w > 0 && size.h > 0 ? size.w / size.h : baseW / baseH;
  const W = Math.max(baseW, baseH * aspect);
  const H = W / aspect;
  const scale = size.w > 0 ? size.w / W : 1;
  const ox = (W - cols * T) / 2;
  const oy = (H - rows * T) / 2 - T * 0.3;

  const cells = useMemo(() => {
    const out: { x: number; y: number; ch: string }[] = [];
    level.rows.forEach((row, y) =>
      [...row].forEach((ch, x) => ch !== "#" && out.push({ x, y, ch })),
    );
    return out;
  }, [level]);

  // Isla flotante: el camino más un margen de césped de una casilla alrededor (posiciones fijas por reto)
  const world = useMemo(() => {
    const seed = level.level * 10 + level.challenge;
    const isPath = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < cols && y < rows && level.rows[y][x] !== "#";
    const land = new Map<string, { x: number; y: number; path: boolean }>();
    for (let y = -1; y <= rows; y++) {
      for (let x = -1; x <= cols; x++) {
        const path = isPath(x, y);
        const near = path || isPath(x - 1, y) || isPath(x + 1, y) || isPath(x, y - 1) || isPath(x, y + 1);
        if (near) land.set(`${x},${y}`, { x, y, path });
      }
    }
    const isLand = (x: number, y: number) => land.has(`${x},${y}`);
    const tiles = [...land.values()].sort((a, b) => a.y - b.y || a.x - b.x);

    // Decoración sobre el césped (nunca sobre el camino ni tapándolo)
    const props: { key: string; kind: Prop; x: number; y: number; s: number; v: number }[] = [];
    for (const c of tiles) {
      if (c.path) continue;
      const h = hash(c.x, c.y, seed);
      const tallOk =
        !isPath(c.x, c.y - 1) &&
        !isPath(c.x, c.y - 2) &&
        !isPath(c.x - 1, c.y - 1) &&
        !isPath(c.x + 1, c.y - 1);
      let kind: Prop | null = null;
      if (h < 0.34) kind = tallOk ? (h < 0.14 ? "pine" : "tree") : h < 0.2 ? "flowers" : "rock";
      else if (h < 0.42) kind = "bush";
      else if (h < 0.56) kind = "flowers";
      else if (h < 0.62) kind = "rock";
      else if (h < 0.68) kind = "mushroom";
      else if (h < 0.88) kind = "tuft";
      if (!kind) continue;
      props.push({
        key: `p${c.x},${c.y}`,
        kind,
        x: ox + c.x * T + T / 2 + (hash(c.x, c.y, seed + 1) - 0.5) * 16,
        y: oy + c.y * T + T * 0.74 + (hash(c.x, c.y, seed + 2) - 0.5) * 8,
        s: 0.9 + hash(c.x, c.y, seed + 3) * 0.25,
        v: Math.floor(h * 100),
      });
    }
    props.sort((a, b) => a.y - b.y);

    // Cielo lejano: globos y mariposas fuera de la isla
    const sky: { key: string; kind: SkyKind; x: number; y: number; s: number; v: number }[] = [];
    const minX = -Math.ceil(ox / T);
    const maxX = cols + Math.ceil(ox / T);
    const minY = -Math.ceil(oy / T);
    const maxY = rows + Math.ceil(oy / T);
    for (let cy = minY; cy < maxY; cy++) {
      for (let cx = minX; cx < maxX; cx++) {
        let nearLand = false;
        for (let dy = -2; dy <= 1 && !nearLand; dy++)
          for (let dx = -1; dx <= 1 && !nearLand; dx++) if (isLand(cx + dx, cy + dy)) nearLand = true;
        if (nearLand) continue;
        const h = hash(cx, cy, seed);
        let kind: SkyKind | null = null;
        if (h < 0.03) kind = "balloon";
        else if (h < 0.05) kind = "bunch";
        else if (h < 0.075) kind = "butterfly";
        if (!kind) continue;
        sky.push({
          key: `${cx},${cy}`,
          kind,
          x: ox + cx * T + T / 2,
          y: oy + cy * T + T * 0.8 - (kind === "butterfly" ? 22 : 0),
          s: 0.9 + hash(cx, cy, seed + 3) * 0.3,
          v: Math.floor(h * 60),
        });
      }
    }
    return { seed, tiles, isLand, props, sky };
  }, [level, cols, rows, ox, oy]);

  const i = Math.min(index, snapshots.length - 1);
  const current = snapshots[i];
  const prev = i > 0 ? snapshots[i - 1] : undefined;
  const moved = prev && (prev.x !== current.x || prev.y !== current.y);
  const turned = prev && !moved && prev.dir !== current.dir;
  const mood = current.bump ? "bump" : celebrate ? "happy" : "idle";

  const taken = new Set<string>();
  for (let k = 0; k <= i; k++) taken.add(`${snapshots[k].x},${snapshots[k].y}`);

  const fx = ox + current.x * T + T / 2;
  const fy = oy + current.y * T + T / 2;
  const SPR = T * 1.2;
  const slide =
    "left 280ms cubic-bezier(.3,.7,.3,1), top 280ms cubic-bezier(.3,.7,.3,1)";

  return (
    <div
      ref={ref}
      className="absolute inset-0 overflow-hidden rounded-3xl border-4 border-white shadow-card"
      style={{
        background: "linear-gradient(180deg,#5fc6ff,#e4f6ff)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          marginTop: -H / 2,
          marginLeft: -W / 2,
          width: W,
          height: H,
          transform: `scale(${scale})`,
          transformOrigin: "50% 50%",
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="absolute inset-0"
          role="img"
          aria-label={t("play.board")}
        >
          <WorldDefs />

          {/* cielo cálido con sol y rayos suaves */}
          <rect width={W} height={H} fill="url(#w-sky)" />
          <circle cx={W * 0.84} cy={H * 0.14} r={Math.min(W, H) * 0.34} fill="url(#w-sun)" />
          <g className="bd-rays" style={{ transformOrigin: `${W * 0.84}px ${H * 0.14}px` }} opacity="0.16">
            {Array.from({ length: 8 }, (_, k) => (
              <path
                key={k}
                d={`M${W * 0.84} ${H * 0.14} L${W * 0.84 - 26} ${H * 0.14 - Math.max(W, H)} L${W * 0.84 + 26} ${H * 0.14 - Math.max(W, H)} Z`}
                fill="#fff6c8"
                transform={`rotate(${k * 45} ${W * 0.84} ${H * 0.14})`}
              />
            ))}
          </g>

          {/* nubes lejanas, montañas y bruma */}
          {[0, 1, 2].map((k) => (
            <g
              key={`fc${k}`}
              opacity="0.55"
              transform={`translate(${-160} ${H * (0.12 + k * 0.17)})`}
            >
              <g
                className="bd-drift"
                style={{
                  ["--dist" as string]: `${W + 360}px`,
                  animationDuration: `${150 + k * 40}s`,
                  animationDelay: `${-(k * 53 + (world.seed % 40))}s`,
                }}
              >
                <Cloud s={0.8 + k * 0.15} />
              </g>
            </g>
          ))}
          <Mountains w={W} y0={H * 0.98} />
          <rect x="0" y={H * 0.6} width={W} height={H * 0.4} fill="url(#w-mist)" />

          {/* islotes lejanos con árbol y cascada */}
          {[
            { x: 0.13, y: 0.3, s: 0.85, falls: true },
            { x: 0.87, y: 0.6, s: 0.95, falls: false },
            { x: 0.62, y: 0.09, s: 0.7, falls: false },
            { x: 0.2, y: 0.8, s: 0.7, falls: false },
          ].map((f, k) => (
            <g
              key={`fi${k}`}
              transform={`translate(${W * f.x} ${H * f.y})`}
            >
              <g className="bd-float" style={{ animationDelay: `${k * -1.7}s` }}>
                <FarIslet s={f.s * (T / 64)} falls={f.falls} />
              </g>
            </g>
          ))}

          {/* globos y mariposas del cielo */}
          {world.sky.map((d) => (
            <g
              key={d.key}
              className={d.kind === "balloon" || d.kind === "bunch" ? "sky-bob" : undefined}
              style={{ animationDelay: `${(d.v % 5) * -1}s` }}
            >
              <SkyPiece kind={d.kind} x={d.x} y={d.y} s={d.s} v={d.v} />
            </g>
          ))}

          {/* nubes cercanas que pasan despacio */}
          {[0, 1, 2, 3].map((k) => (
            <g key={`nc${k}`} transform={`translate(${-160} ${H * (0.06 + k * 0.24) + (world.seed % 5) * 6})`}>
              <g
                className="bd-drift"
                style={{
                  ["--dist" as string]: `${W + 360}px`,
                  animationDuration: `${95 + k * 23}s`,
                  animationDelay: `${-(k * 37 + (world.seed % 30))}s`,
                }}
              >
                <Cloud s={1 + (k % 2) * 0.25} />
              </g>
            </g>
          ))}

          {/* sombra de la isla sobre la bruma */}
          <ellipse
            cx={ox + (cols * T) / 2}
            cy={oy + rows * T + T * 1.6}
            rx={(cols * T) / 2 + T}
            ry={T * 0.35}
            fill="#5a7fb0"
            opacity="0.16"
            filter="url(#w-soft)"
          />

          {/* roca que cuelga bajo la isla */}
          {world.tiles
            .filter((c) => !world.isLand(c.x, c.y + 1))
            .map((c) => {
              const px = ox + c.x * T;
              const py = oy + c.y * T + T + 13;
              const depth = 16 + hash(c.x, c.y, world.seed + 9) * 30;
              const lean = (hash(c.x, c.y, world.seed + 4) - 0.5) * 16;
              return (
                <g key={`r${c.x}-${c.y}`}>
                  <path
                    d={`M${px + 1} ${py - 2} L${px + T - 1} ${py - 2} Q${px + T - 6} ${py + depth * 0.55} ${px + T / 2 + lean} ${py + depth} Q${px + 8} ${py + depth * 0.5} ${px + 1} ${py - 2} Z`}
                    fill="url(#w-rock)"
                  />
                  <path
                    d={`M${px + 6} ${py} Q${px + 14} ${py + depth * 0.5} ${px + T / 2 + lean - 4} ${py + depth * 0.8}`}
                    stroke="#fff"
                    strokeOpacity="0.15"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                  />
                  {hash(c.x, c.y, world.seed + 11) > 0.9 && (
                    <g className="glint" transform={`translate(${px + T / 2 + lean} ${py + depth})`}>
                      <path d="M0 0 L-4 -9 L0 -16 L4 -9 Z" fill="#7df9ff" />
                    </g>
                  )}
                </g>
              );
            })}

          {/* costado de tierra con capas */}
          {world.tiles
            .filter((c) => !world.isLand(c.x, c.y + 1))
            .map((c) => {
              const px = ox + c.x * T;
              const py = oy + c.y * T + T - 1;
              return (
                <g key={`e${c.x}-${c.y}`}>
                  <rect x={px - 0.5} y={py} width={T + 1} height="14" fill="url(#w-earth)" />
                  <rect x={px - 0.5} y={py + 5} width={T + 1} height="2" fill="#5b3a20" opacity="0.28" />
                  <circle cx={px + 10 + hash(c.x, c.y, 5) * 40} cy={py + 9} r="2.2" fill="#e2b27c" opacity="0.7" />
                  <rect x={px - 0.5} y={py} width={T + 1} height="3" fill="#2f8a3d" opacity="0.55" />
                </g>
              );
            })}

          {/* césped de la isla */}
          {world.tiles.map((c) => {
            const px = ox + c.x * T;
            const py = oy + c.y * T;
            const alt = (c.x + c.y) % 2 === 0;
            return (
              <g key={`l${c.x}-${c.y}`}>
                <rect x={px - 0.5} y={py - 0.5} width={T + 1} height={T + 1} rx="3" fill="url(#w-grass)" />
                <rect x={px} y={py} width={T} height={T} fill={alt ? "#fff" : "#1f7a3a"} opacity="0.07" />
                <ellipse cx={px + 14 + hash(c.x, c.y, 21) * 30} cy={py + 18 + hash(c.x, c.y, 22) * 30} rx="9" ry="3.4" fill="#2f9a4a" opacity="0.18" />
                {!world.isLand(c.x, c.y - 1) && <rect x={px} y={py} width={T} height="4" rx="2" fill="#d6ffb0" opacity="0.7" />}
                {!world.isLand(c.x - 1, c.y) && <rect x={px} y={py} width="4" height={T} fill="#d6ffb0" opacity="0.45" />}
              </g>
            );
          })}

          {/* camino de piedra */}
          {world.tiles
            .filter((c) => c.path)
            .map((c) => {
              const ch = level.rows[c.y][c.x];
              const px = ox + c.x * T;
              const py = oy + c.y * T;
              const fill = ch === "G" ? "url(#w-gold)" : ch === "S" ? "url(#w-mint)" : "url(#w-sand)";
              const rim = ch === "S" ? "#35a86a" : ch === "G" ? "#d9a300" : "#c99a4c";
              return (
                <g key={`t${c.x}-${c.y}`}>
                  <rect x={px + 3} y={py + 7} width={T - 6} height={T - 6} rx="10" fill={rim} opacity="0.85" />
                  <rect x={px + 3} y={py + 3} width={T - 6} height={T - 6} rx="10" fill={fill} stroke={rim} strokeOpacity="0.55" strokeWidth="1.6" />
                  <rect x={px + 8} y={py + 7} width={T - 16} height={(T - 16) * 0.28} rx="6" fill="#fff" opacity="0.5" />
                  {ch !== "S" && ch !== "G" && (
                    <g fill="#b98a3e" opacity="0.2">
                      <ellipse cx={px + 18 + hash(c.x, c.y, 31) * 8} cy={py + T - 18} rx="5" ry="3" />
                      <ellipse cx={px + T - 20} cy={py + 24 + hash(c.x, c.y, 32) * 10} rx="4" ry="2.6" />
                    </g>
                  )}
                  {ch === "S" && (
                    <>
                      <rect x={px + 9} y={py + 9} width={T - 18} height={T - 18} rx="8" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeDasharray="5 4" />
                      <g transform={`translate(${px + 15} ${py + 22})`}>
                        <rect x="-1.3" y="-14" width="2.6" height="18" rx="1" fill="#6b7280" />
                        <path d="M1 -14 H15 L12 -9 L15 -4 H1 Z" fill="#22c55e" />
                      </g>
                    </>
                  )}
                  {ch === "G" && (
                    <g>
                      {Array.from({ length: 16 }, (_, k) => {
                        const cx = k % 4;
                        const cy = Math.floor(k / 4);
                        const size = (T - 20) / 4;
                        return (cx + cy) % 2 === 0 ? (
                          <rect key={k} x={px + 10 + cx * size} y={py + 10 + cy * size} width={size} height={size} fill="#1f2937" />
                        ) : null;
                      })}
                      <rect x={px + 10} y={py + 10} width={T - 20} height={T - 20} rx="3" fill="none" stroke="#1f2937" strokeWidth="1.5" />
                    </g>
                  )}
                </g>
              );
            })}

          {/* árboles, flores y rocas */}
          {world.props.map((d) => (
            <g key={d.key} transform={`translate(${d.x} ${d.y}) scale(${d.s})`}>
              <PropArt kind={d.kind} v={d.v} />
            </g>
          ))}

          {/* aro de la meta, estrellas y bandera */}
          <circle
            className="bd-ring"
            cx={ox + map.goal.x * T + T / 2}
            cy={oy + map.goal.y * T + T / 2}
            r="24"
            fill="none"
            stroke="#ffc524"
            strokeWidth="3"
          />
          {cells
            .filter((c) => c.ch === "*" && !taken.has(`${c.x},${c.y}`))
            .map((c) => (
              <g
                key={`s${c.x}-${c.y}`}
                transform={`translate(${ox + c.x * T + T / 2} ${oy + c.y * T + T / 2})`}
              >
                <g className="bd-star">
                  <path
                    d={STAR}
                    fill="#ffc524"
                    stroke="#d99a00"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M0 -9 L2.4 -3 L8 -2.6 L3.6 1.4 L5 7 L0 4 L-5 7 L-3.6 1.4 L-8 -2.6 L-2.4 -3 Z"
                    fill="#fff3b0"
                    opacity="0.7"
                  />
                </g>
              </g>
            ))}
          <g
            transform={`translate(${ox + map.goal.x * T + T / 2 - 4} ${oy + map.goal.y * T + T / 2 + 14})`}
          >
            <Flag />
          </g>
        </svg>

        {/* partículas ambientales y luz cálida que respira */}
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="pointer-events-none absolute inset-0" aria-hidden>
          {Array.from({ length: 16 }, (_, k) => {
            const h1 = hash(k, 1, world.seed);
            const h2 = hash(k, 2, world.seed);
            const h3 = hash(k, 3, world.seed);
            return (
              <circle
                key={k}
                className="bd-pollen"
                cx={h1 * W}
                cy={H * (0.18 + h2 * 0.7)}
                r={1.6 + h3 * 2.2}
                fill={k % 3 === 0 ? "#fff6a8" : "#ffffff"}
                style={{ animationDuration: `${7 + h3 * 7}s`, animationDelay: `${-h2 * 9}s` }}
              />
            );
          })}
          <rect className="bd-light" width={W} height={H} fill="url(#w-sun)" opacity="0.2" style={{ mixBlendMode: "soft-light" }} />
        </svg>

        {/* sombra y personaje */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: fx - T * 0.34,
            top: fy + T * 0.2,
            width: T * 0.68,
            height: T * 0.2,
            borderRadius: "50%",
            background:
              "radial-gradient(ellipse, rgba(8,30,60,0.45) 0%, rgba(8,30,60,0) 70%)",
            transition: slide,
          }}
        />
        <div
          style={{
            position: "absolute",
            left: fx - SPR / 2,
            top: fy - SPR * 0.72,
            width: SPR,
            height: SPR,
            transition: slide,
            pointerEvents: "none",
          }}
        >
          <div
            key={i}
            className={
              current.bump
                ? "fz-bump"
                : moved
                  ? "fz-hop"
                  : turned
                    ? "fz-turn"
                    : celebrate
                      ? "fz-cheer"
                      : "fz-idle"
            }
          >
            <Fuzzy
              variant={variant}
              outfit={outfit}
              dir={current.dir}
              mood={mood}
              size={SPR}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

const Scene3D = dynamic(() => import("@/components/scene3d/scene-3d"), { ssr: false });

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
 * Tablero del reto. Dibuja el mundo en 3D (Three.js) y, si el navegador no tiene WebGL o falla, usa el tablero SVG de siempre.
 * En los dos casos recibe exactamente lo mismo del motor: nunca decide nada del juego.
 */
export function Board(props: Props) {
  const [mode, setMode] = useState<"loading" | "3d" | "svg">("loading");
  useEffect(() => {
    setMode(canWebGL() ? "3d" : "svg");
  }, []);
  const sky = biomeFor(planetOf(props.level.level)).sky;
  if (mode === "svg") return <BoardSvg {...props} />;
  return (
    <div
      className="absolute inset-0 overflow-hidden rounded-3xl border-4 border-white shadow-card"
      style={{ background: `linear-gradient(180deg,${sky[0]},${sky[2]})` }}
      role="img"
      aria-label="Tablero del reto"
    >
      {mode === "3d" && (
        <Scene3D
          level={props.level}
          snapshots={props.snapshots}
          index={props.index}
          celebrate={props.celebrate ?? false}
          variant={props.variant ?? "cyan"}
          outfit={props.outfit}
          onFail={() => setMode("svg")}
        />
      )}
    </div>
  );
}
