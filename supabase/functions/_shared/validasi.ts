// Validasi formulir pendaftar (dipakai register dan admin-aksi). Cermin dari src/lib/formulir.ts.
export const normWa = (s: unknown) => {
  const d = String(s ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("62")) return d;
  if (d.startsWith("0")) return "62" + d.slice(1);
  return d;
};
const WA = /^628[0-9]{7,12}$/;
const teks = (v: unknown, min = 1, max = 200) =>
  typeof v === "string" && v.trim().length >= min && v.trim().length <= max;

function tanggalLahirValid(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = new Date(`${s}T00:00:00Z`);
  if (isNaN(+t) || t.toISOString().slice(0, 10) !== s) return false;
  const umur = (Date.now() - +t) / 3.15576e10;
  return umur >= 8 && umur <= 22;
}

export function validasi(d: Record<string, unknown>): string | null {
  if (!teks(d.nama, 3, 100)) return "Nama lengkap wajib diisi (3–100 huruf).";
  if (!/^[0-9]{16}$/.test(String(d.nik))) return "NIK harus 16 digit angka.";
  if (!/^[0-9]{10}$/.test(String(d.nisn))) return "NISN harus 10 digit angka.";
  if (!["L", "P"].includes(String(d.jenis_kelamin))) return "Pilih jenis kelamin.";
  if (!teks(d.tempat_lahir, 2, 80)) return "Tempat lahir wajib diisi.";
  if (!tanggalLahirValid(String(d.tanggal_lahir))) return "Tanggal lahir tidak valid.";
  if (!teks(d.alamat, 10, 300)) return "Alamat wajib diisi lengkap.";
  if (!teks(d.nama_ayah, 3, 100) || !teks(d.nama_ibu, 3, 100)) return "Nama ayah dan ibu wajib diisi.";
  if (!WA.test(normWa(d.no_wa_wali))) return "Nomor WhatsApp wali tidak valid.";
  if (String(d.no_wa ?? "").trim() && !WA.test(normWa(d.no_wa))) return "Nomor WhatsApp peserta tidak valid.";
  if (!teks(d.asal_sekolah, 3, 120)) return "Asal sekolah wajib diisi.";
  if (!["SD", "MI"].includes(String(d.jenjang_asal))) return "Pilih SD atau MI.";
  const th = Number(d.tahun_lulus), y = new Date().getFullYear();
  if (!(th >= y - 6 && th <= y + 1)) return "Tahun lulus tidak valid.";
  const j = Number(d.hafalan_juz ?? 0);
  if (!(Number.isInteger(j) && j >= 0 && j <= 30)) return "Hafalan juz harus 0–30.";
  if (d.consent !== true) return "Persetujuan wali wajib dicentang.";
  return null;
}

// Pesan galat dari fungsi SQL daftar_baru
export function galatDaftar(msg: string): { error: string; status: number } | null {
  if (msg.includes("DITUTUP")) return { error: "Pendaftaran sedang ditutup.", status: 403 };
  if (msg.includes("KUOTA_PENUH")) return { error: "Kuota untuk jenis kelamin ini sudah terpenuhi.", status: 409 };
  return null;
}
