-- The old Base64 release table remains intact for installed legacy clients.
-- New clients fetch only metadata and stream the APK from a dedicated private bucket.
create table public.minddrop_updates (
  version_code integer primary key check (version_code > 0),
  version_name text not null check (length(version_name) between 1 and 80),
  notes text not null check (length(notes) <= 2000),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  size_bytes integer not null check (size_bytes between 1 and 50000000),
  object_path text generated always as ('v' || version_code::text || '/' || sha256 || '/MindDrop.apk') stored,
  published_at timestamptz not null default now()
);
alter table public.minddrop_updates enable row level security;
revoke all on public.minddrop_updates from anon, authenticated;
grant select on public.minddrop_updates to authenticated;
create policy minddrop_update_read on public.minddrop_updates
  for select to authenticated using ((select auth.uid()) is not null);

-- Bucket definition only. Actual file bytes must be uploaded via the Storage API.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('minddrop-updates','minddrop-updates',false,50000000,
        array['application/vnd.android.package-archive','application/octet-stream']);
create policy minddrop_published_apk_read on storage.objects
  for select to authenticated
  using (bucket_id = 'minddrop-updates' and (select auth.uid()) is not null
         and exists (select 1 from public.minddrop_updates r where r.object_path = name));
