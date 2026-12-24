"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Star } from "lucide-react";
import { TRACK_IDS, TRACKS, type TrackId } from "@/catalog/tracks";
import { QUIZ_ACTIVITIES } from "@/catalog/activities";
import { useMapState } from "@/components/map/use-current-level";
import { progressKey } from "@/lib/progress";
import { useT } from "@/i18n";
import { TrackIcon } from "./track-icon";
import { useTrack } from "./use-track";

/** Mundos de respuesta (21-25) que sirven a cada nivel. */
export const quizWorldsFor = (track: TrackId): number[] =>
  [...new Set(QUIZ_ACTIVITIES.filter((a) => a.tracks.includes(track)).map((a) => a.level))].sort((a, b) => a - b);

function Picker({ suggested, current, onPick, onClose }: { suggested: TrackId | null; current: TrackId | null; onPick: (t: TrackId) => void; onClose?: () => void }) {
  const t = useT();
  return (
    <section aria-labelledby="trk-pick" className="rounded-3xl border border-white/20 bg-[#0b1440]/70 p-4 text-white backdrop-blur sm:px-6 sm:py-4">
      <h2 id="trk-pick" className="text-xl font-extrabold sm:text-2xl">{t("trk.pickTitle")}</h2>
      <p className="mt-1 text-sm text-white/75">{t("trk.pickHint")}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {TRACK_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onPick(id)}
            aria-pressed={current === id}
            className="flex min-h-[104px] flex-col gap-1.5 rounded-2xl border-[3px] bg-white/10 p-3 text-left transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
            style={{ borderColor: current === id ? TRACKS[id].accent : "rgb(255 255 255 / 0.2)" }}
          >
            <span className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl text-[#0b1440]" style={{ background: TRACKS[id].accent }}>
                <TrackIcon track={id} className="h-6 w-6" />
              </span>
              <span>
                <span className="block text-lg font-extrabold">{t(`trk.${id}.name`)}</span>
                <span className="block text-sm font-semibold text-white/70">{t(`trk.${id}.ages`)}</span>
              </span>
              {suggested === id && <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">{t("trk.suggested")}</span>}
            </span>
            <span className="text-sm text-white/80">{t(`trk.${id}.desc`)}</span>
          </button>
        ))}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="mt-3 text-sm font-semibold text-white/70 underline-offset-4 hover:underline">
          OK
        </button>
      )}
    </section>
  );
}

/**
 * Franja del nivel educativo sobre el mapa: pide elegir nivel la primera vez, muestra el actual y las misiones propias del nivel
 * (actividades de respuesta). No bloquea nada: todos los mundos siguen abiertos por estrellas, como siempre.
 */
export function TrackBar() {
  const t = useT();
  const { track, suggested, ready, canChoose, setTrack } = useTrack();
  const state = useMapState();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!ready || !canChoose) return null;

  const pick = async (id: TrackId) => {
    try {
      await setTrack(id);
      setOpen(false);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch {
      /* el aviso de error lo da la red; el selector sigue abierto */
    }
  };

  if (!track || open) return <div className="mb-3"><Picker suggested={suggested} current={track} onPick={pick} onClose={track ? () => setOpen(false) : undefined} /></div>;

  const worlds = quizWorldsFor(track);
  return (
    <section aria-labelledby="trk-title" className="mb-3 rounded-3xl border border-white/20 bg-[#0b1440]/65 p-3 text-white backdrop-blur sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl text-[#0b1440]" style={{ background: TRACKS[track].accent }}>
          <TrackIcon track={track} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="trk-title" className="text-lg font-extrabold leading-tight">
            <span className="text-white/70">{t("trk.yours")}: </span>
            {t(`trk.${track}.name`)} <span className="text-sm font-semibold text-white/70">· {t(`trk.${track}.ages`)}</span>
          </h2>
        </div>
        {saved && <span role="status" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-300"><Check aria-hidden className="h-4 w-4" strokeWidth={3} />{t("trk.saved")}</span>}
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] rounded-xl border border-white/30 px-3 text-sm font-bold hover:bg-white/10">
          {t("trk.change")}
        </button>
      </div>
      {worlds.length > 0 && (
        <div className="mt-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-white/70">{t("trk.missions")}</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {worlds.map((w) => {
              const stars = [1, 2, 3, 4, 5].reduce((n, c) => n + (state.progress[progressKey(w, c)] ?? 0), 0);
              return (
                <li key={w}>
                  <Link href={`/nivel/${w}`} className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-extrabold">{t(`qw.${w}.title`)}</span>
                      <span className="block truncate text-xs text-white/70">{t(`qw.${w}.text`)}</span>
                    </span>
                    <span className="flex items-center gap-1 text-sm font-bold text-amber-200"><Star aria-hidden className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />{stars}/15</span>
                    <ChevronRight aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
