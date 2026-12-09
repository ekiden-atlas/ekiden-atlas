import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const dir = resolve(import.meta.dirname, '..');
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.document = { documentElement: { lang: 'ja' } };

const {ensureCatalog, state} = await import('../js/data.js');
await ensureCatalog();
state.official = JSON.parse(readFileSync(join(dir, 'data/official-records.json'), 'utf8'));

const {
  expandIterationMark,
  normalizeQueryText,
  resolvePublicContext,
  resolveEndpoint,
  retrieveFacts,
  askAssistant
} = await import('../js/ai-assistant-core.js');
const {t, setLanguage, loadLanguage} = await import('../js/i18n.js');
await loadLanguage('zh-Hant');

// 1. Physical isolation of the 4 admin-only 2027 recruits
for (const file of ['js/ai-assistant-core.js', 'js/ai-assistant.js']) {
  const src = readFileSync(join(dir, file), 'utf8');
  assert.doesNotMatch(src, /admin-recruits|wsd_atlas_recruit_drafts|privateAthletes|privateSlot/, `Private recruit reference leaked in ${file}`);
}
assert.equal(resolvePublicContext({ head: 'athletes', params: new URLSearchParams('recruit=1') }), null);
assert.equal(resolvePublicContext({ head: 'athletes', params: new URLSearchParams('name=鈴木 琉胤&recruit=2') }), null);
const publicCtx = resolvePublicContext({ head: 'athletes', params: new URLSearchParams('name=鈴木 琉胤') });
assert.deepEqual(publicCtx, { kind: 'athlete', name: '鈴木 琉胤', canonicalName: '鈴木 琉胤' });

// 2. Kanji variant, kana reading, and 「々」 iteration mark normalization
assert.equal(expandIterationMark('佐々木 哲'), '佐佐木 哲');
assert.equal(normalizeQueryText('佐佐木哲'), normalizeQueryText('佐々木 哲'));
assert.equal(normalizeQueryText('山崎一吹'), normalizeQueryText('山﨑 一吹'));
assert.equal(normalizeQueryText('铃木'), normalizeQueryText('鈴木'));
assert.equal(normalizeQueryText('大迫杰'), normalizeQueryText('大迫 傑'));

// 3. Strict same-surname disambiguation (never confuse Suzuki athletes)
for (const q of ['铃木', '鈴木', 'すずき', 'スズキ', '铃木的5000m PB']) {
  const pack = await retrieveFacts(q, { lang: 'zh' });
  assert.equal(pack.intent, 'disambiguate', `Expected disambiguation for ${q}`);
  const switchLabels = pack.switches.map(s => s.label);
  assert.ok(switchLabels.includes('鈴木 琉胤'), `${q} missing 鈴木 琉胤`);
  assert.ok(switchLabels.includes('鈴木 翔瑛'), `${q} missing 鈴木 翔瑛`);
  assert.ok(switchLabels.includes('鈴木 勇飛'), `${q} missing 鈴木 勇飛`);
  assert.ok(pack.switches.every(s => s.query && s.href.startsWith('#athletes?name=')));
}
const yamaguchiPack = await retrieveFacts('山口', { lang: 'ja' });
assert.equal(yamaguchiPack.intent, 'disambiguate');
assert.ok(yamaguchiPack.switches.some(s => s.label === '山口 竣平'));
assert.ok(yamaguchiPack.switches.some(s => s.label === '山口 智規'));

const mashikoPack = await retrieveFacts('増子', { lang: 'zh' });
assert.equal(mashikoPack.intent, 'disambiguate');
assert.ok(mashikoPack.switches.some(s => s.label === '増子 陽太'));
assert.ok(mashikoPack.switches.some(s => s.label === '増子 陽季'));

// Switching to a specific Suzuki returns only that athlete's data
const ruiPack = await retrieveFacts('鈴木 琉胤 PB', { lang: 'zh' });
assert.equal(ruiPack.intent, 'athlete');
assert.match(ruiPack.answer, /13:20\.64/);
assert.doesNotMatch(ruiPack.answer, /14:34\.79/); // Shoei's PB must not leak into Rui

// 4. Exact athlete queries with 「々」 & kanji variants
const sasakiPack = await retrieveFacts('佐佐木哲', { lang: 'zh' });
assert.equal(sasakiPack.intent, 'athlete');
assert.match(sasakiPack.title, /佐々木 哲/);
assert.match(sasakiPack.answer, /8:24\.96/); // 3000mSC specialty PB

const yamazakiPack = await retrieveFacts('山崎一吹 三大驿传', { lang: 'zh' });
assert.equal(yamazakiPack.intent, 'athlete');
assert.match(yamazakiPack.title, /山﨑 一吹/);
assert.match(yamazakiPack.answer, /58:31/);

// 5. Two-athlete head-to-head comparison + ambiguous comparison disambiguation
const comparePack = await retrieveFacts('鈴木琉胤 vs 増子陽太', { lang: 'zh' });
assert.equal(comparePack.intent, 'compare');
assert.match(comparePack.answer, /13:20\.64/);
assert.match(comparePack.answer, /13:20\.35/);
assert.ok(comparePack.links.some(l => l.href.includes(encodeURIComponent('鈴木 琉胤'))));
assert.ok(comparePack.links.some(l => l.href.includes(encodeURIComponent('増子 陽太'))));

const ambigCompare = await retrieveFacts('铃木 和 増子阳太 对比', { lang: 'zh' });
assert.equal(ambigCompare.intent, 'disambiguate');
assert.ok(ambigCompare.switches.some(s => s.query === '鈴木 琉胤 vs 増子 陽太'));

// 6. Three Major Ekiden by year & leg + historical records + section records
const hak4 = await retrieveFacts('2026 箱根 4区', { lang: 'zh' });
assert.equal(hak4.intent, 'ekiden');
assert.match(hak4.answer, /鈴木 琉胤/);
assert.match(hak4.answer, /1:00:01/);
assert.match(hak4.answer, /10:44:29/);
assert.ok(hak4.links.some(l => l.href === '#ekiden/hak?leg=4'));

const zen2026 = await retrieveFacts('2026 全日本', { lang: 'ja' });
assert.equal(zen2026.intent, 'ekiden');
assert.match(zen2026.answer, /5:03:31/);
assert.match(zen2026.answer, /工藤 慎作/);

const izu2010 = await retrieveFacts('2010 出云', { lang: 'zh' });
assert.equal(izu2010.intent, 'ekiden');
assert.match(izu2010.answer, /2:10:05/);

const hak5Sec = await retrieveFacts('箱根 5区 区间纪录', { lang: 'zh' });
assert.equal(hak5Sec.intent, 'ekiden');
assert.match(hak5Sec.answer, /早稻田校纪录/);

// 7. Strict ranking scope separation (PB snapshot / school record / long-distance all-time / student season / WA points)
const pbSort = await retrieveFacts('5000m PB', { lang: 'zh' });
assert.equal(pbSort.intent, 'ranking');
assert.match(pbSort.answer, /非官方队内排名/);

const schoolRec = await retrieveFacts('5000m 学校纪录', { lang: 'zh' });
assert.equal(schoolRec.intent, 'ranking');
assert.match(schoolRec.title, /学校纪录/);
assert.ok(schoolRec.links.some(l => l.href === '#archive/school'));

const alltime5k = await retrieveFacts('5000m 长距离历代榜', { lang: 'zh' });
assert.equal(alltime5k.intent, 'ranking');
assert.match(alltime5k.answer, /山口 竣平/);
assert.ok(alltime5k.links.some(l => l.href === '#archive/alltime'));

const studentSeason = await retrieveFacts('2026 日本学生 5000m 年榜', { lang: 'zh' });
assert.equal(studentSeason.intent, 'ranking');
assert.match(studentSeason.answer, /非日本学生历代榜/);
assert.match(studentSeason.answer, /2026-11-18/);

const waRank = await retrieveFacts('WA 积分排名', { lang: 'zh' });
assert.equal(waRank.intent, 'ranking');
assert.match(waRank.answer, /非 PB 排名/);
assert.match(waRank.answer, /2026-12-01/);
assert.match(waRank.answer, /pt/);

const glossary = await retrieveFacts('榜单口径区别', { lang: 'zh' });
assert.equal(glossary.intent, 'glossary');
assert.match(glossary.answer, /PB 快照/);
assert.match(glossary.answer, /学校纪录/);
assert.match(glossary.answer, /长距离历代榜/);
assert.match(glossary.answer, /2026 日本学生年榜/);
assert.match(glossary.answer, /World Athletics 积分排名/);

// 8. Schedule & confirmed long-distance club diary links (no body copied, non-LD excluded)
const sched = await retrieveFacts('最新赛程', { lang: 'zh' });
assert.equal(sched.intent, 'schedule');
assert.match(sched.answer, /2027-01-02/);
assert.ok(sched.links.some(l => l.href === '#schedule'));

const diaryList = await retrieveFacts('长距离官方日志', { lang: 'zh' });
assert.equal(diaryList.intent, 'diary');
assert.ok(diaryList.links.some(l => l.external && l.href.startsWith('https://waseda-ac.jp/diary/')));
assert.match(diaryList.scopeNote, /不复制/);

const nonLdDiary = await retrieveFacts('鈴木 翼沙 官方日志', { lang: 'zh' });
assert.equal(nonLdDiary.intent, 'diary');
assert.match(nonLdDiary.answer, /不属于长距离组/);
assert.equal(nonLdDiary.factsForLlm.diaries.length, 0);

// 9. Public athlete page context awareness (works on public profile, ignored on ?recruit=)
const ctxReply = await retrieveFacts('他的PB', {
  lang: 'zh',
  route: { head: 'athletes', params: new URLSearchParams('name=鈴木 琉胤') }
});
assert.equal(ctxReply.intent, 'athlete');
assert.match(ctxReply.answer, /13:20\.64/);

const recruitReply = await retrieveFacts('他的PB', {
  lang: 'zh',
  route: { head: 'athletes', params: new URLSearchParams('recruit=1') }
});
assert.notEqual(recruitReply.intent, 'athlete');

// 9b. Rich public context for open-ended queries + 2027 recruit query guard + size cap
const teamOverview = await retrieveFacts('早稻田今年主力阵容怎么样？', { lang: 'zh' });
assert.equal(teamOverview.intent, 'overview');
assert.equal(teamOverview.factsForLlm.site.private2027RecruitsExcluded, true);
assert.ok(teamOverview.factsForLlm.top5000ActiveMenPbSnapshot.length >= 5);
assert.ok(teamOverview.factsForLlm.recentThreeMajorEkiden.length >= 3);
assert.ok(JSON.stringify(teamOverview.factsForLlm).length <= 8500, 'factsForLlm should stay within proxy cap');

const grade1Overview = await retrieveFacts('一年级新人谁跑得最快？', { lang: 'zh' });
assert.equal(grade1Overview.intent, 'overview');
assert.equal(grade1Overview.factsForLlm.selectedGrade, 1);
assert.match(grade1Overview.answer, /増子 陽太/);
assert.match(grade1Overview.answer, /本田 桜二郎/);

const sub1330 = await retrieveFacts('5000m 跑进 13分30 的现役选手有哪些？', { lang: 'zh' });
assert.equal(sub1330.intent, 'overview');
assert.match(sub1330.answer, /山口 竣平/);
assert.match(sub1330.answer, /増子 陽太/);
assert.match(sub1330.answer, /鈴木 琉胤/);
assert.doesNotMatch(sub1330.answer, /14:34\.79/);

const honorsSummary = await retrieveFacts('2026 谁拿过区间赏和区间新纪录？', { lang: 'zh' });
assert.equal(honorsSummary.intent, 'overview');
assert.match(honorsSummary.answer, /鈴木 琉胤/);
assert.match(honorsSummary.answer, /増子 陽太/);

const ekidenGuide = await retrieveFacts('箱根和出云有什么区别？第一次看驿传怎么看', { lang: 'zh' });
assert.equal(ekidenGuide.intent, 'guide');
assert.match(ekidenGuide.answer, /45\.1km/);
assert.match(ekidenGuide.answer, /217\.1km/);

const recruitQuestion = await retrieveFacts('2027 新生有哪些人？', { lang: 'zh' });
assert.equal(recruitQuestion.intent, 'overview');
assert.equal(recruitQuestion.factsForLlm.private2027RecruitsExcluded, true);
assert.match(recruitQuestion.answer, /物理隔离/);

const openFallback = await retrieveFacts('早稻田长距离的历史底蕴和看点是什么', { lang: 'zh' });
assert.ok(openFallback.factsForLlm.top5000ActiveMenPbSnapshot?.length >= 5);
assert.ok(openFallback.factsForLlm.recentThreeMajorEkiden?.length >= 3);
assert.ok(JSON.stringify(openFallback.factsForLlm).length <= 8500);

// 10. Optional HTTPS endpoint + graceful automatic fallback
assert.equal(resolveEndpoint(''), '');
assert.equal(resolveEndpoint('http://insecure.example.com/ask'), '');
assert.equal(resolveEndpoint('https://proxy.example.com/ask'), 'https://proxy.example.com/ask');

let fetchCalls = 0;
const localOnly = await askAssistant('2026 箱根 4区', {
  lang: 'zh',
  endpoint: '',
  fetchImpl: async () => { fetchCalls++; throw new Error('should not call'); }
});
assert.equal(fetchCalls, 0);
assert.equal(localOnly.mode, 'local');

// Disambiguation stays strictly local even with endpoint configured
const disambigWithEndpoint = await askAssistant('铃木', {
  lang: 'zh',
  endpoint: 'https://proxy.example.com/ask',
  fetchImpl: async () => { fetchCalls++; throw new Error('should not call for disambiguation'); }
});
assert.equal(fetchCalls, 0);
assert.equal(disambigWithEndpoint.intent, 'disambiguate');

// Valid remote response enhances answer while preserving local verified links
const remoteOk = await askAssistant('2026 箱根 4区', {
  lang: 'zh',
  endpoint: 'https://proxy.example.com/ask',
  fetchImpl: async () => new Response(JSON.stringify({ answer: '2026 年箱根驿传第 4 区由鈴木 琉胤以 1:00:01 夺得区间第 1 位。', model: 'glm-4-flash' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  })
});
assert.equal(remoteOk.mode, 'remote');
assert.equal(remoteOk.model, 'glm-4-flash');
assert.match(remoteOk.answer, /鈴木 琉胤/);
assert.ok(remoteOk.links.some(l => l.href === '#ekiden/hak?leg=4'));

// 429 rate-limit falls back cleanly to local direct answer
const fallback429 = await askAssistant('2026 箱根 4区', {
  lang: 'zh',
  endpoint: 'https://proxy.example.com/ask',
  fetchImpl: async () => new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 })
});
assert.equal(fallback429.mode, 'local');
assert.equal(fallback429.fallbackReason, 'rateLimit');
assert.match(fallback429.answer, /1:00:01/);

// Network failure falls back cleanly to local direct answer
const fallbackErr = await askAssistant('2026 箱根 4区', {
  lang: 'zh',
  endpoint: 'https://proxy.example.com/ask',
  fetchImpl: async () => { throw new Error('network down'); }
});
assert.equal(fallbackErr.mode, 'local');
assert.equal(fallbackErr.fallbackReason, 'unavailable');
assert.match(fallbackErr.answer, /1:00:01/);

// 11. Three-language i18n coverage & CSS layout guardrails
const aiKeys = [
  'aiFabLabel', 'aiTitle', 'aiOpen', 'aiClose', 'aiClear', 'aiPlaceholder', 'aiSend', 'aiSending',
  'aiModeLocal', 'aiModeRemote', 'aiFallbackRateLimit', 'aiFallbackUnavailable', 'aiLoadFailed',
  'aiWelcomeTitle', 'aiWelcomeBody', 'aiContextAthlete', 'aiContextEkiden', 'aiContextPb',
  'aiContextEkidenRun', 'aiContextRecent', 'aiContextDiary', 'aiStarter1', 'aiStarter2',
  'aiStarter3', 'aiStarter4', 'aiStarter5', 'aiStarter6', 'aiStarter7', 'aiSwitchHint',
  'aiLinksHeading', 'aiEmptyQuery'
];
for (const lang of ['ja', 'zh', 'zh-Hant']) {
  setLanguage(lang);
  for (const key of aiKeys) {
    assert.notEqual(t(key), key, `Missing i18n key ${key} in ${lang}`);
  }
  assert.ok(t('aiTitle').length <= 14, `aiTitle too long for single-line header in ${lang}: ${t('aiTitle')}`);
}
const css = readFileSync(join(dir, 'style.css'), 'utf8');
assert.match(css, /height:min\(560px,calc\(100vh - 172px\)\)/);
assert.match(css, /\.ai-title\{[^}]*white-space:nowrap/);

// 12. Stateless Cloudflare Worker proxy unit tests
const {handleRequest, resetRateLimitState, buildSystemPrompt} = await import('../workers/ai-assistant/worker.js');
resetRateLimitState();
assert.match(buildSystemPrompt('zh'), /STRICT ANTI-HALLUCINATION RULES/);

// Disallowed origin -> 403
const blocked = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://evil.example.com', 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: 'test', lang: 'zh', facts: {} })
}), { AI_API_KEY: 'test-key' });
assert.equal(blocked.status, 403);

// Preflight OPTIONS from allowed origin -> 204
const preflight = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'OPTIONS',
  headers: { Origin: 'https://ekiden-atlas.github.io' }
}), {});
assert.equal(preflight.status, 204);
assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://ekiden-atlas.github.io');

// Oversized payload -> 413
const tooBig = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://ekiden-atlas.github.io', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
  body: JSON.stringify({ query: 'x'.repeat(20000), lang: 'zh', facts: {} })
}), { AI_API_KEY: 'test-key', MAX_BODY_BYTES: '1024' });
assert.equal(tooBig.status, 413);

// Default upstream uses Google Gemini free tier via GEMINI_API_KEY (gemini-3.5-flash-lite)
let geminiCall = null;
const geminiRes = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://ekiden-atlas.github.io', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.19' },
  body: JSON.stringify({ query: '2026 箱根 4区', lang: 'zh', facts: { race: 'hak', year: 2026, leg: 4 } })
}), { GEMINI_API_KEY: 'test-gemini-key' }, async (url, init) => {
  geminiCall = { url, body: JSON.parse(init.body) };
  return new Response(JSON.stringify({
    choices: [{ message: { content: 'Gemini 测试返回：鈴木 琉胤 1:00:01。' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});
assert.equal(geminiRes.status, 200);
assert.equal(geminiCall.url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
assert.equal(geminiCall.body.model, 'gemini-3.5-flash-lite');
assert.equal(geminiCall.body.reasoning_effort, undefined);
assert.equal((await geminiRes.json()).model, 'gemini-3.5-flash-lite');

// Valid POST with custom OpenAI-compatible provider (DeepSeek) -> omits reasoning_effort unless set
let upstreamCalledWith = null;
const workerEnv = {
  AI_API_KEY: 'test-key',
  AI_BASE_URL: 'https://api.deepseek.com/v1',
  AI_MODEL: 'deepseek-chat',
  RATE_LIMIT_PER_MIN: '2'
};
const mockUpstream = async (url, init) => {
  upstreamCalledWith = { url, body: JSON.parse(init.body) };
  return new Response(JSON.stringify({
    choices: [{ message: { content: '测试返回：鈴木 琉胤 1:00:01。' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const okRes = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://ekiden-atlas.github.io', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
  body: JSON.stringify({ query: '2026 箱根 4区', lang: 'zh', facts: { race: 'hak', year: 2026, leg: 4 } })
}), workerEnv, mockUpstream);
assert.equal(okRes.status, 200);
assert.equal(upstreamCalledWith.url, 'https://api.deepseek.com/v1/chat/completions');
assert.equal(upstreamCalledWith.body.model, 'deepseek-chat');
assert.equal(upstreamCalledWith.body.reasoning_effort, undefined);
assert.equal(upstreamCalledWith.body.messages[0].role, 'system');
assert.equal((await okRes.json()).answer, '测试返回：鈴木 琉胤 1:00:01。');

// Per-IP rate limiting -> 3rd request within 60s returns 429
await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://ekiden-atlas.github.io', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
  body: JSON.stringify({ query: '2026 全日本', lang: 'zh', facts: { race: 'zen', year: 2026 } })
}), workerEnv, mockUpstream);
const limitedRes = await handleRequest(new Request('https://worker.example.dev/', {
  method: 'POST',
  headers: { Origin: 'https://ekiden-atlas.github.io', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
  body: JSON.stringify({ query: '2026 出云', lang: 'zh', facts: { race: 'izu', year: 2026 } })
}), workerEnv, mockUpstream);
assert.equal(limitedRes.status, 429);
assert.ok(Number(limitedRes.headers.get('Retry-After')) >= 1);

console.log('PASS: AI assistant fact engine, strict disambiguation, ranking scopes, recruit isolation, lazy layout, fallback, and Worker proxy.');
