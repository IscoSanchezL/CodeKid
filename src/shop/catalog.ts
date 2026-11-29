/**
 * Catálogo de la tienda. Los precios son los de la base de datos (tabla shop_items):
 * un test comprueba que esta lista y la migración 0007 coinciden.
 */
export type Slot = "color" | "hat" | "glasses" | "neck" | "suit" | "pack" | "gear" | "pet" | "fx";
export type Rarity = "comun" | "raro" | "epico" | "legendario";
export type ShopItem = { id: string; slot: Slot; name: string; rarity: Rarity; price: number };

export const SLOTS: { slot: Slot; label: string; icon: string }[] = [
  { slot: "suit", label: "Trajes", icon: "🦸" },
  { slot: "color", label: "Colores", icon: "🎨" },
  { slot: "hat", label: "Sombreros", icon: "🎩" },
  { slot: "glasses", label: "Gafas", icon: "🕶️" },
  { slot: "neck", label: "Accesorios", icon: "🧣" },
  { slot: "pack", label: "Mochilas", icon: "🎒" },
  { slot: "gear", label: "En la mano", icon: "🪄" },
  { slot: "pet", label: "Mascotas", icon: "🐾" },
  { slot: "fx", label: "Efectos", icon: "✨" },
];

/** Clave con la que cada ranura se guarda en profiles.avatar. */
export const SLOT_KEY: Record<Slot, "variant" | "hat" | "glasses" | "neck" | "suit" | "pack" | "gear" | "pet" | "fx"> = {
  color: "variant",
  hat: "hat",
  glasses: "glasses",
  neck: "neck",
  suit: "suit",
  pack: "pack",
  gear: "gear",
  pet: "pet",
  fx: "fx",
};

export const RARITY_LABEL: Record<Rarity, string> = { comun: "Común", raro: "Raro", epico: "Épico", legendario: "Legendario" };

export const CATALOG: ShopItem[] = [
  // colores (los dos primeros vienen gratis)
  { id: "color-cyan", slot: "color", name: "Celeste", rarity: "comun", price: 0 },
  { id: "color-green", slot: "color", name: "Menta", rarity: "comun", price: 0 },
  { id: "color-purple", slot: "color", name: "Violeta", rarity: "comun", price: 40 },
  { id: "color-orange", slot: "color", name: "Naranja", rarity: "comun", price: 40 },
  { id: "color-pink", slot: "color", name: "Chicle", rarity: "comun", price: 60 },
  { id: "color-red", slot: "color", name: "Fresa", rarity: "comun", price: 60 },
  { id: "color-rainbow", slot: "color", name: "Arcoíris", rarity: "raro", price: 150 },
  { id: "color-gold", slot: "color", name: "Dorado", rarity: "epico", price: 250 },
  // sombreros
  { id: "hat-flower", slot: "hat", name: "Flor", rarity: "comun", price: 30 },
  { id: "hat-cap", slot: "hat", name: "Gorra", rarity: "comun", price: 30 },
  { id: "hat-chef", slot: "hat", name: "Gorro de chef", rarity: "comun", price: 40 },
  { id: "hat-antenna", slot: "hat", name: "Antenas", rarity: "comun", price: 50 },
  { id: "hat-cowboy", slot: "hat", name: "Vaquero", rarity: "comun", price: 60 },
  { id: "hat-top", slot: "hat", name: "Sombrero de copa", rarity: "comun", price: 80 },
  { id: "hat-pirate", slot: "hat", name: "Pirata", rarity: "raro", price: 90 },
  { id: "hat-wizard", slot: "hat", name: "Gorro de mago", rarity: "raro", price: 100 },
  { id: "hat-astro", slot: "hat", name: "Casco espacial", rarity: "raro", price: 150 },
  { id: "hat-crown", slot: "hat", name: "Corona", rarity: "epico", price: 200 },
  // gafas
  { id: "gl-round", slot: "glasses", name: "Gafas redondas", rarity: "comun", price: 30 },
  { id: "gl-sun", slot: "glasses", name: "Gafas de sol", rarity: "comun", price: 50 },
  { id: "gl-heart", slot: "glasses", name: "Corazones", rarity: "comun", price: 60 },
  { id: "gl-monocle", slot: "glasses", name: "Monóculo", rarity: "comun", price: 70 },
  { id: "gl-nerd", slot: "glasses", name: "Visor de programador", rarity: "raro", price: 80 },
  { id: "gl-star", slot: "glasses", name: "Estrellas", rarity: "raro", price: 120 },
  // accesorios
  { id: "neck-bow", slot: "neck", name: "Corbatín", rarity: "comun", price: 30 },
  { id: "neck-scarf", slot: "neck", name: "Bufanda", rarity: "comun", price: 50 },
  { id: "neck-medal", slot: "neck", name: "Medalla", rarity: "comun", price: 70 },
  { id: "neck-cape", slot: "neck", name: "Capa de héroe", rarity: "raro", price: 120 },
  { id: "neck-wings", slot: "neck", name: "Alas", rarity: "epico", price: 220 },
  // ampliación (migración 0011)
  { id: "color-teal", slot: "color", name: "Turquesa", rarity: "comun", price: 60 },
  { id: "color-lime", slot: "color", name: "Lima", rarity: "comun", price: 60 },
  { id: "color-coral", slot: "color", name: "Coral", rarity: "comun", price: 60 },
  { id: "color-navy", slot: "color", name: "Azul noche", rarity: "comun", price: 80 },
  { id: "color-graphite", slot: "color", name: "Grafito", rarity: "raro", price: 120 },
  { id: "color-silver", slot: "color", name: "Plata", rarity: "raro", price: 140 },
  { id: "color-galaxy", slot: "color", name: "Galaxia", rarity: "epico", price: 300 },
  { id: "hat-beanie", slot: "hat", name: "Gorro de lana", rarity: "comun", price: 40 },
  { id: "hat-party", slot: "hat", name: "Gorro de fiesta", rarity: "comun", price: 40 },
  { id: "hat-bear", slot: "hat", name: "Orejas de oso", rarity: "comun", price: 50 },
  { id: "hat-cat", slot: "hat", name: "Orejas de gato", rarity: "comun", price: 50 },
  { id: "hat-straw", slot: "hat", name: "Sombrero de paja", rarity: "comun", price: 50 },
  { id: "hat-bunny", slot: "hat", name: "Orejas de conejo", rarity: "comun", price: 60 },
  { id: "hat-santa", slot: "hat", name: "Gorro navideño", rarity: "raro", price: 90 },
  { id: "hat-propeller", slot: "hat", name: "Gorro de hélice", rarity: "raro", price: 110 },
  { id: "hat-viking", slot: "hat", name: "Casco vikingo", rarity: "raro", price: 130 },
  { id: "hat-knight", slot: "hat", name: "Casco de caballero", rarity: "epico", price: 220 },
  { id: "hat-halo", slot: "hat", name: "Aureola", rarity: "epico", price: 260 },
  { id: "gl-3d", slot: "glasses", name: "Gafas 3D", rarity: "comun", price: 50 },
  { id: "gl-hex", slot: "glasses", name: "Gafas hexagonales", rarity: "comun", price: 60 },
  { id: "gl-cat", slot: "glasses", name: "Gafas de gato", rarity: "comun", price: 70 },
  { id: "gl-goggles", slot: "glasses", name: "Gafas de aviador", rarity: "raro", price: 100 },
  { id: "gl-pixel", slot: "glasses", name: "Gafas pixeladas", rarity: "raro", price: 130 },
  { id: "gl-visor", slot: "glasses", name: "Visor del futuro", rarity: "epico", price: 200 },
  { id: "neck-tie", slot: "neck", name: "Corbata", rarity: "comun", price: 40 },
  { id: "neck-bandana", slot: "neck", name: "Pañuelo", rarity: "comun", price: 40 },
  { id: "neck-bell", slot: "neck", name: "Cascabel", rarity: "comun", price: 50 },
  { id: "neck-lei", slot: "neck", name: "Collar de flores", rarity: "comun", price: 60 },
  { id: "neck-pearls", slot: "neck", name: "Perlas", rarity: "raro", price: 100 },
  { id: "neck-chain", slot: "neck", name: "Cadena dorada", rarity: "raro", price: 140 },
  { id: "neck-starscarf", slot: "neck", name: "Bufanda de estrellas", rarity: "epico", price: 200 },
  { id: "suit-inventor", slot: "suit", name: "Traje de inventor", rarity: "epico", price: 300 },
  { id: "suit-astro", slot: "suit", name: "Traje de astronauta", rarity: "epico", price: 320 },
  { id: "suit-ninja", slot: "suit", name: "Traje de ninja", rarity: "epico", price: 320 },
  { id: "suit-hero", slot: "suit", name: "Traje de héroe", rarity: "legendario", price: 480 },
  { id: "suit-wizard", slot: "suit", name: "Túnica de mago", rarity: "legendario", price: 480 },
  { id: "pack-school", slot: "pack", name: "Mochila escolar", rarity: "comun", price: 70 },
  { id: "pack-explorer", slot: "pack", name: "Mochila de explorador", rarity: "comun", price: 90 },
  { id: "pack-jet", slot: "pack", name: "Jetpack", rarity: "raro", price: 180 },
  { id: "pack-butterfly", slot: "pack", name: "Alas de mariposa", rarity: "epico", price: 260 },
  { id: "pack-dragon", slot: "pack", name: "Alas de dragón", rarity: "legendario", price: 450 },
  { id: "gear-flag", slot: "gear", name: "Bandera", rarity: "comun", price: 40 },
  { id: "gear-balloon", slot: "gear", name: "Globo", rarity: "comun", price: 40 },
  { id: "gear-headphones", slot: "gear", name: "Auriculares", rarity: "comun", price: 80 },
  { id: "gear-lantern", slot: "gear", name: "Farol mágico", rarity: "raro", price: 100 },
  { id: "gear-wand", slot: "gear", name: "Varita estelar", rarity: "raro", price: 140 },
  { id: "gear-sword", slot: "gear", name: "Espada de luz", rarity: "epico", price: 240 },
  { id: "pet-frog", slot: "pet", name: "Rana astronauta", rarity: "raro", price: 160 },
  { id: "pet-panda", slot: "pet", name: "Panda astronauta", rarity: "raro", price: 160 },
  { id: "pet-bee", slot: "pet", name: "Abeja astronauta", rarity: "raro", price: 160 },
  { id: "pet-flamingo", slot: "pet", name: "Flamenco astronauta", rarity: "raro", price: 170 },
  { id: "pet-drone", slot: "pet", name: "Dron amigo", rarity: "epico", price: 220 },
  { id: "pet-star", slot: "pet", name: "Estrellita", rarity: "epico", price: 240 },
  { id: "pet-cloud", slot: "pet", name: "Nubecita", rarity: "epico", price: 250 },
  { id: "fx-sparkle", slot: "fx", name: "Destellos", rarity: "comun", price: 80 },
  { id: "fx-hearts", slot: "fx", name: "Corazones flotantes", rarity: "raro", price: 120 },
  { id: "fx-bubbles", slot: "fx", name: "Burbujas", rarity: "raro", price: 120 },
  { id: "fx-snow", slot: "fx", name: "Nieve", rarity: "raro", price: 140 },
  { id: "fx-notes", slot: "fx", name: "Notas musicales", rarity: "raro", price: 150 },
  { id: "fx-flame", slot: "fx", name: "Llamas", rarity: "epico", price: 230 },
  { id: "fx-rainbow", slot: "fx", name: "Arcoíris orbital", rarity: "legendario", price: 400 },
];

export const itemById = (id: string) => CATALOG.find((i) => i.id === id);
/** Artículos de una ranura, de los más baratos a los más caros. */
export const itemsOf = (slot: Slot) => CATALOG.filter((i) => i.slot === slot).sort((a, b) => a.price - b.price);
export const isFree = (id: string) => (itemById(id)?.price ?? 1) === 0;
