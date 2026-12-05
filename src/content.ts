// Isi halaman depan. Nama ekstrakurikuler & fasilitas dari brosur.
// FOTO MASIH DUMMY: kosongkan `foto` = tampil kotak placeholder.
// Saat foto siap: taruh berkasnya di public/foto/ (JPG/WebP, lebar ±800px, di bawah 150 KB)
// lalu isi, mis. foto: "/foto/ekskul-panahan.jpg".
export type Item = { nama: string; foto?: string };

export const VISI = "Terwujudnya generasi Ahlul Qur'an yang militan, berilmu, berakhlaq mulia dan mandiri.";

export const PROGRAM_UNGGULAN = [
  "Tahsinul qiro'ah bersanad",
  "Hafalan Al-Qur'an mutqin",
  "Pembelajaran dengan sistem mulazamah dengan metode privat",
  "Pengasuhan dengan sistem usroh",
];

export const EKSKUL: Item[] = [
  { nama: "Muhadatsah Bahasa Arab", foto: "" },
  { nama: "Public Speaking Bahasa Arab & Indonesia", foto: "" },
  { nama: "Memanah", foto: "" },
  { nama: "Berkuda", foto: "" },
  { nama: "Berenang", foto: "" },
  { nama: "Pengembangan Life Skill", foto: "" },
  { nama: "Sepak Bola", foto: "" },
  { nama: "Beladiri", foto: "" },
  { nama: "Outbond", foto: "" },
];

export const FASILITAS: Item[] = [
  { nama: "Fasilitas belajar, asrama, dan ibadah", foto: "" },
  { nama: "Tenaga pengajar dan pembimbing lulusan dalam dan luar negeri", foto: "" },
  { nama: "Alat-alat olah raga", foto: "" },
  { nama: "Fasilitas outbound & kegiatan outdoor", foto: "" },
  { nama: "Lapangan minisoccer", foto: "" },
  { nama: "Kuda dan stable", foto: "" },
  { nama: "Panahan & lapangannya", foto: "" },
  { nama: "Lapangan voli", foto: "" },
  { nama: "Kolam renang", foto: "" },
];
