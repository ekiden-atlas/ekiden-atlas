#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRun, markReverted } from './lib/official-import/log.mjs';
import { loadAutoResults, saveAutoResults, removeIds } from './lib/official-import/apply-results.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runIdx = process.argv.indexOf('--run');
const runId = runIdx >= 0 ? process.argv[runIdx + 1] : null;
if (!runId) {
  console.error('Usage: node scripts/revert-official-import.mjs --run <runId>');
  process.exit(2);
}
const run = readRun(repoRoot, runId);
if (!run) {
  console.error('Unknown run');
  process.exit(1);
}
if (run.reverted) {
  console.log(JSON.stringify({ ok: true, alreadyReverted: true, runId }, null, 2));
  process.exit(0);
}
const ids = (Array.isArray(run.addedIds) && run.addedIds.length)
  ? run.addedIds
  : (run.rows || []).filter(r => r.action === 'added').map(r => r.id);
const next = removeIds(loadAutoResults(repoRoot), ids);
saveAutoResults(repoRoot, next);
markReverted(repoRoot, runId, { removedIds: ids });
console.log(JSON.stringify({ ok: true, runId, removed: ids.length }, null, 2));
