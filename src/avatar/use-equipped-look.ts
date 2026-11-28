"use client";

import { useMemo } from "react";
import { useWallet } from "@/components/shop/use-wallet";
import { lookFromAvatar, lookKey, parseDemo, type Look } from "./look";

/**
 * El personaje que el estudiante tiene EQUIPADO (profiles.avatar, el mismo dato que guarda la tienda con equip_item).
 * Es la única entrada que usan el mapa y las demás pantallas; cambia sola cuando se equipa algo (evento de cartera).
 * Sin sesión, usa el color por defecto del invitado.
 */
export function useEquippedLook(): Look {
  const { wallet } = useWallet();
  const base = lookFromAvatar(wallet?.avatar, wallet?.id ?? "invitado");
  const key = lookKey(base);
  return useMemo(() => {
    // demostración local (solo en localhost): ?avatarDemo=astro,explorer,p_frog
    if (typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname)) {
      const demo = new URLSearchParams(window.location.search).get("avatarDemo");
      if (demo) return parseDemo(demo, base);
    }
    return base;
    // `key` resume todo lo que importa de `base`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
