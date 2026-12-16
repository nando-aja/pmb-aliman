-- ============================================================
-- SKEMA PMB SANTRI v2  (jalankan di Supabase > SQL Editor)
-- Prinsip: tabel TIDAK bisa diakses langsung dari browser.
-- Semua akses lewat Edge Function (service_role) atau RPC admin
-- yang mengecek peran staf + mencatat audit log.
-- Jika sebelumnya sudah menjalankan skema v1: hapus tabelnya dulu
-- (atau buat proyek baru), lalu jalankan berkas ini dari awal.
-- ============================================================
create extension if not exists pgcrypto with schema extensions;

-- Pengaturan tunggal: buka/tutup pendaftaran, kuota, rilis pengumuman
create table pengaturan (
  id int primary key default 1 check (id = 1),
  pendaftaran_dibuka boolean not null default true,
  pengumuman_dibuka boolean not null default false,  -- false = hasil lulus/tidak lulus belum terlihat peserta
  kuota_putra int check (kuota_putra is null or kuota_putra >= 0),  -- null = tanpa batas
  kuota_putri int check (kuota_putri is null or kuota_putri >= 0)
);
insert into pengaturan (id) values (1) on conflict do nothing;

create table pendaftar (
  id uuid primary key default gen_random_uuid(),
  no_reg text unique not null,
  pin_hash text not null,
  gelombang int not null default 1,
  status text not null default 'draft'
    check (status in ('draft','menunggu_verifikasi','terverifikasi','ditolak','lulus','tidak_lulus')),
  catatan_admin text,
  sumber text not null default 'online' check (sumber in ('online','kantor')),
  metode_bayar text not null default 'transfer' check (metode_bayar in ('transfer','tunai')),
  check (sumber = 'kantor' or metode_bayar = 'transfer'),   -- online wajib transfer
  -- data diri
  nama text not null,
  nik text not null check (nik ~ '^[0-9]{16}$'),
  nisn text not null check (nisn ~ '^[0-9]{10}$'),
  jenis_kelamin text not null check (jenis_kelamin in ('L','P')),
  tempat_lahir text not null,
  tanggal_lahir date not null,
  alamat text not null,
  no_wa text check (no_wa is null or no_wa ~ '^628[0-9]{7,12}$'),      -- opsional (anak SD sering belum punya)
  email text,
  -- keluarga
  nama_ayah text not null,
  nama_ibu text not null,
  no_wa_wali text not null check (no_wa_wali ~ '^628[0-9]{7,12}$'),     -- tujuan pesan panitia
  pekerjaan_ortu text,
  -- pendidikan & kesehatan
  asal_sekolah text not null,
  jenjang_asal text not null check (jenjang_asal in ('SD','MI')),
  tahun_lulus int not null check (tahun_lulus between 1990 and 2100),
  hafalan_juz int not null default 0 check (hafalan_juz between 0 and 30),
  riwayat_penyakit text,
  -- kartu & ujian
  kartu_token text unique,
  kartu_token_at timestamptz,
  berkas_fisik jsonb not null default '{}'::jsonb,   -- {"akta":2,"kk":2,...} jumlah lembar yang sudah diterima panitia
  hadir_at timestamptz,
  hadir_oleh uuid,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on pendaftar (status);
create index on pendaftar (nik);
create index on pendaftar (created_at desc);

create table berkas (
  id uuid primary key default gen_random_uuid(),
  pendaftar_id uuid not null references pendaftar(id) on delete cascade,
  jenis text not null check (jenis in ('akta','kk','skhun','nisn','pasfoto','bukti_transfer')),
  path text not null,
  created_at timestamptz not null default now(),
  unique (pendaftar_id, jenis)
);

create table staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super','keuangan','seleksi'))
);

create table audit_log (
  id bigserial primary key,
  actor uuid,
  action text not null,
  target uuid,
  meta jsonb,
  created_at timestamptz not null default now()
);

create table percobaan (
  key text not null,
  at timestamptz not null default now()
);
create index on percobaan (key, at);

-- Kunci semua tabel: tanpa policy = tidak ada akses dari anon/authenticated
alter table pengaturan enable row level security;
alter table pendaftar  enable row level security;
alter table berkas     enable row level security;
alter table staff      enable row level security;
alter table audit_log  enable row level security;
alter table percobaan  enable row level security;
revoke all on pengaturan, pendaftar, berkas, staff, audit_log, percobaan from anon, authenticated;
revoke all on sequence audit_log_id_seq from anon, authenticated;

-- Edge Function memakai peran service_role. Beri hak eksplisit agar tetap jalan walau opsi
-- "Grant API access to new tables automatically" saat membuat proyek Supabase dibiarkan mati.
grant usage on schema public to service_role;
grant all on pengaturan, pendaftar, berkas, staff, audit_log, percobaan to service_role;
grant all on sequence audit_log_id_seq to service_role;

-- ---------- Bucket privat untuk berkas ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('berkas','berkas', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;
-- (tanpa policy storage: hanya service_role / signed URL yang bisa akses)

-- ---------- Pembantu ----------
-- Normalisasi nomor WA: 0812.., +62 812.., 62812.. -> 62812..
create or replace function norm_wa(p text)
returns text language sql immutable as $$
  select case
    when p is null or regexp_replace(p, '[^0-9]', '', 'g') = '' then null
    when regexp_replace(p, '[^0-9]', '', 'g') like '62%' then regexp_replace(p, '[^0-9]', '', 'g')
    when regexp_replace(p, '[^0-9]', '', 'g') like '0%'  then '62' || substr(regexp_replace(p, '[^0-9]', '', 'g'), 2)
    else regexp_replace(p, '[^0-9]', '', 'g')
  end
$$;

create or replace function token_acak()
returns text language sql volatile set search_path = public, extensions as $$
  select translate(encode(gen_random_bytes(18), 'base64'), '+/=', '-_')   -- 144 bit, 24 karakter
$$;

-- ---------- Fungsi untuk Edge Function (hanya service_role) ----------
create or replace function daftar_baru(p jsonb, p_no_reg text, p_pin text,
  p_sumber text default 'online', p_metode text default 'transfer')
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid; s pengaturan%rowtype; v_jk text := p->>'jenis_kelamin'; v_kuota int; v_terisi int;
begin
  select * into s from pengaturan where id = 1;
  if p_sumber = 'online' and not s.pendaftaran_dibuka then raise exception 'DITUTUP'; end if;

  v_kuota := case when v_jk = 'L' then s.kuota_putra else s.kuota_putri end;
  if v_kuota is not null then
    select count(*) into v_terisi from pendaftar
      where jenis_kelamin = v_jk and status in ('menunggu_verifikasi','terverifikasi','lulus');
    if v_terisi >= v_kuota then raise exception 'KUOTA_PENUH'; end if;
  end if;

  insert into pendaftar (no_reg, pin_hash, status, sumber, metode_bayar, nama, nik, nisn, jenis_kelamin,
    tempat_lahir, tanggal_lahir, alamat, no_wa, email, nama_ayah, nama_ibu, no_wa_wali, pekerjaan_ortu,
    asal_sekolah, jenjang_asal, tahun_lulus, hafalan_juz, riwayat_penyakit)
  values (p_no_reg, crypt(p_pin, gen_salt('bf', 10)),
    case when p_sumber = 'kantor' then 'menunggu_verifikasi' else 'draft' end, p_sumber, p_metode,
    btrim(p->>'nama'), p->>'nik', p->>'nisn', v_jk, btrim(p->>'tempat_lahir'),
    (p->>'tanggal_lahir')::date, btrim(p->>'alamat'), norm_wa(p->>'no_wa'), nullif(btrim(p->>'email'),''),
    btrim(p->>'nama_ayah'), btrim(p->>'nama_ibu'), norm_wa(p->>'no_wa_wali'), nullif(btrim(p->>'pekerjaan_ortu'),''),
    btrim(p->>'asal_sekolah'), p->>'jenjang_asal', (p->>'tahun_lulus')::int, coalesce((p->>'hafalan_juz')::int,0),
    nullif(btrim(p->>'riwayat_penyakit'),''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function cek_pin(p_no_reg text, p_pin text)
returns uuid language sql security definer set search_path = public, extensions as $$
  select id from pendaftar where no_reg = p_no_reg and pin_hash = crypt(p_pin, pin_hash);
$$;

create or replace function reset_pin(p_id uuid, p_pin text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_no text;
begin
  update pendaftar set pin_hash = crypt(p_pin, gen_salt('bf', 10)) where id = p_id returning no_reg into v_no;
  if v_no is not null then delete from percobaan where key = 'gagal:reg:' || v_no; end if;
  return v_no;
end $$;

-- Hitung saja (tidak menambah) — dipakai untuk membatasi PIN salah
create or replace function hitung_percobaan(p_key text, p_window_menit int default 15)
returns int language sql security definer set search_path = public as $$
  select count(*)::int from percobaan where key = p_key and at > now() - make_interval(mins => p_window_menit);
$$;

create or replace function catat_percobaan(p_key text, p_window_menit int default 15)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from percobaan where at < now() - interval '1 day';
  insert into percobaan(key) values (p_key);
  select count(*) into n from percobaan where key = p_key and at > now() - make_interval(mins => p_window_menit);
  return n;
end $$;

create or replace function catat_audit(p_actor uuid, p_action text, p_target uuid, p_meta jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_log(actor, action, target, meta) values (p_actor, p_action, p_target, p_meta);
$$;

create or replace function peran_staf(p_user uuid)
returns text language sql security definer set search_path = public as $$
  select role from staff where user_id = p_user;
$$;

-- Info publik untuk halaman depan: buka/tutup dan sisa kuota (tanpa data pribadi)
create or replace function info_publik()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s pengaturan%rowtype; tp int; ti int;
begin
  select * into s from pengaturan where id = 1;
  select count(*) filter (where jenis_kelamin = 'L'), count(*) filter (where jenis_kelamin = 'P')
    into tp, ti from pendaftar where status in ('menunggu_verifikasi','terverifikasi','lulus');
  return jsonb_build_object(
    'dibuka', s.pendaftaran_dibuka,
    'sisa_putra', case when s.kuota_putra is null then null else greatest(s.kuota_putra - tp, 0) end,
    'sisa_putri', case when s.kuota_putri is null then null else greatest(s.kuota_putri - ti, 0) end);
end $$;

-- Data minimal untuk halaman kartu publik (lewat token). Hasil seleksi disamarkan sebelum pengumuman dibuka.
create or replace function ambil_kartu(p_token text)
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object('nama', p.nama, 'no_reg', p.no_reg, 'jenis_kelamin', p.jenis_kelamin,
    'gelombang', p.gelombang,
    'status', case when p.status in ('lulus','tidak_lulus') and not (select pengumuman_dibuka from pengaturan where id = 1)
                   then 'terverifikasi' else p.status end)
  from pendaftar p
  where p.kartu_token = p_token and p.status in ('terverifikasi','lulus','tidak_lulus');
$$;

revoke all on function norm_wa, token_acak, daftar_baru, cek_pin, reset_pin, hitung_percobaan, catat_percobaan,
  catat_audit, peran_staf, info_publik, ambil_kartu from public, anon, authenticated;
grant execute on function daftar_baru, cek_pin, reset_pin, hitung_percobaan, catat_percobaan,
  catat_audit, peran_staf, info_publik, ambil_kartu to service_role;

-- ---------- RPC admin (cek peran staf + audit) ----------
-- Nama _peran_aal2 dipertahankan dari versi lama (dulu mewajibkan MFA) agar semua RPC tidak perlu diubah;
-- sekarang hanya memastikan pemanggil terdaftar di tabel staff. Batas salah sandi ada di Edge Function admin-masuk.
create or replace function _peran_aal2()
returns text language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from staff where user_id = auth.uid();
  if r is null then raise exception 'Bukan staf' using errcode = '42501'; end if;
  return r;
end $$;

-- Peran + pengaturan + hitungan (tanpa data pribadi); dipanggil saat dasbor dibuka
create or replace function admin_ringkasan()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r text := _peran_aal2();
begin
  return jsonb_build_object(
    'peran', r,
    'pengaturan', (select to_jsonb(s) - 'id' from pengaturan s where id = 1),
    'hitung', (select coalesce(jsonb_agg(jsonb_build_object('jk', jenis_kelamin, 'status', status, 'n', n)), '[]'::jsonb)
               from (select jenis_kelamin, status, count(*) as n from pendaftar group by 1, 2) t));
end $$;

create or replace function admin_set_pengaturan(p_dibuka boolean, p_pengumuman boolean, p_kuota_putra int, p_kuota_putri int)
returns void language plpgsql security definer set search_path = public as $$
declare r text := _peran_aal2();
begin
  if r <> 'super' then raise exception 'Hanya peran super yang boleh mengubah pengaturan' using errcode = '42501'; end if;
  update pengaturan set pendaftaran_dibuka = p_dibuka, pengumuman_dibuka = p_pengumuman,
    kuota_putra = p_kuota_putra, kuota_putri = p_kuota_putri where id = 1;
  insert into audit_log(actor, action, meta) values (auth.uid(), 'set_pengaturan',
    jsonb_build_object('dibuka', p_dibuka, 'pengumuman', p_pengumuman, 'kuota_putra', p_kuota_putra, 'kuota_putri', p_kuota_putri));
end $$;

-- Keuangan hanya melihat kolom minimal; seleksi/super melihat lebih lengkap.
create or replace function admin_list_pendaftar(p_status text default null, p_cari text default null,
  p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r text := _peran_aal2(); hasil jsonb;
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_off int := greatest(coalesce(p_offset, 0), 0);
begin
  select coalesce(jsonb_agg(s.x order by s.ord desc), '[]'::jsonb) into hasil from (
    select p.created_at as ord,
      case when r = 'keuangan' then
        jsonb_build_object('id',p.id,'no_reg',p.no_reg,'nama',p.nama,'status',p.status,
          'catatan_admin',p.catatan_admin,'created_at',p.created_at,'sumber',p.sumber,'metode_bayar',p.metode_bayar,
          'kartu_ada', p.kartu_token is not null,
          'punya_bukti', exists(select 1 from berkas b where b.pendaftar_id = p.id and b.jenis = 'bukti_transfer'))
      else
        jsonb_build_object('id',p.id,'no_reg',p.no_reg,'nama',p.nama,'status',p.status,
          'catatan_admin',p.catatan_admin,'created_at',p.created_at,'sumber',p.sumber,'metode_bayar',p.metode_bayar,
          'nik',p.nik,'nisn',p.nisn,'jenis_kelamin',p.jenis_kelamin,'tempat_lahir',p.tempat_lahir,
          'tanggal_lahir',p.tanggal_lahir,'alamat',p.alamat,'no_wa',p.no_wa,'no_wa_wali',p.no_wa_wali,
          'nama_ayah',p.nama_ayah,'nama_ibu',p.nama_ibu,'asal_sekolah',p.asal_sekolah,'jenjang_asal',p.jenjang_asal,
          'tahun_lulus',p.tahun_lulus,'hafalan_juz',p.hafalan_juz,'riwayat_penyakit',p.riwayat_penyakit,
          'berkas_fisik',p.berkas_fisik,'hadir_at',p.hadir_at,'kartu_ada', p.kartu_token is not null,
          'ganda', exists(select 1 from pendaftar q where q.nik = p.nik and q.id <> p.id),
          -- seleksi tidak boleh melihat bukti transfer
          'berkas',(select coalesce(jsonb_agg(b.jenis), '[]'::jsonb) from berkas b
                    where b.pendaftar_id = p.id and (r = 'super' or b.jenis <> 'bukti_transfer')))
      end as x
    from pendaftar p
    where (p_status is null or p.status = p_status)
      and (p_cari is null or p.nama ilike '%' || p_cari || '%' or p.no_reg ilike '%' || p_cari || '%')
    order by p.created_at desc
    limit v_lim offset v_off
  ) s;
  insert into audit_log(actor, action, meta)
    values (auth.uid(), 'list', jsonb_build_object('status', p_status, 'cari', p_cari, 'offset', v_off));
  return hasil;
end $$;

-- Mesin status (PRD bagian 4) ditegakkan di sini, bukan di tombol.
create or replace function admin_set_status(p_id uuid, p_status text, p_catatan text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  r text := _peran_aal2(); v pendaftar%rowtype; ok boolean; cat text := nullif(btrim(coalesce(p_catatan, '')), '');
begin
  if p_status not in ('terverifikasi','ditolak','lulus','tidak_lulus') then raise exception 'Status tidak valid'; end if;
  if r = 'keuangan' and p_status not in ('terverifikasi','ditolak') then
    raise exception 'Peran keuangan hanya boleh memverifikasi atau menolak pembayaran' using errcode = '42501';
  end if;
  if r = 'seleksi' and p_status not in ('lulus','tidak_lulus') then
    raise exception 'Peran seleksi hanya boleh menetapkan kelulusan' using errcode = '42501';
  end if;

  select * into v from pendaftar where id = p_id for update;
  if not found then raise exception 'Pendaftar tidak ditemukan'; end if;

  if p_status in ('terverifikasi','ditolak') then
    ok := v.status = 'menunggu_verifikasi' or (p_status = 'ditolak' and v.status = 'terverifikasi');
  else
    ok := v.status = 'terverifikasi' or (v.status in ('lulus','tidak_lulus') and v.status <> p_status);
  end if;
  if not ok then raise exception 'Status % tidak bisa diubah menjadi %', v.status, p_status; end if;

  if p_status = 'ditolak' and cat is null then raise exception 'Alasan penolakan wajib diisi'; end if;
  if p_status = 'terverifikasi' and v.sumber = 'online'
     and not exists (select 1 from berkas where pendaftar_id = p_id and jenis = 'bukti_transfer') then
    raise exception 'Bukti transfer belum diunggah';
  end if;

  update pendaftar set status = p_status, catatan_admin = cat,
    kartu_token = case when p_status = 'terverifikasi' and kartu_token is null then token_acak() else kartu_token end,
    kartu_token_at = case when p_status = 'terverifikasi' and kartu_token is null then now() else kartu_token_at end
  where id = p_id;
  insert into audit_log(actor, action, target, meta)
    values (auth.uid(), 'set_status', p_id, jsonb_build_object('dari', v.status, 'status', p_status, 'catatan', cat));
end $$;

-- Cabut atau buat ulang tautan kartu (FR-14)
create or replace function admin_kartu(p_id uuid, p_aksi text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r text := _peran_aal2(); v_tok text;
begin
  if r not in ('keuangan','super') then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  if p_aksi not in ('cabut','baru') then raise exception 'Aksi tidak valid'; end if;
  if not exists (select 1 from pendaftar where id = p_id and status in ('terverifikasi','lulus','tidak_lulus')) then
    raise exception 'Kartu hanya untuk peserta terverifikasi' using errcode = '42501';
  end if;
  v_tok := case when p_aksi = 'baru' then token_acak() else null end;
  update pendaftar set kartu_token = v_tok, kartu_token_at = case when v_tok is null then null else now() end where id = p_id;
  insert into audit_log(actor, action, target, meta) values (auth.uid(), 'kartu_' || p_aksi, p_id, null);
  return v_tok;
end $$;

-- Data untuk tombol Hubungi via WA (FR-07..FR-11). Tujuan = nomor WALI.
create or replace function admin_kontak_wa(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r text := _peran_aal2(); v pendaftar%rowtype; ok boolean;
begin
  select * into v from pendaftar where id = p_id;
  if not found then raise exception 'Pendaftar tidak ditemukan'; end if;
  if v.status in ('terverifikasi','ditolak') then ok := r in ('keuangan','super');
  elsif v.status in ('lulus','tidak_lulus') then ok := r in ('seleksi','super');
  else ok := false; end if;
  if not ok then raise exception 'Tidak diizinkan menghubungi pada status ini' using errcode = '42501'; end if;
  insert into audit_log(actor, action, target, meta)
    values (auth.uid(), 'hubungi_wa', p_id, jsonb_build_object('template', v.status));
  return jsonb_build_object('nomor', norm_wa(v.no_wa_wali), 'nama', v.nama, 'status', v.status,
    'token', v.kartu_token, 'catatan', v.catatan_admin, 'no_reg', v.no_reg, 'jenis_kelamin', v.jenis_kelamin);
end $$;

-- Daftar centang berkas fisik (fotokopi/legalisir) yang diterima panitia
create or replace function admin_set_berkas_fisik(p_id uuid, p_jenis text, p_jumlah int)
returns void language plpgsql security definer set search_path = public as $$
declare r text := _peran_aal2();
begin
  if r not in ('super','seleksi') then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  if p_jenis not in ('akta','kk','skhun','nisn','pasfoto_3x4','pasfoto_3x2') or p_jumlah not between 0 and 10 then
    raise exception 'Parameter tidak valid';
  end if;
  update pendaftar set berkas_fisik = jsonb_set(berkas_fisik, array[p_jenis], to_jsonb(p_jumlah)) where id = p_id;
  if not found then raise exception 'Pendaftar tidak ditemukan'; end if;
  insert into audit_log(actor, action, target, meta)
    values (auth.uid(), 'berkas_fisik', p_id, jsonb_build_object('jenis', p_jenis, 'jumlah', p_jumlah));
end $$;

-- Pemindaian QR kartu saat ujian (FR-17). Tanpa NIK dan riwayat penyakit.
create or replace function admin_scan(p_no_reg text, p_tandai boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r text := _peran_aal2(); v pendaftar%rowtype; k text := upper(btrim(coalesce(p_no_reg, '')));
  valid boolean; sudah boolean;
begin
  if r not in ('seleksi','super') then raise exception 'Tidak diizinkan' using errcode = '42501'; end if;
  select * into v from pendaftar where no_reg = k;
  if not found then return jsonb_build_object('ditemukan', false); end if;
  valid := v.status in ('terverifikasi','lulus','tidak_lulus');
  sudah := v.hadir_at is not null;
  if p_tandai and valid and not sudah then
    v.hadir_at := now();
    update pendaftar set hadir_at = v.hadir_at, hadir_oleh = auth.uid() where id = v.id;
  end if;
  insert into audit_log(actor, action, target, meta)
    values (auth.uid(), case when p_tandai then 'tandai_hadir' else 'scan' end, v.id, null);
  return jsonb_build_object('ditemukan', true, 'id', v.id, 'no_reg', v.no_reg, 'nama', v.nama,
    'jenis_kelamin', v.jenis_kelamin, 'tempat_lahir', v.tempat_lahir, 'tanggal_lahir', v.tanggal_lahir,
    'alamat', v.alamat, 'asal_sekolah', v.asal_sekolah, 'jenjang_asal', v.jenjang_asal, 'nisn', v.nisn,
    'nama_ayah', v.nama_ayah, 'nama_ibu', v.nama_ibu, 'no_wa_wali', v.no_wa_wali, 'hafalan_juz', v.hafalan_juz,
    'status', v.status, 'valid', valid, 'berkas_fisik', v.berkas_fisik,
    'hadir_at', v.hadir_at, 'sudah_hadir_sebelumnya', sudah);
end $$;

revoke all on function _peran_aal2, admin_ringkasan, admin_set_pengaturan, admin_list_pendaftar, admin_set_status,
  admin_kartu, admin_kontak_wa, admin_set_berkas_fisik, admin_scan from public, anon, authenticated;
grant execute on function admin_ringkasan, admin_set_pengaturan, admin_list_pendaftar, admin_set_status,
  admin_kartu, admin_kontak_wa, admin_set_berkas_fisik, admin_scan to authenticated;

-- ---------- Menambah staf (jalankan manual setelah membuat user di Auth) ----------
-- insert into staff(user_id, role) values ('UUID-USER', 'super');   -- super | keuangan | seleksi

-- Layar Aktivitas panitia (hanya super). Jalankan di Supabase SQL Editor.
create or replace function admin_audit(p_aksi text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r text := _peran_aal2();
  v_lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off int := greatest(coalesce(p_offset, 0), 0);
begin
  if r <> 'super' then raise exception 'Hanya peran super' using errcode = '42501'; end if;
  if v_off = 0 and p_aksi is null then
    insert into audit_log(actor, action, meta) values (auth.uid(), 'lihat_audit', null);
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(s)) from (
      select a.id, a.created_at as waktu, u.email as pelaku, a.action as aksi, p.no_reg, p.nama, a.meta
      from audit_log a
      left join auth.users u on u.id = a.actor
      left join pendaftar p on p.id = a.target
      where (p_aksi is null and a.action <> 'list') or a.action = p_aksi
      order by a.id desc limit v_lim offset v_off
    ) s), '[]'::jsonb);
end $$;
revoke all on function admin_audit from public, anon, authenticated;
grant execute on function admin_audit to authenticated;
