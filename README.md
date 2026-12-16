# PMB Al-Iman Tahfidzul Qur'an 2027–2028 (Preact + Supabase + Cloudflare)

Pendaftaran santri mobile-first, ringan untuk HP RAM 2 GB, gratis, dengan keamanan berlapis.

## Struktur
- `supabase/schema.sql` — tabel, kunci akses (RLS), bucket privat, RPC admin
- `supabase/functions/` — `register`, `peserta`, `kartu` (publik) dan `admin-berkas`, `admin-aksi` (panitia)
- `src/` — situs PUBLIK (Home dengan ekstrakurikuler & fasilitas, Daftar, Status, Kartu lewat `#/k/<token>`). Isi halaman depan ada di `src/content.ts`. Tidak ada kode atau tautan admin sama sekali.
- `admin-app/` — aplikasi PANITIA, di-build terpisah untuk domain lain (`npm run build:admin` → `dist-admin`)
- `public/_headers` dan `public-admin/_headers` — header keamanan (CSP, HSTS) masing-masing situs

## Menjalankan di localhost (tanpa deploy, memakai database Supabase milik sendiri)
Fungsi di `supabase/functions/` dijalankan langsung oleh server dev (`dev/fungsi-lokal.ts`), jadi tidak ada yang perlu di-deploy ke Supabase
atau Cloudflare. Datanya tetap tersimpan di database Supabase milikmu.
1. `npm install` (sekali saja).
2. Salin `.env.example` → `.env`, lalu isi `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Supabase → Project Settings → API) dan
   `SUPABASE_SERVICE_ROLE_KEY` (kunci rahasia di halaman yang sama; hanya dibaca server dev di komputermu, tidak ikut ke browser).
3. Database: `supabase/schema.sql` harus sudah dijalankan di SQL Editor. Kalau databasemu dibuat dari skema lama, jalankan juga
   `supabase/audit.sql` (tab Aktivitas) dan `supabase/login-sandi.sql` (login email + sandi tanpa MFA).
4. Akun panitia: Supabase → Authentication → Add user, lalu `insert into staff(user_id, role) values ('<UUID user>', 'super');`
5. Dua terminal:
   ```
   npm run dev           # situs peserta  -> http://localhost:5173
   npm run dev:admin     # panel panitia  -> http://localhost:5174 (atau port yang tertulis di terminal)
   ```
Catatan: Turnstile di localhost memakai kunci uji yang selalu lolos. Perubahan kode fungsi langsung terpakai di permintaan berikutnya.
Bagian di bawah ("Langkah pasang") baru diperlukan **nanti saat deploy**.

## Langkah pasang (NANTI, saat deploy)
1. **Domain**: daftar di https://domain.digitalplat.org (mis. `domainanda.us.kg`), arahkan nameserver ke Cloudflare.
2. **Supabase**: buat proyek (pilih region Singapura) → SQL Editor → tempel & jalankan `supabase/schema.sql`.
3. **Turnstile**: Cloudflare Dashboard → Turnstile → buat widget untuk domain Anda. Simpan *site key* dan *secret key*.
4. **Edge Functions** (butuh Supabase CLI):
   ```
   supabase link --project-ref <ref>
   supabase secrets set TURNSTILE_SECRET=<secret> ORIGIN_PUBLIK=https://domainanda.us.kg ORIGIN_ADMIN=https://domain-panitia-anda
   supabase functions deploy register --no-verify-jwt
   supabase functions deploy peserta --no-verify-jwt
   supabase functions deploy kartu --no-verify-jwt
   supabase functions deploy admin-berkas --no-verify-jwt
   supabase functions deploy admin-aksi --no-verify-jwt
   supabase functions deploy admin-masuk --no-verify-jwt
   ```
   (`--no-verify-jwt` aman di sini: keenamnya punya pengamanan sendiri — Turnstile, PIN + batas PIN salah, token kartu acak 144 bit + batas tebakan, batas salah sandi panitia (`admin-masuk`), dan cek JWT staf.)
5. **Akun panitia**: Supabase → Authentication → Add user (nonaktifkan "Sign ups" di pengaturan Auth!). Lalu di SQL Editor:
   `insert into staff(user_id, role) values ('<UUID user>', 'super');`  (peran: super / keuangan / seleksi)
6. **Frontend**: salin `.env.example` → `.env`, isi nilainya. Isi `VITE_URL_PUBLIK` (dipakai untuk tautan kartu di pesan WA). `src/config.ts` sudah berisi data brosur; cari `TODO` untuk yang belum pasti (jadwal ujian, lokasi tes, SKHUN atau ijazah).
   ```
   npm install            # wajib: ada dependensi baru (jsqr), package-lock.json ikut diperbarui
   npm run build          # situs publik  -> dist/
   npm run build:admin    # situs panitia -> dist-admin/
   ```
   Buat **dua proyek Cloudflare Pages**: `dist/` di domain publik, `dist-admin/` di domain panitia (domain berbeda, jangan diumumkan).
   Atur env yang sama di keduanya (Turnstile site key tidak dipakai di panitia).
7. **Uji**: coba daftar, unggah 6 berkas berturut-turut, login panitia (coba salah 3x untuk menguji penahanan), verifikasi, Hubungi via WA, buka kartu, pindai QR di HP. Uji juga di HP lawas asli dan mode "Slow 4G".

## Skema v2 (jika sebelumnya sudah menjalankan skema lama)
`schema.sql` ditulis ulang untuk instalasi baru. Kolom dan aturannya berubah (NISN, `no_wa_wali`, jenjang SD/MI, berkas baru, kuota, kartu), jadi jika skema lama sudah dijalankan: buat proyek Supabase baru, atau hapus tabel lama lalu jalankan ulang. Pada Supabase, fungsi memakai `search_path = public, extensions` karena pgcrypto ada di schema `extensions`.

## Alur kerja panitia
- **Keuangan**: lihat bukti transfer → *Verifikasi bayar* / *Tolak* (alasan wajib, dibaca peserta) → *Hubungi via WA* (tujuan: nomor wali, pesan terisi, tautan kartu di dalamnya).
- **Seleksi**: lihat berkas (kecuali bukti transfer), centang berkas fisik yang diterima, *Luluskan* / *Tidak lulus*, lalu *Hubungi via WA*.
- **Hari ujian** (seleksi/super): tab *Scan QR* → data diri + pas foto + status muncul; *Tandai hadir* mencegah kartu dipakai dua kali.
- **Super**: tab *Kuota* (buka/tutup pendaftaran, kuota putra/putri, buka pengumuman), *Input manual* untuk yang daftar ke kantor (boleh tunai), *Atur ulang PIN*.
- Teks pesan WA ada di `admin-app/templates.ts` (teks lulus/tidak lulus hanya contoh).
- WhatsApp hanya membawa teks. Gambar kartu PNG lewat tombol Unduh/Bagikan di dialog, lalu dilampirkan manual bila perlu; peserta juga bisa menyimpan PNG dari halaman kartu.

## Kebijakan atur ulang PIN
PIN baru hanya tampil sekali di layar panitia dan tidak dikirim lewat chat. Cocokkan dulu identitas wali (nama, tanggal lahir anak, nomor WA terdaftar), lalu sampaikan langsung.

## Foto landing page
Masih placeholder. Taruh foto di `public/foto/` dan isi alamatnya di `src/content.ts`.

## Soal domain panitia terpisah
Memisahkan domain menghilangkan halaman login dari situs publik, tapi bukan satu-satunya pengaman. Perlindungan sebenarnya:
tidak ada pendaftaran akun publik (Sign ups dimatikan), hanya user di tabel `staff` yang berfungsi, login panitia lewat fungsi `admin-masuk` (salah 3x dalam 10 menit → akun ditahan 10 menit, dihitung di server),
dan CORS `admin-berkas` hanya menerima domain panitia. Tambahan opsional: pasang Cloudflare Access di domain panitia
agar hanya email tertentu yang bisa membuka halamannya (periksa batas paket gratisnya di dokumentasi Cloudflare).

## Keamanan login panitia (email + sandi)
Panel panitia memakai email + kata sandi tanpa MFA. Penahanan salah 3x dihitung di server oleh `admin-masuk` (per email dan per IP), jadi
tidak bisa dilewati lewat tampilan. Catatan jujur: jalur langsung ke API login Supabase tetap ada dan hanya dibatasi batas bawaan Supabase
per IP, tanpa penahanan per akun. Karena itu:
- Pakai kata sandi panjang dan unik untuk setiap panitia (frasa 4 kata acak atau pengelola sandi), jangan dipakai ulang di tempat lain.
- Batasi jumlah akun staf seperlunya, dan hapus akun panitia yang sudah tidak bertugas.
- Pantau tab *Aktivitas* (aksi *Masuk (login)* tercatat beserta IP).
- Opsional memperketat: aktifkan CAPTCHA di Supabase → Authentication → Attack Protection, lalu tambahkan token CAPTCHA ke alur `admin-masuk`.
- Akun yang sebelumnya mendaftarkan MFA tidak perlu dihapus faktornya; MFA tidak lagi diminta.

## Wajib dilakukan sebelum dipakai nyata
- Matikan **Sign ups** di Supabase Auth (agar orang luar tak bisa membuat akun).
- Cadangan data: paket gratis tidak punya backup otomatis. Ekspor database & berkas secara berkala, simpan terenkripsi.
- Proyek gratis dijeda setelah 7 hari tanpa aktivitas — pantau saat di luar masa pendaftaran.
- Ganti kunci uji Turnstile dengan kunci asli.
- Periksa CSP di `public/_headers` dan `public-admin/_headers` lewat konsol browser; sesuaikan bila ada sumber yang terblokir. Admin kini mengizinkan kamera (`camera=(self)`) untuk pemindai QR.
- Konfirmasi ke pondok: apakah yang diterima SKHUN atau ijazah/surat keterangan lulus, jadwal ujian, dan lokasi tes (lihat `TODO` di `src/config.ts`).
- Minta orang lain meninjau `schema.sql` (RLS) dan menguji akses sebelum membuka pendaftaran.
