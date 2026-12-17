-- Receipt numbers per org, assigned inside the inserting transaction (row lock on the org serialises them).
create or replace function app.assign_receipt_no() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update organizations set receipt_seq = receipt_seq + 1 where id = new.org_id returning receipt_seq into new.receipt_no;
  return new;
end $$;
alter table public.payments alter column receipt_no set default 0;
create trigger payments_receipt_no before insert on public.payments for each row execute function app.assign_receipt_no();

-- Payments are immutable except for voiding.
create or replace function app.guard_payment_update() returns trigger
language plpgsql as $$
begin
  if old.status = 'void' then raise exception 'payment_already_void'; end if;
  if new.amount <> old.amount or new.student_id <> old.student_id or new.receipt_no <> old.receipt_no
     or new.paid_at <> old.paid_at or new.idempotency_key <> old.idempotency_key or new.org_id <> old.org_id then
    raise exception 'payment_immutable';
  end if;
  return new;
end $$;
create trigger payments_guard before update on public.payments for each row execute function app.guard_payment_update();

-- Parent portal: one parent, only their own children. Called with the sha256 hex of the portal token.
create or replace function app.portal(p_token_hash text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  par parents%rowtype;
  result jsonb;
begin
  if p_token_hash is null or length(p_token_hash) <> 64 then return null; end if;
  select * into par from parents where portal_token_hash = p_token_hash;
  if not found then return null; end if;
  select jsonb_build_object(
    'parent', jsonb_build_object('name', par.full_name, 'telegram_opt_in', par.telegram_opt_in, 'link_code', par.telegram_link_code),
    'center', (select jsonb_build_object('name', o.name, 'phone', coalesce(s.contact_phone, o.phone), 'telegram', s.contact_telegram, 'address', s.address)
               from organizations o join organization_settings s on s.org_id = o.id where o.id = par.org_id),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'name', st.full_name,
        'groups', coalesce((
          select jsonb_agg(jsonb_build_object('name', g.name, 'course', c.name, 'days', g.days, 'start', to_char(g.start_time, 'HH24:MI'),
                                              'duration', g.duration_min, 'teacher', t.full_name, 'room', r.name))
          from enrollments e join groups g on g.id = e.group_id join courses c on c.id = g.course_id
          left join teachers t on t.id = g.teacher_id left join rooms r on r.id = g.room_id
          where e.student_id = st.id and e.active), '[]'::jsonb),
        'upcoming', coalesce((
          select jsonb_agg(x order by x->>'date', x->>'start') from (
            select jsonb_build_object('date', l.date, 'start', to_char(l.start_time, 'HH24:MI'), 'group', g.name, 'status', l.status) x
            from lessons l join groups g on g.id = l.group_id join enrollments e on e.group_id = g.id and e.student_id = st.id and e.active
            where l.date between (now() at time zone 'Asia/Tashkent')::date and (now() at time zone 'Asia/Tashkent')::date + 7
            order by l.date, l.start_time limit 10) q), '[]'::jsonb),
        'attendance', coalesce((
          select jsonb_agg(x) from (
            select jsonb_build_object('date', l.date, 'group', g.name, 'status', a.status, 'grade', a.grade, 'comment', a.comment) x
            from attendance a join lessons l on l.id = a.lesson_id join groups g on g.id = l.group_id
            where a.student_id = st.id order by l.date desc limit 20) q), '[]'::jsonb),
        'due_total', (select coalesce(sum(i.amount - i.discount), 0) from invoices i where i.student_id = st.id and i.status = 'ok'
                        and i.due_date <= (now() at time zone 'Asia/Tashkent')::date),
        'paid_total', (select coalesce(sum(p.amount), 0) from payments p where p.student_id = st.id and p.status = 'ok'),
        'next_invoice', (select jsonb_build_object('period', i.period, 'amount', i.amount - i.discount, 'due', i.due_date)
                         from invoices i where i.student_id = st.id and i.status = 'ok'
                           and i.due_date > (now() at time zone 'Asia/Tashkent')::date order by i.due_date limit 1)
      ) order by st.full_name)
      from students st where st.parent_id = par.id and st.archived_at is null), '[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Parent switches Telegram notifications off from the portal.
create or replace function app.portal_telegram_off(p_token_hash text) returns boolean
language sql security definer set search_path = public, pg_temp as $$
  update parents set telegram_opt_in = false where portal_token_hash = p_token_hash and length(p_token_hash) = 64 returning true
$$;

revoke all on function app.assign_receipt_no(), app.guard_payment_update(), app.portal(text), app.portal_telegram_off(text) from public;
grant execute on function app.portal(text), app.portal_telegram_off(text) to anon, authenticated, service_role;
