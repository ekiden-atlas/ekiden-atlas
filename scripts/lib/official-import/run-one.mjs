import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { classifyOfficialness } from './classify.mjs';
import { parseWasedaCompetitionHtml } from './parse-waseda.mjs';
import { buildRosterIndex, matchAthlete } from './match.mjs';
import { resultId } from './ids.mjs';
import { writeRunLog } from './log.mjs';
import { loadAutoResults, saveAutoResults, mergeImportedRows, factKey, isNonFinishMark } from './apply-results.mjs';
import { classifyLongDistance } from './long-distance.mjs';

export const ALLOWED_HOSTS = new Set(['waseda-ac.jp', 'www.hakone-ekiden.jp', 'hakone-ekiden.jp']);

export function assertAllowlisted(url) {
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Invalid URL'); }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error('URL host not allowlisted for official import: ' + parsed.hostname);
  }
  return parsed;
}

export async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'EkidenAtlasBot/0.1 (+https://ekiden-atlas.github.io/; official-result import; contact via site footer)',
      Accept: 'text/html'
    },
    redirect: 'follow'
  });
  if (res.status === 403 || res.status === 429) {
    const err = new Error(`Fetch blocked (${res.status}). Do not evade WAF; use --file or retry later with polite delay.`);
    err.code = 'FETCH_BLOCKED';
    err.status = res.status;
    throw err;
  }
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  return await res.text();
}

export async function loadCatalogFactKeys(repoRoot) {
  const keys = new Set(loadAutoResults(repoRoot).map(factKey));
  const catalogPath = path.join(repoRoot, 'js/data-catalog.js');
  if (fs.existsSync(catalogPath)) {
    const catalog = await import(pathToFileURL(catalogPath).href);
    for (const bucket of [
      catalog.SCHOOL_RESULTS,
      catalog.HONDA_SCHOOL_RESULTS,
      catalog.SASAKI_SCHOOL_RESULTS,
      catalog.KUDO_UNIVERSITY_RESULTS,
      catalog.ROSTER_AUDITED_RESULTS,
      catalog.EARLIER_ATHLETE_RESULTS,
      catalog.ADDITIONAL_RESULTS_2026,
      catalog.AOHARU_SCHOOL_RESULTS,
      catalog.AUTO_IMPORTED_RESULTS
    ]) {
      for (const row of bucket || []) keys.add(factKey(row));
    }
  }
  // Legacy / curated personal results live here (e.g. annual-163) and were missed before.
  const officialPath = path.join(repoRoot, 'data/official-records.json');
  if (fs.existsSync(officialPath)) {
    const official = JSON.parse(fs.readFileSync(officialPath, 'utf8'));
    for (const row of official.results || []) keys.add(factKey(row));
  }
  return keys;
}

/**
 * Run one official-import against a source URL (or provided HTML).
 * Never derives PBs. Skips preliminary. Idempotent by result id + fact fingerprint.
 */
export async function runOneImport(opts) {
  const {
    repoRoot,
    sourceUrl,
    apply = false,
    writeLog = false,
    forceOfficial = false,
    rosterRows
  } = opts;
  assertAllowlisted(sourceUrl);
  const html = opts.html ?? await fetchHtml(sourceUrl);
  const parsed = parseWasedaCompetitionHtml(html, sourceUrl);
  const classification = classifyOfficialness({
    title: parsed.title,
    bodyText: parsed.bodyText,
    sourceUrl,
    forceOfficial
  });

  const runId = `run-${stamp()}-${shortHash(sourceUrl)}-${Math.random().toString(36).slice(2, 8)}`;
  const at = new Date().toISOString();
  const existingFactKeys = opts.existingFactKeys || new Set(loadAutoResults(repoRoot).map(factKey));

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
      counts: { added: 0, updated: 0, skipped: parsed.rows.length, parsed: parsed.rows.length, skippedExistingFact: 0 },
      rows: parsed.rows.map(r => ({ action: 'skipped_preliminary', raw: r.raw, event: r.event, name: r.name })),
      reverted: false,
      changed: false
    };
    if (apply || writeLog) writeRunLog(repoRoot, run);
    return { ok: true, skipped: true, changed: false, run, classification };
  }

  const rosterIndex = buildRosterIndex(rosterRows);
  const prepared = [];
  const rowLogs = [];
  let skippedExistingFact = 0;
  let skippedNonFinish = 0;
  let skippedNotLongDistance = 0;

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
    };
    // Long-distance only (Liene, 2026-12-08): sprints, hurdles, jumps, throws and
    // track relays are logged and never stored.
    const distance = classifyLongDistance(record.event);
    if (!distance.longDistance) {
      skippedNotLongDistance++;
      rowLogs.push({
        id,
        action: 'skipped_not_long_distance',
        distanceReason: distance.reason,
        matchConfidence: match.matchConfidence,
        matchNote: match.matchNote,
        raw: row.raw,
        record: { name: record.name, date: record.date, event: record.event, time: record.time, rank: record.rank, meet: record.meet }
      });
      continue;
    }
    if (isNonFinishMark(record.time)) {
      skippedNonFinish++;
      rowLogs.push({
        id,
        action: 'skipped_non_finish',
        matchConfidence: match.matchConfidence,
        matchNote: match.matchNote,
        raw: row.raw,
        record: { name: record.name, date: record.date, event: record.event, time: record.time, rank: record.rank, meet: record.meet }
      });
      continue;
    }
    const key = factKey(record);
    if (existingFactKeys.has(key)) {
      skippedExistingFact++;
      rowLogs.push({
        id,
        action: 'skipped_existing_fact',
        matchConfidence: match.matchConfidence,
        matchNote: match.matchNote,
        raw: row.raw,
        record: { name: record.name, date: record.date, event: record.event, time: record.time, rank: record.rank, meet: record.meet }
      });
      continue;
    }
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
    if (log.action === 'skipped_existing_fact' || log.action === 'skipped_non_finish' || log.action === 'skipped_not_long_distance') continue;
    if (report.added.includes(log.id)) {
      log.action = 'added';
      existingFactKeys.add(factKey({ ...log.record }));
    } else if (report.skipped.some(s => s.id === log.id)) log.action = 'skipped_existing';
    else log.action = 'unchanged';
  }

  const changed = report.added.length > 0;
  const run = {
    id: runId,
    at,
    sourceUrl,
    classification: 'official',
    classificationReason: classification.reason,
    status: apply ? (changed ? 'applied' : 'applied_noop') : 'dry_run',
    meet: parsed.meet,
    date: parsed.date,
    counts: {
      parsed: parsed.rows.length,
      added: report.added.length,
      updated: report.updated.length,
      skipped: report.skipped.length + skippedExistingFact + skippedNonFinish + skippedNotLongDistance,
      skippedExistingFact,
      skippedNonFinish,
      skippedNotLongDistance
    },
    addedIds: report.added,
    rows: rowLogs,
    reverted: false,
    changed,
    notes: [
      'PBs were not derived from this import.',
      'Live publish uses static data via PR merge + Pages deploy; wsd_public_content auto-write stays off.'
    ]
  };

  if (apply) {
    if (changed) saveAutoResults(repoRoot, rows);
    writeRunLog(repoRoot, run);
  } else if (writeLog) {
    writeRunLog(repoRoot, run);
  }

  return { ok: true, skipped: false, changed, run, classification, dryRun: !apply };
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.(\d+)Z$/, (_, ms) => ms + 'Z');
}

function shortHash(value) {
  let h = 0;
  for (const ch of value) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36).slice(0, 6);
}
