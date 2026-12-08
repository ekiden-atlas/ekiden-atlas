// Optional stateless Cloudflare Worker proxy for EKIDEN ATLAS AI assistant.
// Defaults to Google Gemini Free Tier (OpenAI-compatible endpoint) and also works with
// other OpenAI-compatible providers (DeepSeek / OpenAI).
// Enforces Origin allowlist, per-IP sliding-window rate limit, payload size limit, and anti-hallucination System Prompt.

const DEFAULT_ALLOWED_ORIGINS = ['https://ekiden-atlas.github.io'];
const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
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

  const apiKey = String(env.GEMINI_API_KEY || env.AI_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse({ error: 'Upstream GEMINI_API_KEY is not configured' }, 503, origin);
  }

  const baseUrl = String(env.GEMINI_BASE_URL || env.AI_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  const model = String(env.GEMINI_MODEL || env.AI_MODEL || DEFAULT_MODEL).trim();
  const explicitReasoning = String(env.AI_REASONING_EFFORT || '').trim();
  const isGemini25 = /generativelanguage\.googleapis\.com/i.test(baseUrl) && /^gemini-2\.5-/i.test(model);
  const reasoningEffort = explicitReasoning || (isGemini25 ? 'none' : '');

  const messages = [
    { role: 'system', content: buildSystemPrompt(lang) },
    ...sanitizeHistory(body.history),
    {
      role: 'user',
      content: `Question: ${query}\nPublic verified facts (JSON):\n${serializedFacts}`
    }
  ];

  const payload = {
    model,
    temperature: 0.1,
    max_tokens: 1000,
    messages,
    ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {})
  };

  try {
    const upstream = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(10_000)
        : undefined
    });

    if (upstream.status === 429) {
      return jsonResponse({ error: 'Upstream rate limited' }, 429, origin, { 'Retry-After': '30' });
    }
    if (!upstream.ok) {
      return jsonResponse({ error: `Upstream error (${upstream.status})` }, 502, origin);
    }

    const data = await upstream.json();
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      return jsonResponse({ error: 'Empty upstream answer' }, 502, origin);
    }

    return jsonResponse({ answer: answer.trim(), model }, 200, origin);
  } catch {
    return jsonResponse({ error: 'Upstream request failed' }, 502, origin);
  }
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  }
};
