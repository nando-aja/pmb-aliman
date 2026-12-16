import { config } from "../config";

export type DataPeserta = {
  no_reg: string; nama: string; jenis_kelamin: "L" | "P"; gelombang: number;
  status: string; catatan_admin: string | null; berkas: string[];
  sumber: "online" | "kantor"; kartu_token: string | null; berkas_fisik: Record<string, number>;
};
export type InfoPublik = { dibuka: boolean; sisa_putra: number | null; sisa_putri: number | null };

// Disimpan di memori saja (hilang saat tab ditutup) — tidak pernah ditulis ke storage.
export const sesi: { no_reg: string; pin: string; data: DataPeserta | null } = { no_reg: "", pin: "", data: null };

// Saat `npm run dev`, fungsi dijalankan lokal oleh server dev (dev/fungsi-lokal.ts) lewat /functions/v1.
// Di build produksi ini langsung ke Supabase seperti biasa.
const BASE_FUNGSI = import.meta.env.DEV ? "/functions/v1" : `${config.supabaseUrl}/functions/v1`;

export async function panggil<T = any>(fn: string, body: unknown, jwt?: string, headerTambahan: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`${BASE_FUNGSI}/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), ...headerTambahan },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Terjadi kesalahan. Periksa sinyal lalu coba lagi.");
  return d as T;
}

export const peserta = <T = any>(action: string, extra: object = {}) =>
  panggil<T>("peserta", { action, no_reg: sesi.no_reg, pin: sesi.pin, ...extra });

// supabase-js dimuat hanya saat diperlukan (unggah berkas & admin) agar halaman awal ringan.
let _sb: Promise<import("@supabase/supabase-js").SupabaseClient> | null = null;
export const sb = () =>
  (_sb ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(config.supabaseUrl, config.anonKey, {
      auth: { persistSession: true, storage: window.sessionStorage, autoRefreshToken: true },
    }),
  ));
