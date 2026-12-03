create table public.minddrop_tasks (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null,
  payload jsonb,
  deleted boolean not null default false,
  primary key (user_id, task_id),
  constraint minddrop_task_shape check (
    (deleted and payload is null) or
    (not deleted and jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 16384
      and payload->>'id' = task_id::text and length(payload->>'title') between 1 and 1000)
  )
);
alter table public.minddrop_tasks enable row level security;
revoke all on public.minddrop_tasks from anon, authenticated;
grant select, insert, update on public.minddrop_tasks to authenticated;
create policy minddrop_own_tasks_select on public.minddrop_tasks for select to authenticated using ((select auth.uid())=user_id);
create policy minddrop_own_tasks_insert on public.minddrop_tasks for insert to authenticated with check ((select auth.uid())=user_id);
create policy minddrop_own_tasks_update on public.minddrop_tasks for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table public.minddrop_releases (
  version_code integer primary key check (version_code > 0),
  version_name text not null,
  notes text not null,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  size_bytes integer not null check (size_bytes between 1 and 5000000),
  apk_base64 text not null check (length(apk_base64) between 1 and 6700000),
  published_at timestamptz not null default now()
);
alter table public.minddrop_releases enable row level security;
revoke all on public.minddrop_releases from anon, authenticated;
grant select on public.minddrop_releases to authenticated;
create policy minddrop_release_read on public.minddrop_releases for select to authenticated using ((select auth.uid()) is not null);
