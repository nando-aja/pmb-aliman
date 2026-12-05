// Aksi panitia yang butuh pembuatan PIN (hanya peran super):
//  { action:"daftar_manual", data, metode_bayar } -> { id, no_reg, pin }   (pendaftar yang datang ke kantor)
//  { action:"reset_pin", pendaftar_id }           -> { no_reg, pin }       (PIN lama tidak berlaku lagi)
// PIN hanya muncul sekali di layar panitia. Jangan dikirim lewat chat: serahkan langsung ke wali yang identitasnya sudah dicocokkan.
import { authStaf, cors, db, gagalStaf, noRegBaru, pinBaru } from "../_shared/util.ts";
import { galatDaftar, validasi } from "../_shared/validasi.ts";
const { json, preflight } = cors("ORIGIN_ADMIN");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);

  const a = await authStaf(req);
  if (gagalStaf(a)) return json({ error: a.galat }, a.status);
  if (a.role !== "super") return json({ error: "Hanya peran super" }, 403);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }

  if (b.action === "daftar_manual") {
    const d = b.data ?? {};
    const metode = ["tunai", "transfer"].includes(b.metode_bayar) ? b.metode_bayar : null;
    if (!metode) return json({ error: "Pilih metode pembayaran." }, 422);
    const salah = validasi(d);
    if (salah) return json({ error: salah }, 422);
    for (let i = 0; i < 5; i++) {
      const no_reg = noRegBaru();
      const pin = pinBaru();
      const { data: id, error } = await db.rpc("daftar_baru", { p: d, p_no_reg: no_reg, p_pin: pin, p_sumber: "kantor", p_metode: metode });
      if (!error) {
        await db.rpc("catat_audit", { p_actor: a.id, p_action: "daftar_manual", p_target: id, p_meta: { metode } });
        return json({ id, no_reg, pin });
      }
      const g = galatDaftar(String(error.message));
      if (g) return json({ error: g.error }, g.status);
      if (!String(error.message).includes("duplicate")) {
        console.error("daftar_manual", error.message);
        return json({ error: "Gagal menyimpan. Periksa isian lalu coba lagi." }, 500);
      }
    }
    return json({ error: "Gagal membuat nomor registrasi. Coba lagi." }, 500);
  }

  if (b.action === "reset_pin") {
    if (!/^[0-9a-f-]{36}$/.test(String(b.pendaftar_id))) return json({ error: "Parameter tidak valid" }, 422);
    const pin = pinBaru();
    const { data: no_reg, error } = await db.rpc("reset_pin", { p_id: b.pendaftar_id, p_pin: pin });
    if (error || !no_reg) return json({ error: "Pendaftar tidak ditemukan" }, 404);
    await db.rpc("catat_audit", { p_actor: a.id, p_action: "reset_pin", p_target: b.pendaftar_id, p_meta: null });
    return json({ no_reg, pin });
  }

  return json({ error: "Aksi tidak dikenal" }, 400);
});
