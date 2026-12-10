import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {collectRecentUpdates, jstDate, isLongDistanceEvent} from '../scripts/lib/recent-updates.mjs';

assert.equal(jstDate('2026-12-07T08:43:09.863Z'), '2026-12-07');
assert.equal(jstDate('2026-12-07T15:30:00.000Z'), '2026-12-08'); // 00:30 JST next day


// Long-distance only (owner request): 800m and up, steeple, road races, ekiden legs.
for (const event of ['800m', '1500m', '3000m', '3000mSC', '5000m', '10000m', '5km', '10km', 'ハーフマラソン', 'ハーフマラソン・大学生男子の部', 'マラソン', '3区(11.9km)', '駅伝1区'])
  assert.equal(isLongDistanceEvent(event), true, event);
for (const event of ['100m', '200m', '400m', '400mH', '110mH', '4×100mR', '4×400mR', '走高跳', '走幅跳', '棒高跳', 'やり投', '砲丸投', '5000mW', '10000m競歩', ''])
  assert.equal(isLongDistanceEvent(event), false, event);

const root = await mkdtemp(join(tmpdir(), 'recent-updates-'));
await mkdir(join(root, 'data/import-logs'), {recursive: true});
const auto = [
  {id: 'a1', date: '2026-11-07', meet: 'テスト記録会A', event: '5000m', time: '14:00.00', source: 'https://waseda-ac.jp/competition/detail/1'},
  {id: 'a2', meet: 'テスト記録会A', event: '1500m', time: '14:10.00', source: 'https://waseda-ac.jp/competition/detail/1'},
  {id: 'b1', meet: 'テスト記録会B', time: 'DNS', source: 'https://waseda-ac.jp/competition/detail/2'},
  {id: 'a3', date: '2026-11-08', meet: 'テスト記録会A', event: '100m', time: '10.50', source: 'https://waseda-ac.jp/competition/detail/1'}
];
await writeFile(join(root, 'data/auto-imported-results.js'), `export const AUTO_IMPORTED_RESULTS = ${JSON.stringify(auto)};\n`);
const logs = {
  // applied, 2 added, but one was later removed from the published data -> count 1
  runA: {id: 'runA', at: '2026-12-08T14:10:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/1', classification: 'official', status: 'applied', meet: 'テスト記録会A', addedIds: ['a1', 'a3', 'gone'], rows: [{id: 'a1', action: 'added'}]},
  // only DNS added -> not an update
  runB: {id: 'runB', at: '2026-12-08T14:11:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/2', classification: 'official', status: 'applied', meet: 'テスト記録会B', addedIds: ['b1'], rows: [{id: 'b1', action: 'added'}]},
  // zero added
  runC: {id: 'runC', at: '2026-12-08T14:12:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/3', classification: 'official', status: 'applied_noop', meet: 'テスト記録会C', addedIds: [], rows: [{id: 'x', action: 'skipped_existing_fact'}]},
  // reverted
  runD: {id: 'runD', at: '2026-12-08T14:13:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/1', classification: 'official', status: 'reverted', reverted: {at: 'x'}, meet: 'テスト記録会A', addedIds: ['a2']},
  // dry run
  runE: {id: 'runE', at: '2026-12-08T14:14:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/1', classification: 'official', status: 'dry_run', meet: 'テスト記録会A', addedIds: ['a2']}
};
for (const run of Object.values(logs)) await writeFile(join(root, `data/import-logs/${run.id}.json`), JSON.stringify(run));
await writeFile(join(root, 'data/import-logs/index.json'), JSON.stringify({version: 1, runs: []}));

const rootUrl = pathToFileURL(root + '/');
const entries = await collectRecentUpdates(rootUrl);
assert.equal(entries.length, 1, JSON.stringify(entries));
assert.deepEqual(entries[0].resultDates, ['2026-11-07']);
assert.deepEqual({date: entries[0].date, meet: entries[0].meet, count: entries[0].count}, {date: '2026-12-08', meet: 'テスト記録会A', count: 1});

// A second meet stays on the feed when only runA is hidden. A later run of the
// same meet and day still shows; it just no longer counts runA's rows.
const autoMore = [...auto, {id: 'f1', date: '2026-11-09', meet: 'テスト記録会F', event: '10000m', time: '30:00.00', source: 'https://waseda-ac.jp/competition/detail/9'}];
await writeFile(join(root, 'data/auto-imported-results.js'), `export const AUTO_IMPORTED_RESULTS = ${JSON.stringify(autoMore)};\n`);
await writeFile(join(root, 'data/import-logs/runF.json'), JSON.stringify({
  id: 'runF', at: '2026-12-08T14:15:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/9', classification: 'official', status: 'applied', meet: 'テスト記録会F', addedIds: ['f1'], rows: [{id: 'f1', action: 'added'}]
}));
await writeFile(join(root, 'data/import-logs/runG.json'), JSON.stringify({
  id: 'runG', at: '2026-12-08T14:16:00Z', sourceUrl: 'https://waseda-ac.jp/competition/detail/1', classification: 'official', status: 'applied', meet: 'テスト記録会A', addedIds: ['a2'], rows: [{id: 'a2', action: 'added'}]
}));
await writeFile(join(root, 'data/recent-updates-hidden.json'), JSON.stringify({runIds: ['runA']}));
const hidden = await collectRecentUpdates(rootUrl);
assert.equal(hidden.length, 2, JSON.stringify(hidden));
const hiddenA = hidden.find(entry => entry.meet === 'テスト記録会A');
const hiddenF = hidden.find(entry => entry.meet === 'テスト記録会F');
assert.deepEqual(hiddenA.runIds, ['runG']);
assert.equal(hiddenA.count, 1);
assert.deepEqual(hiddenF.runIds, ['runF']);

// Clearing the list shows runA again, merged with the later run of the same meet.
await writeFile(join(root, 'data/recent-updates-hidden.json'), JSON.stringify({runIds: []}));
const restored = await collectRecentUpdates(rootUrl);
const restoredA = restored.find(entry => entry.meet === 'テスト記録会A');
assert.equal(restoredA.count, 2);
assert.deepEqual(restoredA.runIds, ['runA', 'runG']);

const real = await collectRecentUpdates();
assert.ok(real.every(entry => entry.count > 0 && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && entry.meet && Array.isArray(entry.runIds)));
const hiddenList = JSON.parse(await readFile(new URL('../data/recent-updates-hidden.json', import.meta.url), 'utf8'));
const {AUTO_IMPORTED_RESULTS} = await import('../data/auto-imported-results.js');
// Temporary homepage omission. Delete this id here and in data/recent-updates-hidden.json to show the entry again.
const HIDDEN_NITTAI_RUN = 'run-20261207T084309863Z-1mj6dc-zipsu1';
assert.ok(hiddenList.runIds.includes(HIDDEN_NITTAI_RUN));
for (const id of hiddenList.runIds) {
  const log = JSON.parse(await readFile(new URL(`../data/import-logs/${id}.json`, import.meta.url), 'utf8'));
  assert.equal(log.id, id);
  const publishedIds = (log.addedIds || []).filter(rowId => AUTO_IMPORTED_RESULTS.some(row => row.id === rowId));
  assert.ok(publishedIds.length > 0, `${id} still has published rows`);
  assert.ok(real.every(entry => !entry.runIds.includes(id)), id);
  assert.ok(!real.some(entry => entry.date === jstDate(log.at) && entry.sourceUrl === log.sourceUrl), id);
}
const nittai = JSON.parse(await readFile(new URL(`../data/import-logs/${HIDDEN_NITTAI_RUN}.json`, import.meta.url), 'utf8'));
assert.equal(nittai.sourceUrl, 'https://waseda-ac.jp/competition/detail/1073');
assert.equal(jstDate(nittai.at), '2026-12-07');
for (const rowId of ['auto-waseda-1073-熊倉花萌-5000m-16:56.82-9', 'auto-waseda-1073-始関千華-5000m-16:35.75-7']) {
  assert.ok(nittai.addedIds.includes(rowId), rowId);
  const row = AUTO_IMPORTED_RESULTS.find(item => item.id === rowId);
  assert.ok(row, rowId);
  assert.equal(row.event, '5000m');
  assert.equal(row.date, '2026-11-07');
  assert.equal(row.importRunId, HIDDEN_NITTAI_RUN);
}
console.log('recent-updates tests ok:', real.map(e => `${e.date} ${e.meet} (${e.count})`).join(' | ') || '(no visible entries)');
