# Legacy shared-table RLS hardening (applied)

Supabase migration `legacy_rls_hardening_v1` was applied to the shared project on **2026-12-05 (JST)** after explicit owner approval.
Source of truth: [`sql/legacy-rls-hardening-v1.sql`](../sql/legacy-rls-hardening-v1.sql). Rollback (restores the old, insecure policies — emergency only): [`sql/legacy-rls-hardening-v1.rollback.sql`](../sql/legacy-rls-hardening-v1.rollback.sql).
Row data was not touched. Forum tables and their policies were not touched. Atlas only reads these tables, so the Atlas site is unaffected.

## Who can do what now
Admin = `wsd_is_community_admin()` **or** `wsd_atlas_is_google_admin()`.

| Table | Public (anon) | Signed-in user | Admin |
|---|---|---|---|
| `wsd_athlete_basic_profiles` | read only (anon write grants revoked) | add a row stamped with own `updated_by`; edit/delete **only rows they last edited**; anonymous JWTs blocked | edit/delete any row |
| `wsd_open_archive_edits` | read | **no writes** | insert/update (only `payload`/`is_deleted` are writable; id/created_at/updated_at/edit_count are server-controlled) |
| `wsd_open_archive_history` | read, **without `actor_id`** (column grants) | same | `actor_id` via SQL editor / service role |
| `wsd_event_news` | read | publish immediately (anonymous JWTs now blocked); edit/delete own (unchanged) | edit/delete any (unchanged, `wsd_is_community_admin()`) |
| `wsd_community_submissions` | read published | insert own published (anonymous JWTs now blocked; trigger unchanged, no rate limit) | unchanged |

All rewritten policies use `(select auth.uid())`, which also fixes `auth_rls_initplan`.

## Legacy-site features affected (waseda-running-lab)
* Athlete bio editor (`index.html`): non-owners can no longer overwrite or delete someone else's bio; save fails with an RLS error and delete silently affects 0 rows. Follow-up: hide/explain the buttons.
* Open archive editor (`open-archive-editor.js`, `records-views.js`, `archive-views.js`): now admin-only; ordinary users get "保存失败" (insert) or a silent no-op (update).
* News and community submissions: unchanged for normal Google users.

## Not done (deferred)
* Hiding `wsd_event_news.author_id` from `anon` (legacy `event-news.js` selects it explicitly; needs a legacy change first).
* `updated_by` on profiles stays publicly readable (legacy uses `select('*')`).
* Note: `docs/CODEX-HANDOFF.md` still says the old RLS allowed ordinary signed-in writes; that sentence is now historical.
