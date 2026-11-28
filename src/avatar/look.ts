import { variantFor } from "@/components/game/fuzzy-avatar";
import type { FuzzyVariant } from "@/components/game/fuzzy";

/**
 * FUENTE ÚNICA del aspecto del personaje. Todo lo que dibuja a Fuzzy en 3D (mapa, tienda, escenas) recibe un `Look`
 * que sale de `lookFromAvatar(profiles.avatar)`: nadie vuelve a interpretar el avatar por su cuenta.
 *
 * Retrocompatible: un avatar antiguo (solo variant/hat/glasses/neck) da un Look válido; los ids desconocidos se ignoran,
 * así que se pueden añadir artículos nuevos a la base de datos sin que ninguna pantalla se rompa.
 */
export type SuitId = "astro" | "ninja";
export type PackId = "explorer";
export type GearId = "headphones";
export type PetId = "p_frog" | "p_panda" | "p_bee";

export type Look = {
  variant: FuzzyVariant;
  /** Traje completo: cambia la silueta y sustituye al color. */
  suit?: SuitId | null;
  pack?: PackId | null;
  gear?: GearId | null;
  pet?: PetId | null;
  /** Artículos de la tienda actual (ids de src/shop/catalog.ts). */
  hat?: string | null;
  glasses?: string | null;
  neck?: string | null;
};

/** Ids guardados en profiles.avatar → ids internos del 3D. Añadir un traje nuevo = una línea aquí (y su modelo). */
export const SUIT_ITEMS: Record<string, SuitId> = { "suit-astro": "astro", "suit-ninja": "ninja" };
export const PACK_ITEMS: Record<string, PackId> = { "pack-explorer": "explorer" };
export const GEAR_ITEMS: Record<string, GearId> = { "gear-headphones": "headphones" };
export const PET_ITEMS: Record<string, PetId> = { "pet-frog": "p_frog", "pet-panda": "p_panda", "pet-bee": "p_bee" };

const VARIANTS: FuzzyVariant[] = ["cyan", "purple", "orange", "green", "rainbow", "pink", "red", "gold"];
const pick = <T extends string>(table: Record<string, T>, id: string | undefined): T | null => (id && table[id]) || null;

export type AvatarJson = Record<string, string> | null | undefined;

export function lookFromAvatar(avatar: AvatarJson, key = "x"): Look {
  const v = avatar?.variant as FuzzyVariant | undefined;
  return {
    variant: v && VARIANTS.includes(v) ? v : variantFor(key),
    suit: pick(SUIT_ITEMS, avatar?.suit),
    pack: pick(PACK_ITEMS, avatar?.pack),
    gear: pick(GEAR_ITEMS, avatar?.gear),
    pet: pick(PET_ITEMS, avatar?.pet),
    hat: avatar?.hat ?? null,
    glasses: avatar?.glasses ?? null,
    neck: avatar?.neck ?? null,
  };
}

/** Clave estable para detectar cambios reales (evita reconstruir el personaje por un objeto nuevo igual al anterior). */
export const lookKey = (l: Look) => [l.variant, l.suit, l.pack, l.gear, l.pet, l.hat, l.glasses, l.neck].map((x) => x ?? "").join("|");

/**
 * Solo para demostraciones locales (`?avatarDemo=astro,explorer,p_frog`): permite ver un traje que todavía no se vende.
 * No guarda nada y solo funciona en localhost.
 */
export function parseDemo(raw: string | null | undefined, base: Look): Look {
  if (!raw) return base;
  const out: Look = { ...base };
  for (const tok of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [k, v] = tok.includes(":") ? tok.split(":") : ["", tok];
    if (k === "variant" && VARIANTS.includes(v as FuzzyVariant)) out.variant = v as FuzzyVariant;
    else if (k === "hat" || k === "glasses" || k === "neck") out[k] = v;
    else if (v === "astro" || v === "ninja") out.suit = v;
    else if (v === "explorer") out.pack = v;
    else if (v === "headphones") out.gear = v;
    else if (v === "p_frog" || v === "p_panda" || v === "p_bee") out.pet = v;
  }
  return out;
}

/** Prueba un artículo de la tienda actual sobre un aspecto (no guarda nada). */
export function applyItem(look: Look, slot: "color" | "hat" | "glasses" | "neck", id: string | null): Look {
  if (slot === "color") return id ? { ...look, variant: id.replace(/^color-/, "") as FuzzyVariant } : look;
  return { ...look, [slot]: id };
}
