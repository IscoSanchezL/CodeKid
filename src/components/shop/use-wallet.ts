"use client";

import { useCallback, useEffect, useState } from "react";
import { flushPending } from "@/lib/pending-results";
import { loadWallet, submitResult, SubmitError, WALLET_EVENT, type Wallet } from "@/lib/wallet";

/**
 * Varias instancias del hook conviven en una página (cabecera, tienda, mapa…). Compartimos la consulta:
 * - al montar, se reutiliza una lectura de hace menos de FRESCO_MS o la que está en curso;
 * - ante WALLET_EVENT (compra, premio) se fuerza una lectura nueva, una sola aunque haya N instancias.
 */
const FRESCO_MS = 4000;
let ultima: { at: number; w: Wallet | null } | null = null;
let enCurso: Promise<Wallet | null> | null = null;
let encolada: Promise<Wallet | null> | null = null;

function leer(): Promise<Wallet | null> {
  const p = loadWallet()
    .then((w) => {
      ultima = { at: Date.now(), w };
      return w;
    })
    .finally(() => {
      if (enCurso === p) enCurso = null;
    });
  enCurso = p;
  return p;
}

function cargarCompartida(forzar: boolean): Promise<Wallet | null> {
  if (!forzar) {
    if (ultima && Date.now() - ultima.at < FRESCO_MS) return Promise.resolve(ultima.w);
    if (enCurso) return enCurso;
    return leer();
  }
  // Forzada: el dato en curso puede ser anterior al evento, así que se lee otra vez al terminar (una sola vez para todos).
  if (encolada) return encolada;
  const previa = enCurso ? enCurso.catch(() => null) : Promise.resolve(null);
  const q: Promise<Wallet | null> = previa.then(() => {
    encolada = null;
    return leer();
  });
  encolada = q;
  return q;
}

/** Quién ya reintentó resultados pendientes (una vez por sesión de página, no por instancia). */
let flushedFor: string | null = null;

/** Cartera del usuario actual (monedas, traje, inventario). Se actualiza sola al comprar o ganar. */
export function useWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ready, setReady] = useState(false);

  const load = useCallback(async (forzar: boolean) => {
    try {
      const w = await cargarCompartida(forzar);
      setWallet(w);
      // Al entrar, se reintentan los resultados que quedaron sin guardar (una vez por sesión de página)
      if (w && w.role === "student" && flushedFor !== w.id) {
        flushedFor = w.id;
        void flushPending(
          w.id,
          (p) => submitResult(p.level, p.challenge, p.program),
          (e) => e instanceof SubmitError && e.retryable,
        );
      }
    } catch {
      setWallet(null);
    } finally {
      setReady(true);
    }
  }, []);

  /** Lectura forzada (la usa quien llama a refresh a mano y el evento de cartera). */
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    void load(false);
    window.addEventListener(WALLET_EVENT, refresh);
    return () => window.removeEventListener(WALLET_EVENT, refresh);
  }, [load, refresh]);

  return { wallet, ready, refresh };
}
