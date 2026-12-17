-- ZIYO OS core schema. Runs on Supabase (roles anon/authenticated/service_role and auth.users exist there)
-- and on the local stack (scripts/local/bootstrap.sql creates the same roles).
-- Money is stored as bigint whole UZS. All tenant rows carry org_id and are guarded by RLS.

create schema if not exists app;
grant usage on schema app to authenticated, anon, service_role;

-- ---------- enums ----------
create type app.student_status as enum ('active', 'paused', 'left');
create type app.attendance_status as enum ('present', 'absent', 'late', 'excused');
create type app.lesson_status as enum ('scheduled', 'cancelled');
create type app.lead_stage as enum ('new', 'contacted', 'trial', 'won', 'lost');
create type app.payment_method as enum ('cash', 'card', 'transfer', 'click', 'payme');
create type app.record_status as enum ('ok', 'void');
create type app.salary_type as enum ('fixed', 'percent', 'per_lesson');
create type app.notification_status as enum ('draft', 'sent', 'failed', 'skipped');

-- ---------- tenancy ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  phone text,
  timezone text not null default 'Asia/Tashkent',
  currency text not null default 'UZS' check (currency = 'UZS'),
  is_demo boolean not null default false,
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 5),
  receipt_seq bigint not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.organization_settings (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  locale text not null default 'uz' check (locale in ('uz', 'ru', 'en')),
  payment_due_day smallint not null default 5 check (payment_due_day between 1 and 28),
  contact_phone text,
  contact_telegram text,
  address text,
  flows jsonb not null default '{"enroll_invoice": true, "enroll_welcome": true, "monthly_invoices": true, "absence_notice": true, "debt_reminder": true}'::jsonb,
  work_start time not null default '08:00',
  work_end time not null default '21:00',
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  address text,
  phone text,
  created_at timestamptz not null default now()
);
create index branches_org_idx on public.branches (org_id);

-- Public profile mirror of auth.users (filled by trigger).
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  locale text not null default 'uz' check (locale in ('uz', 'ru', 'en')),
  created_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  key text not null check (key in ('director', 'admin', 'teacher', 'accountant')),
  permissions text[] not null default '{}',
  unique (org_id, key)
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references public.users (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete restrict,
  branch_id uuid references public.branches (id) on delete set null,
  invite_email text,
  invite_token_hash text unique,
  status text not null default 'active' check (status in ('active', 'invited', 'disabled')),
  created_at timestamptz not null default now(),
  check (user_id is not null or invite_email is not null)
);
create unique index memberships_org_user_uq on public.memberships (org_id, user_id) where user_id is not null;
create unique index memberships_org_invite_uq on public.memberships (org_id, lower(invite_email)) where status = 'invited';
create index memberships_user_idx on public.memberships (user_id);

-- ---------- academics ----------
create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  user_id uuid references public.users (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text,
  salary_type app.salary_type not null default 'percent',
  salary_value bigint not null default 40 check (salary_value >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (salary_type <> 'percent' or salary_value <= 100)
);
create index teachers_org_idx on public.teachers (org_id);
create unique index teachers_org_user_uq on public.teachers (org_id, user_id) where user_id is not null;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 60),
  capacity int not null default 12 check (capacity between 1 and 500),
  created_at timestamptz not null default now()
);
create index rooms_org_idx on public.rooms (org_id);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  price bigint not null check (price >= 0 and price <= 100000000),
  duration_months smallint check (duration_months between 1 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index courses_org_idx on public.courses (org_id);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  course_id uuid not null references public.courses (id) on delete restrict,
  teacher_id uuid references public.teachers (id) on delete set null,
  room_id uuid references public.rooms (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 120),
  capacity int not null default 12 check (capacity between 1 and 500),
  days smallint[] not null check (array_length(days, 1) between 1 and 7 and days <@ array[1,2,3,4,5,6,7]::smallint[]),
  start_time time not null,
  duration_min int not null default 90 check (duration_min between 15 and 360),
  start_date date not null default current_date,
  price_override bigint check (price_override >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index groups_org_idx on public.groups (org_id) where not archived;
create index groups_teacher_idx on public.groups (teacher_id);

create table public.parents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  full_name text,
  phone text not null,
  telegram_chat_id bigint,
  telegram_opt_in boolean not null default false,
  telegram_link_code text unique,
  portal_token_hash text unique,
  created_at timestamptz not null default now()
);
create index parents_org_idx on public.parents (org_id);
create unique index parents_org_phone_uq on public.parents (org_id, phone);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  parent_id uuid references public.parents (id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text,
  birth_date date,
  notes text check (length(notes) <= 4000),
  status app.student_status not null default 'active',
  source text,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index students_org_idx on public.students (org_id) where archived_at is null;
create index students_org_phone_idx on public.students (org_id, phone);
create index students_name_trgm_idx on public.students (org_id, lower(full_name));

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  start_date date not null default current_date,
  end_date date,
  discount_percent smallint not null default 0 check (discount_percent between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create unique index enrollments_active_uq on public.enrollments (student_id, group_id) where active;
create index enrollments_group_idx on public.enrollments (group_id) where active;
create index enrollments_org_idx on public.enrollments (org_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  teacher_id uuid references public.teachers (id) on delete set null,
  room_id uuid references public.rooms (id) on delete set null,
  origin_date date not null,
  date date not null,
  start_time time not null,
  duration_min int not null check (duration_min between 15 and 360),
  status app.lesson_status not null default 'scheduled',
  note text,
  created_at timestamptz not null default now(),
  unique (group_id, origin_date)
);
create index lessons_org_date_idx on public.lessons (org_id, date);
create index lessons_teacher_date_idx on public.lessons (teacher_id, date);
create index lessons_room_date_idx on public.lessons (room_id, date);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status app.attendance_status not null,
  grade smallint check (grade between 1 and 5),
  comment text check (length(comment) <= 500),
  marked_by uuid references public.users (id) on delete set null,
  marked_at timestamptz not null default now(),
  unique (lesson_id, student_id)
);
create index attendance_student_idx on public.attendance (student_id, marked_at desc);
create index attendance_org_idx on public.attendance (org_id);

-- ---------- finance ----------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  enrollment_id uuid references public.enrollments (id) on delete set null,
  period date not null check (extract(day from period) = 1),
  amount bigint not null check (amount >= 0),
  discount bigint not null default 0 check (discount >= 0),
  due_date date not null,
  status app.record_status not null default 'ok',
  created_at timestamptz not null default now(),
  check (discount <= amount)
);
create unique index invoices_enrollment_period_uq on public.invoices (enrollment_id, period) where enrollment_id is not null;
create index invoices_student_idx on public.invoices (student_id, due_date);
create index invoices_org_due_idx on public.invoices (org_id, due_date) where status = 'ok';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete restrict,
  amount bigint not null check (amount > 0 and amount <= 1000000000),
  method app.payment_method not null default 'cash',
  paid_at timestamptz not null default now(),
  received_by uuid references public.users (id) on delete set null,
  note text check (length(note) <= 500),
  receipt_no bigint not null,
  idempotency_key text not null check (length(idempotency_key) between 8 and 100),
  provider_txn_id text,
  status app.record_status not null default 'ok',
  void_reason text,
  voided_by uuid references public.users (id) on delete set null,
  voided_at timestamptz,
  unique (org_id, idempotency_key),
  unique (org_id, receipt_no),
  check (status = 'ok' or void_reason is not null)
);
create index payments_student_idx on public.payments (student_id, paid_at);
create index payments_org_paid_idx on public.payments (org_id, paid_at desc);
create unique index payments_provider_uq on public.payments (method, provider_txn_id) where provider_txn_id is not null;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  category text not null check (category in ('rent', 'salary', 'utilities', 'marketing', 'supplies', 'other')),
  amount bigint not null check (amount > 0 and amount <= 10000000000),
  spent_on date not null default current_date,
  note text check (length(note) <= 500),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index expenses_org_date_idx on public.expenses (org_id, spent_on desc);

create table public.payroll (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  period date not null check (extract(day from period) = 1),
  amount bigint not null check (amount >= 0),
  basis jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  expense_id uuid references public.expenses (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (teacher_id, period)
);
create index payroll_org_period_idx on public.payroll (org_id, period);

-- Click / Payme transactions before they become a payment.
create table public.provider_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  provider text not null check (provider in ('click', 'payme')),
  provider_txn_id text not null,
  amount bigint not null check (amount > 0),
  state smallint not null default 1,
  reason smallint,
  payment_id uuid references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  performed_at timestamptz,
  cancelled_at timestamptz,
  unique (provider, provider_txn_id)
);

-- ---------- sales, work, messages ----------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  phone text not null,
  course_id uuid references public.courses (id) on delete set null,
  source text,
  stage app.lead_stage not null default 'new',
  position double precision not null default 0,
  next_contact_at timestamptz,
  last_contact_at timestamptz,
  note text check (length(note) <= 2000),
  lost_reason text,
  student_id uuid references public.students (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_org_stage_idx on public.leads (org_id, stage, position);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  due_at timestamptz,
  assignee_id uuid references public.users (id) on delete set null,
  rule_key text,
  snoozed_until timestamptz,
  done_at timestamptz,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index tasks_rule_uq on public.tasks (org_id, rule_key) where rule_key is not null;
create index tasks_org_open_idx on public.tasks (org_id) where done_at is null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'absence', 'debt', 'custom')),
  channel text not null default 'telegram' check (channel in ('telegram')),
  parent_id uuid references public.parents (id) on delete cascade,
  student_id uuid references public.students (id) on delete cascade,
  body text not null check (length(body) between 1 and 2000),
  status app.notification_status not null default 'draft',
  error text,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_org_status_idx on public.notifications (org_id, status, created_at desc);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  student_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_org_idx on public.audit_logs (org_id, created_at desc);
create index audit_entity_idx on public.audit_logs (entity, entity_id);
create index audit_student_idx on public.audit_logs (student_id, created_at desc) where student_id is not null;

-- Fixed-window rate limits shared by every server instance.
create table app.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

-- ---------- helper functions (security definer, fixed search_path) ----------
create or replace function app.uid() returns uuid language sql stable as $$ select auth.uid() $$;

create or replace function app.is_member(o uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from memberships m where m.org_id = o and m.user_id = auth.uid() and m.status = 'active')
$$;

create or replace function app.has_perm(o uuid, p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from memberships m join roles r on r.id = m.role_id
    where m.org_id = o and m.user_id = auth.uid() and m.status = 'active'
      and ('*' = any (r.permissions) or p = any (r.permissions))
  )
$$;

-- Teacher row of the current user in an org (null if not a teacher).
create or replace function app.my_teacher_id(o uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select t.id from teachers t where t.org_id = o and t.user_id = auth.uid() limit 1
$$;

-- True if the current user may see this student: anyone with students.read, or the teacher of one of the student's groups.
create or replace function app.can_see_student(o uuid, s uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_perm(o, 'students.read') or exists (
    select 1 from enrollments e join groups g on g.id = e.group_id
    where e.student_id = s and e.active and g.teacher_id = app.my_teacher_id(o)
  )
$$;

create or replace function app.can_mark_group(o uuid, gid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_perm(o, 'attendance.write') or (
    app.has_perm(o, 'attendance.own') and exists (select 1 from groups g where g.id = gid and g.teacher_id = app.my_teacher_id(o))
  )
$$;

create or replace function app.rate_limit(k text, max_hits int, window_seconds int) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare allowed boolean;
begin
  insert into app.rate_limits as r (key, window_start, hits) values (k, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => window_seconds) then now() else r.window_start end
  returning hits <= max_hits into allowed;
  return allowed;
end $$;

-- New auth user -> public profile.
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.users (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  -- Accept pending invites for this email.
  update public.memberships set user_id = new.id, status = 'active', invite_token_hash = null
   where status = 'invited' and lower(invite_email) = lower(new.email) and user_id is null;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function app.handle_new_user();

-- Creates an org with default roles, a first branch and the caller as director.
create or replace function app.create_organization(p_name text, p_phone text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o uuid;
  director_role uuid;
  b uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if (select count(*) from memberships where user_id = auth.uid()) >= 5 then raise exception 'too_many_orgs'; end if;
  insert into organizations (name, phone, created_by, onboarding_step) values (trim(p_name), p_phone, auth.uid(), 2) returning id into o;
  insert into organization_settings (org_id, contact_phone) values (o, p_phone);
  insert into branches (org_id, name) values (o, 'Asosiy filial') returning id into b;
  insert into roles (org_id, key, permissions) values
    (o, 'director', array['*']),
    (o, 'admin', array['students.read','students.write','groups.write','attendance.write','payments.read','payments.write','leads.write','expenses.write','schedule.write']),
    (o, 'accountant', array['students.read','payments.read','payments.write','payments.void','finance.view','expenses.write','payroll.write','audit.read']),
    (o, 'teacher', array['attendance.own']);
  select id into director_role from roles where org_id = o and key = 'director';
  insert into memberships (org_id, user_id, role_id, branch_id) values (o, auth.uid(), director_role, b);
  return o;
end $$;

-- ---------- audit trigger ----------
create or replace function app.audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  rec jsonb;
  old_rec jsonb;
  sid uuid;
begin
  rec := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  old_rec := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  if tg_op = 'UPDATE' and rec = old_rec then return new; end if;
  sid := case when tg_table_name = 'students' then coalesce(rec, old_rec) ->> 'id'
              else coalesce(rec, old_rec) ->> 'student_id' end;
  insert into audit_logs (org_id, actor_id, action, entity, entity_id, student_id, before, after)
  values ((coalesce(rec, old_rec) ->> 'org_id')::uuid, auth.uid(), lower(tg_op), tg_table_name,
          (coalesce(rec, old_rec) ->> 'id')::uuid, sid, old_rec, rec);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['students','enrollments','attendance','invoices','payments','expenses','payroll','leads','lessons','groups','memberships','parents','teachers','courses'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app.audit()', t || '_audit', t);
  end loop;
end $$;

-- ---------- RLS ----------
alter table public.organizations enable row level security;
alter table public.organization_settings enable row level security;
alter table public.branches enable row level security;
alter table public.users enable row level security;
alter table public.roles enable row level security;
alter table public.memberships enable row level security;
alter table public.teachers enable row level security;
alter table public.rooms enable row level security;
alter table public.courses enable row level security;
alter table public.groups enable row level security;
alter table public.parents enable row level security;
alter table public.students enable row level security;
alter table public.enrollments enable row level security;
alter table public.lessons enable row level security;
alter table public.attendance enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.payroll enable row level security;
alter table public.provider_transactions enable row level security;
alter table public.leads enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table app.rate_limits enable row level security;

create policy org_select on public.organizations for select to authenticated using (app.is_member(id));
create policy org_update on public.organizations for update to authenticated using (app.has_perm(id, 'settings.write')) with check (app.has_perm(id, 'settings.write'));

create policy settings_select on public.organization_settings for select to authenticated using (app.is_member(org_id));
create policy settings_write on public.organization_settings for update to authenticated using (app.has_perm(org_id, 'settings.write')) with check (app.has_perm(org_id, 'settings.write'));

create policy users_self on public.users for select to authenticated using (
  id = auth.uid() or exists (select 1 from memberships m where m.user_id = users.id and app.is_member(m.org_id))
);
create policy users_self_update on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy roles_select on public.roles for select to authenticated using (app.is_member(org_id));
create policy roles_write on public.roles for update to authenticated using (app.has_perm(org_id, 'team.write') and key <> 'director') with check (app.has_perm(org_id, 'team.write') and key <> 'director');

create policy memberships_select on public.memberships for select to authenticated using (app.is_member(org_id));
create policy memberships_insert on public.memberships for insert to authenticated with check (app.has_perm(org_id, 'team.write'));
create policy memberships_update on public.memberships for update to authenticated using (app.has_perm(org_id, 'team.write') and user_id is distinct from auth.uid()) with check (app.has_perm(org_id, 'team.write'));
create policy memberships_delete on public.memberships for delete to authenticated using (app.has_perm(org_id, 'team.write') and user_id is distinct from auth.uid());

-- Simple "members read, permission writes" tables.
do $$
declare
  spec text[];
  specs text[][] := array[
    array['branches', 'settings.write'],
    array['rooms', 'settings.write'],
    array['courses', 'groups.write'],
    array['groups', 'groups.write'],
    array['teachers', 'team.write'],
    array['tasks', 'students.read']
  ];
begin
  foreach spec slice 1 in array specs loop
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(org_id))', spec[1] || '_select', spec[1]);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.has_perm(org_id, %L))', spec[1] || '_insert', spec[1], spec[2]);
    execute format('create policy %I on public.%I for update to authenticated using (app.has_perm(org_id, %L)) with check (app.has_perm(org_id, %L))', spec[1] || '_update', spec[1], spec[2], spec[2]);
    execute format('create policy %I on public.%I for delete to authenticated using (app.has_perm(org_id, %L))', spec[1] || '_delete', spec[1], spec[2]);
  end loop;
end $$;
-- Teachers can complete their own engine tasks too.
create policy tasks_teacher_update on public.tasks for update to authenticated using (assignee_id = auth.uid()) with check (assignee_id = auth.uid());

create policy students_select on public.students for select to authenticated using (app.can_see_student(org_id, id));
create policy students_insert on public.students for insert to authenticated with check (app.has_perm(org_id, 'students.write'));
create policy students_update on public.students for update to authenticated using (app.has_perm(org_id, 'students.write')) with check (app.has_perm(org_id, 'students.write'));

create policy parents_select on public.parents for select to authenticated using (app.has_perm(org_id, 'students.read'));
create policy parents_write on public.parents for all to authenticated using (app.has_perm(org_id, 'students.write')) with check (app.has_perm(org_id, 'students.write'));

create policy enrollments_select on public.enrollments for select to authenticated using (app.can_see_student(org_id, student_id));
create policy enrollments_write on public.enrollments for all to authenticated using (app.has_perm(org_id, 'students.write')) with check (app.has_perm(org_id, 'students.write'));

create policy lessons_select on public.lessons for select to authenticated using (app.is_member(org_id));
create policy lessons_insert on public.lessons for insert to authenticated with check (app.is_member(org_id));
create policy lessons_update on public.lessons for update to authenticated using (app.has_perm(org_id, 'schedule.write')) with check (app.has_perm(org_id, 'schedule.write'));

create policy attendance_select on public.attendance for select to authenticated using (app.can_see_student(org_id, student_id));
create policy attendance_insert on public.attendance for insert to authenticated with check (
  app.can_mark_group(org_id, (select l.group_id from lessons l where l.id = lesson_id)));
create policy attendance_update on public.attendance for update to authenticated using (
  app.can_mark_group(org_id, (select l.group_id from lessons l where l.id = lesson_id))) with check (
  app.can_mark_group(org_id, (select l.group_id from lessons l where l.id = lesson_id)));

create policy invoices_select on public.invoices for select to authenticated using (app.has_perm(org_id, 'payments.read'));
create policy invoices_insert on public.invoices for insert to authenticated with check (app.has_perm(org_id, 'students.write') or app.has_perm(org_id, 'payments.write'));
create policy invoices_update on public.invoices for update to authenticated using (app.has_perm(org_id, 'payments.write')) with check (app.has_perm(org_id, 'payments.write'));

-- Payments: insert by permission, void only through update by payments.void; never deleted.
create policy payments_select on public.payments for select to authenticated using (app.has_perm(org_id, 'payments.read'));
create policy payments_insert on public.payments for insert to authenticated with check (app.has_perm(org_id, 'payments.write') and status = 'ok');
create policy payments_void on public.payments for update to authenticated using (app.has_perm(org_id, 'payments.void')) with check (app.has_perm(org_id, 'payments.void'));

create policy expenses_select on public.expenses for select to authenticated using (app.has_perm(org_id, 'finance.view') or (app.has_perm(org_id, 'expenses.write') and created_by = auth.uid()));
create policy expenses_insert on public.expenses for insert to authenticated with check (app.has_perm(org_id, 'expenses.write'));
create policy expenses_delete on public.expenses for delete to authenticated using (app.has_perm(org_id, 'finance.view') or created_by = auth.uid());

create policy payroll_select on public.payroll for select to authenticated using (app.has_perm(org_id, 'finance.view') or teacher_id = app.my_teacher_id(org_id));
create policy payroll_write on public.payroll for all to authenticated using (app.has_perm(org_id, 'payroll.write')) with check (app.has_perm(org_id, 'payroll.write'));

create policy provider_tx_select on public.provider_transactions for select to authenticated using (app.has_perm(org_id, 'payments.read'));

create policy leads_select on public.leads for select to authenticated using (app.has_perm(org_id, 'leads.write'));
create policy leads_write on public.leads for all to authenticated using (app.has_perm(org_id, 'leads.write')) with check (app.has_perm(org_id, 'leads.write'));

create policy notifications_select on public.notifications for select to authenticated using (app.has_perm(org_id, 'students.write'));
create policy notifications_write on public.notifications for all to authenticated using (app.has_perm(org_id, 'students.write')) with check (app.has_perm(org_id, 'students.write'));

create policy audit_select on public.audit_logs for select to authenticated using (
  app.has_perm(org_id, 'audit.read') or (student_id is not null and app.has_perm(org_id, 'students.read')));
-- No insert/update/delete policies: audit rows come only from the security-definer trigger.

-- ---------- grants ----------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke delete on public.payments from authenticated;
grant all on all tables in schema public to service_role;
grant all on app.rate_limits to service_role;
grant usage on all sequences in schema public to authenticated, service_role;
revoke all on all functions in schema app from public;
grant execute on function app.uid(), app.is_member(uuid), app.has_perm(uuid, text), app.my_teacher_id(uuid),
  app.can_see_student(uuid, uuid), app.can_mark_group(uuid, uuid), app.create_organization(text, text), app.rate_limit(text, int, int)
  to authenticated, service_role;
grant execute on function app.rate_limit(text, int, int) to anon;
grant execute on function app.audit(), app.handle_new_user() to service_role;
