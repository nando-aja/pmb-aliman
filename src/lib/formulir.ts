// Definisi isian formulir. Dipakai halaman Daftar (peserta) dan Input manual (panitia),
// supaya aturan dan tampilannya selalu sama. Cermin dari supabase/functions/_shared/validasi.ts.
export type Bid = {
  k: string; label: string; langkah: 0 | 1 | 2; jenis?: "teks" | "pilih";
  tipe?: "text" | "date" | "email" | "tel"; mode?: "numeric" | "tel" | "text" | "email";
  maks?: number; wajib?: boolean; bantu?: string; opsi?: { v: string; t: string }[];
};

export const LANGKAH = ["Data calon santri", "Orang tua / wali", "Pendidikan", "Kirim"];

export const FIELDS: Bid[] = [
  { k: "nama", label: "Nama lengkap calon santri", langkah: 0, bantu: "Sesuai akta kelahiran." },
  { k: "nik", label: "NIK", langkah: 0, mode: "numeric", maks: 16, bantu: "16 digit, tertera di Kartu Keluarga. Tidak disimpan di draft HP." },
  { k: "nisn", label: "NISN", langkah: 0, mode: "numeric", maks: 10, bantu: "10 digit. Tanyakan ke sekolah bila belum tahu." },
  { k: "jenis_kelamin", label: "Jenis kelamin", langkah: 0, jenis: "pilih", opsi: [{ v: "L", t: "Putra (ikhwan)" }, { v: "P", t: "Putri (akhwat)" }] },
  { k: "tempat_lahir", label: "Tempat lahir", langkah: 0 },
  { k: "tanggal_lahir", label: "Tanggal lahir", langkah: 0, tipe: "date" },
  { k: "alamat", label: "Alamat lengkap", langkah: 0 },
  { k: "nama_ayah", label: "Nama ayah", langkah: 1 },
  { k: "nama_ibu", label: "Nama ibu", langkah: 1 },
  { k: "no_wa_wali", label: "Nomor WhatsApp orang tua / wali", langkah: 1, tipe: "tel", mode: "tel", maks: 16, bantu: "Panitia menghubungi nomor ini. Contoh: 081234567890" },
  { k: "no_wa", label: "Nomor WhatsApp calon santri", langkah: 1, tipe: "tel", mode: "tel", maks: 16, wajib: false, bantu: "Isi bila ada." },
  { k: "email", label: "Email", langkah: 1, tipe: "email", mode: "email", wajib: false },
  { k: "pekerjaan_ortu", label: "Pekerjaan orang tua", langkah: 1, wajib: false },
  { k: "asal_sekolah", label: "Asal sekolah", langkah: 2 },
  { k: "jenjang_asal", label: "Jenjang sekolah asal", langkah: 2, jenis: "pilih", opsi: [{ v: "SD", t: "SD" }, { v: "MI", t: "MI" }] },
  { k: "tahun_lulus", label: "Tahun lulus", langkah: 2, mode: "numeric", maks: 4 },
  { k: "hafalan_juz", label: "Hafalan Al-Qur'an (juz)", langkah: 2, mode: "numeric", maks: 2, bantu: "Isi 0 bila belum menghafal." },
  { k: "riwayat_penyakit", label: "Riwayat penyakit", langkah: 2, wajib: false, bantu: "Hanya dilihat panitia seleksi. Tidak disimpan di draft HP." },
];

export const KOSONG: Record<string, string> = Object.fromEntries(FIELDS.map((x) => [x.k, x.k === "hafalan_juz" ? "0" : ""]));
export const RAHASIA = ["nik", "nisn", "riwayat_penyakit"]; // tidak ikut disimpan di draft

export const normWa = (s: string) => {
  const d = s.replace(/\D/g, "");
  if (!d) return "";
  return d.startsWith("62") ? d : d.startsWith("0") ? "62" + d.slice(1) : d;
};
const waValid = (s: string) => /^628[0-9]{7,12}$/.test(normWa(s));

function tglValid(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = new Date(`${s}T00:00:00Z`);
  if (isNaN(+t) || t.toISOString().slice(0, 10) !== s) return false;
  const umur = (Date.now() - +t) / 3.15576e10;
  return umur >= 8 && umur <= 22;
}

export function cek(l: number, f: Record<string, string>): string {
  if (l === 0) {
    if (f.nama.trim().length < 3) return "Nama lengkap minimal 3 huruf.";
    if (!/^[0-9]{16}$/.test(f.nik)) return "NIK harus 16 digit angka.";
    if (!/^[0-9]{10}$/.test(f.nisn)) return "NISN harus 10 digit angka.";
    if (!f.jenis_kelamin) return "Pilih jenis kelamin.";
    if (f.tempat_lahir.trim().length < 2) return "Isi tempat lahir.";
    if (!tglValid(f.tanggal_lahir)) return "Tanggal lahir tidak valid (usia calon santri 8–22 tahun).";
    if (f.alamat.trim().length < 10) return "Isi alamat selengkapnya.";
  }
  if (l === 1) {
    if (f.nama_ayah.trim().length < 3 || f.nama_ibu.trim().length < 3) return "Isi nama ayah dan ibu.";
    if (!waValid(f.no_wa_wali)) return "Nomor WhatsApp wali tidak valid. Contoh: 081234567890";
    if (f.no_wa.trim() && !waValid(f.no_wa)) return "Nomor WhatsApp calon santri tidak valid.";
  }
  if (l === 2) {
    if (f.asal_sekolah.trim().length < 3) return "Isi asal sekolah.";
    if (!f.jenjang_asal) return "Pilih SD atau MI.";
    const t = Number(f.tahun_lulus), y = new Date().getFullYear();
    if (!(t >= y - 6 && t <= y + 1)) return "Isi tahun lulus dengan benar.";
    const j = Number(f.hafalan_juz);
    if (!(Number.isInteger(j) && j >= 0 && j <= 30)) return "Hafalan juz harus 0–30.";
  }
  return "";
}

export const kirimanForm = (f: Record<string, string>) => ({
  ...f, hafalan_juz: Number(f.hafalan_juz), tahun_lulus: Number(f.tahun_lulus), consent: true,
});
