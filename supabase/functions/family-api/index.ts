// API familiar de CodeKid (Edge Function de Supabase). La lógica está en handler.ts; aquí solo se conecta a Supabase.
// Los perfiles infantiles son usuarios de Auth con correo sintético y contraseña derivada con HMAC de la clave de servicio
// (igual que los alumnos de clase): el niño no tiene correo ni contraseña propios.
import { createClient } from "npm:@supabase/supabase-js@2";
import { handle, HttpError, type ChildRow, type Crypto, type Store } from "./handler.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(SUPABASE_URL, SERVICE_KEY, opts);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const enc = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b instanceof Uint8Array ? b.buffer : b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => new Uint8Array(h.match(/../g)?.map((x) => parseInt(x, 16)) ?? []);

async function derivePassword(userId: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(SERVICE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(`codekid-student:${userId}`)));
}
async function pbkdf2(pin: string, salt: Uint8Array): Promise<string> {
  const base = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  return toHex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 }, base, 256));
}
const cryptoPort: Crypto = {
  randomPin: () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0"),
  async hashPin(pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return `v1$${toHex(salt)}$${await pbkdf2(pin, salt)}`;
  },
  async verifyPin(pin, stored) {
    const [, saltHex, hash] = stored.split("$");
    if (!saltHex || !hash) return false;
    const candidate = await pbkdf2(pin, fromHex(saltHex));
    if (candidate.length !== hash.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
    return diff === 0;
  },
};

type Raw = Record<string, unknown>;
async function childrenOf(familyId: string, only?: string): Promise<ChildRow[]> {
  let q = admin.from("account_students").select("student_id, status").eq("account_id", familyId).eq("relation", "child");
  if (only) q = q.eq("student_id", only);
  const { data: links } = await q;
  const ids = (links ?? []).map((l: Raw) => l.student_id as string);
  if (!ids.length) return [];
  const [{ data: profiles }, { data: creds }] = await Promise.all([
    admin.from("profiles").select("id, display_name, avatar, age_band, track").in("id", ids),
    admin.from("student_credentials").select("student_id, pin_hash, failed_count, locked_until").in("student_id", ids),
  ]);
  return (links ?? [])
    .map((l: Raw) => {
      const p = (profiles ?? []).find((x: Raw) => x.id === l.student_id) as Raw | undefined;
      const c = (creds ?? []).find((x: Raw) => x.student_id === l.student_id) as Raw | undefined;
      if (!p) return null;
      return {
        id: p.id as string,
        name: p.display_name as string,
        avatar: (p.avatar as Record<string, string> | null) ?? {},
        ageBand: (p.age_band as ChildRow["ageBand"]) ?? null,
        track: (p.track as ChildRow["track"]) ?? null,
        linkStatus: l.status as "active" | "archived",
        hasPin: Boolean(c?.pin_hash),
        pinHash: (c?.pin_hash as string | null) ?? null,
        failedCount: (c?.failed_count as number) ?? 0,
        lockedUntil: (c?.locked_until as string | null) ?? null,
      } satisfies ChildRow;
    })
    .filter((x): x is ChildRow => x !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

const store: Store = {
  async getUser(token) {
    const anon = createClient(SUPABASE_URL, ANON_KEY, opts);
    const { data, error } = await anon.auth.getUser(token);
    return error || !data.user ? null : { id: data.user.id };
  },
  async getRole(userId) {
    const { data } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle();
    return (data?.role as string | undefined) ?? null;
  },
  async familyIdsOf(userId) {
    const { data } = await admin
      .from("account_members")
      .select("account_id, member_role, accounts!inner(kind, status)")
      .eq("user_id", userId)
      .eq("status", "active")
      .in("member_role", ["owner", "guardian"]);
    return (data ?? [])
      .filter((r: Raw) => (r.accounts as Raw).kind === "family" && (r.accounts as Raw).status === "active")
      .map((r: Raw) => r.account_id as string);
  },
  async createFamily(userId) {
    const { data: p } = await admin.from("profiles").select("display_name").eq("id", userId).maybeSingle();
    const { data: acc, error } = await admin
      .from("accounts")
      .insert({ kind: "family", name: `Familia ${p?.display_name ?? ""}`.trim().slice(0, 80), created_by: userId })
      .select("id")
      .single();
    if (error || !acc) throw new HttpError(500, "No se pudo crear la familia");
    const { error: e2 } = await admin.from("account_members").insert({ account_id: acc.id, user_id: userId, member_role: "owner" });
    if (e2) {
      await admin.from("accounts").delete().eq("id", acc.id);
      throw new HttpError(500, "No se pudo crear la familia");
    }
    return acc.id as string;
  },
  listChildren: (familyId) => childrenOf(familyId),
  async getChild(familyId, childId) {
    return (await childrenOf(familyId, childId))[0] ?? null;
  },
  async createChild({ familyId, createdBy, name, ageBand, track, pinHash }) {
    const email = `${crypto.randomUUID()}@students.codekid.invalid`;
    const { data: made, error } = await admin.auth.admin.createUser({
      email,
      password: crypto.randomUUID() + crypto.randomUUID(),
      email_confirm: true,
      user_metadata: { display_name: name, role: "student" },
    });
    if (error || !made.user) throw new HttpError(500, "No se pudo crear el perfil");
    const id = made.user.id;
    try {
      await admin.auth.admin.updateUserById(id, { password: await derivePassword(id) });
      const r1 = await admin.from("profiles").update({ age_band: ageBand, track }).eq("id", id);
      const r2 = await admin.from("student_credentials").insert({ student_id: id, login_email: email, pin_hash: pinHash, created_by: createdBy });
      const r3 = await admin.from("account_students").insert({ account_id: familyId, student_id: id, relation: "child" });
      if (r1.error || r2.error || r3.error) throw new Error("db");
      return id;
    } catch {
      await admin.auth.admin.deleteUser(id); // no dejar cuentas a medias
      throw new HttpError(500, "No se pudo completar el alta");
    }
  },
  async updateChild(childId, patch) {
    const update: Raw = {};
    if (patch.name) update.display_name = patch.name;
    if (patch.ageBand) update.age_band = patch.ageBand;
    if (patch.track) update.track = patch.track;
    if (Object.keys(update).length) await admin.from("profiles").update(update).eq("id", childId);
  },
  async setLinkStatus(familyId, childId, status) {
    await admin
      .from("account_students")
      .update({ status, until: status === "archived" ? new Date().toISOString() : null })
      .eq("account_id", familyId)
      .eq("student_id", childId)
      .eq("relation", "child");
    await admin.from("profiles").update({ status: status === "archived" ? "archived" : "active" }).eq("id", childId);
  },
  async setPinHash(childId, hash) {
    await admin.from("student_credentials").update({ pin_hash: hash }).eq("student_id", childId);
  },
  async registerFailure(childId, failedCount, lockUntil) {
    await admin.from("student_credentials").update({ failed_count: failedCount, locked_until: lockUntil }).eq("student_id", childId);
  },
  async clearFailures(childId) {
    await admin.from("student_credentials").update({ failed_count: 0, locked_until: null }).eq("student_id", childId);
  },
  async signInChild(childId) {
    const { data: cred } = await admin.from("student_credentials").select("login_email").eq("student_id", childId).maybeSingle();
    if (!cred) throw new HttpError(500, "No se pudo iniciar la sesión");
    const anon = createClient(SUPABASE_URL, ANON_KEY, opts);
    const password = await derivePassword(childId);
    let { data, error } = await anon.auth.signInWithPassword({ email: cred.login_email as string, password });
    if (error || !data.session) {
      await admin.auth.admin.updateUserById(childId, { password }); // autorreparación, la identidad ya está verificada
      ({ data, error } = await anon.auth.signInWithPassword({ email: cred.login_email as string, password }));
    }
    if (error || !data.session) throw new HttpError(500, "No se pudo iniciar la sesión");
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "") || null;
    return json(await handle(body, token, store, cryptoPort));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
    console.error(err);
    return json({ error: "Error interno" }, 500);
  }
});
