import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { classifyOfficialness } from '../scripts/lib/official-import/classify.mjs';
import { parseWasedaCompetitionHtml, cleanMark } from '../scripts/lib/official-import/parse-waseda.mjs';
import { buildRosterIndex, matchAthlete } from '../scripts/lib/official-import/match.mjs';
import { resultId } from '../scripts/lib/official-import/ids.mjs';
import { mergeImportedRows, removeIds } from '../scripts/lib/official-import/apply-results.mjs';
import { OFFICIAL_CLUB_ROSTER } from '../data/official-club-roster.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = path.join(root, 'tests/fixtures/official-import');

// --- classify ---
assert.equal(
  classifyOfficialness({
    title: '往路 速報',
    bodyText: '速報値',
    sourceUrl: 'https://www.hakone-ekiden.jp/result/sokuhou'
  }).status,
  'preliminary'
);
assert.equal(
  classifyOfficialness({
    title: '公式記録',
    bodyText: '第103回 公式記録',
    sourceUrl: 'https://www.hakone-ekiden.jp/result/official'
  }).status,
  'official'
);
assert.equal(
  classifyOfficialness({
    title: 'トワイライト',
    bodyText: '結果',
    sourceUrl: 'https://waseda-ac.jp/competition/detail/973'
  }).status,
  'official'
);

const sokuhou = fs.readFileSync(path.join(fixtures, 'hakone-sokuhou-synthetic.html'), 'utf8');
assert.equal(
  classifyOfficialness({ title: '速報', bodyText: sokuhou, sourceUrl: 'https://www.hakone-ekiden.jp/x' }).status,
  'preliminary'
);

// --- parse ---
assert.equal(cleanMark('13:40.00<br><strong>PB</strong>'), '13:40.00');
assert.equal(cleanMark('10.46(+1.2)'), '10.46');

const miniHtml = fs.readFileSync(path.join(fixtures, 'waseda-mini-official.html'), 'utf8');
const mini = parseWasedaCompetitionHtml(miniHtml, 'https://waseda-ac.jp/competition/detail/973');
assert.equal(mini.meet, 'テスト競技会');
assert.equal(mini.date, '2026-08-08');
assert.equal(mini.rows.length, 2);
assert.equal(mini.rows[0].event, '5000m');
assert.equal(mini.rows[0].time, '13:40.00');
assert.equal(mini.rows[0].rank, 1);
assert.ok(!('pb' in mini.rows[0]));

const realHtml = fs.readFileSync(path.join(fixtures, 'waseda-competition-973.html'), 'utf8');
const real = parseWasedaCompetitionHtml(realHtml, 'https://waseda-ac.jp/competition/detail/973');
assert.match(real.meet, /トワイライト/);
assert.equal(real.date, '2026-08-08');
assert.ok(real.rows.some(r => r.name.includes('正木') && r.event === '800m' && r.time === '2:13.30'));

const izumoHtml = fs.readFileSync(path.join(fixtures, 'waseda-competition-1039-izumo.html'), 'utf8');
const izumo = parseWasedaCompetitionHtml(izumoHtml, 'https://waseda-ac.jp/competition/detail/1039');
assert.match(izumo.meet, /出雲/);
assert.ok(izumo.rows.some(r => /区/.test(r.event) && r.time));


// --- match ---
const index = buildRosterIndex(OFFICIAL_CLUB_ROSTER);
const high = matchAthlete('工藤 慎作', index);
assert.equal(high.matchConfidence, 'high');
assert.equal(high.matchedName, '工藤 慎作');
const miss = matchAthlete('未知 選手', index);
assert.equal(miss.matchConfidence, 'unmatched');
const ambiguous = matchAthlete('山田 太郎', buildRosterIndex([
  { name: '山田 太郎', block: '長距離', grade: 4, birthday: '2004-01-01' },
  { name: '山田 太郎', block: '長距離', grade: 1, birthday: '2007-01-01' }
]));
assert.equal(ambiguous.matchConfidence, 'low');
assert.equal(ambiguous.matchNote, 'ambiguous_same_name_generations');

// --- ids + idempotent merge ---
const id = resultId({
  sourceUrl: 'https://waseda-ac.jp/competition/detail/973',
  name: '工藤 慎作',
  date: '2026-08-08',
  event: '5000m',
  time: '13:40.00',
  rank: 1
});
assert.match(id, /^auto-waseda-973-/);
const row = { id, name: '工藤 慎作', event: '5000m', time: '13:40.00', source: 'https://waseda-ac.jp/competition/detail/973' };
const first = mergeImportedRows([], [row]);
assert.deepEqual(first.report.added, [id]);
const second = mergeImportedRows(first.rows, [row]);
assert.equal(second.report.added.length, 0);
assert.equal(second.report.skipped.length, 1);
assert.deepEqual(removeIds(second.rows, [id]), []);

// --- CLI dry-run / apply / revert on a temp copy of data files ---
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ekiden-import-'));
fs.cpSync(path.join(root, 'data'), path.join(tmp, 'data'), { recursive: true });
fs.cpSync(path.join(root, 'scripts'), path.join(tmp, 'scripts'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'data/auto-imported-results.js'),
  'export const AUTO_IMPORTED_RESULTS = [];\n');
fs.writeFileSync(path.join(tmp, 'data/import-logs/index.json'), JSON.stringify({ version: 1, runs: [] }));

// Point importer at tmp by running from tmp with relative imports — copy package type via symlink of roster already in data.
const apply = spawnSync(process.execPath, [
  'scripts/import-official-results.mjs',
  '--file', path.join(fixtures, 'waseda-mini-official.html'),
  '--url', 'https://waseda-ac.jp/competition/detail/973',
  '--apply'
], { cwd: tmp, encoding: 'utf8' });
assert.equal(apply.status, 0, apply.stderr || apply.stdout);
const applyOut = JSON.parse(apply.stdout);
assert.equal(applyOut.counts.added, 2);
assert.ok(applyOut.runId);

const again = spawnSync(process.execPath, [
  'scripts/import-official-results.mjs',
  '--file', path.join(fixtures, 'waseda-mini-official.html'),
  '--url', 'https://waseda-ac.jp/competition/detail/973',
  '--apply'
], { cwd: tmp, encoding: 'utf8' });
assert.equal(again.status, 0, again.stderr || again.stdout);
const againOut = JSON.parse(again.stdout);
assert.equal(againOut.counts.added, 0);
assert.equal(againOut.counts.skipped, 2);

const revert = spawnSync(process.execPath, [
  'scripts/revert-official-import.mjs',
  '--run', applyOut.runId
], { cwd: tmp, encoding: 'utf8' });
assert.equal(revert.status, 0, revert.stderr || revert.stdout);
const autoText = fs.readFileSync(path.join(tmp, 'data/auto-imported-results.js'), 'utf8');
assert.match(autoText, /AUTO_IMPORTED_RESULTS = \[\]/);

const skip = spawnSync(process.execPath, [
  'scripts/import-official-results.mjs',
  '--file', path.join(fixtures, 'hakone-sokuhou-synthetic.html'),
  '--url', 'https://www.hakone-ekiden.jp/result/sokuhou',
  '--write-log'
], { cwd: tmp, encoding: 'utf8' });
assert.equal(skip.status, 0, skip.stderr || skip.stdout);
assert.equal(JSON.parse(skip.stdout).skipped, true);

const wa = spawnSync(process.execPath, ['scripts/refresh-world-rankings.mjs'], {
  cwd: root,
  encoding: 'utf8'
});
assert.equal(wa.status, 0, wa.stderr || wa.stdout);
assert.match(wa.stdout, /no_automated_wa_scrape_v1/);

console.log('official-import tests ok');
