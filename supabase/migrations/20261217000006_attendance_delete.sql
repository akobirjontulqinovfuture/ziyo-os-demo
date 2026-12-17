create policy attendance_delete on public.attendance for delete to authenticated using (
  app.can_mark_group(org_id, (select l.group_id from public.lessons l where l.id = lesson_id)));
