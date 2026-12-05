import { useEffect, useState } from "preact/hooks";
import { config } from "../config";
import { EKSKUL, FASILITAS, PROGRAM_UNGGULAN, VISI, type Item } from "../content";
import { panggil, type InfoPublik } from "../lib/api";
import { Foto } from "../lib/ui";

const Galeri = ({ judul, item }: { judul: string; item: Item[] }) => (
  <section>
    <div class="mb-1 flex items-baseline justify-between">
      <h2 class="judul mb-0">{judul}</h2>
      <span class="text-sm text-tinta/60 md:hidden" aria-hidden="true">Geser ›</span>
    </div>
    <ul class="geser mt-4" aria-label={judul}>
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
      <header class="hero bg-hijau text-white">
        <div class="wadah-lebar grid items-center gap-6 py-8 md:grid-cols-[1fr_auto] md:gap-12 md:py-16">
          <div>
            <div class="flex items-center gap-3">
              <img src="/logo.png" alt="Logo Ma'had Al-Iman" width="48" height="48" class="h-12 w-12 shrink-0 md:hidden" />
              <p class="text-sm font-semibold leading-snug">{config.lembaga}</p>
            </div>
            {info && (
              <p class="mt-5 inline-block -rotate-1 rounded-md border-2 border-tinta bg-kunyit px-3 py-1 text-sm font-extrabold text-tinta">
                {tutup ? "Pendaftaran ditutup" : "Pendaftaran dibuka"}{!tutup && sisa ? ` · Sisa kuota ${sisa}` : ""}
              </p>
            )}
            <h1 class="mt-3 text-[1.75rem] font-black leading-tight sm:text-4xl md:text-5xl">Penerimaan santri baru <span class="whitespace-nowrap">{config.tahunAjaran}</span></h1>
            <p class="mt-3 max-w-xl text-sm opacity-90 sm:text-base">Putra (ikhwan) dan putri (akhwat) · {config.alamat}</p>
            <div class="mt-6 flex flex-col gap-3 sm:flex-row">
              {!tutup && <a class="btn bg-kunyit text-tinta active:bg-kunyit sm:w-auto sm:px-8" href="#/daftar">Daftar sekarang</a>}
              <a class="btn btn-pinggir sm:w-auto sm:px-8" href="#/status">Cek status & unggah berkas</a>
            </div>
          </div>
          <img src="/logo.png" alt="" aria-hidden="true" width="208" height="208" class="hidden h-52 w-52 md:block" />
        </div>
      </header>

      <main class="wadah-lebar space-y-10 py-8 md:space-y-14 md:py-12">
        <div class="grid gap-4 md:grid-cols-2">
          <section class="kotak">
            <h2 class="judul">Visi</h2>
            <p>{VISI}</p>
          </section>
          <section class="kotak">
            <h2 class="judul">Program unggulan</h2>
            <ul class="space-y-2">
              {PROGRAM_UNGGULAN.map((t) => (
                <li class="flex gap-3"><span class="mt-2 h-2 w-2 shrink-0 rounded-full bg-hijau" aria-hidden="true" /><span>{t}</span></li>
              ))}
            </ul>
          </section>
        </div>

        <Galeri judul="Ekstrakurikuler" item={EKSKUL} />
        <Galeri judul="Fasilitas" item={FASILITAS} />

        <div class="grid gap-10 md:grid-cols-2 md:gap-6">
          <section>
            <h2 class="judul">Jadwal</h2>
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
            <h2 class="judul">Syarat pendaftaran</h2>
            <ul class="kotak space-y-2">
              {config.syarat.map((t) => (
                <li class="flex gap-3"><span class="mt-2 h-2 w-2 shrink-0 rounded-full bg-hijau" aria-hidden="true" /><span>{t}</span></li>
              ))}
            </ul>
          </section>
        </div>

        <section>
          <h2 class="judul">Cara mendaftar</h2>
          <div class="grid gap-4 md:grid-cols-[2fr_1fr]">
            <div>
              <h3 class="mb-2 font-semibold">Online</h3>
              <ol class="kotak space-y-3">
                {[
                  <>Isi formulir pendaftaran (oleh orang tua/wali). Anda akan menerima nomor registrasi dan PIN.</>,
                  <><b>Wajib transfer</b> biaya pendaftaran {config.biayaPendaftaran} ke {config.rekening}.</>,
                  <>Masuk lewat “Cek status”, lalu unggah foto berkas dan <b>bukti transfer</b>.</>,
                  <>Konfirmasi transfer ke WhatsApp {config.kontakKonfirmasi.tampil} dengan menyebut nama dan nomor registrasi.</>,
                  <>Serahkan berkas fisik (fotokopi dan legalisir) ke kantor ponpes.</>,
                  <>Setelah pembayaran terverifikasi, panitia mengirim tautan kartu peserta. Cetak untuk ujian.</>,
                ].map((t, i) => (
                  <li class="flex gap-3">
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-tinta bg-hijau text-sm font-bold text-white" aria-hidden="true">{i + 1}</span>
                    <span class="min-w-0 pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h3 class="mb-2 font-semibold">Langsung ke kantor</h3>
              <p class="kotak">Datang ke kantor ponpes pukul {config.jamLayanan}. Panitia akan membantu mengisi pendaftaran.</p>
            </div>
          </div>
        </section>

        <section class="kotak bg-white">
          <h2 class="text-lg font-bold">Informasi & konfirmasi</h2>
          <p class="mt-1 text-sm">{config.kontakInfo.nama}: {config.kontakInfo.tampil}</p>
          <p class="text-sm">Konfirmasi transfer: {config.kontakKonfirmasi.tampil}</p>
          <a class="btn mt-3 sm:w-auto sm:px-8" href={`https://wa.me/${config.kontakInfo.wa}`} rel="noopener noreferrer">Tanya panitia lewat WhatsApp</a>
          <p class="bantu">Panitia tidak pernah meminta PIN Anda lewat chat.</p>
          <p class="bantu">{config.sosmed.join(" · ")}</p>
        </section>
      </main>

      <footer class="border-t-4 border-tinta bg-white py-6 text-center text-sm text-tinta/60">
        <p class="wadah-lebar">© {config.lembaga}</p>
      </footer>
    </>
  );
}
