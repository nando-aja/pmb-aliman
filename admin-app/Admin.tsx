import { useEffect, useState } from "preact/hooks";
import { sb } from "../src/lib/api";
import Dasbor from "./Dasbor";
import { Bidang, Galat, Halaman } from "../src/lib/ui";

type Tahap = "memuat" | "masuk" | "mfa-daftar" | "mfa-verifikasi" | "dasbor";

export default function Admin() {
  const [tahap, setTahap] = useState<Tahap>("memuat");
  const [f, setF] = useState({ email: "", sandi: "", kode: "" });
  const [galat, setGalat] = useState("");
  const [faktor, setFaktor] = useState<{ id: string; qr: string; rahasia: string } | null>(null);

  const tentukan = async () => {
    const c = await sb();
    const { data: s } = await c.auth.getSession();
    if (!s.session) return setTahap("masuk");
    const { data } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel === "aal2") return setTahap("dasbor");
    if (data?.nextLevel === "aal2") return setTahap("mfa-verifikasi");
    // Sisa percobaan pendaftaran MFA yang tidak diselesaikan dibuang dulu agar tidak menumpuk
    const { data: lf } = await c.auth.mfa.listFactors();
    for (const x of lf?.all ?? []) if (x.status === "unverified") await c.auth.mfa.unenroll({ factorId: x.id });
    const { data: e, error } = await c.auth.mfa.enroll({ factorType: "totp" });
    if (error || !e) { setGalat("Gagal menyiapkan MFA."); return setTahap("masuk"); }
    setFaktor({ id: e.id, qr: e.totp.qr_code, rahasia: e.totp.secret });
    setTahap("mfa-daftar");
  };
  useEffect(() => { tentukan(); }, []);

  const masuk = async () => {
    setGalat("");
    const { error } = await (await sb()).auth.signInWithPassword({ email: f.email.trim(), password: f.sandi });
    if (error) return setGalat("Email atau kata sandi salah.");
    setF({ ...f, sandi: "" });
    tentukan();
  };

  const verifikasi = async () => {
    setGalat("");
    const c = await sb();
    let id = faktor?.id;
    if (!id) {
      const { data } = await c.auth.mfa.listFactors();
      id = data?.totp?.[0]?.id;
    }
    if (!id) return setGalat("Faktor MFA tidak ditemukan.");
    const { error } = await c.auth.mfa.challengeAndVerify({ factorId: id, code: f.kode.trim() });
    if (error) return setGalat("Kode salah atau kedaluwarsa.");
    setF({ ...f, kode: "" });
    setTahap("dasbor");
  };

  const keluar = async () => { await (await sb()).auth.signOut(); setTahap("masuk"); };

  if (tahap === "memuat") return <Halaman judul="Panitia" kembali={false}><p>Memuat…</p></Halaman>;
  if (tahap === "dasbor") return <Dasbor keluar={keluar} />;

  const ubah = (k: string, v: string) => setF({ ...f, [k]: v });
  return (
    <Halaman judul="Masuk panitia" kembali={false}>
      {tahap === "masuk" && <>
        <Bidang label="Email" nama="email" nilai={f.email} ubah={ubah} tipe="email" inputmode="email" />
        <Bidang label="Kata sandi" nama="sandi" nilai={f.sandi} ubah={ubah} tipe="password" />
        <Galat pesan={galat} />
        <button class="btn" onClick={masuk}>Masuk</button>
      </>}
      {tahap === "mfa-daftar" && faktor && <>
        <p class="mb-3">Pasang autentikator (Google Authenticator, Aegis, dsb.) lalu pindai kode ini.</p>
        <img src={faktor.qr} alt="Kode QR autentikator" class="mx-auto mb-3 h-52 w-52" />
        <p class="bantu mb-4 break-all">Kode manual: {faktor.rahasia}</p>
        <Bidang label="Kode 6 digit" nama="kode" nilai={f.kode} ubah={ubah} inputmode="numeric" maks={6} />
        <Galat pesan={galat} />
        <button class="btn" onClick={verifikasi}>Aktifkan dan masuk</button>
      </>}
      {tahap === "mfa-verifikasi" && <>
        <Bidang label="Kode 6 digit dari autentikator" nama="kode" nilai={f.kode} ubah={ubah} inputmode="numeric" maks={6} />
        <Galat pesan={galat} />
        <button class="btn" onClick={verifikasi}>Verifikasi</button>
      </>}
    </Halaman>
  );
}
