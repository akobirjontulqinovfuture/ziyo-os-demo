-- Lets the person who just took a payment undo it within 2 minutes, even without the payments.void permission.
create or replace function app.undo_payment(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  update payments set status = 'void', void_reason = 'Bekor qilindi (Undo)', voided_by = auth.uid(), voided_at = now()
   where id = p_id and status = 'ok' and received_by = auth.uid() and paid_at > now() - interval '2 minutes'
     and app.has_perm(org_id, 'payments.write');
  get diagnostics n = row_count;
  return n = 1;
end $$;
revoke all on function app.undo_payment(uuid) from public;
grant execute on function app.undo_payment(uuid) to authenticated;
