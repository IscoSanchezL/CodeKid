// Lógica de la API familiar (CodeKid 2.0 · Fase 3). Pura: no importa nada de Supabase; el acceso a datos y a la criptografía
// llega por «puertos» (Store y Crypto) para poder probarla sin red. index.ts la conecta a Supabase.
//
// Acciones (siempre con la sesión de un ADULTO; los menores nunca llaman aquí con su propia sesión):
//   list-children                                    -> hijos de la familia (activos y archivados)
//   add-child     { name, ageBand, track?, withPin? } -> crea el perfil del hijo (y su PIN si se pide; se muestra una sola vez)
//   update-child  { childId, name?, ageBand?, track? }
//   set-pin       { childId, mode: "random" | "none" }
//   archive-child { childId } / restore-child { childId }   (nunca se borra el progreso)
//   child-session { childId, pin? }                  -> sesión del hijo para jugar en este dispositivo

export const AGE_BANDS = ["7-8", "9-12", "13-16"] as const;
export const TRACKS = ["explorers", "creators", "innovators"] as const;
export type AgeBand = (typeof AGE_BANDS)[number];
export type Track = (typeof TRACKS)[number];

/** Límites de la cuenta familiar. En la Fase 5 los decide el plan (entitlements); hasta entonces, un valor fijo y prudente. */
export const FAMILY_LIMITS = { maxActiveChildren: 5 };
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 2;

export type ChildRow = {
  id: string;
  name: string;
  avatar: Record<string, string>;
  ageBand: AgeBand | null;
  track: Track | null;
  linkStatus: "active" | "archived";
  hasPin: boolean;
  pinHash: string | null;
  failedCount: number;
  lockedUntil: string | null;
};

export interface Store {
  getUser(token: string): Promise<{ id: string } | null>;
  getRole(userId: string): Promise<string | null>;
  /** Familias donde la persona es dueña o acudiente activa. */
  familyIdsOf(userId: string): Promise<string[]>;
  createFamily(userId: string): Promise<string>;
  listChildren(familyId: string): Promise<ChildRow[]>;
  getChild(familyId: string, childId: string): Promise<ChildRow | null>;
  createChild(a: { familyId: string; createdBy: string; name: string; ageBand: AgeBand; track: Track; pinHash: string | null }): Promise<string>;
  updateChild(childId: string, patch: { name?: string; ageBand?: AgeBand; track?: Track }): Promise<void>;
  setLinkStatus(familyId: string, childId: string, status: "active" | "archived"): Promise<void>;
  setPinHash(childId: string, hash: string | null): Promise<void>;
  registerFailure(childId: string, failedCount: number, lockUntil: string | null): Promise<void>;
  clearFailures(childId: string): Promise<void>;
  signInChild(childId: string): Promise<{ access_token: string; refresh_token: string }>;
}

export interface Crypto {
  randomPin(): string;
  hashPin(pin: string): Promise<string>;
  verifyPin(pin: string, hash: string): Promise<boolean>;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

const defaultTrack = (band: AgeBand): Track => (band === "7-8" ? "explorers" : band === "9-12" ? "creators" : "innovators");

const cleanName = (v: unknown): string => {
  const name = String(v ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 30) throw new HttpError(400, "El nombre debe tener entre 1 y 30 caracteres");
  return name.length < 2 ? `${name}.` : name;
};
const cleanBand = (v: unknown): AgeBand => {
  if (!AGE_BANDS.includes(v as AgeBand)) throw new HttpError(400, "Elige la edad del niño o la niña");
  return v as AgeBand;
};
const cleanTrack = (v: unknown, fallback: Track): Track => {
  if (v === undefined || v === null || v === "") return fallback;
  if (!TRACKS.includes(v as Track)) throw new HttpError(400, "Nivel no válido");
  return v as Track;
};

const publicChild = (c: ChildRow) => ({
  id: c.id,
  name: c.name,
  avatar: c.avatar,
  ageBand: c.ageBand,
  track: c.track,
  status: c.linkStatus,
  hasPin: c.hasPin,
});

async function requireAdult(token: string | null, store: Store): Promise<string> {
  if (!token) throw new HttpError(401, "Inicia sesión");
  const user = await store.getUser(token);
  if (!user) throw new HttpError(401, "Inicia sesión");
  const role = await store.getRole(user.id);
  if (!role || role === "student") throw new HttpError(403, "Solo una persona adulta puede gestionar una familia");
  return user.id;
}

async function familyOf(userId: string, store: Store, create: boolean): Promise<string> {
  const ids = await store.familyIdsOf(userId);
  if (ids[0]) return ids[0];
  if (!create) throw new HttpError(404, "Todavía no hay una familia. Añade a tu primer hijo.");
  return store.createFamily(userId);
}

async function requireChild(familyId: string, childId: unknown, store: Store): Promise<ChildRow> {
  if (typeof childId !== "string" || !/^[0-9a-f-]{36}$/i.test(childId)) throw new HttpError(400, "Falta el perfil");
  const child = await store.getChild(familyId, childId);
  if (!child) throw new HttpError(404, "Perfil no encontrado"); // misma respuesta si no existe o es de otra familia
  return child;
}

export async function handle(
  body: Record<string, unknown>,
  token: string | null,
  store: Store,
  crypto: Crypto,
  now: Date = new Date(),
): Promise<Record<string, unknown>> {
  const userId = await requireAdult(token, store);

  switch (body.action) {
    case "list-children": {
      const ids = await store.familyIdsOf(userId);
      if (!ids[0]) return { children: [] };
      return { children: (await store.listChildren(ids[0])).map(publicChild) };
    }

    case "add-child": {
      const name = cleanName(body.name);
      const ageBand = cleanBand(body.ageBand);
      const track = cleanTrack(body.track, defaultTrack(ageBand));
      const familyId = await familyOf(userId, store, true);
      const active = (await store.listChildren(familyId)).filter((c) => c.linkStatus === "active").length;
      if (active >= FAMILY_LIMITS.maxActiveChildren) {
        throw new HttpError(409, `Esta familia ya tiene ${FAMILY_LIMITS.maxActiveChildren} perfiles activos`, { limit: FAMILY_LIMITS.maxActiveChildren });
      }
      const pin = body.withPin === true ? crypto.randomPin() : undefined;
      const id = await store.createChild({
        familyId,
        createdBy: userId,
        name,
        ageBand,
        track,
        pinHash: pin ? await crypto.hashPin(pin) : null,
      });
      return { child: { id, name, ageBand, track, status: "active", hasPin: Boolean(pin), avatar: {} }, ...(pin ? { pin } : {}) };
    }

    case "update-child": {
      const familyId = await familyOf(userId, store, false);
      const child = await requireChild(familyId, body.childId, store);
      const patch: { name?: string; ageBand?: AgeBand; track?: Track } = {};
      if (body.name !== undefined) patch.name = cleanName(body.name);
      if (body.ageBand !== undefined) patch.ageBand = cleanBand(body.ageBand);
      if (body.track !== undefined) patch.track = cleanTrack(body.track, child.track ?? defaultTrack(patch.ageBand ?? child.ageBand ?? "9-12"));
      await store.updateChild(child.id, patch);
      return { ok: true };
    }

    case "set-pin": {
      const familyId = await familyOf(userId, store, false);
      const child = await requireChild(familyId, body.childId, store);
      const pin = body.mode === "random" ? crypto.randomPin() : undefined;
      await store.setPinHash(child.id, pin ? await crypto.hashPin(pin) : null);
      await store.clearFailures(child.id);
      return { pin: pin ?? null };
    }

    case "archive-child":
    case "restore-child": {
      const familyId = await familyOf(userId, store, false);
      const child = await requireChild(familyId, body.childId, store);
      if (body.action === "restore-child") {
        const active = (await store.listChildren(familyId)).filter((c) => c.linkStatus === "active").length;
        if (active >= FAMILY_LIMITS.maxActiveChildren) throw new HttpError(409, `Esta familia ya tiene ${FAMILY_LIMITS.maxActiveChildren} perfiles activos`);
      }
      await store.setLinkStatus(familyId, child.id, body.action === "restore-child" ? "active" : "archived");
      return { ok: true };
    }

    case "child-session": {
      const familyId = await familyOf(userId, store, false);
      const child = await requireChild(familyId, body.childId, store);
      if (child.linkStatus !== "active") throw new HttpError(403, "Este perfil está archivado");
      if (child.lockedUntil && new Date(child.lockedUntil) > now) {
        throw new HttpError(429, "Demasiados intentos. Espera un par de minutos y vuelve a probar.");
      }
      if (child.pinHash) {
        const pin = String(body.pin ?? "");
        if (!pin) throw new HttpError(401, "Escribe el PIN", { needs: "pin" });
        if (!/^\d{4}$/.test(pin) || !(await crypto.verifyPin(pin, child.pinHash))) {
          const failed = child.failedCount + 1;
          const lock = failed >= MAX_FAILED;
          await store.registerFailure(child.id, lock ? 0 : failed, lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() : null);
          throw new HttpError(401, lock ? "PIN incorrecto. Espera un par de minutos." : "PIN incorrecto", { needs: "pin" });
        }
      }
      if (child.failedCount > 0 || child.lockedUntil) await store.clearFailures(child.id);
      const session = await store.signInChild(child.id);
      return { session, child: { id: child.id, name: child.name } };
    }

    default:
      throw new HttpError(400, "Acción desconocida");
  }
}
