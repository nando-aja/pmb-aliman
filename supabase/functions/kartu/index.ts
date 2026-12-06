// POST { token } -> { nama, no_reg, jenis_kelamin, gelombang, status, foto }
// foto = tautan sementara (10 menit) ke pas foto unggahan, atau null bila tidak ada.
// Galat generik 404 untuk token tidak dikenal. Dibatasi per IP hanya untuk tebakan yang gagal.
import { clientIp, db, cors } from "../_shared/util.ts";
const { json, preflight } = cors("ORIGIN_PUBLIK");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);
  const ip = clientIp(req);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }

  const { data: gagal } = await db.rpc("hitung_percobaan", { p_key: `kartu:${ip}` });
  if ((gagal ?? 0) >= 20) return json({ error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." }, 429);

  const token = String(b.token ?? "");
  const { data } = /^[A-Za-z0-9_-]{20,40}$/.test(token)
    ? await db.rpc("ambil_kartu", { p_token: token })
    : { data: null };
  if (!data) {
    await db.rpc("catat_percobaan", { p_key: `kartu:${ip}` });
    return json({ error: "Kartu tidak ditemukan atau sudah tidak berlaku." }, 404);
  }

  // Pas foto untuk kartu. Gagal mengambil foto tidak boleh menggagalkan kartu.
  let foto: string | null = null;
  try {
    const { data: p } = await db.from("pendaftar").select("id").eq("kartu_token", token).maybeSingle();
    if (p) {
      const { data: bk } = await db.from("berkas").select("path").eq("pendaftar_id", p.id).eq("jenis", "pasfoto").maybeSingle();
      if (bk) {
        const { data: u } = await db.storage.from("berkas").createSignedUrl(bk.path, 600);
        foto = u?.signedUrl ?? null;
      }
    }
  } catch (e) { console.error("kartu foto", e); }
  return json({ ...data, foto });
});
