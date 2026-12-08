// Optional stateless Cloudflare Worker proxy for EKIDEN ATLAS AI assistant.
// Supports OpenAI-compatible providers (Zhipu GLM / DeepSeek / OpenAI) AND Google Gemini Free Tier,
// with optional automatic failover between configured providers before falling back to local answers.
// Enforces Origin allowlist, per-IP sliding-window rate limit, payload size limit, and anti-hallucination System Prompt.

const DEFAULT_ALLOWED_ORIGINS = ['https://ekiden-atlas.github.io'];
const DEFAULT_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
const DEFAULT_MODEL = 'glm-4-flash';
const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';
const DEFAULT_RATE_LIMIT_PER_MIN = 12;
const DEFAULT_MAX_BODY_BYTES = 16384;
const RATE_WINDOW_MS = 60_000;

const ipBuckets = new Map();

export function resetRateLimitState() {
  ipBuckets.clear();
}

export function parseAllowedOrigins(env) {
  const raw = String(env?.ALLOWED_ORIGINS || '').trim();
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    'Cache-Control': 'no-store'
  };
}

function jsonResponse(body, status, origin, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...(origin ? corsHeaders(origin) : { 'Cache-Control': 'no-store' }),
    ...extraHeaders
  };
  return new Response(JSON.stringify(body), { status, headers });
}

function checkRateLimit(ip, limit, now = Date.now()) {
  const key = ip || 'unknown';
  const cutoff = now - RATE_WINDOW_MS;
  const recent = (ipBuckets.get(key) || []).filter(ts => ts > cutoff);
  if (recent.length >= limit) {
    ipBuckets.set(key, recent);
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + RATE_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  ipBuckets.set(key, recent);
  if (ipBuckets.size > 2000) {
    for (const [bucketKey, timestamps] of ipBuckets) {
      if (!timestamps.length || timestamps[timestamps.length - 1] <= cutoff) {
        ipBuckets.delete(bucketKey);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function buildSystemPrompt(lang) {
  const langInstruction = lang === 'ja'
    ? '回答は簡潔な日本語で書いてください。'
    : lang === 'zh-Hant'
      ? '請使用簡潔的繁體中文回答，並保留選手原有的日文漢字姓名寫法。'
      : '请使用简洁的简体中文回答，并保留选手原有的日文汉字姓名写法。';

  return [
    'You are the factual research assistant for EKIDEN ATLAS (https://ekiden-atlas.github.io/), an independent unofficial Waseda University long-distance & university ekiden archive.',
    langInstruction,
    'STRICT ANTI-HALLUCINATION RULES:',
    '1. Answer ONLY using the JSON `facts` payload provided by the user message. Never invent times, dates, placements, grades, biographies, or rankings not present in `facts`.',
    '2. If a requested detail is missing from `facts`, state explicitly that it is not recorded in EKIDEN ATLAS public data.',
    '3. Keep same-surname athletes strictly separated (e.g. 鈴木 琉胤, 鈴木 翔瑛, 鈴木 勇飛). Preserve official Japanese athlete spellings.',
    '4. Never blur ranking scopes: explicitly distinguish PB snapshot (not an official team rank), school records, Waseda long-distance all-time list, 2026 Japanese student seasonal list (NOT Japanese student all-time), and World Athletics points rankings (points-based, NOT PB rank).',
    '5. Never fabricate or reproduce official club diary bodies or copyrighted news article prose. Only reference factual metadata and source links.',
    '6. Keep replies concise (under 220 words / 350 CJK characters), neutral, and easy to scan.'
  ].join('\n');
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-4)
    .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, 300) }))
    .filter(item => item.content.length > 0);
}

export function resolveProviders(env = {}) {
  const providers = [];
  const openaiKey = String(env.AI_API_KEY || '').trim();
  const geminiKey = String(env.GEMINI_API_KEY || '').trim();
  const explicitReasoning = String(env.AI_REASONING_EFFORT || '').trim();

  const openaiProvider = openaiKey ? {
    name: 'openai-compat',
    apiKey: openaiKey,
    baseUrl: String(env.AI_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, ''),
    model: String(env.AI_MODEL || DEFAULT_MODEL).trim(),
    reasoningEffort: explicitReasoning
  } : null;

  const geminiModel = String(env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const geminiBaseUrl = String(env.GEMINI_BASE_URL || DEFAULT_GEMINI_BASE_URL).trim().replace(/\/+$/, '');
  const geminiProvider = geminiKey ? {
    name: 'gemini',
    apiKey: geminiKey,
    baseUrl: geminiBaseUrl,
    model: geminiModel,
    reasoningEffort: String(env.GEMINI_REASONING_EFFORT || explicitReasoning || (/^gemini-2\.5-/i.test(geminiModel) ? 'none' : '')).trim()
  } : null;

  const primary = String(env.AI_PRIMARY_PROVIDER || 'auto').trim().toLowerCase();
  if (primary === 'gemini') {
    if (geminiProvider) providers.push(geminiProvider);
    if (openaiProvider) providers.push(openaiProvider);
  } else {
    if (openaiProvider) providers.push(openaiProvider);
    if (geminiProvider) providers.push(geminiProvider);
  }
  return providers;
}

async function callProvider(provider, messages, fetchImpl) {
  const isGemini25 = /generativelanguage\.googleapis\.com/i.test(provider.baseUrl) && /^gemini-2\.5-/i.test(provider.model);
  const reasoningEffort = provider.reasoningEffort || (isGemini25 ? 'none' : '');
  const payload = {
    model: provider.model,
    temperature: 0.1,
    max_tokens: 600,
    messages,
    ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {})
  };

  try {
    const upstream = await fetchImpl(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${provider.apiKey}`
      },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(10_000)
        : undefined
    });

    if (upstream.status === 429) {
      return { ok: false, status: 429, error: 'Upstream rate limited' };
    }
    if (!upstream.ok) {
      return { ok: false, status: 502, error: `Upstream error (${upstream.status})` };
    }

    const data = await upstream.json();
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return { ok: false, status: 502, error: 'Empty upstream answer' };
    }
    return { ok: true, answer: answer.trim(), model: provider.model, provider: provider.name };
  } catch {
    return { ok: false, status: 502, error: 'Upstream request failed' };
  }
}

export async function handleRequest(request, env = {}, fetchImpl = globalThis.fetch) {
  const origin = request.headers.get('Origin') || '';
  const allowedOrigins = parseAllowedOrigins(env);
  const originAllowed = Boolean(origin && allowedOrigins.includes(origin));

  if (request.method === 'OPTIONS') {
    if (!originAllowed) return jsonResponse({ error: 'Origin not allowed' }, 403, '');
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, originAllowed ? origin : '');
  }

  if (!originAllowed) {
    return jsonResponse({ error: 'Origin not allowed' }, 403, '');
  }

  const maxBodyBytes = Number(env.MAX_BODY_BYTES) || DEFAULT_MAX_BODY_BYTES;
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > maxBodyBytes) {
    return jsonResponse({ error: 'Payload too large' }, 413, origin);
  }

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > maxBodyBytes) {
    return jsonResponse({ error: 'Payload too large' }, 413, origin);
  }

  const rateLimit = Number(env.RATE_LIMIT_PER_MIN) || DEFAULT_RATE_LIMIT_PER_MIN;
  const clientIp = request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
    || 'unknown';
  const rate = checkRateLimit(clientIp, rateLimit);
  if (!rate.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded' },
      429,
      origin,
      { 'Retry-After': String(rate.retryAfterSec) }
    );
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, origin);
  }

  const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 300) : '';
  const lang = ['ja', 'zh', 'zh-Hant'].includes(body?.lang) ? body.lang : 'ja';
  const facts = body?.facts && typeof body.facts === 'object' ? body.facts : null;
  if (!query || !facts) {
    return jsonResponse({ error: 'Missing query or facts payload' }, 400, origin);
  }

  const serializedFacts = JSON.stringify(facts);
  if (serializedFacts.length > 10_000) {
    return jsonResponse({ error: 'Facts payload too large' }, 413, origin);
  }

  const providers = resolveProviders(env);
  if (!providers.length) {
    return jsonResponse({ error: 'No upstream AI_API_KEY or GEMINI_API_KEY configured' }, 503, origin);
  }

  const messages = [
    { role: 'system', content: buildSystemPrompt(lang) },
    ...sanitizeHistory(body.history),
    {
      role: 'user',
      content: `Question: ${query}\nPublic verified facts (JSON):\n${serializedFacts}`
    }
  ];

  let lastFailure = { status: 502, error: 'Upstream request failed' };
  for (const provider of providers) {
    const result = await callProvider(provider, messages, fetchImpl);
    if (result.ok) {
      return jsonResponse({ answer: result.answer, model: result.model, provider: result.provider }, 200, origin);
    }
    lastFailure = result;
  }

  return jsonResponse(
    { error: lastFailure.error },
    lastFailure.status,
    origin,
    lastFailure.status === 429 ? { 'Retry-After': '30' } : {}
  );
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  }
};
