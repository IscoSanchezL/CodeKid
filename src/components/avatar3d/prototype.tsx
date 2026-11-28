"use client";

import { useEffect, useRef, useState } from "react";
import { Fuzzy, type FuzzyVariant } from "@/components/game/fuzzy";
import type { StageApi } from "./avatar-stage";
import type { Expression, GearId, PackId, PetId, SuitId } from "./fuzzy3d";

const COLORS: FuzzyVariant[] = ["cyan", "purple", "orange", "green", "pink", "red", "gold", "rainbow"];
const FACES: { id: Expression; icon: string }[] = [
  { id: "happy", icon: "😄" },
  { id: "idle", icon: "🙂" },
  { id: "wink", icon: "😉" },
  { id: "wow", icon: "😮" },
  { id: "love", icon: "😍" },
  { id: "sleepy", icon: "😴" },
];

/**
 * Prototipo del «Avatar Lab» (Etapa B): personaje 3D con trajes completos, mochila, accesorio y mascota.
 * No compra ni guarda nada: solo sirve para evaluar la calidad visual antes de rehacer la tienda.
 */
export function AvatarPrototype() {
  const host = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<StageApi | null>(null);
  const [variant, setVariant] = useState<FuzzyVariant>("cyan");
  const [suit, setSuit] = useState<SuitId | null>(null);
  const [pack, setPack] = useState<PackId | null>(null);
  const [gear, setGear] = useState<GearId | null>(null);
  const [pet, setPet] = useState<PetId | null>(null);
  const [face, setFace] = useState<Expression>("happy");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    let dead = false;
    let made: StageApi | null = null;
    import("./avatar-stage")
      .then(({ createAvatarStage }) => {
        if (dead || !host.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        made = createAvatarStage(host.current, { calm, onFail: () => setFailed(true) });
        setApi(made);
      })
      .catch(() => setFailed(true));
    return () => {
      dead = true;
      made?.dispose();
    };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (!api) return;
    void api.setLook({ variant, suit, pack, gear, pet }, { quiet: first.current });
    first.current = false;
  }, [api, variant, suit, pack, gear, pet]);
  useEffect(() => api?.setExpression(face), [api, face]);
  // conjunto completo: traje + mochila → aura
  const complete = (suit === "astro" && pack === "explorer") || (suit === "ninja" && gear === "headphones");
  useEffect(() => api?.setAura(complete), [api, complete]);

  const chip = (on: boolean) =>
    `rounded-2xl border-2 px-3 py-2 text-sm font-extrabold transition ${on ? "border-cyan-300 bg-cyan-400/25 text-white shadow-[0_0_18px_rgba(94,227,255,0.55)]" : "border-white/15 bg-white/5 text-white/80 hover:bg-white/10"}`;

  return (
    <div data-theme="dark" className="min-h-dvh bg-[#071538] text-white">
      <div className="mx-auto grid max-w-6xl gap-4 px-3 py-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="relative h-[68vh] min-h-[420px] overflow-hidden rounded-3xl border-4 border-white/80 shadow-[0_0_60px_-10px_rgba(94,160,255,0.7)] lg:h-[82vh]">
          <div ref={host} className="absolute inset-0" />
          {!api && !failed && <p className="absolute inset-0 grid place-items-center text-sm text-white/70">Cargando laboratorio…</p>}
          {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm">Este navegador no puede mostrar 3D.</p>}
          <div className="pointer-events-none absolute left-4 top-4 rounded-full bg-black/35 px-4 py-1.5 font-mono text-xs uppercase tracking-[0.25em] text-cyan-200 backdrop-blur">Avatar Lab · prototipo</div>
          {complete && <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-b from-yellow-200 to-amber-400 px-5 py-2 text-sm font-black text-[#3b2a00] shadow-[0_0_28px_rgba(255,214,90,0.8)]">✨ ¡Conjunto completo!</div>}
          <p className="pointer-events-none absolute bottom-4 right-4 hidden rounded-full bg-black/35 px-3 py-1 text-xs text-white/80 backdrop-blur sm:block">Arrastra para girar</p>
          <button type="button" onClick={() => api?.celebrate()} className="absolute right-4 top-4 rounded-full bg-white/90 px-4 py-2 text-sm font-extrabold text-[#0b1440] shadow-lg">🎉 Celebrar</button>
        </section>

        <aside className="flex flex-col gap-3 rounded-3xl border border-white/15 bg-white/5 p-4 backdrop-blur">
          <div className="flex items-center gap-3 rounded-2xl bg-black/25 p-3">
            <Fuzzy variant={variant} size={64} mood="happy" />
            <p className="text-xs text-white/70">Así se veía antes (SVG). Arriba: el nuevo Fuzzy 3D.</p>
          </div>
          <Group title="Personaje completo">
            <button className={chip(suit === null)} onClick={() => setSuit(null)}>Fuzzy clásico</button>
            <button className={chip(suit === "astro")} onClick={() => setSuit("astro")}>🧑‍🚀 Astronauta</button>
            <button className={chip(suit === "ninja")} onClick={() => setSuit("ninja")}>🥷 Ninja</button>
          </Group>
          <Group title="Mochila">
            <button className={chip(pack === null)} onClick={() => setPack(null)}>Ninguna</button>
            <button className={chip(pack === "explorer")} onClick={() => setPack("explorer")}>🎒 Explorador</button>
          </Group>
          <Group title="Accesorio">
            <button className={chip(gear === null)} onClick={() => setGear(null)}>Ninguno</button>
            <button className={chip(gear === "headphones")} onClick={() => setGear("headphones")}>🎧 Auriculares</button>
          </Group>
          <Group title="Mascota">
            <button className={chip(pet === null)} onClick={() => setPet(null)}>Ninguna</button>
            <button className={chip(pet === "p_frog")} onClick={() => setPet("p_frog")}>🐸 Rana astronauta</button>
            <button className={chip(pet === "p_panda")} onClick={() => setPet("p_panda")}>🦊 Panda rojo</button>
            <button className={chip(pet === "p_bee")} onClick={() => setPet("p_bee")}>🐝 Abeja</button>
          </Group>
          <Group title="Color (sin traje)">
            {COLORS.map((c) => (
              <button key={c} aria-label={c} onClick={() => setVariant(c)} className={`h-9 w-9 rounded-full border-2 ${variant === c ? "border-white scale-110" : "border-white/30"}`} style={{ background: c === "rainbow" ? "conic-gradient(red,orange,yellow,lime,cyan,violet,red)" : undefined }}>
                <Dot v={c} />
              </button>
            ))}
          </Group>
          <Group title="Expresión">
            {FACES.map((f) => (
              <button key={f.id} className={chip(face === f.id)} onClick={() => setFace(f.id)} aria-label={f.id}>{f.icon}</button>
            ))}
          </Group>
        </aside>
      </div>
    </div>
  );
}

function Dot({ v }: { v: FuzzyVariant }) {
  const map: Record<string, string> = { cyan: "#1FC8E8", purple: "#8B5CF6", orange: "#FF8A3D", green: "#35C759", pink: "#FF6FB1", red: "#EF4444", gold: "#FFC524" };
  return map[v] ? <span className="block h-full w-full rounded-full" style={{ background: map[v] }} /> : null;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-200/80">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
