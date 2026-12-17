-- When a whole organization is deleted, cascaded deletes must not try to log into it.
create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rec jsonb;
  old_rec jsonb;
  sid uuid;
  oid uuid;
begin
  rec := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  old_rec := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  if tg_op = 'UPDATE' and rec = old_rec then return new; end if;
  oid := (coalesce(rec, old_rec) ->> 'org_id')::uuid;
  if tg_op = 'DELETE' and not exists (select 1 from organizations where id = oid) then return old; end if;
  sid := case when tg_table_name = 'students' then coalesce(rec, old_rec) ->> 'id'
              else coalesce(rec, old_rec) ->> 'student_id' end;
  insert into audit_logs (org_id, actor_id, action, entity, entity_id, student_id, before, after)
  values (oid, auth.uid(), lower(tg_op), tg_table_name, (coalesce(rec, old_rec) ->> 'id')::uuid, sid, old_rec, rec);
  return coalesce(new, old);
end $$;
