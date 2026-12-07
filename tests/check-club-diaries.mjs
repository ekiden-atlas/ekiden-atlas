import assert from 'node:assert/strict';
import test from 'node:test';
import {addDiaryRows, checkClubDiaries, parseDiaryIndex} from '../scripts/check-club-diaries.mjs';

const origin = 'https://waseda-ac.jp';
const article = (id, name) => `<article class="c-article c-article--news">
  <time datetime="2026.12.05"></time><a href="/diary/category/1">部員日記</a>
  <a href="/diary/detail/${id}">${name}：記事</a>
</article>`;
const member = (name, block, id) => ({name, block, source_url: `${origin}/team/member/detail/${id}`});
const profile = (name, block) => `<h2 class="c-heading__title c-heading__title--member"><ruby>${name}<rt>読み</rt></ruby></h2>
  <dt>ブロック</dt><dd>${block}</dd>`;

test('checks current official block, deduplicates IDs and reports existing date discrepancies', async () => {
  const names = ['長距離 選手', '中距離 選手', '移籍 選手', '未確認 選手'];
  const roster = [member(names[0], '長距離', 1), member(names[1], '中距離', 2), member(names[2], '長距離', 3)];
  const index = [article(10, '長距離選手'), article(10, '長距離選手'), article(11, names[1]),
    article(12, names[2]), article(13, names[3]), article(14, names[0])].join('');
  const pages = new Map([
    [origin + '/diary/category/1', index],
    [roster[0].source_url, profile(names[0], '長距離')],
    [roster[2].source_url, profile(names[2], '中距離')],
  ]);
  const getPage = async url => {
    assert.ok(pages.has(url));
    return pages.get(url);
  };
  assert.deepEqual(await checkClubDiaries(getPage, [['2026-12-04', names[0], 14]], roster), {
    candidates: [{date: '2026-12-05', id: 10, name: names[0], profile: roster[0].source_url}],
    dateChanges: [{id: 14, previous: '2026-12-04', date: '2026-12-05'}],
  });
});

test('fails visibly when the official index format changes', () => {
  assert.throws(() => parseDiaryIndex('<html>Unavailable</html>'), /no recognizable articles/);
  assert.throws(() => parseDiaryIndex(article(10, '長距離選手').replace('datetime', 'data-date')), /unrecognized entry/);
});

test('adds only verified candidate rows and preserves existing data', async () => {
  const known = [['2026-12-04', '長距離 選手', 14]];
  const roster = [member('長距離 選手', '長距離', 1)];
  const index = article(14, '長距離選手') + article(15, '長距離選手');
  const getPage = async url => url.endsWith('/category/1') ? index : profile('長距離 選手', '長距離');
  const {candidates, dateChanges} = await checkClubDiaries(getPage, known, roster);
  const before = 'export const CLUB_DIARIES=[\n  ["2026-12-04","長距離 選手",14],\n];\n';
  assert.equal(addDiaryRows(before, candidates),
    'export const CLUB_DIARIES=[\n  ["2026-12-05","長距離 選手",15],\n  ["2026-12-04","長距離 選手",14],\n];\n');
  assert.equal(dateChanges.length, 1);
  const rerun = await checkClubDiaries(getPage, [...known, ['2026-12-05', '長距離 選手', 15]], roster);
  assert.equal(addDiaryRows(before, rerun.candidates), before);
});
