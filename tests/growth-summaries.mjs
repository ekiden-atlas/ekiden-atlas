import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {buildFactSheet, editionFor, loadSiteFacts, renderFactText} from '../scripts/lib/growth-summary/facts.mjs';
import {checkSummary, summaryLength} from '../scripts/lib/growth-summary/check.mjs';
import {backoffMs, chatCompletion, ZHIPU_CHAT_URL, ZHIPU_MODEL} from '../scripts/lib/growth-summary/zhipu.mjs';
import {namesFromAddedRows, athleteNamesFromBatch, runGeneration, approveAthlete, listPending} from '../scripts/lib/growth-summary/run.mjs';
import {emptyDrafts, readPublished, writeDrafts, writePublished} from '../scripts/lib/growth-summary/store.mjs';
import {renderApprovedSummary, approvedGrowthSummary} from '../js/growth-summary.js';

globalThis.localStorage ??= {getItem: () => null, setItem() {}};
globalThis.document ??= {documentElement: {lang: 'ja'}};
const {setLanguage, t} = await import('../js/i18n.js');
const E = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const dir = resolve(import.meta.dirname, '..');

assert.equal(editionFor('hak', 2024, null), 100);
assert.equal(editionFor('izu', 2023, null), 35);
assert.equal(editionFor('zen', 2023, null), 55);
assert.equal(editionFor('hak', 2024, 99), 99);
assert.equal(ZHIPU_MODEL, 'glm-4.7-flash');
assert.equal(ZHIPU_CHAT_URL, 'https://open.bigmodel.cn/api/paas/v4/chat/completions');
assert.equal(backoffMs(1, () => 0), 4000);
assert.equal(backoffMs(3, () => 0), 16000);

const kudoSheet = buildFactSheet('工藤慎作', {
  results: [
    {name: '工藤 慎作', event: '5000m', time: '14:04.28', date: '2021-05-14', verification: 'primary', source: 'https://example.com/a'},
    {name: '工藤 慎作', event: '5000m', time: '13:38.67', date: '2026-05-24', verification: 'primary', source: 'https://example.com/b'},
    {name: '工藤 慎作', event: '5000m', time: '13:00.00', date: '2026-06-01', verification: 'primary', source: ''},
    {name: '工藤 慎作', event: '5000m', time: 'DNS', date: '2024-04-01', verification: 'primary', source: 'https://example.com/dns'},
    {name: '工藤 慎作', event: '100m', time: '11.10', date: '2024-04-01', verification: 'primary', source: 'https://example.com/sprint'},
    {name: '工藤 慎作', event: '10000m', time: '28:31.87', date: '2023-04-22', verification: 'cited', source: 'https://example.com/c'},
    {name: '工藤慎作', event: 'ハーフマラソン', time: '1:00:06', date: '2025-02-02', verification: 'workbook', source: 'https://example.com/d'},
    {name: '工藤 慎作', event: 'マラソン', time: '2:07:34', date: '2026-03-01', verification: 'officialImport', source: 'https://example.com/e'},
    {name: '工藤 慎作', event: '駅伝3区', time: '23:31', date: '2022-12-25', meet: '第73回全国高等学校駅伝競走大会', verification: 'primary', source: 'https://example.com/hs', rank: 5}
  ],
  ekidenRaces: [
    {race: 'izu', year: 2024, edition: 36, rank: 6, source: 'https://example.com/izu', legs: [{leg: 6, name: '工藤 慎作', time: '29:35', rank: 1, km: 10.2}]},
    {race: 'hak', year: 2024, edition: 100, rank: 7, source: 'https://example.com/hak', legs: [{leg: 5, name: '工藤 慎作', time: '1:12:12', rank: 6, km: 20.8}]}
  ]
});
assert.equal(kudoSheet.canonicalName, '工藤 慎作');
assert.equal(kudoSheet.trend5000.latestTime, '13:38.67');
assert.equal(kudoSheet.trend5000.firstTime, '14:04.28');
assert.equal(kudoSheet.big3Count, 2);
assert.equal(kudoSheet.sectionAwardCount, 1);
assert.ok(kudoSheet.otherEkidenMeets.some(meet => meet.includes('高等学校駅伝')));
assert.ok(!kudoSheet.text.includes('13:00.00'));
assert.ok(!kudoSheet.text.includes('OB'));

const accepted = '工藤 慎作 5000m年度最好成绩从2021年的14:04.28提升至2026年的13:38.67。其他项目收录最好成绩为10000m 28:31.87（2023年）、半程马拉松 1:00:06（2025年）、全程马拉松 2:07:34（2026年）。三大学生驿传共出场2次，获得1次区间赏（出云驿传2024年第36回6区）。';
const acceptedCheck = checkSummary(accepted, kudoSheet);
assert.deepEqual(acceptedCheck.issues, [], acceptedCheck.issues.join(' | '));
assert.ok(acceptedCheck.chars >= 120 && acceptedCheck.chars <= 180);

function rejected(text) {
  return checkSummary(text, kudoSheet).issues;
}
assert.ok(rejected(accepted.replace('工藤 慎作', '')).some(issue => issue === 'missing_name'));
assert.ok(rejected('太短。太短。太短。').some(issue => issue.startsWith('length')));
assert.ok(rejected(accepted.replace('提升至', '持续进步至')).some(issue => issue.includes('持续进步') || issue.includes('forbidden_phrase')));
assert.ok(rejected(accepted.replace('出云驿传', '全国高等学校駅伝')).some(issue => issue.startsWith('non_university_ekiden')));
assert.ok(rejected(accepted.replace('13:38.67', '12:00.00')).some(issue => issue.startsWith('number_not_in_facts')));
assert.ok(rejected(accepted.replace('（出云驿传2024年第36回6区）', '（箱根驿传2024年第100回5区）')).some(issue => issue.startsWith('section_award_detail')));
assert.ok(rejected(accepted.replace('区间赏', '最好区间成绩')).some(issue => issue.includes('最好区间')));
const slow = accepted.replace('提升至', '变为').replace('13:38.67', '14:04.28');
const slowSheet = {...kudoSheet, trend5000: {...kudoSheet.trend5000, latestTime: '14:04.28', faster: false}, text: kudoSheet.text.replace('13:38.67', '14:04.28')};
assert.ok(checkSummary(accepted, slowSheet).issues.some(issue => issue === 'trend_direction' || issue.startsWith('trend')));

const root = mkdtempSync(join(tmpdir(), 'growth-'));
mkdirSync(join(root, 'data'), {recursive: true});
writePublished(root, {'工藤 慎作': {text: 'already approved', model: 'glm-4.7-flash', generatedAt: '2026-01-01', approvedAt: '2026-01-02'}});
writeDrafts(root, emptyDrafts());
const publishedBefore = readFileSync(join(root, 'data/growth-summaries.js'), 'utf8');

const skipped = await runGeneration({repoRoot: root, apiKey: '', athleteNames: ['工藤 慎作'], loadFacts: async () => ({results: [], ekidenRaces: []})});
assert.equal(skipped.reason, 'missing_api_key');
assert.match(skipped.message, /ZHIPU_API_KEY is not set/);
assert.equal(readFileSync(join(root, 'data/growth-summaries.js'), 'utf8'), publishedBefore);

const facts = {
  results: [
    {name: '工藤 慎作', event: '5000m', time: '14:04.28', date: '2021-05-14', verification: 'primary', source: 'https://example.com/a'},
    {name: '工藤 慎作', event: '5000m', time: '13:38.67', date: '2026-05-24', verification: 'primary', source: 'https://example.com/b'},
    {name: '工藤 慎作', event: '10000m', time: '28:31.87', date: '2023-04-22', verification: 'cited', source: 'https://example.com/c'},
    {name: '工藤慎作', event: 'ハーフマラソン', time: '1:00:06', date: '2025-02-02', verification: 'workbook', source: 'https://example.com/d'},
    {name: '工藤 慎作', event: 'マラソン', time: '2:07:34', date: '2026-03-01', verification: 'officialImport', source: 'https://example.com/e'}
  ],
  ekidenRaces: [
    {race: 'izu', year: 2024, edition: 36, rank: 6, source: 'https://example.com/izu', legs: [{leg: 6, name: '工藤 慎作', time: '29:35', rank: 1, km: 10.2}]},
    {race: 'hak', year: 2024, edition: 100, rank: 7, source: 'https://example.com/hak', legs: [{leg: 5, name: '工藤 慎作', time: '1:12:12', rank: 6, km: 20.8}]}
  ]
};
writeDrafts(root, emptyDrafts());
let active = 0;
let maxActive = 0;
const drafted = await runGeneration({
  repoRoot: root,
  apiKey: 'test-key',
  athleteNames: ['工藤慎作', '工藤 慎作'],
  now: '2026-12-08T00:00:00.000Z',
  loadFacts: async () => facts,
  chat: async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active -= 1;
    return {text: accepted, model: 'glm-4.7-flash'};
  }
});
assert.equal(maxActive, 1);
assert.equal(drafted.log.filter(row => row.status === 'draft').length, 1);
assert.equal(readFileSync(join(root, 'data/growth-summaries.js'), 'utf8'), publishedBefore);
const drafts = JSON.parse(readFileSync(join(root, 'internal/growth-summary-drafts.json'), 'utf8'));
assert.equal(drafts.athletes['工藤 慎作'].status, 'pending');
assert.equal(drafts.athletes['工藤 慎作'].text, accepted);
assert.equal(listPending(root).length, 1);

const failed = await runGeneration({
  repoRoot: root,
  apiKey: 'test-key',
  athleteNames: ['工藤 慎作'],
  loadFacts: async () => facts,
  chat: async () => { throw new Error('zhipu_exhausted'); }
});
assert.equal(failed.log[0].status, 'failed');
assert.equal(JSON.parse(readFileSync(join(root, 'internal/growth-summary-drafts.json'), 'utf8')).athletes['工藤 慎作'].text, accepted);
assert.equal(readFileSync(join(root, 'data/growth-summaries.js'), 'utf8'), publishedBefore);

const rejectedRun = await runGeneration({
  repoRoot: root,
  apiKey: 'test-key',
  athleteNames: ['工藤 慎作'],
  loadFacts: async () => facts,
  chat: async () => ({text: '没有名字。没有数字。没有第三句。', model: 'glm-4.7-flash'})
});
assert.ok(rejectedRun.log.some(row => row.status === 'rejected' && row.keptPreviousDraft));
assert.equal(JSON.parse(readFileSync(join(root, 'internal/growth-summary-drafts.json'), 'utf8')).athletes['工藤 慎作'].text, accepted);
assert.equal(readPublished(root)['工藤 慎作'].text, 'already approved');

await approveAthlete(root, '工藤慎作', {loadFacts: async () => facts, now: new Date('2026-12-08T00:00:00Z')});
assert.equal(readPublished(root)['工藤 慎作'].text, accepted);
assert.equal(readPublished(root)['工藤 慎作'].model, 'glm-4.7-flash');
assert.equal(JSON.parse(readFileSync(join(root, 'internal/growth-summary-drafts.json'), 'utf8')).athletes['工藤 慎作'].status, 'approved');
assert.equal(listPending(root).length, 0);

let refused = false;
try {
  await approveAthlete(root, '工藤 慎作', {loadFacts: async () => facts});
  refused = false;
} catch (error) {
  refused = error.code === 'no_passing_pending_draft';
}
assert.equal(refused, true);

assert.deepEqual(namesFromAddedRows([
  {name: '工藤慎作', event: '5000m', time: '14:00.00'},
  {name: '工藤 慎作', event: '5000m', time: 'DNS'},
  {name: '山口智規', event: '100m', time: '11.20'},
  {name: '山口 智規', event: '駅伝2区', time: '16:26'}
]), ['工藤 慎作', '山口 智規']);

const batchRoot = mkdtempSync(join(tmpdir(), 'growth-batch-'));
mkdirSync(join(batchRoot, 'data/import-logs'), {recursive: true});
writeFileSync(join(batchRoot, 'data/auto-imported-results.js'), `export const AUTO_IMPORTED_RESULTS = ${JSON.stringify([
  {id: 'auto-1', name: '工藤慎作', event: '5000m', time: '14:00.00'},
  {id: 'auto-2', name: '工藤 慎作', event: '5000m', time: 'DNF'},
  {id: 'auto-3', name: '山口智規', event: '100m', time: '11.20'}
])};\n`);
writeFileSync(join(batchRoot, 'data/import-logs/run-1.json'), JSON.stringify({id: 'run-1', addedIds: ['auto-1', 'auto-2', 'auto-3']}));
assert.deepEqual(athleteNamesFromBatch(batchRoot, {results: [{runId: 'run-1'}]}), ['工藤 慎作']);

const bodies = [];
const completion = await chatCompletion({
  apiKey: 'secret-key',
  messages: [{role: 'user', content: 'hi'}],
  sleepImpl: async () => {},
  random: () => 0,
  fetchImpl: async (url, options) => {
    bodies.push(JSON.parse(options.body));
    assert.equal(url, ZHIPU_CHAT_URL);
    assert.equal(options.headers.Authorization, 'Bearer secret-key');
    if (bodies.length === 1) return {status: 429, ok: false, json: async () => ({error: {code: 1305}})};
    return {status: 200, ok: true, json: async () => ({choices: [{message: {content: '  ok  '}}]})};
  }
});
assert.equal(completion.text, 'ok');
assert.equal(completion.model, 'glm-4.7-flash');
assert.equal(bodies.length, 2);
assert.equal(bodies[0].model, 'glm-4.7-flash');
assert.equal(bodies[0].thinking.type, 'disabled');
assert.equal('tools' in bodies[0], false);
assert.equal('web_search' in bodies[0], false);
assert.equal(JSON.stringify(bodies).includes('glm-4.7-flashx'), false);

let blewUp = false;
try {
  await chatCompletion({
    apiKey: 'secret-key',
    messages: [],
    maxAttempts: 2,
    sleepImpl: async () => {},
    random: () => 0,
    fetchImpl: async () => { throw Object.assign(new Error('The operation was aborted'), {name: 'AbortError'}); }
  });
} catch (error) {
  blewUp = error.message === 'zhipu_exhausted';
}
assert.equal(blewUp, true);

const {loadLanguage} = await import('../js/i18n.js');
await loadLanguage('zh-Hant');
for (const [lang, label] of [['zh', 'AI 生成'], ['ja', 'AI生成'], ['zh-Hant', 'AI 生成']]) {
  setLanguage(lang);
  assert.notEqual(t('growthSummaryTitle'), 'growthSummaryTitle', lang);
  assert.equal(t('growthSummaryAiLabel'), label, lang);
}
setLanguage('zh');
const shown = renderApprovedSummary({text: '工藤 慎作 <已核对>。'}, {t, E});
assert.match(shown, /lang="zh-Hans"/);
assert.match(shown, /工藤 慎作 &lt;已核对&gt;。/);
assert.match(shown, /AI 生成/);
assert.equal(renderApprovedSummary(null, {t, E}), '');
assert.equal(approvedGrowthSummary('工藤 慎作'), null);
setLanguage('ja');
assert.match(renderApprovedSummary({text: '同一段简体。'}, {t, E}), /同一段简体。/);
assert.match(renderApprovedSummary({text: '同一段简体。'}, {t, E}), /AI生成/);
setLanguage('zh');

const app = readFileSync(join(dir, 'js/app.js'), 'utf8');
const display = readFileSync(join(dir, 'js/growth-summary.js'), 'utf8');
const generate = readFileSync(join(dir, 'scripts/generate-growth-summaries.mjs'), 'utf8');
const build = readFileSync(join(dir, 'scripts/build-site.mjs'), 'utf8');
const importer = readFileSync(join(dir, '.github/workflows/official-import.yml'), 'utf8');
const approver = readFileSync(join(dir, '.github/workflows/growth-summary-approve.yml'), 'utf8');
assert.match(app, /growthSummaryHtml/);
assert.doesNotMatch(app, /growth-summary-drafts/);
assert.doesNotMatch(display, /growth-summary-drafts/);
assert.match(display, /data\/growth-summaries\.js/);
assert.doesNotMatch(generate, /writePublished|approveAthlete/);
assert.match(generate, /Never writes data\/growth-summaries\.js/);
assert.match(build, /'data'/);
assert.doesNotMatch(build, /internal\/growth-summary-drafts/);
assert.match(importer, /generate-growth-summaries\.mjs/);
assert.match(importer, /ZHIPU_API_KEY is not set|secrets\.ZHIPU_API_KEY/);
assert.match(importer, /internal\/growth-summary-drafts\.json/);
assert.doesNotMatch(importer, /git add[^\n]*growth-summaries\.js/);
assert.doesNotMatch(approver, /pr merge/);
assert.match(approver, /approve-growth-summary\.mjs/);

const published = readPublished(dir);
assert.equal(typeof published, 'object');
for (const [name, row] of Object.entries(published)) {
  assert.equal(row.model, 'glm-4.7-flash', name);
  assert.ok(row.approvedAt, name);
  assert.equal(renderApprovedSummary(row, {t, E}).includes(row.text), true);
}

const site = await loadSiteFacts();
for (const [name, trend, count, awards, marks] of [
  ['工藤 慎作', ['2021', '14:04.28', '2026', '13:38.67'], 11, 3, [['10000m', '28:31.87', 2023], ['ハーフマラソン', '1:00:06', 2025], ['マラソン', '2:07:34', 2026]]],
  ['山口 智規', ['2021', '14:09.93', '2026', '13:16.38'], 9, 1, [['1500m', '3:38.16', 2025], ['10000m', '27:52.37', 2024], ['ハーフマラソン', '1:01:16', 2023]]]
]) {
  const sheet = buildFactSheet(name, site);
  assert.equal(sheet.trend5000?.firstYear, Number(trend[0]), name);
  assert.equal(sheet.trend5000?.firstTime, trend[1], name);
  assert.equal(sheet.trend5000?.latestYear, Number(trend[2]), name);
  assert.equal(sheet.trend5000?.latestTime, trend[3], name);
  assert.equal(sheet.big3Count, count, name);
  assert.equal(sheet.sectionAwardCount, awards, name);
  for (const [event, time, year] of marks) {
    const best = sheet.bests.find(row => row.event === event);
    assert.equal(best?.time, time, `${name} ${event}`);
    assert.equal(best?.year, year, `${name} ${event}`);
  }
  assert.ok(!sheet.text.includes('OB'), name);
  assert.ok(!sheet.text.includes('毕业'), name);
}

const kudoLive = buildFactSheet('工藤 慎作', site);
const yamaLive = buildFactSheet('山口智規', site);
const kudoText = '工藤 慎作 5000m年度最好成绩从2021年的14:04.28提升至2026年的13:38.67。其他项目收录最好成绩为10000m 28:31.87（2023年）、半程马拉松 1:00:06（2025年）、全程马拉松 2:07:34（2026年）。三大学生驿传共出场11次，获得3次区间赏。';
const yamaText = '山口智規 5000m年度最好成绩从2021年的14:09.93提升至2026年的13:16.38。收录最好成绩为1500m 3:38.16（2025年）、10000m 27:52.37（2024年）、半程马拉松 1:01:16（2023年）。三大学生驿传共出场9次，获得1次区间赏（出云驿传2025年第37回2区）。';
const kudoLiveCheck = checkSummary(kudoText, kudoLive);
const yamaLiveCheck = checkSummary(yamaText, yamaLive);
assert.deepEqual(kudoLiveCheck.issues, [], kudoLiveCheck.issues.join(' | '));
assert.deepEqual(yamaLiveCheck.issues, [], yamaLiveCheck.issues.join(' | '));
assert.equal(summaryLength(kudoText) >= 120 && summaryLength(kudoText) <= 180, true);
assert.equal(summaryLength(yamaText) >= 120 && summaryLength(yamaText) <= 180, true);
assert.equal(renderFactText(kudoLive).includes('13:38.67'), true);

console.log('growth-summaries ok');
