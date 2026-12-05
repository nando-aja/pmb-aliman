// Data lembaga diambil dari brosur "Informasi Penerimaan Santri Baru 2027–2028".
// Yang bertanda TODO belum ada di brosur: isi setelah pondok memberi kepastian.
export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string,
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
  turnstileSiteKey: import.meta.env.VITE_TURNSTILE_SITEKEY as string,
  // Alamat situs publik (dipakai membuat tautan kartu di pesan WA). Tanpa garis miring di akhir.
  urlPublik: ((import.meta.env.VITE_URL_PUBLIK as string | undefined) ?? "").replace(/\/$/, ""),

  lembaga: "Ponpes Al-Iman Tahfidzul Qur'an",
  tahunAjaran: "2027–2028",
  alamat: "Sedayulawas, Brondong, Lamongan 62263, Jawa Timur",
  lokasiTes: "Ponpes Al-Iman Tahfidzul Qur'an, Sedayulawas, Brondong, Lamongan", // TODO: ganti bila lokasi tes berbeda
  jadwalTes: "", // TODO: isi tanggal & jam ujian, mis. "Sabtu, 30 Januari 2027, pukul 08.00 WIB". Kosong = "diumumkan panitia".

  biayaPendaftaran: "Rp 200.000",
  rekening: "BRI 629901027936530 a.n. Fatih Izzul Islam",

  // Format 62..., tanpa + atau spasi
  kontakInfo: { nama: "Ust. Saiful Arif", wa: "6287855063045", tampil: "087855063045" },
  kontakKonfirmasi: { wa: "6281245702809", tampil: "081245702809" },
  jamLayanan: "08.00–11.00 WIB, selain hari Jumat",
  sosmed: ["@Ponpes Al-Iman Sedayulawas", "@Potrait Al-Iman"],

  jadwal: [
    { acara: "Pendaftaran dibuka", tanggal: "25 November 2026" },
    { acara: "Pendaftaran ditutup", tanggal: "Setelah kuota terpenuhi" },
    // TODO: tambahkan "Ujian seleksi", "Pengumuman", "Daftar ulang" bila tanggalnya sudah pasti.
  ] as { acara: string; tanggal: string }[],

  // Syarat sesuai brosur (daftar tampil di halaman depan)
  syarat: [
    "Mengisi formulir pendaftaran",
    "Membayar biaya pendaftaran Rp 200.000",
    "Fotokopi akta kelahiran (2 lembar)",
    "Fotokopi Kartu Keluarga/KK (2 lembar)",
    "Pas foto 3x4, 4 lembar (hitam putih)",
    "Pas foto 3x2, 4 lembar (hitam putih)",
    "Fotokopi NISN",
    "SKHUN SD/MI yang dilegalisir, masing-masing 4 lembar",
  ],
};

// Berkas yang DIUNGGAH online (foto). Pendaftaran online wajib melampirkan bukti transfer.
// Jenis harus sama dengan CHECK di schema.sql dan JENIS di edge function peserta & admin-berkas.
export const BERKAS = [
  { jenis: "akta", nama: "Akta kelahiran", wajib: true },
  { jenis: "kk", nama: "Kartu Keluarga (KK)", wajib: true },
  { jenis: "skhun", nama: "SKHUN / ijazah SD/MI (dilegalisir)", wajib: true }, // TODO: konfirmasi ke pondok apakah SKHUN atau ijazah/SKL yang diterima
  { jenis: "nisn", nama: "Kartu/bukti NISN", wajib: true },
  { jenis: "pasfoto", nama: "Pas foto 3x4 (hitam putih)", wajib: true },
  { jenis: "bukti_transfer", nama: `Bukti transfer pendaftaran`, wajib: true },
] as const;

// Berkas FISIK yang diserahkan ke panitia (jumlah lembar sesuai brosur). Dicentang panitia di dasbor.
export const BERKAS_FISIK = [
  { jenis: "akta", nama: "Fotokopi akta kelahiran", perlu: 2 },
  { jenis: "kk", nama: "Fotokopi Kartu Keluarga", perlu: 2 },
  { jenis: "pasfoto_3x4", nama: "Pas foto 3x4 hitam putih", perlu: 4 },
  { jenis: "pasfoto_3x2", nama: "Pas foto 3x2 hitam putih", perlu: 4 },
  { jenis: "nisn", nama: "Fotokopi NISN", perlu: 1 },
  { jenis: "skhun", nama: "SKHUN/ijazah SD/MI dilegalisir", perlu: 4 },
] as const;

export const STATUS: Record<string, { teks: string; kelas: string }> = {
  draft: { teks: "Berkas belum lengkap", kelas: "bg-garis text-tinta" },
  menunggu_verifikasi: { teks: "Menunggu verifikasi panitia", kelas: "bg-kunyit/30 text-tinta" },
  terverifikasi: { teks: "Pembayaran terverifikasi", kelas: "bg-hijau/15 text-hijau-tua" },
  ditolak: { teks: "Perlu perbaikan", kelas: "bg-bahaya/15 text-bahaya" },
  lulus: { teks: "Lulus seleksi", kelas: "bg-hijau text-white" },
  tidak_lulus: { teks: "Tidak lulus seleksi", kelas: "bg-tinta text-white" },
};

export const KARTU_STATUS = ["terverifikasi", "lulus", "tidak_lulus"];
