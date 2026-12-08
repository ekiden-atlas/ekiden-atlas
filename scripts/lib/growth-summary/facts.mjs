// Fact sheets for growth summaries. Official long-distance results only.
// PBs are not derived. Unsourced rows are dropped, matching the reviewed prototype.
import {meetLabel, recordLabel} from '../../../js/record-names.js';
import {parseTime} from '../../../js/data.js';
import {athleteKey, canonicalAthleteName} from '../../../js/athlete-names.js';
import {classifyLongDistance, isLongDistanceEvent} from '../official-import/long-distance.mjs';
import {isNonFinishMark} from '../official-import/apply-results.mjs';

const ALLOWED_VERIFICATION = new Set(['primary', 'cited', 'workbook', 'officialImport']);
const EVENT_ZH = {
  '800m': '800m',
  '1500m': '1500m',
  '3000m': '3000m',
  '3000mSC': '3000m障碍',
  '5000m': '5000m',
  '5km': '5km',
  '10000m': '10000m',
  '10km': '10km',
  '10マイル': '10英里',
  'ハーフマラソン': '半程马拉松',
  'マラソン': '全程马拉松'
};
const RACE_ZH = {hak: '箱根驿传', izu: '出云驿传', zen: '全日本大学驿传'};
// Public edition numbers when a lineup has no edition field:
// 箱根第100回 = 2024, 出云第35回 = 2023, 全日本大学第55回 = 2023.
const EDITION_BASE = {hak: 1924, izu: 1988, zen: 1968};
const VER_RANK = {primary: 0, officialImport: 1, cited: 2, workbook: 3};

export function editionFor(race, year, explicit) {
  const given = Number(explicit);
  if (Number.isFinite(given) && given > 0) return given;
  const base = EDITION_BASE[race];
  const y = Number(year);
  if (!base || !Number.isFinite(y)) return null;
  const edition = y - base;
  return edition > 0 ? edition : null;
}

export function canonicalEvent(event) {
  const label = recordLabel(event);
  const blob = `${label} ${event ?? ''}`;
  if (/ハーフ|半程|半马/.test(blob)) return 'ハーフマラソン';
  if (/(?:マラソン|马拉松)/.test(blob)) return 'マラソン';
  if (/3000/.test(label) && /SC|障害|障碍/.test(label)) return '3000mSC';
  const known = {
    '800m': '800m', '1500m': '1500m', '3000m': '3000m', '5000m': '5000m',
    '5km': '5km', '10000m': '10000m', '10km': '10km', '10マイル': '10マイル'
  };
  return known[label] || null;
}

function rowYear(row) {
  const fromDate = String(row.date || '').match(/^(\d{4})/);
  if (fromDate) return Number(fromDate[1]);
  const year = Number(row.year);
  return Number.isFinite(year) ? year : null;
}

function sourced(row) {
  return Boolean(row?.source) && ALLOWED_VERIFICATION.has(row.verification) && !row.provisional;
}

function finishedTime(time) {
  if (isNonFinishMark(time)) return false;
  const seconds = parseTime(time);
  return Number.isFinite(seconds) && seconds > 0 && seconds !== Infinity;
}

function jaMeet(meet) {
  return meetLabel(meet).normalize('NFKC').replace(/驿传|驛傳/g, '駅伝').replace(/出云/g, '出雲').replace(/\s/g, '');
}

function big3Code(meet) {
  const label = jaMeet(meet);
  if (/予選|预选|預選/.test(label)) return '';
  if (/箱根駅伝|東京箱根間往復大学駅伝/.test(label)) return 'hak';
  if (/出雲(?:全日本大学選抜)?駅伝/.test(label)) return 'izu';
  if (/全日本大学駅伝/.test(label)) return 'zen';
  return '';
}

function isEkidenRow(row) {
  const event = `${row.event || ''} ${row.stage || ''}`;
  if (classifyLongDistance(row.event).reason === 'ekiden_leg') return true;
  return /駅伝|驿传|驛傳|\d+\s*区/.test(event);
}

function betterMark(a, b) {
  if (b.sec < a.sec) return b;
  if (b.sec > a.sec) return a;
  return String(a.date).localeCompare(String(b.date)) <= 0 ? a : b;
}

function legNumber(row) {
  const details = `${recordLabel(row.event)} ${recordLabel(row.stage || '')}`;
  const match = details.match(/(\d+)\s*区/);
  return match ? Number(match[1]) : null;
}

/**
 * @param {string} rawName
 * @param {{ results: object[], ekidenRaces: object[] }} input
 */
export function buildFactSheet(rawName, {results = [], ekidenRaces = []} = {}) {
  const canonicalName = canonicalAthleteName(rawName);
  const key = athleteKey(canonicalName);
  const mine = results.filter(row => row?.name && athleteKey(row.name) === key);

  const track = [];
  for (const row of mine) {
    if (!sourced(row) || isEkidenRow(row)) continue;
    const event = canonicalEvent(row.event);
    if (!event || !EVENT_ZH[event]) continue;
    if (!isLongDistanceEvent(event) && !isLongDistanceEvent(row.event)) continue;
    if (!finishedTime(row.time)) continue;
    const year = rowYear(row);
    if (!year) continue;
    track.push({
      event,
      eventZh: EVENT_ZH[event],
      time: String(row.time).trim(),
      sec: parseTime(row.time),
      date: String(row.date || ''),
      year,
      meet: meetLabel(row.meet || ''),
      verification: row.verification
    });
  }
  track.sort((a, b) => (VER_RANK[a.verification] ?? 9) - (VER_RANK[b.verification] ?? 9) || a.date.localeCompare(b.date));
  const seen = new Set();
  const deduped = [];
  for (const row of track) {
    const month = /^\d{4}-\d{2}/.test(row.date) ? row.date.slice(0, 7) : String(row.year);
    const id = [row.event, row.sec.toFixed(2), month].join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    deduped.push(row);
  }

  const byEvent = new Map();
  for (const row of deduped) {
    if (!byEvent.has(row.event)) byEvent.set(row.event, []);
    byEvent.get(row.event).push(row);
  }
  const bests = [...byEvent.entries()].map(([event, list]) => {
    const best = list.reduce(betterMark);
    return {event, eventZh: EVENT_ZH[event], time: best.time, year: best.year, date: best.date, count: list.length};
  });
  const order = Object.keys(EVENT_ZH);
  bests.sort((a, b) => order.indexOf(a.event) - order.indexOf(b.event));

  const yearly5000 = [];
  for (const row of byEvent.get('5000m') || []) {
    const slot = yearly5000.find(item => item.year === row.year);
    if (!slot) yearly5000.push({year: row.year, time: row.time, sec: row.sec});
    else if (row.sec < slot.sec) Object.assign(slot, {time: row.time, sec: row.sec});
  }
  yearly5000.sort((a, b) => a.year - b.year);

  let trend5000 = null;
  if (yearly5000.length >= 2) {
    const first = yearly5000[0];
    const latest = yearly5000.at(-1);
    trend5000 = {
      firstYear: first.year,
      firstTime: first.time,
      latestYear: latest.year,
      latestTime: latest.time,
      faster: latest.sec < first.sec
    };
  }

  const big3 = [];
  for (const race of ekidenRaces) {
    if (!['hak', 'izu', 'zen'].includes(race.race) || !race.source) continue;
    for (const leg of race.legs || []) {
      if (!leg?.name || athleteKey(leg.name) !== key || !finishedTime(leg.time)) continue;
      const legNo = Number(leg.leg);
      if (!legNo) continue;
      big3.push({
        race: race.race,
        raceZh: RACE_ZH[race.race],
        edition: editionFor(race.race, race.year, race.edition),
        year: Number(race.year),
        leg: legNo,
        km: leg.km == null || leg.km === '' ? null : leg.km,
        time: String(leg.time).trim(),
        rank: leg.rank == null || leg.rank === '' || !Number.isFinite(Number(leg.rank)) ? null : Number(leg.rank),
        teamRank: race.rank == null || race.rank === '' || !Number.isFinite(Number(race.rank)) ? null : Number(race.rank)
      });
    }
  }
  const have = new Set(big3.map(row => [row.race, row.year, row.leg].join('|')));
  const otherEkidenMeets = [];
  for (const row of mine) {
    if (!sourced(row) || !isEkidenRow(row) || !finishedTime(row.time)) continue;
    const code = big3Code(row.meet);
    const legNo = legNumber(row);
    const year = rowYear(row);
    if (code && legNo && year && !have.has([code, year, legNo].join('|'))) {
      const editionMatch = jaMeet(row.meet).match(/第(\d+)回/);
      big3.push({
        race: code,
        raceZh: RACE_ZH[code],
        edition: editionFor(code, year, editionMatch?.[1]),
        year,
        leg: legNo,
        km: null,
        time: String(row.time).trim(),
        rank: row.rank == null || row.rank === '' || !Number.isFinite(Number(row.rank)) ? null : Number(row.rank),
        teamRank: null
      });
      have.add([code, year, legNo].join('|'));
      continue;
    }
    if (!code) {
      const meet = meetLabel(row.meet || '').trim();
      if (meet) otherEkidenMeets.push(meet);
    }
  }
  big3.sort((a, b) => a.year - b.year || a.race.localeCompare(b.race) || a.leg - b.leg);
  const byRace = {hak: 0, izu: 0, zen: 0};
  for (const row of big3) byRace[row.race] += 1;
  const sectionAwards = big3.filter(row => row.rank === 1 && row.edition).map(row => ({
    raceZh: row.raceZh, year: row.year, edition: row.edition, leg: row.leg
  }));

  const otherBests = bests.filter(row => row.event !== '5000m');
  const sheet = {
    canonicalName,
    yearly5000: yearly5000.map(({year, time}) => ({year, time})),
    trend5000,
    bests,
    otherBests,
    big3,
    byRace,
    big3Count: big3.length,
    sectionAwards,
    sectionAwardCount: sectionAwards.length,
    otherEkidenMeets: [...new Set(otherEkidenMeets)]
  };
  sheet.text = renderFactText(sheet);
  if (!trend5000) sheet.skipReason = 'need_two_5000m_years';
  else if (otherBests.length < 2) sheet.skipReason = 'need_two_other_events';
  else sheet.skipReason = '';
  sheet.ready = !sheet.skipReason;
  return sheet;
}

export function renderFactText(sheet) {
  const lines = [`选手：${sheet.canonicalName}`, '【5000m年度最好成绩】'];
  for (const row of sheet.yearly5000 || []) lines.push(`${row.year}年 ${row.time}`);
  if (sheet.trend5000) {
    lines.push(`收录首年 ${sheet.trend5000.firstYear}年 ${sheet.trend5000.firstTime}`);
    lines.push(`最近一年 ${sheet.trend5000.latestYear}年 ${sheet.trend5000.latestTime}`);
  }
  lines.push('【其他项目收录最好成绩】');
  for (const row of sheet.otherBests || []) lines.push(`${row.eventZh} ${row.time}（${row.year}年）`);
  lines.push('【三大学生驿传】');
  lines.push(`共出场 ${sheet.big3Count} 次`);
  lines.push(`箱根驿传 ${sheet.byRace?.hak ?? 0} 次`);
  lines.push(`出云驿传 ${sheet.byRace?.izu ?? 0} 次`);
  lines.push(`全日本大学驿传 ${sheet.byRace?.zen ?? 0} 次`);
  lines.push(`区间赏 ${sheet.sectionAwardCount} 次`);
  if (!sheet.big3Count) lines.push('共出场 0 次');
  if (!sheet.sectionAwardCount) lines.push('区间赏 0 次');
  for (const leg of sheet.big3 || []) {
    const km = leg.km == null ? '' : ` ${leg.km}km`;
    const rank = leg.rank == null ? '' : ` 区间第${leg.rank}名`;
    const team = leg.teamRank == null ? '' : ` 队伍第${leg.teamRank}名`;
    lines.push(`${leg.raceZh}第${leg.edition}回（${leg.year}年）${leg.leg}区${km} ${leg.time}${rank}${team}`);
  }
  for (const award of sheet.sectionAwards || []) {
    lines.push(`${award.raceZh}${award.year}年第${award.edition}回${award.leg}区`);
  }
  return lines.join('\n');
}

export async function loadSiteFacts() {
  const {ensureCatalog, state, personalResults, ekiden} = await import('../../../js/data.js');
  const {readFileSync} = await import('node:fs');
  await ensureCatalog();
  const officialPath = new URL('../../../data/official-records.json', import.meta.url);
  state.official = JSON.parse(readFileSync(officialPath, 'utf8'));
  return {results: personalResults(), ekidenRaces: ekiden()};
}
