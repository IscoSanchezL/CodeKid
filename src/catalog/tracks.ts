/** Los tres niveles educativos de CodeKid. La edad solo SUGIERE el nivel; la familia o el docente pueden elegir otro. */
export type TrackId = "explorers" | "creators" | "innovators";
export const TRACK_IDS: TrackId[] = ["explorers", "creators", "innovators"];

export type TrackInfo = {
  id: TrackId;
  ageMin: number;
  ageMax: number;
  /** Franja de edad que guarda el perfil (profiles.age_band). */
  band: "7-8" | "9-12" | "13-16";
  /** Color propio del nivel (identidad visual). */
  accent: string;
};

export const TRACKS: Record<TrackId, TrackInfo> = {
  explorers: { id: "explorers", ageMin: 7, ageMax: 8, band: "7-8", accent: "#22d3ee" },
  creators: { id: "creators", ageMin: 9, ageMax: 12, band: "9-12", accent: "#ffbd32" },
  innovators: { id: "innovators", ageMin: 13, ageMax: 16, band: "13-16", accent: "#8b5cff" },
};

export const trackForAge = (age: number): TrackId => (age <= 8 ? "explorers" : age <= 12 ? "creators" : "innovators");
export const trackForBand = (band: string | null | undefined): TrackId | null =>
  band === "7-8" ? "explorers" : band === "9-12" ? "creators" : band === "13-16" ? "innovators" : null;
export const isTrack = (v: unknown): v is TrackId => v === "explorers" || v === "creators" || v === "innovators";
