"use client";

import { useCallback, useEffect, useState } from "react";
import { isTrack, trackForBand, type TrackId } from "@/catalog/tracks";
import { useWallet } from "@/components/shop/use-wallet";
import { notifyWallet } from "@/lib/wallet";
import { createClient } from "@/lib/supabase/client";

const KEY = "codekid:track:v1";

/**
 * Nivel educativo del jugador. Con sesión de estudiante vive en su perfil (profiles.track); sin sesión, en este navegador.
 * `suggested` sale de la edad guardada en el perfil, si la hay. Docentes y acudientes no tienen nivel propio.
 */
export function useTrack() {
  const { wallet, ready } = useWallet();
  const [local, setLocal] = useState<TrackId | null>(null);

  useEffect(() => {
    try {
      const v = window.localStorage.getItem(KEY);
      if (isTrack(v)) setLocal(v);
    } catch {
      /* sin almacenamiento */
    }
  }, []);

  const isStudent = wallet?.role === "student";
  const guest = ready && !wallet;
  const track: TrackId | null = isStudent ? (isTrack(wallet?.track) ? (wallet!.track as TrackId) : null) : guest ? local : null;
  const suggested = isStudent ? trackForBand(wallet?.ageBand) : null;

  const setTrack = useCallback(
    async (id: TrackId) => {
      if (isStudent && wallet) {
        const { error } = await createClient().rpc("set_student_profile", { p_student: wallet.id, p_track: id });
        if (error) throw new Error(error.message);
        notifyWallet();
        return;
      }
      try {
        window.localStorage.setItem(KEY, id);
      } catch {
        /* sin almacenamiento */
      }
      setLocal(id);
    },
    [isStudent, wallet],
  );

  return { track, suggested, ready, canChoose: isStudent || guest, setTrack };
}
