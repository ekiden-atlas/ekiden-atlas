#!/usr/bin/env node
/**
 * World Athletics rankings helper (v1).
 *
 * Automated scrape / redistribution of weekly World Athletics rankings is
 * intentionally NOT implemented: there is no public redistribution licence or
 * official public API for third-party mirrors. Keep the dated snapshot in
 * data/world-ranking-snapshot.js and outbound source links.
 *
 * This script only validates that snapshot rows look well-formed and prints
 * a manual refresh checklist.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { VERIFIED_WORLD_RANKINGS } = await import(path.join(repoRoot, 'data/world-ranking-snapshot.js'));

const problems = [];
for (const row of VERIFIED_WORLD_RANKINGS) {
  if (!row.athlete_name || !row.event_name || !row.ranking_date) {
    problems.push({ row, reason: 'missing_core_fields' });
  }
  if (!/^https:\/\/worldathletics\.org\//.test(row.source_url || '')) {
    problems.push({ athlete: row.athlete_name, reason: 'bad_source_url' });
  }
  if (row.asia_source_url && !/^https:\/\/worldathletics\.org\//.test(row.asia_source_url)) {
    problems.push({ athlete: row.athlete_name, reason: 'bad_asia_source_url' });
  }
}

console.log(JSON.stringify({
  ok: problems.length === 0,
  policy: 'no_automated_wa_scrape_v1',
  reason: 'No clear World Athletics licence for third-party redistribution of weekly rankings; no public API. Manual dated snapshot + outbound links only.',
  snapshotRows: VERIFIED_WORLD_RANKINGS.length,
  problems,
  manualChecklist: [
    'Open each athlete event ranking page for the new Wednesday rankDate.',
    'Update world_rank / asia_rank / ranking_points / ranking_date / source URLs in data/world-ranking-snapshot.js.',
    'Open a PR; do not scrape HTML into the repo without a written licence.'
  ]
}, null, 2));
process.exit(problems.length ? 1 : 0);
