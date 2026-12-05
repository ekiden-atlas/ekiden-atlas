# 2027 intake drafts

The 2027 intake has four private slots for names, schools, results and sources. Atlas admins see these entries in the standard roster and can open individual profiles. Both views fetch the records only after the existing admin authorization check. Admins can edit individual results or paste tab-separated spreadsheet rows from the private profile. Writes use the existing RLS policy and reject stale versions.

## Migration review

Apply `sql/optional-recruit-drafts.sql` in an isolated test database first. It requires the existing `public.wsd_atlas_is_google_admin()` authorization function. It creates one table and one RLS policy. It does not modify any existing tables, permissions, or administrator memberships. Authenticated clients receive table privileges subject to the same database-side admin check for every read and write.

Before applying to production, verify the following in the test environment.

- Signed-out users cannot read or write draft rows via the API.
- Signed-in users without the Atlas admin grant cannot see or write rows.
- A signed-in Atlas admin can see populated slots in the roster and open their results.
- The roster, search and direct profile links reveal no private entries to guests or ordinary members.
- Saving to a slot outside 1–4 fails.

Production changes require owner review and approval. Store only draft data needed for the archive.

## Rollback

Revoke client access while retaining saved drafts for later recovery.

```sql
REVOKE SELECT, INSERT, UPDATE ON public.wsd_atlas_recruit_drafts FROM authenticated;
```

Revert the private roster integration to remove the roster entries and profile routes. To re-enable a retained table after review, restore the three grants with the RLS policy in place.
