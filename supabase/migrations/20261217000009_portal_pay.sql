-- Portal: tell the parent which invoice an online payment would close (oldest one not yet covered by payments).
create or replace function app.portal_pay_target(p_student uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with paid as (select coalesce(sum(amount), 0) as v from payments where student_id = p_student and status = 'ok'),
  inv as (
    select id, amount - discount as net, due_date, sum(amount - discount) over (order by due_date, id) as run
      from invoices where student_id = p_student and status = 'ok'
  )
  select jsonb_build_object('invoice_id', inv.id, 'amount', least(inv.run - paid.v, inv.net), 'due', inv.due_date)
    from inv, paid where inv.run > paid.v order by inv.due_date, inv.id limit 1
$$;
revoke all on function app.portal_pay_target(uuid) from public;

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
    'parent', jsonb_build_object('name', par.full_name, 'telegram_opt_in', par.telegram_opt_in and par.telegram_chat_id is not null, 'link_code', par.telegram_link_code),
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
            select jsonb_build_object('date', l.date, 'start', to_char(l.start_time, 'HH24:MI'), 'group', g.name, 'status', l.status, 'room', r.name) x
            from lessons l join groups g on g.id = l.group_id join enrollments e on e.group_id = g.id and e.student_id = st.id and e.active
            left join rooms r on r.id = l.room_id
            where l.date between (now() at time zone 'Asia/Tashkent')::date and (now() at time zone 'Asia/Tashkent')::date + 7
            order by l.date, l.start_time limit 10) q), '[]'::jsonb),
        'attendance', coalesce((
          select jsonb_agg(x) from (
            select jsonb_build_object('date', l.date, 'group', g.name, 'status', a.status, 'grade', a.grade, 'comment', a.comment) x
            from attendance a join lessons l on l.id = a.lesson_id join groups g on g.id = l.group_id
            where a.student_id = st.id order by l.date desc limit 30) q), '[]'::jsonb),
        'due_total', (select coalesce(sum(i.amount - i.discount), 0) from invoices i where i.student_id = st.id and i.status = 'ok'
                        and i.due_date <= (now() at time zone 'Asia/Tashkent')::date),
        'paid_total', (select coalesce(sum(p.amount), 0) from payments p where p.student_id = st.id and p.status = 'ok'),
        'payments', coalesce((
          select jsonb_agg(x) from (
            select jsonb_build_object('date', (p.paid_at at time zone 'Asia/Tashkent')::date, 'amount', p.amount, 'receipt_no', p.receipt_no) x
            from payments p where p.student_id = st.id and p.status = 'ok' order by p.paid_at desc limit 6) q), '[]'::jsonb),
        'next_invoice', (select jsonb_build_object('period', i.period, 'amount', i.amount - i.discount, 'due', i.due_date)
                         from invoices i where i.student_id = st.id and i.status = 'ok'
                           and i.due_date > (now() at time zone 'Asia/Tashkent')::date order by i.due_date limit 1),
        'pay', app.portal_pay_target(st.id)
      ) order by st.full_name)
      from students st where st.parent_id = par.id and st.archived_at is null), '[]'::jsonb)
  ) into result;
  return result;
end $$;
