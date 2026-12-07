#!/usr/bin/env node
/**
 * Batch official import for Actions / operators.
 * Applies allowlisted + discovered Waseda competition pages.
 * Exit 0 always on soft skip; exit 10 when working tree data changed; exit 2 on hard failure.
 *
 * Usage:
 *   node scripts/run-official-import-batch.mjs --apply
 *   node scripts/run-official-import-batch.mjs --apply --url https://waseda-ac.jp/competition/detail/1079
 *   node scripts/run-official-import-batch.mjs --dry-run --no-discover
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runOneImport, loadCatalogFactKeys, assertAllowlisted } from './lib/official-import/run-one.mjs';
import { discoverWasedaCompetitionUrls, loadCuratedSources, mergeUrlLists } from './lib/official-import/discover.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));
const config = loadCuratedSources(repoRoot, fs, path);
const { OFFICIAL_CLUB_ROSTER } = await import('../data/official-club-roster.js');
const existingFactKeys = await loadCatalogFactKeys(repoRoot);

let targets = [];
if (args.url) {
  assertAllowlisted(args.url);
  targets = [{ url: args.url, fixture: args.file || null }];
} else {
  let discovered = [];
  if (!args.noDiscover && config.discoverWaseda) {
    try {
      discovered = await discoverWasedaCompetitionUrls({ limit: config.discoverLimit });
    } catch (error) {
      if (error.code === 'FETCH_BLOCKED') {
        console.error(JSON.stringify({ ok: false, blocked: true, status: error.status, message: error.message }));
        process.exit(3);
      }
      throw error;
    }
  }
  targets = mergeUrlLists(config.sources, discovered);
}

const delayMs = args.delayMs ?? config.delayMs ?? 1500;
const results = [];
let anyChanged = false;
let blocked = false;

for (let i = 0; i < targets.length; i++) {
  const target = targets[i];
  const fixturePath = target.fixture
    ? path.resolve(repoRoot, target.fixture)
    : null;
  try {
    const html = fixturePath ? fs.readFileSync(fixturePath, 'utf8') : undefined;
    const outcome = await runOneImport({
      repoRoot,
      sourceUrl: target.url,
      html,
      apply: args.apply,
      writeLog: args.apply || args.writeLog,
      rosterRows: OFFICIAL_CLUB_ROSTER,
      existingFactKeys
    });
    results.push({
      url: target.url,
      skipped: outcome.skipped || false,
      changed: outcome.changed,
      runId: outcome.run?.id,
      classification: outcome.classification?.status || outcome.run?.classification,
      counts: outcome.run?.counts
    });
    if (outcome.changed) anyChanged = true;
  } catch (error) {
    if (error.code === 'FETCH_BLOCKED') {
      blocked = true;
      results.push({ url: target.url, blocked: true, status: error.status, message: error.message });
      // Stop the batch on WAF; do not rotate UA or continue hammering.
      break;
    }
    results.push({ url: target.url, error: String(error.message || error) });
  }
  if (i < targets.length - 1 && delayMs > 0 && !fixturePath) {
    await sleep(delayMs);
  }
}

const summary = {
  ok: !blocked && results.every(r => !r.error),
  apply: Boolean(args.apply),
  changed: anyChanged,
  blocked,
  targets: targets.length,
  results
};
console.log(JSON.stringify(summary, null, 2));
if (blocked) process.exit(3);
if (results.some(r => r.error)) process.exit(2);
if (args.apply && anyChanged) process.exit(10);
process.exit(0);

function parseArgs(argv) {
  const out = { apply: false, writeLog: false, noDiscover: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') out.apply = true;
    else if (a === '--dry-run') out.apply = false;
    else if (a === '--write-log') out.writeLog = true;
    else if (a === '--no-discover') out.noDiscover = true;
    else if (a === '--url') out.url = argv[++i];
    else if (a === '--file') out.file = argv[++i];
    else if (a === '--delay-ms') out.delayMs = Number(argv[++i]);
  }
  return out;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
