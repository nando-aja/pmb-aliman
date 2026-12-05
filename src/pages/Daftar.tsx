import { useEffect, useState } from "preact/hooks";
import { config } from "../config";
import { Bidang, Galat, Halaman, Pilihan, Turnstile } from "../lib/ui";
import { panggil, sesi, type InfoPublik } from "../lib/api";
import { FIELDS, KOSONG, LANGKAH, RAHASIA, cek, kirimanForm } from "../lib/formulir";

// Draft disimpan di sessionStorage (hilang saat tab ditutup, tidak menetap di HP bersama).
// NIK, NISN, dan data kesehatan TIDAK ikut disimpan.
const DRAFT = "pmb-draft";

export default function Daftar() {
  const [l, setL] = useState(0);
  const [f, setF] = useState<Record<string, string>>(() => {
    try { return { ...KOSONG, ...JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}") }; } catch { return KOSONG; }
  });
  const [info, setInfo] = useState<InfoPublik | null>(null);
  const [setuju, setSetuju] = useState(false);
  const [token, setToken] = useState("");
  const [galat, setGalat] = useState("");
  const [kirim, setKirim] = useState(false);
  const [hasil, setHasil] = useState<{ no_reg: string; pin: string } | null>(null);

  const ubah = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { panggil<InfoPublik>("register", { action: "info" }).then(setInfo).catch(() => {}); }, []);
  useEffect(() => {
    try {
      const aman = Object.fromEntries(Object.entries(f).filter(([k]) => !RAHASIA.includes(k)));
      sessionStorage.setItem(DRAFT, JSON.stringify(aman));
    } catch { /* penyimpanan dimatikan: abaikan */ }
  }, [f]);

  const lanjut = () => { const e = cek(l, f); setGalat(e); if (!e) setL(l + 1); };

  const kirimForm = async () => {
    setGalat("");
    if (!setuju) return setGalat("Centang persetujuan orang tua/wali terlebih dahulu.");
    if (!token) return setGalat("Selesaikan verifikasi anti-bot di atas.");
    setKirim(true);
    try {
      const r = await panggil<{ no_reg: string; pin: string }>("register", { turnstile: token, data: kirimanForm(f) });
      sessionStorage.removeItem(DRAFT);
      sesi.no_reg = r.no_reg; sesi.pin = r.pin; sesi.data = null;
      setHasil(r);
    } catch (e: any) { setGalat(e.message); setToken(""); window.turnstile?.reset(); }
    setKirim(false);
  };

  if (info && !info.dibuka) {
    return (
      <Halaman judul="Pendaftaran ditutup">
        <p class="kotak">Pendaftaran online saat ini ditutup. Hubungi panitia di {config.kontakInfo.tampil} atau datang ke kantor ponpes pukul {config.jamLayanan}.</p>
      </Halaman>
    );
  }

  if (hasil) {
    return (
      <Halaman judul="Pendaftaran berhasil" kembali={false}>
        <div class="kotak border-kunyit">
          <p class="text-sm">Nomor registrasi</p>
          <p class="text-3xl font-extrabold tracking-wider">{hasil.no_reg}</p>
          <p class="mt-4 text-sm">PIN</p>
          <p class="text-3xl font-extrabold tracking-widest">{hasil.pin}</p>
        </div>
        <p class="mt-4 rounded-lg bg-kunyit/25 p-3 text-sm font-semibold">
          PIN hanya ditampilkan sekali. Foto layar ini atau catat sekarang. Jika hilang, PIN hanya bisa diatur ulang oleh panitia di kantor.
        </p>
        <div class="kotak mt-4 text-sm">
          <p class="font-semibold">Langkah berikutnya (wajib)</p>
          <p class="mt-1">Transfer {config.biayaPendaftaran} ke <b>{config.rekening}</b>, lalu unggah foto bukti transfer dan berkas lain di halaman status.</p>
        </div>
        <div class="mt-4 grid gap-3">
          <button class="btn btn-pinggir" onClick={() => navigator.clipboard?.writeText(`${hasil.no_reg} / ${hasil.pin}`)}>Salin nomor dan PIN</button>
          <a class="btn" href="#/status">Lanjut unggah berkas</a>
        </div>
      </Halaman>
    );
  }

  const nonaktif = [info?.sisa_putra === 0 && "L", info?.sisa_putri === 0 && "P"].filter(Boolean) as string[];
  return (
    <Halaman judul="Formulir pendaftaran">
      <p class="mb-1 text-sm font-semibold">Langkah {l + 1} dari {LANGKAH.length}: {LANGKAH[l]}</p>
      <div class="mb-5 h-2 rounded-full bg-garis"><div class="h-2 rounded-full bg-hijau transition-[width]" style={{ width: `${((l + 1) / LANGKAH.length) * 100}%` }} /></div>
      {l === 0 && <p class="mb-4 text-sm">Formulir ini diisi oleh orang tua/wali calon santri.</p>}

      {l < 3 && FIELDS.filter((x) => x.langkah === l).map((x) =>
        x.jenis === "pilih"
          ? <Pilihan key={x.k} label={x.label} nama={x.k} nilai={f[x.k]} ubah={ubah} opsi={x.opsi!} nonaktif={x.k === "jenis_kelamin" ? nonaktif : undefined} />
          : <Bidang key={x.k} label={x.label} nama={x.k} nilai={f[x.k]} ubah={ubah} tipe={x.tipe} inputmode={x.mode} maks={x.maks} wajib={x.wajib} bantu={x.bantu} />)}

      {l === 3 && <>
        <div class="kotak mb-4">
          <p class="font-semibold">Periksa kembali data</p>
          <dl class="mt-2 space-y-1 text-sm">
            {[["Nama", f.nama], ["Jenis kelamin", f.jenis_kelamin === "L" ? "Putra (ikhwan)" : "Putri (akhwat)"],
              ["Tempat, tanggal lahir", `${f.tempat_lahir}, ${f.tanggal_lahir}`], ["Orang tua", `${f.nama_ayah} / ${f.nama_ibu}`],
              ["WhatsApp wali", f.no_wa_wali], ["Asal sekolah", `${f.asal_sekolah} (${f.jenjang_asal}, ${f.tahun_lulus})`]].map(([k, v]) =>
              <div><dt class="inline font-semibold">{k}: </dt><dd class="inline">{v}</dd></div>)}
          </dl>
          <p class="bantu">Ada yang keliru? Tekan “Kembali” untuk memperbaiki.</p>
        </div>
        <label class="mb-4 flex items-start gap-3 text-sm">
          <input type="checkbox" class="mt-1 h-6 w-6 shrink-0" checked={setuju} onChange={(e) => setSetuju((e.target as HTMLInputElement).checked)} />
          <span>Saya orang tua/wali calon santri, menyatakan data benar, dan menyetujui panitia memakai data serta berkas untuk proses seleksi penerimaan santri serta menghubungi saya lewat WhatsApp.</span>
        </label>
        <div class="mb-4"><Turnstile onToken={setToken} /></div>
      </>}

      <Galat pesan={galat} />
      <div class="grid gap-3">
        {l < 3 ? <button class="btn" onClick={lanjut}>Lanjut</button>
          : <button class="btn" disabled={kirim} onClick={kirimForm}>{kirim ? "Mengirim…" : "Kirim pendaftaran"}</button>}
        {l > 0 && <button class="btn btn-pinggir" onClick={() => { setGalat(""); setL(l - 1); }}>Kembali</button>}
      </div>
    </Halaman>
  );
}
