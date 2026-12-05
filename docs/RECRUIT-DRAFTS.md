# 2027 intake drafts

The Atlas admin page has four draft slots for the 2027 intake. Each holds a name, school, and notes for marks and source links. Drafts are separate from the public roster and results. The frontend fetches them only from the admin tab. There is no publication action.

## Migration review

Apply `sql/optional-recruit-drafts.sql` in an isolated test database first. It requires the existing `public.wsd_atlas_is_google_admin()` authorization function. It creates one table and one RLS policy. It does not modify any existing tables, permissions, or administrator memberships. Authenticated clients receive table privileges subject to the same database-side admin check for every read and write.

Before applying to production, verify the following in the test environment.

- Signed-out users cannot read or write draft rows via the API.
- Signed-in users without the Atlas admin grant cannot see or write rows.
- A signed-in Atlas admin can save a slot, reload it, and edit it.
- The public roster and search do not display any draft.
- Saving to a slot outside 1–4 fails.

Production changes require owner review and approval. Store only draft data needed for the archive.

## Rollback

Revoke client access while retaining saved drafts for later recovery.

```sql
REVOKE SELECT, INSERT, UPDATE ON public.wsd_atlas_recruit_drafts FROM authenticated;
```

Revert the frontend change to remove the tab. To re-enable a retained table after review, restore the three grants with the RLS policy in place.
