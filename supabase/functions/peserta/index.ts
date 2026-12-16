// Aksi peserta: status (login), upload_url, konfirmasi_upload, ajukan_ulang
// Semua aksi butuh no_reg + PIN. Pembatasan hanya menghitung PIN yang SALAH
// (per IP dan per nomor registrasi), sehingga unggah banyak berkas tidak ikut terblokir.
import { acak, clientIp, db, verifyTurnstile, cors } from "../_shared/util.ts";
const { json, preflight } = cors("ORIGIN_PUBLIK");

const JENIS = ["akta", "kk", "skhun", "nisn", "pasfoto", "bukti_transfer"];
const BISA_UNGGAH = ["draft", "ditolak"];            // di luar ini berkas terkunci
const KARTU_OK = ["terverifikasi", "lulus", "tidak_lulus"];
const wajibUntuk = (sumber: string) => (sumber === "kantor" ? [] : JENIS);  // daftar di kantor: berkas fisik

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);
  const ip = clientIp(req);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }
  const no_reg = String(b.no_reg ?? "").trim().toUpperCase();
  const pin = String(b.pin ?? "").trim();
  if (!/^PMB-[A-Z0-9]{6}$/.test(no_reg) || !/^[0-9]{6}$/.test(pin)) {
    return json({ error: "Nomor registrasi atau PIN tidak valid." }, 401);
  }

  const kIp = `gagal:ip:${ip}`, kReg = `gagal:reg:${no_reg}`;
  const [{ data: nIp }, { data: nReg }] = await Promise.all([
    db.rpc("hitung_percobaan", { p_key: kIp }),
    db.rpc("hitung_percobaan", { p_key: kReg }),
  ]);
  if ((nIp ?? 0) >= 30 || (nReg ?? 0) >= 8) {
    return json({ error: "Terlalu banyak PIN salah. Coba lagi dalam 15 menit." }, 429);
  }

  if (b.action === "status" && !(await verifyTurnstile(b.turnstile, ip))) {
    return json({ error: "Verifikasi anti-bot gagal. Muat ulang halaman." }, 400);
  }

  const { data: id } = await db.rpc("cek_pin", { p_no_reg: no_reg, p_pin: pin });
  if (!id) {
    await Promise.all([db.rpc("catat_percobaan", { p_key: kIp }), db.rpc("catat_percobaan", { p_key: kReg })]);
    return json({ error: "Nomor registrasi atau PIN salah." }, 401);
  }

  const { data: p } = await db.from("pendaftar")
    .select("no_reg,nama,jenis_kelamin,gelombang,status,catatan_admin,sumber,kartu_token,berkas_fisik")
    .eq("id", id).single();
  if (!p) return json({ error: "Data tidak ditemukan." }, 404);

  const berkasAda = async () => {
    const { data } = await db.from("berkas").select("jenis").eq("pendaftar_id", id);
    return (data ?? []).map((x: { jenis: string }) => x.jenis);
  };

  // Pembayaran = langkah 2: bukti transfer baru bisa diunggah setelah berkas langkah 1 lengkap.
  const dokumenLengkap = async () => {
    const ada = await berkasAda();
    return wajibUntuk(p.sumber).filter((j) => j !== "bukti_transfer").every((j) => ada.includes(j));
  };

  if (b.action === "status") {
    // Hasil seleksi disamarkan sampai panitia membuka pengumuman
    const { data: set } = await db.from("pengaturan").select("pengumuman_dibuka").eq("id", 1).single();
    const status = ["lulus", "tidak_lulus"].includes(p.status) && !set?.pengumuman_dibuka ? "terverifikasi" : p.status;
    return json({
      no_reg: p.no_reg, nama: p.nama, jenis_kelamin: p.jenis_kelamin, gelombang: p.gelombang, status,
      catatan_admin: status === "ditolak" ? p.catatan_admin : null, sumber: p.sumber,
      kartu_token: KARTU_OK.includes(p.status) ? p.kartu_token : null,
      berkas_fisik: p.berkas_fisik ?? {}, berkas: await berkasAda(),
    });
  }

  if (!BISA_UNGGAH.includes(p.status)) {
    return json({ error: "Berkas terkunci karena sedang/sudah diperiksa panitia. Hubungi panitia bila perlu mengubahnya." }, 409);
  }

  if (b.action === "upload_url") {
    if (!JENIS.includes(b.jenis)) return json({ error: "Jenis berkas tidak valid" }, 422);
    if (b.jenis === "bukti_transfer" && !(await dokumenLengkap())) {
      return json({ error: "Unggah semua berkas di langkah 1 dulu, baru bukti transfer." }, 409);
    }
    const { data: n } = await db.rpc("catat_percobaan", { p_key: `up:${no_reg}`, p_window_menit: 60 });
    if ((n ?? 0) > 60) return json({ error: "Terlalu banyak unggahan. Coba lagi nanti." }, 429);
    // Nama berkas berversi: panitia tidak pernah melihat salinan lama dari cache
    const path = `${id}/${b.jenis}-${acak(8, "abcdefghjkmnpqrstuvwxyz23456789")}.jpg`;
    const { data, error } = await db.storage.from("berkas").createSignedUploadUrl(path);
    if (error) return json({ error: "Gagal menyiapkan unggahan" }, 500);
    return json({ path, token: data.token });
  }

  if (b.action === "konfirmasi_upload") {
    if (!JENIS.includes(b.jenis)) return json({ error: "Jenis berkas tidak valid" }, 422);
    if (b.jenis === "bukti_transfer" && !(await dokumenLengkap())) {
      return json({ error: "Unggah semua berkas di langkah 1 dulu, baru bukti transfer." }, 409);
    }
    const path = String(b.path ?? "");
    if (!new RegExp(`^${id}/${b.jenis}-[a-z0-9]{8}\\.jpg$`).test(path)) return json({ error: "Berkas tidak valid" }, 422);
    const nama = path.split("/")[1];
    const { data: list } = await db.storage.from("berkas").list(id, { search: nama });
    if (!list?.some((f: { name: string }) => f.name === nama)) return json({ error: "Berkas belum terunggah" }, 409);

    const { data: lama } = await db.from("berkas").select("path").eq("pendaftar_id", id).eq("jenis", b.jenis).maybeSingle();
    await db.from("berkas").upsert({ pendaftar_id: id, jenis: b.jenis, path }, { onConflict: "pendaftar_id,jenis" });
    if (lama?.path && lama.path !== path) await db.storage.from("berkas").remove([lama.path]);

    const ada = await berkasAda();
    const lengkap = wajibUntuk(p.sumber).every((j) => ada.includes(j));
    let status = p.status;
    // Pendaftaran baru otomatis masuk antrean periksa. Setelah ditolak, peserta mengajukan ulang lewat tombol sendiri.
    if (lengkap && p.status === "draft") {
      await db.from("pendaftar").update({ status: "menunggu_verifikasi" }).eq("id", id).eq("status", "draft");
      status = "menunggu_verifikasi";
    }
    return json({ ok: true, lengkap, status });
  }

  if (b.action === "ajukan_ulang") {
    if (p.status !== "ditolak") return json({ error: "Pendaftaran tidak sedang ditolak." }, 409);
    const ada = await berkasAda();
    if (!wajibUntuk(p.sumber).every((j) => ada.includes(j))) return json({ error: "Masih ada berkas wajib yang belum diunggah." }, 409);
    await db.from("pendaftar").update({ status: "menunggu_verifikasi" }).eq("id", id).eq("status", "ditolak");
    return json({ ok: true, status: "menunggu_verifikasi" });
  }

  return json({ error: "Aksi tidak dikenal" }, 400);
});
