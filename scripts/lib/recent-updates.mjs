// Build-time "最近更新" feed for the homepage.
// Source of truth: the official-import audit logs in data/import-logs/ plus the
// rows currently published in data/auto-imported-results.js. Nothing is hand-written.
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {isNonFinishMark} from './official-import/apply-results.mjs';

const DEFAULT_ROOT = new URL('../../', import.meta.url);
const SKIPPED_STATUSES = new Set(['dry_run', 'skipped_preliminary', 'reverted', 'removed_non_finish']);

async function loadAutoResults(root) {
  const code = await readFile(new URL('data/auto-imported-results.js', root), 'utf8');
  const mod = await import('data:text/javascript,' + encodeURIComponent(code));
  return mod.AUTO_IMPORTED_RESULTS || [];
}

export function jstDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export async function collectRecentUpdates(root = DEFAULT_ROOT) {
  const logDir = new URL('data/import-logs/', root);
  const published = new Map((await loadAutoResults(root)).map(row => [row.id, row]));
  const files = (await readdir(logDir)).filter(name => name.endsWith('.json') && name !== 'index.json');
  const groups = new Map();
  for (const file of files) {
    let run;
    try { run = JSON.parse(await readFile(new URL(file, logDir), 'utf8')); } catch { continue; }
    if (!run || run.reverted || SKIPPED_STATUSES.has(run.status)) continue;
    if (run.classification && run.classification !== 'official') continue;
    const addedIds = new Set([
      ...(Array.isArray(run.addedIds) ? run.addedIds : []),
      ...(run.rows || []).filter(row => row.action === 'added').map(row => row.id)
    ]);
    // Only rows that are still published and are real finish marks count.
    const live = [...addedIds].map(id => published.get(id)).filter(row => row && !isNonFinishMark(row.time));
    if (!live.length) continue;
    const date = jstDate(run.at);
    if (!date) continue;
    const meet = run.meet || live[0].meet || '';
    const sourceUrl = run.sourceUrl || live[0].source || '';
    if (!meet) continue;
    const key = `${date}|${sourceUrl || meet}`;
    const group = groups.get(key) || {kind: 'officialImport', date, at: run.at, meet, sourceUrl, ids: new Set(), runIds: []};
    for (const row of live) group.ids.add(row.id);
    group.runIds.push(run.id);
    if (run.at > group.at) group.at = run.at;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ids, ...entry}) => ({...entry, count: ids.size, runIds: entry.runIds.sort()}))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function writeRecentUpdates(target) {
  const entries = await collectRecentUpdates();
  const body = '// Generated at build time by scripts/lib/recent-updates.mjs from data/import-logs/.\n'
    + '// Do not edit by hand.\n'
    + `export const RECENT_UPDATES = ${JSON.stringify(entries, null, 1)};\n`;
  await writeFile(target, body);
  return entries;
}
