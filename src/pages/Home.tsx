import { useEffect, useState } from "preact/hooks";
import { config } from "../config";
import { EKSKUL, FASILITAS, PROGRAM_UNGGULAN, VISI, type Item } from "../content";
import { panggil, type InfoPublik } from "../lib/api";
import { Foto } from "../lib/ui";

const Galeri = ({ judul, item }: { judul: string; item: Item[] }) => (
  <section>
    <h2 class="mb-3 text-xl font-bold">{judul}</h2>
    <ul class="grid grid-cols-2 gap-3">
      {item.map((x, i) => (
        <li class="kotak p-2">
          <Foto src={x.foto} label={x.nama} i={i} />
          <p class="mt-2 text-sm font-semibold leading-snug">{x.nama}</p>
        </li>
      ))}
    </ul>
  </section>
);

export default function Home() {
  const [info, setInfo] = useState<InfoPublik | null>(null);
  useEffect(() => { panggil<InfoPublik>("register", { action: "info" }).then(setInfo).catch(() => {}); }, []);
  const tutup = info?.dibuka === false;
  const sisa = [info?.sisa_putra != null && `Putra: ${info.sisa_putra}`, info?.sisa_putri != null && `Putri: ${info.sisa_putri}`].filter(Boolean).join(" · ");

  return (
    <>
      <header class="bg-hijau px-4 pb-8 pt-10 text-white">
        <div class="wadah px-0">
          <p class="text-sm opacity-80">{config.lembaga}</p>
          <h1 class="mt-1 text-3xl font-extrabold leading-tight">Penerimaan santri baru {config.tahunAjaran}</h1>
          <p class="mt-2 text-sm opacity-90">Putra (ikhwan) dan putri (akhwat) · {config.alamat}</p>
          {info && (
            <p class="mt-4 inline-block rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
              {tutup ? "Pendaftaran ditutup" : "Pendaftaran dibuka"}{!tutup && sisa ? ` · Sisa kuota ${sisa}` : ""}
            </p>
          )}
          <div class="mt-5 grid gap-3">
            {!tutup && <a class="btn bg-kunyit text-tinta active:bg-kunyit" href="#/daftar">Daftar sekarang</a>}
            <a class="btn btn-pinggir border-white text-white active:bg-hijau-tua" href="#/status">Cek status & unggah berkas</a>
          </div>
        </div>
      </header>

      <main class="wadah space-y-8 py-8">
        <section class="kotak">
          <h2 class="mb-1 text-lg font-bold">Visi</h2>
          <p>{VISI}</p>
          <h2 class="mb-1 mt-4 text-lg font-bold">Program unggulan</h2>
          <ul class="list-disc space-y-1 pl-6">{PROGRAM_UNGGULAN.map((s) => <li>{s}</li>)}</ul>
        </section>

        <Galeri judul="Ekstrakurikuler" item={EKSKUL} />
        <Galeri judul="Fasilitas" item={FASILITAS} />

        <section>
          <h2 class="mb-3 text-xl font-bold">Jadwal</h2>
          <dl class="kotak divide-y divide-garis">
            {config.jadwal.map((j) => (
              <div class="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <dt class="font-semibold">{j.acara}</dt>
                <dd class="text-right">{j.tanggal}</dd>
              </div>
            ))}
          </dl>
          <p class="bantu">Jadwal ujian seleksi diumumkan panitia lewat WhatsApp.</p>
        </section>

        <section>
          <h2 class="mb-3 text-xl font-bold">Cara mendaftar</h2>
          <h3 class="mb-1 font-semibold">Online</h3>
          <ol class="kotak list-decimal space-y-2 pl-9 pr-4">
            <li>Isi formulir pendaftaran (oleh orang tua/wali). Anda akan menerima nomor registrasi dan PIN.</li>
            <li><b>Wajib transfer</b> biaya pendaftaran {config.biayaPendaftaran} ke {config.rekening}.</li>
            <li>Masuk lewat “Cek status”, lalu unggah foto berkas dan <b>bukti transfer</b>.</li>
            <li>Konfirmasi transfer ke WhatsApp {config.kontakKonfirmasi.tampil} dengan menyebut nama dan nomor registrasi.</li>
            <li>Serahkan berkas fisik (fotokopi dan legalisir) ke kantor ponpes.</li>
            <li>Setelah pembayaran terverifikasi, panitia mengirim tautan kartu peserta. Cetak untuk ujian.</li>
          </ol>
          <h3 class="mb-1 mt-4 font-semibold">Langsung ke kantor</h3>
          <p class="kotak">Datang ke kantor ponpes pukul {config.jamLayanan}. Panitia akan membantu mengisi pendaftaran.</p>
        </section>

        <section>
          <h2 class="mb-3 text-xl font-bold">Syarat pendaftaran</h2>
          <ul class="kotak list-disc space-y-1 pl-9 pr-4">{config.syarat.map((s) => <li>{s}</li>)}</ul>
        </section>

        <section class="kotak">
          <h2 class="text-lg font-bold">Informasi & konfirmasi</h2>
          <p class="mt-1 text-sm">{config.kontakInfo.nama}: {config.kontakInfo.tampil}</p>
          <p class="text-sm">Konfirmasi transfer: {config.kontakKonfirmasi.tampil}</p>
          <div class="mt-3 grid gap-3">
            <a class="btn btn-pinggir" href={`https://wa.me/${config.kontakInfo.wa}`} rel="noopener noreferrer">Tanya panitia lewat WhatsApp</a>
          </div>
          <p class="bantu">Panitia tidak pernah meminta PIN Anda lewat chat.</p>
          <p class="bantu">{config.sosmed.join(" · ")}</p>
        </section>
      </main>
    </>
  );
}
