import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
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

const entries = await collectRecentUpdates(pathToFileURL(root + '/'));
assert.equal(entries.length, 1, JSON.stringify(entries));
assert.deepEqual(entries[0].resultDates, ['2026-11-07']);
assert.deepEqual({date: entries[0].date, meet: entries[0].meet, count: entries[0].count}, {date: '2026-12-08', meet: 'テスト記録会A', count: 1});

const real = await collectRecentUpdates();
assert.ok(real.every(entry => entry.count > 0 && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && entry.meet));
console.log('recent-updates tests ok:', real.map(e => `${e.date} ${e.meet} (${e.count})`).join(' | '));
