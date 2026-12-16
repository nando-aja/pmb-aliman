// POST { pendaftar_id, jenis } + Authorization: Bearer <JWT admin> -> { url } (berlaku 60 detik)
// Syarat: staf (login email + sandi). Keuangan hanya bukti transfer dan pas foto; seleksi tidak boleh bukti transfer.
import { authStaf, cors, db, gagalStaf } from "../_shared/util.ts";
const { json, preflight } = cors("ORIGIN_ADMIN");

const JENIS = ["akta", "kk", "skhun", "nisn", "pasfoto", "bukti_transfer"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);

  const a = await authStaf(req);
  if (gagalStaf(a)) return json({ error: a.galat }, a.status);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }
  if (!JENIS.includes(b.jenis) || !/^[0-9a-f-]{36}$/.test(String(b.pendaftar_id))) return json({ error: "Parameter tidak valid" }, 422);
  if (a.role === "keuangan" && !["bukti_transfer", "pasfoto"].includes(b.jenis)) return json({ error: "Tidak diizinkan untuk peran Anda" }, 403);
  if (a.role === "seleksi" && b.jenis === "bukti_transfer") return json({ error: "Tidak diizinkan untuk peran Anda" }, 403);

  const { data: bk } = await db.from("berkas").select("path").eq("pendaftar_id", b.pendaftar_id).eq("jenis", b.jenis).maybeSingle();
  if (!bk) return json({ error: "Berkas tidak ditemukan" }, 404);
  const { data, error } = await db.storage.from("berkas").createSignedUrl(bk.path, 60);
  if (error || !data) return json({ error: "Berkas tidak ditemukan" }, 404);

  await db.rpc("catat_audit", { p_actor: a.id, p_action: "lihat_berkas", p_target: b.pendaftar_id, p_meta: { jenis: b.jenis } });
  return json({ url: data.signedUrl });
});
