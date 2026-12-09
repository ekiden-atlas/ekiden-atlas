import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OFFICIAL_IMPORT_CRON,
  shouldDispatch,
  shouldSkipSchedule,
  slotStartForInstant,
  slotStartForScheduledTrigger,
} from '../scripts/lib/schedule-clock.mjs';
import handler, { runSchedule } from '../workers/schedule-dispatch/worker.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

const slot = Date.UTC(2026, 11, 8, 14, 7, 0); // 2026-12-08 14:07 UTC = 23:07 JST
const late = Date.UTC(2026, 11, 9, 0, 36, 31);

assert.equal(slotStartForInstant(slot), slot);
assert.equal(slotStartForInstant(slot - 1), slot - 86400000);
assert.equal(slotStartForInstant(late), slot);
assert.equal(slotStartForScheduledTrigger(slot), slot);
assert.equal(slotStartForScheduledTrigger(slot - 30 * 1000), slot);
assert.equal(slotStartForScheduledTrigger(slot - 3 * 60 * 1000), slot - 86400000);

const apply = (created, extra = {}) => ({
  id: extra.id || 1,
  display_title: 'Official import',
  status: 'completed',
  conclusion: 'success',
  created_at: new Date(created).toISOString(),
  ...extra,
});

assert.equal(shouldSkipSchedule({ runs: [apply(slot + 60000, { id: 9 })], nowMs: late, runId: 10 }), true);
assert.equal(shouldSkipSchedule({ runs: [apply(late, { id: 10 })], nowMs: late, runId: 10 }), false);
assert.equal(shouldSkipSchedule({
  runs: [apply(slot + 60000, { id: 2, display_title: 'Official import (dry run)' })],
  nowMs: late,
  runId: 10,
}), false);
assert.equal(shouldSkipSchedule({
  runs: [apply(slot + 60000, { id: 3, status: 'completed', conclusion: 'failure' })],
  nowMs: late,
  runId: 10,
}), false);
assert.equal(shouldSkipSchedule({
  runs: [apply(slot - 3600000, { id: 4, status: 'in_progress', conclusion: null })],
  nowMs: slot + 1000,
  runId: 10,
}), true);
assert.equal(shouldDispatch([apply(slot - 86400000)], slot), true);
assert.equal(shouldDispatch([
  apply(slot - 3 * 86400000, { status: 'in_progress', conclusion: null }),
], slot), true);
assert.equal(shouldDispatch([apply(slot + 1000)], slot), false);
assert.equal(shouldDispatch([apply(slot + 1000, { display_title: 'Official import (dry run)' })], slot), true);

const secret = 'github_pat_TESTONLY_not_a_real_token';
const calls = [];
function mockFetch(routes) {
  return async (url, options = {}) => {
    calls.push({ url, options });
    assert.equal(options.headers.Authorization, `Bearer ${secret}`);
    const route = routes.find(item => url.includes(item.match));
    if (!route) throw new Error(`unexpected ${url}`);
    return {
      status: route.status,
      ok: route.status >= 200 && route.status < 300,
      async text() { return route.body || ''; },
    };
  };
}

calls.length = 0;
const empty = { workflow_runs: [] };
const dispatched = await runSchedule({
  fetchImpl: mockFetch([
    { match: '/official-import.yml/runs', status: 200, body: JSON.stringify(empty) },
    { match: '/official-import.yml/dispatches', status: 204 },
    { match: '/check-club-diaries.yml/runs', status: 200, body: JSON.stringify(empty) },
    { match: '/check-club-diaries.yml/dispatches', status: 204 },
  ]),
  token: secret,
  scheduledTimeMs: slot,
});
assert.deepEqual(dispatched, [
  { workflow: 'official-import.yml', action: 'dispatch' },
  { workflow: 'check-club-diaries.yml', action: 'dispatch' },
]);
const posts = calls.filter(call => call.options.method === 'POST');
assert.equal(posts.length, 2);
for (const post of posts) assert.equal(post.options.body, '{"ref":"main"}');
assert.equal(JSON.stringify(calls).includes('dry_run'), false);

calls.length = 0;
const skipped = await runSchedule({
  fetchImpl: mockFetch([
    { match: '/official-import.yml/runs', status: 200, body: JSON.stringify({ workflow_runs: [apply(slot + 1000)] }) },
    { match: '/check-club-diaries.yml/runs', status: 200, body: JSON.stringify({ workflow_runs: [apply(slot + 1000, { display_title: 'Check official long-distance diaries' })] }) },
  ]),
  token: secret,
  scheduledTimeMs: slot,
});
assert.deepEqual(skipped, [
  { workflow: 'official-import.yml', action: 'skip' },
  { workflow: 'check-club-diaries.yml', action: 'skip' },
]);
assert.equal(calls.some(call => call.options.method === 'POST'), false);

await assert.rejects(
  () => runSchedule({ fetchImpl: () => { throw new Error('should not be called'); }, token: '', scheduledTimeMs: slot }),
  error => error.code === 'missing_token' && !String(error.message).includes('github_pat'),
);

calls.length = 0;
await assert.rejects(
  () => runSchedule({
    fetchImpl: mockFetch([
      { match: '/official-import.yml/runs', status: 401, body: `{"token":"${secret}"}` },
      { match: '/check-club-diaries.yml/runs', status: 200, body: JSON.stringify(empty) },
      { match: '/check-club-diaries.yml/dispatches', status: 204 },
    ]),
    token: secret,
    scheduledTimeMs: slot,
  }),
  error => error.message === 'GitHub dispatch failed' && !error.message.includes(secret) && !JSON.stringify(error.failures).includes(secret),
);

const retries = [];
const controller = { scheduledTime: slot, noRetry() { retries.push('no'); } };
await assert.rejects(
  () => handler.scheduled(controller, {}),
  error => error.code === 'missing_token',
);
assert.deepEqual(retries, ['no']);

const importYml = read('.github/workflows/official-import.yml');
const diaryYml = read('.github/workflows/check-club-diaries.yml');
const workerConfig = read('workers/schedule-dispatch/wrangler.jsonc');
assert.match(importYml, new RegExp(`cron: '${OFFICIAL_IMPORT_CRON.replaceAll('*', '\\*')}'`));
assert.match(diaryYml, new RegExp(`cron: '${OFFICIAL_IMPORT_CRON.replaceAll('*', '\\*')}'`));
assert.doesNotMatch(diaryYml, /23 0 \* \* \*/);
assert.match(diaryYml, /node scripts\/check-club-diaries\.mjs --apply/);
assert.match(diaryYml, /push origin HEAD:refs\/heads\/main/);
assert.match(importYml, /Official import \(dry run\)/);
assert.match(importYml, /Does \*\*not\*\* derive PBs/);
assert.match(importYml, /Skips 速報/);
assert.match(workerConfig, /"7 14 \* \* \*"/);
assert.doesNotMatch(read('workers/schedule-dispatch/worker.js'), /ghp_|github_pat_|sb_secret_|service_role/);
