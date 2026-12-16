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
