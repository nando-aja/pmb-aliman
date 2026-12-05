import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

// Setiap fungsi hanya menerima asal (origin) domainnya sendiri.
// ORIGIN_PUBLIK untuk register/peserta, ORIGIN_ADMIN untuk admin-berkas.
export function cors(envNama: "ORIGIN_PUBLIK" | "ORIGIN_ADMIN") {
  const h = {
    "Access-Control-Allow-Origin": Deno.env.get(envNama) ?? "",
    "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  return {
    json: (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" },
      }),
    preflight: () => new Response(null, { status: 204, headers: h }),
  };
}
export const clientIp = (req: Request) =>
  req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const body = new URLSearchParams({ secret: Deno.env.get("TURNSTILE_SECRET")!, response: token, remoteip: ip });
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const d = await r.json().catch(() => ({}));
  return d.success === true;
}

// Alfabet tanpa karakter yang mirip (0/O, 1/I/L)
const ALFABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function acak(panjang: number, abjad = ALFABET) {
  const b = crypto.getRandomValues(new Uint32Array(panjang));
  return Array.from(b, (x) => abjad[x % abjad.length]).join("");
}
export const noRegBaru = () => `PMB-${acak(3)}${acak(3, "23456789")}`;
export const pinBaru = () => acak(6, "0123456789");

// ---------- Autentikasi staf (dipakai admin-berkas dan admin-aksi) ----------
// Syarat: JWT valid + sesi MFA (aal2) + terdaftar di tabel staff.
export type Staf = { id: string; role: string };
export type GalatStaf = { galat: string; status: number };
export const gagalStaf = (x: Staf | GalatStaf): x is GalatStaf => "galat" in x;

export async function authStaf(req: Request): Promise<Staf | GalatStaf> {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  if (!jwt) return { galat: "Tidak terautentikasi", status: 401 };
  const { data: u, error } = await db.auth.getUser(jwt);
  if (error || !u.user) return { galat: "Tidak terautentikasi", status: 401 };

  // JWT sudah diverifikasi oleh getUser; baca klaim aal dari payload
  let aal = "";
  try {
    const seg = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    aal = JSON.parse(atob(seg.padEnd(Math.ceil(seg.length / 4) * 4, "="))).aal ?? "";
  } catch { /* payload rusak: dianggap bukan aal2 */ }
  if (aal !== "aal2") return { galat: "MFA diperlukan", status: 403 };

  const { data: role } = await db.rpc("peran_staf", { p_user: u.user.id });
  if (!role) return { galat: "Bukan staf", status: 403 };
  return { id: u.user.id, role };
}
