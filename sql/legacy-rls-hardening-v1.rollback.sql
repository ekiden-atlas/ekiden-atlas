-- =============================================================================
-- ROLLBACK for legacy_rls_hardening_v1  (ready to run; restores the pre-apply state
-- captured 2026-12-05 via pg_policies / role_table_grants, verbatim).
-- Project: Supabase oflrjljywtqpgrcetwob.   WARNING: restores the INSECURE state
-- (any signed-in user can delete wsd_athlete_basic_profiles rows, etc.). Use only if
-- the hardening breaks something that cannot be fixed forward.
-- Run as one transaction (apply_migration name suggestion: legacy_rls_hardening_v1_rollback).
-- Does not touch forum tables or any row data.
-- =============================================================================
begin;

-- wsd_athlete_basic_profiles
drop policy if exists "Signed in shared athlete bios insert" on public.wsd_athlete_basic_profiles;
drop policy if exists "Signed in shared athlete bios update" on public.wsd_athlete_basic_profiles;
drop policy if exists "Signed in shared athlete bios delete" on public.wsd_athlete_basic_profiles;
create policy "Signed in shared athlete bios insert" on public.wsd_athlete_basic_profiles
  as permissive for insert to authenticated
  with check ((auth.uid() IS NOT NULL) AND (updated_by = auth.uid()));
create policy "Signed in shared athlete bios update" on public.wsd_athlete_basic_profiles
  as permissive for update to authenticated
  using (auth.uid() IS NOT NULL) with check (updated_by = auth.uid());
create policy "Signed in shared athlete bios delete" on public.wsd_athlete_basic_profiles
  as permissive for delete to authenticated
  using (auth.uid() IS NOT NULL);
grant insert, update, delete on public.wsd_athlete_basic_profiles to anon;

-- wsd_open_archive_history / wsd_open_archive_edits: table-level grants as they were
grant select on public.wsd_open_archive_history to anon, authenticated;
grant insert, update on public.wsd_open_archive_edits to authenticated;
drop policy if exists "signed in users add archive" on public.wsd_open_archive_edits;
drop policy if exists "signed in users edit archive" on public.wsd_open_archive_edits;
create policy "signed in users add archive" on public.wsd_open_archive_edits
  as permissive for insert to authenticated
  with check ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT (auth.jwt() ->> 'is_anonymous'::text)) IS DISTINCT FROM 'true'::text) AND (length(record_key) > 2) AND ((NOT is_deleted) OR (payload = '{}'::jsonb)));
create policy "signed in users edit archive" on public.wsd_open_archive_edits
  as permissive for update to authenticated
  using ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT (auth.jwt() ->> 'is_anonymous'::text)) IS DISTINCT FROM 'true'::text))
  with check ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (( SELECT (auth.jwt() ->> 'is_anonymous'::text)) IS DISTINCT FROM 'true'::text));

-- wsd_event_news
drop policy if exists "Signed in users publish news immediately" on public.wsd_event_news;
create policy "Signed in users publish news immediately" on public.wsd_event_news
  as permissive for insert to authenticated
  with check ((( SELECT auth.uid() AS uid) = author_id) AND (( SELECT auth.uid() AS uid) IS NOT NULL));

-- wsd_community_submissions (trigger was never changed)
drop policy if exists "wsd_auth_insert_own_published" on public.wsd_community_submissions;
create policy "wsd_auth_insert_own_published" on public.wsd_community_submissions
  as permissive for insert to authenticated
  with check ((author_id = ( SELECT auth.uid() AS uid)) AND (status = 'published'::text));

notify pgrst, 'reload schema';
commit;
