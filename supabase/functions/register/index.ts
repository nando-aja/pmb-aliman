// POST { action:"info" } -> { dibuka, sisa_putra, sisa_putri }
// POST { turnstile, data } -> { no_reg, pin }  (PIN hanya ditampilkan SEKALI)
import { clientIp, db, noRegBaru, pinBaru, verifyTurnstile, cors } from "../_shared/util.ts";
import { galatDaftar, validasi } from "../_shared/validasi.ts";
const { json, preflight } = cors("ORIGIN_PUBLIK");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }

  if (body.action === "info") {
    const { data, error } = await db.rpc("info_publik");
    if (error) return json({ error: "Gagal memuat informasi." }, 500);
    return json(data);
  }

  const ip = clientIp(req);
  const { data: pct } = await db.rpc("catat_percobaan", { p_key: `reg:${ip}`, p_window_menit: 60 });
  if ((pct ?? 0) > 10) return json({ error: "Terlalu banyak percobaan. Coba lagi dalam 1 jam." }, 429);

  if (!(await verifyTurnstile(body.turnstile, ip))) return json({ error: "Verifikasi anti-bot gagal. Muat ulang halaman." }, 400);
  const d = body.data ?? {};
  const salah = validasi(d);
  if (salah) return json({ error: salah }, 422);

  for (let i = 0; i < 5; i++) {
    const no_reg = noRegBaru();
    const pin = pinBaru();
    const { error } = await db.rpc("daftar_baru", { p: d, p_no_reg: no_reg, p_pin: pin, p_sumber: "online", p_metode: "transfer" });
    if (!error) return json({ no_reg, pin });
    const g = galatDaftar(String(error.message));
    if (g) return json({ error: g.error }, g.status);
    if (!String(error.message).includes("duplicate")) {
      console.error("daftar_baru", error.message);
      return json({ error: "Gagal menyimpan. Periksa isian lalu coba lagi." }, 500);
    }
  }
  return json({ error: "Gagal membuat nomor registrasi. Coba lagi." }, 500);
});
