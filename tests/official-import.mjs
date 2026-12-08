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
import { mergeImportedRows, removeIds, factKey, isNonFinishMark } from '../scripts/lib/official-import/apply-results.mjs';
import { runOneImport, loadCatalogFactKeys } from '../scripts/lib/official-import/run-one.mjs';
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
// Finish marks ignore event-name variants (ハーフマラソン vs ハーフマラソン・大学生男子の部).
assert.equal(
  factKey({ name: '山田 太郎', date: '2026-11-16', event: 'ハーフマラソン', time: '1:04:12' }),
  factKey({ name: '山田太郎', date: '2026-11-16', event: 'ハーフマラソン・大学生男子の部', time: '1:04:12' })
);
assert.equal(isNonFinishMark('DNS'), true);
assert.equal(isNonFinishMark('DNF'), true);
assert.equal(isNonFinishMark('DQ'), true);
assert.equal(isNonFinishMark('DSQ'), true);
assert.equal(isNonFinishMark('NM'), true);
assert.equal(isNonFinishMark('棄権'), true);
assert.equal(isNonFinishMark('途中棄権'), true);
assert.equal(isNonFinishMark('失格'), true);
assert.equal(isNonFinishMark('欠場'), true);
assert.equal(isNonFinishMark('13:40.00'), false);
assert.equal(isNonFinishMark('1:04:12'), false);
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

// --- catalog keys include official-records.json; spaced names normalize ---
const catalogKeys = await loadCatalogFactKeys(root);
assert.ok(
  catalogKeys.has(factKey({ name: '吉倉ナヤブ直希', date: '2026-11-15', event: '15km', time: '44:12' })),
  'official-records annual-163 must be in existing fact keys (spacing-normalized name)'
);
assert.ok(
  catalogKeys.has(factKey({ name: '吉倉 ナヤブ直希', date: '2026-11-15', event: '15km・別表記', time: '44:12' })),
  'event-name variant of an official-records finish mark must still match'
);

// --- event-name variant skip via runOneImport existingFactKeys ---
const variantHtml = `<!doctype html>
<html lang="ja"><head><title>上尾ハーフ | 早稲田大学競走部</title></head>
<body>
<div class="c-heading c-heading--h2">
  <div class="c-heading__shoulder"><time class="c-heading__time" datetime="2026.11.16">2026.11.16</time></div>
  <h2 class="c-heading__title">上尾シティハーフマラソン</h2>
</div>
<div class="fr-view"><p>大会名：上尾シティハーフマラソン</p><p>期日：2026年11月16日(日)</p></div>
<hr class="c-hr">
<div class="fr-view">
  <h2><span>男子</span></h2>
  <h4><span>ハーフマラソン・大学生男子の部</span></h4>
  <table style="width:100%"><thead><tr>
    <th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th>
  </tr></thead><tbody>
    <tr><td></td><td>工藤　慎作(4)</td><td>1:04:12</td><td>1着</td></tr>
  </tbody></table>
</div>
</body></html>`;
const variantSkip = await runOneImport({
  repoRoot: tmp,
  sourceUrl: 'https://waseda-ac.jp/competition/detail/9998',
  html: variantHtml,
  apply: true,
  rosterRows: OFFICIAL_CLUB_ROSTER,
  existingFactKeys: new Set([
    factKey({ name: '工藤慎作', date: '2026-11-16', event: 'ハーフマラソン', time: '1:04:12' })
  ])
});
assert.equal(variantSkip.changed, false, 'event-name variant with same name/date/time must skip');
assert.ok(variantSkip.run.counts.skippedExistingFact >= 1);

// --- non-finish tokens are logged as skipped_non_finish and never stored ---
const mixedHtml = `<!doctype html>
<html lang="ja"><head><title>テスト競技会 | 早稲田大学競走部</title></head>
<body>
<div class="c-heading c-heading--h2">
  <div class="c-heading__shoulder"><time class="c-heading__time" datetime="2026.11.16">2026.11.16</time></div>
  <h2 class="c-heading__title">テスト競技会</h2>
</div>
<div class="fr-view"><p>大会名：テスト競技会</p><p>期日：2026年11月16日(日)</p></div>
<hr class="c-hr">
<div class="fr-view">
  <h2><span>男子</span></h2>
  <h4><span>5000m</span></h4>
  <table style="width:100%"><thead><tr>
    <th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th>
  </tr></thead><tbody>
    <tr><td>1組</td><td>工藤　慎作(4)</td><td>13:40.00</td><td>1着</td></tr>
    <tr><td>1組</td><td>未知　選手(1)</td><td>DNS</td><td></td></tr>
  </tbody></table>
</div>
</body></html>`;
const mixedTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ekiden-import-nf-'));
fs.cpSync(path.join(root, 'data'), path.join(mixedTmp, 'data'), { recursive: true });
fs.writeFileSync(path.join(mixedTmp, 'data/auto-imported-results.js'), 'export const AUTO_IMPORTED_RESULTS = [];\n');
fs.mkdirSync(path.join(mixedTmp, 'data/import-logs'), { recursive: true });
fs.writeFileSync(path.join(mixedTmp, 'data/import-logs/index.json'), JSON.stringify({ version: 1, runs: [] }));
const mixed = await runOneImport({
  repoRoot: mixedTmp,
  sourceUrl: 'https://waseda-ac.jp/competition/detail/8888',
  html: mixedHtml,
  apply: true,
  rosterRows: OFFICIAL_CLUB_ROSTER,
  existingFactKeys: new Set()
});
assert.equal(mixed.changed, true);
assert.equal(mixed.run.counts.added, 1);
assert.equal(mixed.run.counts.skippedNonFinish, 1);
assert.ok(mixed.run.rows.some(r => r.action === 'skipped_non_finish' && r.record.time === 'DNS'));
assert.ok(mixed.run.rows.some(r => r.action === 'added' && r.record.time === '13:40.00'));
const stored = JSON.parse(fs.readFileSync(path.join(mixedTmp, 'data/auto-imported-results.js'), 'utf8').match(/export const AUTO_IMPORTED_RESULTS\s*=\s*(\[[\s\S]*\]);?\s*$/)[1]);
assert.equal(stored.length, 1);
assert.equal(stored[0].time, '13:40.00');
assert.ok(!stored.some(r => isNonFinishMark(r.time)));

console.log('official-import tests ok');

// --- long-distance only (Liene, 2026-12-08): future imports skip non-長距離 events ---
{
  const { classifyLongDistance } = await import('../scripts/lib/official-import/long-distance.mjs');
  const longDistance = [
    '800m', '1500m', '3000m', '3000mSC', '3000m障害', '5000m', '10000m',
    '5km', '10km', '15km', '30km', '10マイル', 'ハーフマラソン', 'ハーフマラソン・大学生男子の部', 'マラソン',
    '1000m', '2000m', '8km',
    '1区(8.0km)', '2区(11.1km)', '駅伝1区', '駅伝3区（8.1075km）',
  ];
  const notLongDistance = [
    '100m', '200m', '400m', '100mH', '110mH', '400mH', '300mH',
    'やり投', '砲丸投', '円盤投', 'ハンマー投', '走高跳', '走幅跳', '三段跳', '棒高跳', '十種競技',
    '4&times;100mR', '4×100mR', '4×400mR', '4x400m',
    // Race walks: excluded, matching the homepage 最近更新 feed (#342).
    '5000mW', '10000mW', '10kmW', '3000mW', '5000m競歩', 'ハーフマラソン競歩',
    '', null, '個人成績'
  ];
  for (const event of longDistance) assert.equal(classifyLongDistance(event).longDistance, true, `${event} should be long distance`);
  for (const event of notLongDistance) assert.equal(classifyLongDistance(event).longDistance, false, `${event} should not be long distance`);

  // Mixed official page: 5000m kept, 400m / やり投 / 走幅跳 / relay skipped and logged.
  const ldHtml = `<!doctype html>
<html lang="ja"><head><title>テスト競技会 | 早稲田大学競走部</title></head>
<body>
<div class="c-heading c-heading--h2">
  <div class="c-heading__shoulder"><time class="c-heading__time" datetime="2026.12.05">2026.12.05</time></div>
  <h2 class="c-heading__title">テスト総合競技会</h2>
</div>
<div class="fr-view"><p>大会名：テスト総合競技会</p><p>期日：2026年12月5日(土)</p></div>
<hr class="c-hr">
<div class="fr-view">
  <h2><span>男子</span></h2>
  <h4><span>5000m</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td>1組</td><td>工藤　慎作(4)</td><td>13:31.00</td><td>1着</td></tr>
  </tbody></table>
  <h4><span>400m</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td>1組</td><td>髙木　連麻(1)</td><td>50.58</td><td>41着</td></tr>
  </tbody></table>
  <h4><span>やり投</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td></td><td>守屋　浩睦(3)</td><td>56m89</td><td></td></tr>
  </tbody></table>
  <h4><span>走幅跳</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td></td><td>佐々木　悠人(4)</td><td>6m87</td><td></td></tr>
  </tbody></table>
  <h4><span>4&times;400mR</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td></td><td>早稲田大学</td><td>3:12.74</td><td>2着</td></tr>
  </tbody></table>
  <h4><span>1500m</span></h4>
  <table><thead><tr><th>組ﾚｰﾝ</th><th>氏名</th><th>記録</th><th>順位・ｺﾒﾝﾄ</th></tr></thead><tbody>
    <tr><td>1組</td><td>熊倉　花萌(2)</td><td>DNS</td><td></td></tr>
  </tbody></table>
</div>
</body></html>`;
  const ldTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ekiden-import-ld-'));
  fs.cpSync(path.join(root, 'data'), path.join(ldTmp, 'data'), { recursive: true });
  fs.writeFileSync(path.join(ldTmp, 'data/auto-imported-results.js'), 'export const AUTO_IMPORTED_RESULTS = [];\n');
  fs.mkdirSync(path.join(ldTmp, 'data/import-logs'), { recursive: true });
  fs.writeFileSync(path.join(ldTmp, 'data/import-logs/index.json'), JSON.stringify({ version: 1, runs: [] }));
  const ld = await runOneImport({
    repoRoot: ldTmp,
    sourceUrl: 'https://waseda-ac.jp/competition/detail/7777',
    html: ldHtml,
    apply: true,
    rosterRows: OFFICIAL_CLUB_ROSTER,
    existingFactKeys: new Set()
  });
  assert.equal(ld.run.counts.added, 1, 'only the 5000m finish is imported');
  assert.equal(ld.run.counts.skippedNotLongDistance, 4);
  assert.equal(ld.run.counts.skippedNonFinish, 1);
  const notLd = ld.run.rows.filter(r => r.action === 'skipped_not_long_distance').map(r => r.record.event).sort();
  assert.deepEqual(notLd, ['400m', '4&times;400mR', 'やり投', '走幅跳'].sort());
  assert.ok(ld.run.rows.some(r => r.action === 'skipped_non_finish' && r.record.event === '1500m'));
  const ldStored = JSON.parse(fs.readFileSync(path.join(ldTmp, 'data/auto-imported-results.js'), 'utf8').match(/export const AUTO_IMPORTED_RESULTS\s*=\s*(\[[\s\S]*\]);?\s*$/)[1]);
  assert.deepEqual(ldStored.map(r => r.event), ['5000m']);
  const ldLog = JSON.parse(fs.readFileSync(path.join(ldTmp, 'data/import-logs', `${ld.run.id}.json`), 'utf8'));
  assert.equal(ldLog.counts.skippedNotLongDistance, 4, 'skip is visible in the import log');

  // Published auto-imported rows: after the approved cleanup (Liene, 2026-12-08 "删了")
  // every remaining row must be long distance, and the cleanup is recorded in the log index.
  const { loadAutoResults } = await import('../scripts/lib/official-import/apply-results.mjs');
  const publishedRows = loadAutoResults(root);
  assert.ok(publishedRows.length >= 1);
  for (const r of publishedRows) {
    assert.equal(classifyLongDistance(r.event).longDistance, true, `published auto row ${r.id} is not long distance`);
  }
  const cleanupIndex = JSON.parse(fs.readFileSync(path.join(root, 'data/import-logs/index.json'), 'utf8'));
  const cleanup = cleanupIndex.runs.find(r => r.status === 'removed_not_long_distance');
  assert.ok(cleanup, 'cleanup log entry for removed non-long-distance rows');
  const cleanupRun = JSON.parse(fs.readFileSync(path.join(root, 'data/import-logs', `${cleanup.id}.json`), 'utf8'));
  assert.equal(cleanupRun.removedIds.length, 7);
  const publishedIds = new Set(publishedRows.map(r => r.id));
  for (const id of cleanupRun.removedIds) assert.ok(!publishedIds.has(id), `${id} should be deleted`);
}
