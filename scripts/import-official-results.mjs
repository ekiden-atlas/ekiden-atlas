#!/usr/bin/env node
/**
 * Import official competition result tables into static AUTO_IMPORTED_RESULTS.
 * Does NOT write to wsd_public_content. Does NOT derive PBs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runOneImport } from './lib/official-import/run-one.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));
if (!args.url && !args.file) {
  console.error('Need --url and/or --file');
  process.exit(2);
}
const sourceUrl = args.url || 'https://waseda-ac.jp/competition/detail/0';
const { OFFICIAL_CLUB_ROSTER } = await import('../data/official-club-roster.js');
const result = await runOneImport({
  repoRoot,
  sourceUrl,
  html: args.file ? fs.readFileSync(path.resolve(args.file), 'utf8') : undefined,
  apply: args.apply,
  writeLog: args.writeLog,
  forceOfficial: args.forceOfficial,
  rosterRows: OFFICIAL_CLUB_ROSTER
});
console.log(JSON.stringify({
  ok: result.ok,
  dryRun: !args.apply,
  skipped: result.skipped || false,
  changed: result.changed,
  runId: result.run?.id,
  classification: result.classification,
  counts: result.run?.counts,
  sample: (result.run?.rows || []).slice(0, 5)
}, null, 2));

function parseArgs(argv) {
  const out = { apply: false, writeLog: false, forceOfficial: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') out.apply = true;
    else if (a === '--dry-run') out.apply = false;
    else if (a === '--write-log') out.writeLog = true;
    else if (a === '--force-official') out.forceOfficial = true;
    else if (a === '--url') out.url = argv[++i];
    else if (a === '--file') out.file = argv[++i];
  }
  return out;
}
