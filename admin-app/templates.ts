// Template pesan WhatsApp (FR-08). Ubah teksnya di sini. Variabel: {nama} {lembaga} {tahun} {tautan_kartu}
// {jadwal} {lokasi} {catatan} {tautan_status}. Pesan TIDAK boleh memuat PIN atau NIK; jaga tetap pendek.
// TODO: teks lulus / tidak lulus di bawah hanya contoh, sesuaikan dengan kebijakan pondok.
import { config } from "../src/config";

export const TEMPLATE: Record<string, string> = {
  terverifikasi:
    "Assalamu'alaikum Bapak/Ibu wali dari {nama}. Pembayaran pendaftaran {lembaga} sudah kami verifikasi. " +
    "Kartu peserta ujian dapat dibuka dan dicetak di: {tautan_kartu} . Ujian: {jadwal}, di {lokasi}. " +
    "Mohon bawa kartu yang dicetak dan akta kelahiran/KK asli.",
  ditolak:
    "Assalamu'alaikum Bapak/Ibu wali dari {nama}. Pendaftaran perlu diperbaiki: {catatan}. " +
    "Silakan masuk ke halaman cek status ({tautan_status}) untuk mengunggah ulang.",
  lulus:
    "Assalamu'alaikum Bapak/Ibu wali dari {nama}. Alhamdulillah, ananda dinyatakan LULUS seleksi santri baru {lembaga} TA {tahun}. " +
    "Informasi daftar ulang akan kami sampaikan oleh panitia.",
  tidak_lulus:
    "Assalamu'alaikum Bapak/Ibu wali dari {nama}. Mohon maaf, ananda belum dapat kami terima pada seleksi santri baru {lembaga} TA {tahun}. " +
    "Terima kasih atas kepercayaan Bapak/Ibu. Semoga Allah memberikan yang terbaik.",
};

export function susunPesan(status: string, v: { nama: string; token: string | null; catatan: string | null }) {
  const peta: Record<string, string> = {
    nama: v.nama, lembaga: config.lembaga, tahun: config.tahunAjaran,
    tautan_kartu: v.token ? `${config.urlPublik}/#/k/${v.token}` : "(tautan kartu belum tersedia)",
    jadwal: config.jadwalTes || "akan diumumkan panitia", lokasi: config.lokasiTes,
    catatan: v.catatan ?? "-", tautan_status: `${config.urlPublik}/#/status`,
  };
  return (TEMPLATE[status] ?? "").replace(/\{(\w+)\}/g, (_, k) => peta[k] ?? "");
}

export const linkWa = (nomor: string, pesan: string) => `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
export const samarkan = (nomor: string) => `••••${nomor.slice(-4)}`;
