-- =============================================================================
-- legacy_rls_hardening_v1 — owner-approved 2026-12-05 (Asia/Tokyo); applied via Supabase apply_migration.
-- Project : Supabase oflrjljywtqpgrcetwob (shared by waseda-running-lab + Ekiden Atlas)
-- Drafted : 2026-12-04 (Asia/Tokyo) by Dani (Grok Bot); choices locked by Liene 2026-12-04
-- Live policies re-read 2026-12-05 01:5x JST: no drift on these five tables.
-- Basis   : read-only catalog queries on production (pg_policies, role/column grants,
--           pg_trigger, pg_get_functiondef) + read-only code search of both repos.
--
-- CHOICES LOCKED IN
--   wsd_athlete_basic_profiles : B  owner (updated_by) or community admin may edit/delete
--   wsd_open_archive_edits     : B  admin-only writes
--   wsd_event_news             : A  keep instant publish, exclude anonymous JWTs
--                                3C (hide author_id) stays deferred / commented out
--   wsd_community_submissions  : no rate limit; insert policy only adds non-anonymous
--   Admin helper               : wsd_is_community_admin() OR wsd_atlas_is_google_admin()
--                                (APPROVED 2026-12-05: Atlas Google admins are included so the owner is not locked out)
--
-- Nothing below touches row data (no DML). Rollback: see rollback file (sql/legacy-rls-hardening-v1.rollback.sql).
--
-- SECTIONS
--   0  Preflight
--   1  wsd_athlete_basic_profiles  — revoke stray anon writes; owner-or-admin policies
--   2  wsd_open_archive_edits / _history — hide actor_id; column-level writes; admin-only
--   3  wsd_event_news              — instant publish, exclude anonymous JWTs
--   4  wsd_community_submissions   — exclude anonymous JWTs on insert (no rate limit)
--   5  Notify PostgREST to reload
--   (3C — hiding wsd_event_news.author_id — is intentionally NOT part of this migration.)
--
-- Admin = ((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin())).
-- "Non-anonymous" = (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'.
-- All policies use the (select auth.uid()) form (fixes auth_rls_initplan warnings).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. PREFLIGHT
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.wsd_athlete_basic_profiles') is null
     or to_regclass('public.wsd_open_archive_edits') is null
     or to_regclass('public.wsd_open_archive_history') is null
     or to_regclass('public.wsd_event_news') is null
     or to_regclass('public.wsd_community_submissions') is null
     or to_regprocedure('public.wsd_is_community_admin()') is null
     or to_regprocedure('public.wsd_atlas_is_google_admin()') is null then
    raise exception 'Preflight failed: expected legacy tables/functions are missing';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. public.wsd_athlete_basic_profiles
--    26 rows (23 with updated_by). Legacy bio editor: index.html ~L1034 / L1591-1594.
--    OPTION B: a non-anonymous signed-in user may INSERT a new row (updated_by = self)
--    and may UPDATE/DELETE only rows they last edited. Community admins may
--    UPDATE/DELETE any row, including the 3 rows with updated_by IS NULL.
-- ---------------------------------------------------------------------------
-- 1.0 anon must be read-only. Today anon has INSERT/UPDATE/DELETE at table level
--     (RLS currently blocks it only because no anon policy exists). Revoking at
--     table level also removes the column-level privileges. SELECT is kept
--     (public bios; Atlas + the legacy site read them).
revoke insert, update, delete, truncate, references, trigger
  on public.wsd_athlete_basic_profiles from anon;
revoke truncate, references, trigger
  on public.wsd_athlete_basic_profiles from authenticated;

-- 1.1 OPTION B policies (same names as production, rewritten).
drop policy if exists "Signed in shared athlete bios insert" on public.wsd_athlete_basic_profiles;
drop policy if exists "Signed in shared athlete bios update" on public.wsd_athlete_basic_profiles;
drop policy if exists "Signed in shared athlete bios delete" on public.wsd_athlete_basic_profiles;

create policy "Signed in shared athlete bios insert" on public.wsd_athlete_basic_profiles
  for insert to authenticated
  with check (
    (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
    and updated_by = (select auth.uid())
  );

create policy "Signed in shared athlete bios update" on public.wsd_athlete_basic_profiles
  for update to authenticated
  using (
    ((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin()))
    or (
      (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
      and updated_by = (select auth.uid())
    )
  )
  with check (
    -- Admins may keep or change updated_by. Ordinary editors must stamp themselves.
    -- The legacy form always sends updated_by = the current user (index.html L1594).
    ((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin()))
    or (
      (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
      and updated_by = (select auth.uid())
    )
  );

create policy "Signed in shared athlete bios delete" on public.wsd_athlete_basic_profiles
  for delete to authenticated
  using (
    ((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin()))
    or (
      (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
      and updated_by = (select auth.uid())
    )
  );

-- NOTE: the legacy page reads this table with select('*') (index.html L1591), so SELECT
-- on updated_by is deliberately NOT restricted here; restricting it would break that page.

-- ---------------------------------------------------------------------------
-- 2. public.wsd_open_archive_edits / public.wsd_open_archive_history
--    Legacy open editor: open-archive-editor.js, buttons in records-views.js and
--    archive-views.js. OPTION B: only community admins may write.
-- ---------------------------------------------------------------------------
-- 2.0 Hide history.actor_id (editor's user id) from the public API.
--     No client in either repo reads wsd_open_archive_history. Table-level SELECT
--     is replaced by a column list WITHOUT actor_id. Admins still read actor_id
--     via the SQL editor / service_role (both unaffected).
revoke select on public.wsd_open_archive_history from anon, authenticated;
grant select (id, edit_id, entity_type, record_key, before_payload, after_payload,
              before_deleted, after_deleted, changed_at)
  on public.wsd_open_archive_history to anon, authenticated;

-- 2.1 Writers may only touch the content columns the legacy editor sends
--     (open-archive-editor.js L136: insert entity_type, record_key, payload,
--     is_deleted; update payload, is_deleted). id / created_at / updated_at /
--     edit_count stay server-controlled (trigger wsd_archive_edits_log).
revoke insert, update on public.wsd_open_archive_edits from authenticated;
grant insert (entity_type, record_key, payload, is_deleted) on public.wsd_open_archive_edits to authenticated;
grant update (payload, is_deleted) on public.wsd_open_archive_edits to authenticated;
revoke truncate, references, trigger, delete on public.wsd_open_archive_edits from anon, authenticated;

-- 2.2 OPTION B: admin-only writes (same policy names as production, rewritten).
drop policy if exists "signed in users add archive" on public.wsd_open_archive_edits;
drop policy if exists "signed in users edit archive" on public.wsd_open_archive_edits;

create policy "signed in users add archive" on public.wsd_open_archive_edits
  for insert to authenticated
  with check (
    ((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin()))
    and length(record_key) > 2
    and ((not is_deleted) or (payload = '{}'::jsonb))
  );

create policy "signed in users edit archive" on public.wsd_open_archive_edits
  for update to authenticated
  using (((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin())))
  with check (((select public.wsd_is_community_admin()) or (select public.wsd_atlas_is_google_admin())));

-- ---------------------------------------------------------------------------
-- 3. public.wsd_event_news
--    1 row. Legacy form: event-news.js. OPTION A: keep instant publish; exclude
--    anonymous JWTs. Owner-or-admin update/delete policies are already correct
--    and already use (select auth.uid()) / wsd_is_community_admin().
-- ---------------------------------------------------------------------------
revoke insert, update, delete, truncate, references, trigger on public.wsd_event_news from anon;

drop policy if exists "Signed in users publish news immediately" on public.wsd_event_news;
create policy "Signed in users publish news immediately" on public.wsd_event_news
  for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and (select auth.uid()) is not null
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  );

-- ---------------------------------------------------------------------------
-- 4. public.wsd_community_submissions
--    Trigger wsd_before_submit -> wsd_submission_guard() (SECURITY DEFINER,
--    BEFORE INSERT) already forces: auth.uid() not null; author_id := auth.uid();
--    created_at := now(); status := 'published' ALWAYS. It does not rate-limit
--    (by design) and does not reject anonymous JWTs. Liene chose no rate limit,
--    so the trigger is left unchanged. This section only hardens the insert policy.
-- ---------------------------------------------------------------------------
drop policy if exists "wsd_auth_insert_own_published" on public.wsd_community_submissions;
create policy "wsd_auth_insert_own_published" on public.wsd_community_submissions
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status = 'published'
    and (select auth.jwt() ->> 'is_anonymous') is distinct from 'true'
  );

-- ---------------------------------------------------------------------------
-- 5. Make PostgREST pick up privilege/policy changes (delivered on COMMIT)
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';
