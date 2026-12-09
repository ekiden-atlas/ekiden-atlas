// Build-time "最近更新" feed for the homepage.
// Source of truth: the official-import audit logs in data/import-logs/ plus the
// rows currently published in data/auto-imported-results.js. Nothing is hand-written.
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {isNonFinishMark} from './official-import/apply-results.mjs';
import {recordLabel} from '../../js/record-names.js';

const DEFAULT_ROOT = new URL('../../', import.meta.url);
const SKIPPED_STATUSES = new Set(['dry_run', 'skipped_preliminary', 'reverted', 'removed_non_finish']);

async function loadAutoResults(root) {
  const code = await readFile(new URL('data/auto-imported-results.js', root), 'utf8');
  const mod = await import('data:text/javascript,' + encodeURIComponent(code));
  return mod.AUTO_IMPORTED_RESULTS || [];
}

// Long-distance (長距離) filter for the feed, requested by the site owner.
// The site's own event list for 時点ランキング (TIME_MACHINE_EVENTS in js/time-machine.js)
// is 800m, 1500m, 3000m, 3000m障害, 5000m, 10000m, 5km, 10km, ハーフマラソン, マラソン
// plus 5000m/10000m競歩. Walks are excluded here, as the owner asked, since that list
// is an event picker rather than a 長距離 classification. Ekiden legs (e.g. 3区(11.9km),
// 駅伝1区) are included even when the leg itself is short.
const LONG_DISTANCE_TRACK_METRES = 800;
export function isLongDistanceEvent(raw) {
  let label = recordLabel(raw).normalize('NFKC').replace(/[・･][^・･]*の部$/, '').replace(/\s+/g, '');
  if (!label) return false;
  if (/競歩|ウォーク/i.test(label) || /^\d+(?:\.\d+)?k?mW$/i.test(label)) return false;
  if (/^(?:駅伝)?\d+区(?:\(|$)/.test(label)) return true;
  const relay = /^(\d+)[×xX*](\d+(?:\.\d+)?)(k?m)(?:R|リレー)?$/.exec(label);
  if (relay) {
    const leg = Number(relay[2]) * (relay[3] === 'km' ? 1000 : 1);
    return leg >= LONG_DISTANCE_TRACK_METRES;
  }
  if (/マイルリレー/.test(label)) return false;
  if (/ハードル|[mM]H$|障害物/.test(label)) return false;
  if (/障害/.test(label) && !/3000m障害/.test(label)) return false;
  if (/跳|投|砲丸|円盤|ハンマー|やり|混成|十種|七種/.test(label)) return false;
  if (/^(?:ハーフ)?マラソン$/.test(label)) return true;
  const distance = /^(\d+(?:\.\d+)?)(k?m)(?:障害)?$/.exec(label);
  if (!distance) return false;
  const metres = Number(distance[1]) * (distance[2] === 'km' ? 1000 : 1);
  return metres >= LONG_DISTANCE_TRACK_METRES;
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
    // Keep only long-distance rows; drop the meet entirely if none are left.
    const longDistance = live.filter(row => isLongDistanceEvent(row.event));
    if (!longDistance.length) continue;
    const date = jstDate(run.at);
    if (!date) continue;
    const meet = run.meet || live[0].meet || '';
    const sourceUrl = run.sourceUrl || live[0].source || '';
    if (!meet) continue;
    const key = `${date}|${sourceUrl || meet}`;
    const group = groups.get(key) || {kind: 'officialImport', date, at: run.at, meet, sourceUrl, ids: new Set(), resultDates: new Set(), runIds: []};
    for (const row of longDistance) {
      group.ids.add(row.id);
      if (/^\d{4}-\d{2}-\d{2}$/.test(row.date)) group.resultDates.add(row.date);
    }
    group.runIds.push(run.id);
    if (run.at > group.at) group.at = run.at;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ids, resultDates, ...entry}) => ({...entry, count: ids.size, resultDates: [...resultDates].sort(), runIds: entry.runIds.sort()}))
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
