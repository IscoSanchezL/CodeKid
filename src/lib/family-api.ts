import { ApiError, type Needs } from "@/lib/class-api";
import { createClient } from "@/lib/supabase/client";

export type AgeBand = "7-8" | "9-12" | "13-16";
export type TrackId = "explorers" | "creators" | "innovators";
export type Child = {
  id: string;
  name: string;
  avatar: Record<string, string>;
  ageBand: AgeBand | null;
  track: TrackId | null;
  status: "active" | "archived";
  hasPin: boolean;
};

/** Llama a la Edge Function `family-api` con la sesión del adulto. */
export async function callFamilyApi<T>(body: Record<string, unknown>): Promise<T> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError("Inicia sesión", 401);
  let res: Response;
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/family-api`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("No hay conexión. Revisa tu internet e inténtalo de nuevo.", 0);
  }
  const payload = (await res.json().catch(() => ({}))) as { error?: string; needs?: Needs };
  if (!res.ok) throw new ApiError(payload.error ?? "Algo salió mal", res.status, payload.needs);
  return payload as T;
}
