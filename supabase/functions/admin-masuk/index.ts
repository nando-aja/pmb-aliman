// Login panitia: email + kata sandi, dengan batas percobaan salah yang dihitung di server.
//  { email, sandi } -> { access_token, refresh_token }
// Salah BATAS kali dalam MENIT menit -> akun itu ditahan MENIT menit (tidak bisa mencoba lagi).
// Percobaan yang ditolak karena sedang ditahan tidak dihitung, jadi penahanan tidak bisa diperpanjang terus-menerus.
// Berhasil -> hitungan salah dihapus dan login dicatat di audit log.
import { clientIp, cors, db } from "../_shared/util.ts";
const { json, preflight } = cors("ORIGIN_ADMIN");

const BATAS = 3;       // salah per akun (email) dalam jendela
const MENIT = 10;      // lebar jendela sekaligus lama penahanan
const BATAS_IP = 20;   // salah per alamat IP (semua email) dalam jendela

const SALAH = "Email atau kata sandi salah.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak diizinkan" }, 405);
  const ip = clientIp(req);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Permintaan tidak valid" }, 400); }
  const email = String(b.email ?? "").trim().toLowerCase();
  const sandi = String(b.sandi ?? "");
  if (!email || email.length > 254 || !email.includes("@") || !sandi || sandi.length > 200) {
    return json({ error: SALAH }, 401);
  }

  const kEmail = `gagal:admin:email:${email}`;
  const kKunci = `kunci:admin:email:${email}`;
  const kIp = `gagal:admin:ip:${ip}`;

  // Sedang ditahan? (dicek sebelum kata sandi disentuh sama sekali)
  const { data: nIp } = await db.rpc("hitung_percobaan", { p_key: kIp, p_window_menit: MENIT });
  if ((nIp ?? 0) >= BATAS_IP) {
    return json({ error: `Terlalu banyak percobaan dari jaringan ini. Coba lagi dalam ${MENIT} menit.` }, 429);
  }
  const { data: kunci } = await db.from("percobaan").select("at").eq("key", kKunci)
    .gt("at", new Date(Date.now() - MENIT * 60_000).toISOString()).order("at", { ascending: false }).limit(1);
  if (kunci && kunci.length) {
    const sisaMs = MENIT * 60_000 - (Date.now() - new Date(kunci[0].at).getTime());
    const menit = Math.max(1, Math.ceil(sisaMs / 60_000));
    return json({ error: `Terlalu banyak percobaan salah. Coba lagi dalam ${menit} menit.` }, 429);
  }

  // Periksa kata sandi ke Supabase Auth dari sisi server
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: sandi }),
  }).catch(() => null);
  if (!r) return json({ error: "Layanan masuk sedang sibuk. Coba lagi sebentar." }, 503);
  const d: any = await r.json().catch(() => ({}));

  if (!r.ok) {
    const salahSandi = r.status === 400 &&
      (d.error_code === "invalid_credentials" || /invalid login credentials/i.test(String(d.msg ?? d.error_description ?? "")));
    if (!salahSandi) {
      // 429/5xx dari Supabase atau akun tak boleh masuk (mis. dinonaktifkan): bukan salah ketik, tidak dihitung
      if (r.status === 429 || r.status >= 500) return json({ error: "Layanan masuk sedang sibuk. Coba lagi sebentar." }, 503);
      return json({ error: "Akun ini tidak dapat masuk. Hubungi super admin." }, 401);
    }
    const [{ data: n }] = await Promise.all([
      db.rpc("catat_percobaan", { p_key: kEmail, p_window_menit: MENIT }),
      db.rpc("catat_percobaan", { p_key: kIp, p_window_menit: MENIT }),
    ]);
    if ((n ?? 0) >= BATAS) {
      await db.rpc("catat_percobaan", { p_key: kKunci, p_window_menit: MENIT });
      return json({ error: `Salah ${BATAS} kali. Akun ditahan ${MENIT} menit.` }, 429);
    }
    const sisa = BATAS - (n ?? 0);
    return json({ error: `${SALAH} Sisa percobaan: ${sisa}.` }, 401);
  }

  // Hanya akun yang terdaftar di tabel staff yang boleh mendapat sesi
  const userId: string | undefined = d.user?.id;
  const { data: peran } = userId ? await db.rpc("peran_staf", { p_user: userId }) : { data: null };
  if (!peran) return json({ error: "Akun ini bukan panitia." }, 403);

  await db.from("percobaan").delete().eq("key", kEmail);
  await db.rpc("catat_audit", { p_actor: userId, p_action: "login", p_target: null, p_meta: { ip } });
  return json({ access_token: d.access_token, refresh_token: d.refresh_token });
});
