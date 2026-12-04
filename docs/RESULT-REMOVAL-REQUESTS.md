# Result removal requests

Apply `sql/optional-result-removal-requests.sql` after the reviewer role and optional source migrations. Verify the production publication trigger and validate the migration in a test database before applying. The site checks a readiness RPC before offering the new flow.

A signed-in Google contributor can submit a request linked to a visible result with a required reason and optional source. The published result stays visible while the request is pending. Only a content administrator can explicitly approve removal. Approval and audited soft deletion occur in one transaction that checks the request revision and target overlay version. A reviewer can reject a request without changing the result.

To restore a static-result tombstone without a source, enter the original source in the admin form before clicking Restore.

To pause submissions and approvals while keeping history, revoke authenticated INSERT on the removal_reason column and EXECUTE on wsd_atlas_approve_result_removal(uuid, uuid, timestamptz). Revert the frontend or set the readiness RPC to return false to hide the entry point. Resolve pending removal requests before reversing the database schema. Restoring an approved result is a separate administrator action.
