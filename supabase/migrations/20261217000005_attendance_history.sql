-- Teachers may read the edit history of attendance in the groups they can mark.
create policy audit_attendance_select on public.audit_logs for select to authenticated using (
  entity = 'attendance' and app.can_mark_group(org_id, (select l.group_id from public.lessons l where l.id = (coalesce(after, before) ->> 'lesson_id')::uuid))
);
create index if not exists audit_attendance_lesson_idx on public.audit_logs (((coalesce(after, before) ->> 'lesson_id'))) where entity = 'attendance';
