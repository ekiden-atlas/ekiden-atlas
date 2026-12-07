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
import { mergeImportedRows, removeIds, factKey } from '../scripts/lib/official-import/apply-results.mjs';
import { runOneImport } from '../scripts/lib/official-import/run-one.mjs';
import { shouldOpenPublishPr, publishBranchName, publishPrTitle } from '../scripts/lib/official-import/publish-decision.mjs';
import { mergeUrlLists } from '../scripts/lib/official-import/discover.mjs';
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
const miniHtml = fs.readFileSync(path.join(fixtures, 'waseda-mini-official.html'), 'utf8');
const mini = parseWasedaCompetitionHtml(miniHtml, 'https://waseda-ac.jp/competition/detail/973');
assert.equal(mini.rows.length, 2);

const realHtml = fs.readFileSync(path.join(fixtures, 'waseda-competition-973.html'), 'utf8');
const real = parseWasedaCompetitionHtml(realHtml, 'https://waseda-ac.jp/competition/detail/973');
assert.ok(real.rows.some(r => r.name.includes('正木') && r.event === '800m' && r.time === '2:13.30'));

const izumoHtml = fs.readFileSync(path.join(fixtures, 'waseda-competition-1039-izumo.html'), 'utf8');
const izumo = parseWasedaCompetitionHtml(izumoHtml, 'https://waseda-ac.jp/competition/detail/1039');
assert.match(izumo.meet, /出雲/);
assert.ok(izumo.rows.some(r => /区/.test(r.event) && r.time));

// --- match / ids ---
const index = buildRosterIndex(OFFICIAL_CLUB_ROSTER);
assert.equal(matchAthlete('工藤 慎作', index).matchConfidence, 'high');
assert.equal(matchAthlete('未知 選手', index).matchConfidence, 'unmatched');
assert.match(resultId({
  sourceUrl: 'https://waseda-ac.jp/competition/detail/973',
  name: '工藤 慎作', date: '2026-08-08', event: '5000m', time: '13:40.00', rank: 1
}), /^auto-waseda-973-/);

// --- merge / fact key ---
const row = {
  id: 'auto-waseda-973-x',
  name: '工藤 慎作',
  date: '2026-08-08',
  event: '5000m',
  time: '13:40.00'
};
assert.equal(factKey(row), factKey({ name: '工藤慎作', date: '2026-08-08', event: '5000 m', time: '13:40.00' }));
const first = mergeImportedRows([], [row]);
assert.deepEqual(first.report.added, [row.id]);
assert.equal(mergeImportedRows(first.rows, [row]).report.skipped.length, 1);
assert.deepEqual(removeIds(first.rows, [row.id]), []);

// --- publish decision ---
assert.equal(shouldOpenPublishPr({ apply: true, changed: true, blocked: false, hardError: false }), true);
assert.equal(shouldOpenPublishPr({ apply: true, changed: false, blocked: false, hardError: false }), false);
assert.equal(shouldOpenPublishPr({ apply: true, changed: true, blocked: true, hardError: false }), false);
assert.equal(shouldOpenPublishPr({ apply: false, changed: true, blocked: false, hardError: false }), false);
assert.match(publishBranchName(new Date('2026-12-07T01:02:03.000Z')), /^bot\/official-import-20261207T010203Z$/);
assert.equal(publishPrTitle({ added: 1 }), 'chore(data): official import (+1 result)');
assert.equal(publishPrTitle({ added: 2 }), 'chore(data): official import (+2 results)');
assert.deepEqual(
  mergeUrlLists([{ url: 'https://waseda-ac.jp/competition/detail/1' }], ['https://waseda-ac.jp/competition/detail/1', 'https://waseda-ac.jp/competition/detail/2']).map(x => x.url),
  ['https://waseda-ac.jp/competition/detail/1', 'https://waseda-ac.jp/competition/detail/2']
);

// --- runOneImport: preliminary → no change; official → change; re-run → noop; fact dedup ---
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ekiden-import-'));
fs.cpSync(path.join(root, 'data'), path.join(tmp, 'data'), { recursive: true });
fs.cpSync(path.join(root, 'scripts'), path.join(tmp, 'scripts'), { recursive: true });
fs.cpSync(path.join(root, 'js'), path.join(tmp, 'js'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'data/auto-imported-results.js'), 'export const AUTO_IMPORTED_RESULTS = [];\n');
fs.writeFileSync(path.join(tmp, 'data/import-logs/index.json'), JSON.stringify({ version: 1, runs: [] }));

const skip = await runOneImport({
  repoRoot: tmp,
  sourceUrl: 'https://www.hakone-ekiden.jp/result/sokuhou',
  html: sokuhou,
  apply: true,
  writeLog: true,
  rosterRows: OFFICIAL_CLUB_ROSTER,
  existingFactKeys: new Set()
});
assert.equal(skip.skipped, true);
assert.equal(skip.changed, false);

const applied = await runOneImport({
  repoRoot: tmp,
  sourceUrl: 'https://waseda-ac.jp/competition/detail/973',
  html: miniHtml,
  apply: true,
  rosterRows: OFFICIAL_CLUB_ROSTER,
  existingFactKeys: new Set()
});
assert.equal(applied.changed, true);
assert.equal(applied.run.counts.added, 2);

const again = await runOneImport({
  repoRoot: tmp,
  sourceUrl: 'https://waseda-ac.jp/competition/detail/973',
  html: miniHtml,
  apply: true,
  rosterRows: OFFICIAL_CLUB_ROSTER,
  existingFactKeys: new Set([
    factKey({ name: '工藤 慎作', date: '2026-08-08', event: '5000m', time: '13:40.00' }),
    factKey({ name: '未知 選手', date: '2026-08-08', event: '5000m', time: '14:00.00' })
  ])
});
assert.equal(again.changed, false);
assert.equal(again.run.counts.added, 0);
assert.ok(again.run.counts.skippedExistingFact >= 2);

const revert = spawnSync(process.execPath, [
  'scripts/revert-official-import.mjs',
  '--run', applied.run.id
], { cwd: tmp, encoding: 'utf8' });
assert.equal(revert.status, 0, revert.stderr || revert.stdout);
assert.match(fs.readFileSync(path.join(tmp, 'data/auto-imported-results.js'), 'utf8'), /AUTO_IMPORTED_RESULTS = \[\]/);

// batch CLI: single fixture URL, apply then noop
const batch1 = spawnSync(process.execPath, [
  'scripts/run-official-import-batch.mjs',
  '--apply', '--no-discover', '--delay-ms', '0',
  '--url', 'https://waseda-ac.jp/competition/detail/973',
  '--file', path.join(fixtures, 'waseda-mini-official.html')
], { cwd: tmp, encoding: 'utf8' });
assert.equal(batch1.status, 10, batch1.stderr || batch1.stdout);
assert.equal(JSON.parse(batch1.stdout).changed, true);

const batch2 = spawnSync(process.execPath, [
  'scripts/run-official-import-batch.mjs',
  '--apply', '--no-discover', '--delay-ms', '0',
  '--url', 'https://waseda-ac.jp/competition/detail/973',
  '--file', path.join(fixtures, 'waseda-mini-official.html')
], { cwd: tmp, encoding: 'utf8' });
assert.equal(batch2.status, 0, batch2.stderr || batch2.stdout);
assert.equal(JSON.parse(batch2.stdout).changed, false);

const wa = spawnSync(process.execPath, ['scripts/refresh-world-rankings.mjs'], { cwd: root, encoding: 'utf8' });
assert.equal(wa.status, 0, wa.stderr || wa.stdout);
assert.match(wa.stdout, /no_automated_wa_scrape_v1/);

console.log('official-import tests ok');
