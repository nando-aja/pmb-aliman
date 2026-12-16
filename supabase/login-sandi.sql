-- Login panitia: email + kata sandi (tanpa MFA), dengan batas salah 3x/10 menit di Edge Function admin-masuk.
-- Jalankan di Supabase SQL Editor SAAT DEPLOY, bersamaan dengan deploy admin-masuk, admin-aksi, admin-berkas
-- dan frontend panitia yang baru. Jangan dijalankan lebih awal: begitu ini aktif, sesi tanpa MFA diterima.
-- Nama _peran_aal2 dipertahankan dari versi lama agar semua RPC admin_* tidak perlu diubah.
create or replace function _peran_aal2()
returns text language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from staff where user_id = auth.uid();
  if r is null then raise exception 'Bukan staf' using errcode = '42501'; end if;
  return r;
end $$;

revoke all on function _peran_aal2 from public, anon, authenticated;
