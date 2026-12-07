-- OPTIONAL. Do not apply to production until Liene approves.
-- Project: oflrjljywtqpgrcetwob
-- Purpose: durable import audit log for official-result auto-import.
-- Does NOT enable automatic writes into wsd_public_content.

begin;

create table if not exists public.wsd_atlas_import_runs (
  id text primary key,
  created_at timestamptz not null default now(),
  source_url text not null,
  classification text not null check (classification in ('official', 'preliminary')),
  classification_reason text,
  status text not null check (status in ('applied', 'dry_run', 'skipped_preliminary', 'reverted', 'failed')),
  meet text,
  meet_date date,
  counts jsonb not null default '{}'::jsonb,
  notes text[] not null default '{}',
  reverted_at timestamptz,
  reverted_meta jsonb
);

create table if not exists public.wsd_atlas_import_rows (
  id bigserial primary key,
  run_id text not null references public.wsd_atlas_import_runs(id) on delete cascade,
  result_id text,
  action text not null,
  match_confidence text,
  match_note text,
  raw jsonb,
  record jsonb,
  created_at timestamptz not null default now()
);

create index if not exists wsd_atlas_import_rows_run_id_idx on public.wsd_atlas_import_rows (run_id);

alter table public.wsd_atlas_import_runs enable row level security;
alter table public.wsd_atlas_import_rows enable row level security;

-- Admin-only read/write (reuse existing Google admin RPC when present).
drop policy if exists wsd_atlas_import_runs_admin_all on public.wsd_atlas_import_runs;
create policy wsd_atlas_import_runs_admin_all on public.wsd_atlas_import_runs
  for all to authenticated
  using (coalesce(public.wsd_atlas_is_google_admin(), false))
  with check (coalesce(public.wsd_atlas_is_google_admin(), false));

drop policy if exists wsd_atlas_import_rows_admin_all on public.wsd_atlas_import_rows;
create policy wsd_atlas_import_rows_admin_all on public.wsd_atlas_import_rows
  for all to authenticated
  using (coalesce(public.wsd_atlas_is_google_admin(), false))
  with check (coalesce(public.wsd_atlas_is_google_admin(), false));

revoke all on public.wsd_atlas_import_runs from anon, authenticated;
revoke all on public.wsd_atlas_import_rows from anon, authenticated;
grant select, insert, update, delete on public.wsd_atlas_import_runs to authenticated;
grant select, insert, update, delete on public.wsd_atlas_import_rows to authenticated;
grant usage, select on sequence public.wsd_atlas_import_rows_id_seq to authenticated;

commit;

-- NOT included on purpose:
-- * triggers that upsert into wsd_public_content
-- * service-role edge functions that publish without an operator flag
