import { useEffect, useState } from "preact/hooks";
import { panggil, sb } from "../src/lib/api";
import { config } from "../src/config";
import Dasbor from "./Dasbor";
import { Bidang, Galat, Halaman } from "../src/lib/ui";

type Tahap = "memuat" | "masuk" | "dasbor";

// Login email + kata sandi. Batas salah 3x/10 menit dihitung di server (Edge Function admin-masuk),
// bukan di layar, jadi tidak bisa dilewati dengan mengubah halaman ini.
export default function Admin() {
  const [tahap, setTahap] = useState<Tahap>("memuat");
  const [f, setF] = useState({ email: "", sandi: "" });
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await (await sb()).auth.getSession();
      setTahap(data.session ? "dasbor" : "masuk");
    })();
  }, []);

  const ubah = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  const masuk = async () => {
    if (sibuk) return;
    if (!f.email.trim() || !f.sandi) return setGalat("Isi email dan kata sandi.");
    setGalat(""); setSibuk(true);
    try {
      const t = await panggil<{ access_token: string; refresh_token: string }>(
        "admin-masuk", { email: f.email.trim(), sandi: f.sandi }, undefined, { apikey: config.anonKey },
      );
      const { error } = await (await sb()).auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token });
      if (error) throw new Error("Gagal memulai sesi. Coba lagi.");
      setF({ email: "", sandi: "" });
      setTahap("dasbor");
    } catch (e) {
      setGalat((e as Error).message);
      ubah("sandi", "");
    } finally { setSibuk(false); }
  };

  const keluar = async () => {
    await (await sb()).auth.signOut();
    setF({ email: "", sandi: "" }); setGalat(""); setTahap("masuk");
  };

  if (tahap === "memuat") return <Halaman judul="Panitia" kembali={false}><p>Memuat…</p></Halaman>;
  if (tahap === "dasbor") return <Dasbor keluar={keluar} />;

  return (
    <Halaman judul="Masuk panitia" kembali={false}>
      <div onKeyDown={(e) => { if (e.key === "Enter") masuk(); }}>
        <Bidang label="Email" nama="email" nilai={f.email} ubah={ubah} tipe="email" inputmode="email" />
        <Bidang label="Kata sandi" nama="sandi" nilai={f.sandi} ubah={ubah} tipe="password" />
        <Galat pesan={galat} />
        <button class="btn" disabled={sibuk} onClick={masuk}>{sibuk ? "Memeriksa…" : "Masuk"}</button>
        <p class="bantu mt-4">Salah 3 kali, akun ditahan 10 menit.</p>
      </div>
    </Halaman>
  );
}
