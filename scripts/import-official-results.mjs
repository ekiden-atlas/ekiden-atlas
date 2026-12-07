#!/usr/bin/env node
/**
 * Import official competition result tables into static AUTO_IMPORTED_RESULTS.
 * Does NOT write to production Supabase. Does NOT derive PBs.
 *
 * Usage:
 *   node scripts/import-official-results.mjs --file tests/fixtures/.../page.html --url https://waseda-ac.jp/competition/detail/973
 *   node scripts/import-official-results.mjs --url https://waseda-ac.jp/competition/detail/973 --apply
 *   node scripts/import-official-results.mjs --url ... --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyOfficialness } from './lib/official-import/classify.mjs';
import { parseWasedaCompetitionHtml } from './lib/official-import/parse-waseda.mjs';
import { buildRosterIndex, matchAthlete } from './lib/official-import/match.mjs';
import { resultId } from './lib/official-import/ids.mjs';
import { writeRunLog } from './lib/official-import/log.mjs';
import { loadAutoResults, saveAutoResults, mergeImportedRows } from './lib/official-import/apply-results.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = parseArgs(process.argv.slice(2));

const ALLOWED_HOSTS = new Set(['waseda-ac.jp', 'www.hakone-ekiden.jp', 'hakone-ekiden.jp']);

if (!args.url && !args.file) {
  console.error('Need --url and/or --file');
  process.exit(2);
}

const sourceUrl = args.url || 'https://waseda-ac.jp/competition/detail/0';
assertAllowlisted(sourceUrl);

const html = args.file
  ? fs.readFileSync(path.resolve(args.file), 'utf8')
  : await fetchHtml(sourceUrl);

const parsed = parseWasedaCompetitionHtml(html, sourceUrl);
const classification = classifyOfficialness({
  title: parsed.title,
  bodyText: parsed.bodyText,
  sourceUrl,
  forceOfficial: args.forceOfficial
});

const runId = `run-${stamp()}-${shortHash(sourceUrl)}-${Math.random().toString(36).slice(2, 8)}`;
const at = new Date().toISOString();

if (classification.status !== 'official') {
  const run = {
    id: runId,
    at,
    sourceUrl,
    classification: classification.status,
    classificationReason: classification.reason,
    status: 'skipped_preliminary',
    meet: parsed.meet,
    date: parsed.date,
    counts: { added: 0, updated: 0, skipped: parsed.rows.length, parsed: parsed.rows.length },
    rows: parsed.rows.map(r => ({ action: 'skipped_preliminary', raw: r.raw, event: r.event, name: r.name })),
    reverted: false
  };
  if (args.apply || args.writeLog) writeRunLog(repoRoot, run);
  console.log(JSON.stringify({ ok: true, skipped: true, run }, null, 2));
  process.exit(0);
}

const { OFFICIAL_CLUB_ROSTER } = await import('../data/official-club-roster.js');
const rosterIndex = buildRosterIndex(OFFICIAL_CLUB_ROSTER);

const prepared = [];
const rowLogs = [];
for (const row of parsed.rows) {
  const match = matchAthlete(row.name, rosterIndex);
  const id = resultId({
    sourceUrl,
    name: match.matchedName,
    date: row.date,
    event: row.event,
    time: row.time,
    rank: row.rank
  });
  const record = {
    id,
    name: match.matchedName,
    year: row.year,
    date: row.date,
    precision: row.date ? '日' : undefined,
    status: 'student',
    meet: row.meet,
    event: row.event,
    time: row.time,
    rank: row.rank,
    stage: row.stage || undefined,
    gradeAtRace: row.gradeAtRace ?? undefined,
    source: sourceUrl,
    verification: 'officialImport',
    importRunId: runId,
    matchConfidence: match.matchConfidence
    // intentionally no pb field
  };
  prepared.push(record);
  rowLogs.push({
    id,
    action: 'pending',
    matchConfidence: match.matchConfidence,
    matchNote: match.matchNote,
    rosterCandidates: match.rosterCandidates,
    raw: row.raw,
    record: {
      name: record.name,
      date: record.date,
      event: record.event,
      time: record.time,
      rank: record.rank,
      meet: record.meet
    }
  });
}

const existing = loadAutoResults(repoRoot);
const { rows, report } = mergeImportedRows(existing, prepared);
for (const log of rowLogs) {
  if (report.added.includes(log.id)) log.action = 'added';
  else if (report.skipped.some(s => s.id === log.id)) log.action = 'skipped_existing';
  else log.action = 'unchanged';
}

const run = {
  id: runId,
  at,
  sourceUrl,
  classification: 'official',
  classificationReason: classification.reason,
  status: args.apply ? 'applied' : 'dry_run',
  meet: parsed.meet,
  date: parsed.date,
  counts: {
    parsed: parsed.rows.length,
    added: report.added.length,
    updated: report.updated.length,
    skipped: report.skipped.length
  },
  addedIds: report.added,
  rows: rowLogs,
  reverted: false,
  notes: [
    'PBs were not derived from this import.',
    'Production Supabase auto-write remains disabled until optional SQL is approved.'
  ]
};

if (args.apply) {
  saveAutoResults(repoRoot, rows);
  writeRunLog(repoRoot, run);
} else if (args.writeLog) {
  writeRunLog(repoRoot, run);
}

console.log(JSON.stringify({
  ok: true,
  dryRun: !args.apply,
  runId,
  classification,
  counts: run.counts,
  sample: rowLogs.slice(0, 5)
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

function assertAllowlisted(url) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Invalid URL'); }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error('URL host not allowlisted for official import: ' + parsed.hostname);
  }
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'EkidenAtlasBot/0.1 (+https://ekiden-atlas.github.io/; official-result import; contact via site footer)',
      Accept: 'text/html'
    },
    redirect: 'follow'
  });
  if (res.status === 403 || res.status === 429) {
    throw new Error(`Fetch blocked (${res.status}). Do not evade WAF; use --file or a later Action with polite delay.`);
  }
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  return await res.text();
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function shortHash(value) {
  let h = 0;
  for (const ch of value) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36).slice(0, 6);
}
