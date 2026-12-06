import { useEffect, useState } from "preact/hooks";
import { config } from "../config";
import { panggil } from "../lib/api";
import { Halaman } from "../lib/ui";

type DataKartu = { nama: string; no_reg: string; jenis_kelamin: "L" | "P"; gelombang: number; status: string; foto?: string | null };
const BAWA = "Kartu ini (cetak), akta kelahiran/KK asli, alat tulis.";

// Halaman kartu publik: dibuka lewat tautan #/k/<token>, tanpa PIN. Token tidak ikut terkirim ke server sebagai bagian URL.
export default function Kartu({ token }: { token: string }) {
  const [d, setD] = useState<DataKartu | null>(null);
  const [qr, setQr] = useState("");
  const [foto, setFoto] = useState<Blob | null>(null);
  const [fotoUrl, setFotoUrl] = useState("");
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    let url = "";
    panggil<DataKartu>("kartu", { token })
      .then((x) => {
        setD(x);
        // Pas foto diambil sekali sebagai blob: dipakai untuk tampilan dan untuk PNG. Gagal = kartu tanpa foto.
        if (x.foto) {
          fetch(x.foto)
            .then((r) => (r.ok ? r.blob() : Promise.reject()))
            .then((b) => { setFoto(b); url = URL.createObjectURL(b); setFotoUrl(url); })
            .catch(() => {});
        }
        return import("qrcode").then((q) => q.toDataURL(x.no_reg, { margin: 1, width: 240 })).then(setQr);
      })
      .catch((e) => setGalat(e.message));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [token]);

  const simpanPng = async () => {
    if (!d) return;
    setSibuk(true);
    try {
      const { buatPng, unduhBlob } = await import("../lib/kartuPng");
      const b = await buatPng({ nama: d.nama, no_reg: d.no_reg, lembaga: config.lembaga, tahunAjaran: config.tahunAjaran,
        jadwal: config.jadwalTes || "Diumumkan panitia lewat WhatsApp", lokasi: config.lokasiTes, bawa: BAWA, foto });
      unduhBlob(b, `kartu-${d.no_reg}.png`);
    } catch { setGalat("Gagal membuat gambar. Gunakan tombol cetak."); }
    setSibuk(false);
  };

  if (galat || !d) {
    return (
      <Halaman judul="Kartu peserta">
        {galat ? <p class="kotak">{galat}</p> : <p>Memuat…</p>}
        <a class="btn mt-4" href="#/status">Ke halaman status</a>
      </Halaman>
    );
  }
  return (
    <Halaman judul="Kartu peserta">
      <article class="overflow-hidden rounded-xl border-2 border-tinta bg-white">
        <div class="bg-hijau p-4 text-white">
          <p class="text-sm opacity-80">Kartu peserta ujian seleksi · {config.tahunAjaran}</p>
          <p class="text-lg font-bold">{config.lembaga}</p>
        </div>
        <div class="flex items-start gap-4 p-4">
          {fotoUrl && <img src={fotoUrl} alt={`Pas foto ${d.nama}`} width={96} height={128} class="h-32 w-24 shrink-0 rounded-md border-2 border-tinta object-cover" />}
          <div class="min-w-0">
            <p class="text-sm">Nama</p>
            <p class="text-xl font-extrabold leading-tight">{d.nama}</p>
            <p class="mt-3 text-sm">Nomor peserta</p>
            <p class="text-2xl font-extrabold tracking-wider">{d.no_reg}</p>
          </div>
        </div>
        <div class="flex items-center justify-between gap-4 border-y-2 border-dashed border-tinta/40 p-4">
          <p class="text-sm">Panitia memindai kode QR ini saat Anda tiba di lokasi ujian.</p>
          {qr && <img src={qr} alt={`QR ${d.no_reg}`} width={112} height={112} class="shrink-0" />}
        </div>
        <dl class="space-y-2 p-4 text-sm">
          <div><dt class="font-semibold">Jadwal ujian</dt><dd>{config.jadwalTes || "Diumumkan panitia lewat WhatsApp"}</dd></div>
          <div><dt class="font-semibold">Lokasi</dt><dd>{config.lokasiTes}</dd></div>
          <div><dt class="font-semibold">Dibawa saat ujian</dt><dd>{BAWA}</dd></div>
        </dl>
      </article>
      <div class="no-print mt-4 grid gap-3">
        <button class="btn" onClick={() => window.print()}>Cetak atau simpan PDF</button>
        <button class="btn btn-pinggir" disabled={sibuk} onClick={simpanPng}>{sibuk ? "Membuat gambar…" : "Simpan sebagai gambar (PNG)"}</button>
        <a class="btn btn-pinggir" href="#/">Beranda</a>
      </div>
    </Halaman>
  );
}
