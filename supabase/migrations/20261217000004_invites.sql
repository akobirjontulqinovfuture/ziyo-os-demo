alter table public.memberships add column if not exists teacher_link uuid references public.teachers (id) on delete set null;

-- Invite by email: adds an existing user right away, or leaves an invite that activates on sign-up.
create or replace function app.invite_member(p_org uuid, p_email text, p_role text, p_teacher uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid;
  rid uuid;
begin
  if not app.has_perm(p_org, 'team.write') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('admin', 'teacher', 'accountant', 'director') then raise exception 'invalid'; end if;
  select id into rid from roles where org_id = p_org and key = p_role;
  if p_teacher is not null and not exists (select 1 from teachers where id = p_teacher and org_id = p_org) then raise exception 'invalid'; end if;
  select id into uid from users where lower(email) = lower(trim(p_email));
  if uid is not null then
    if exists (select 1 from memberships where org_id = p_org and user_id = uid) then raise exception 'duplicate'; end if;
    insert into memberships (org_id, user_id, role_id, status) values (p_org, uid, rid, 'active');
    if p_teacher is not null then update teachers set user_id = uid where id = p_teacher; end if;
    return 'added';
  end if;
  insert into memberships (org_id, role_id, invite_email, status, teacher_link) values (p_org, rid, lower(trim(p_email)), 'invited', p_teacher);
  return 'invited';
end $$;

create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.users (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  update public.teachers t set user_id = new.id
    from public.memberships m
   where m.status = 'invited' and lower(m.invite_email) = lower(new.email) and m.teacher_link = t.id;
  update public.memberships set user_id = new.id, status = 'active', invite_token_hash = null
   where status = 'invited' and lower(invite_email) = lower(new.email) and user_id is null;
  return new;
end $$;

revoke all on function app.invite_member(uuid, text, text, uuid) from public;
grant execute on function app.invite_member(uuid, text, text, uuid) to authenticated;
