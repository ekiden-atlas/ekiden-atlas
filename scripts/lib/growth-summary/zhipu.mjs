// Zhipu GLM-4.7-Flash only. Web search is never enabled (it is billed).
export const ZHIPU_CHAT_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
export const ZHIPU_MODEL = 'glm-4.7-flash';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function backoffMs(attempt, random = Math.random) {
  const base = Math.min(32000, 4000 * 2 ** Math.max(0, attempt - 1));
  return base + Math.floor(random() * 500);
}

function overloaded(status, json) {
  const code = json?.error?.code;
  return status === 429 || code === 1305 || code === '1305';
}

function retryableNetwork(error) {
  const name = error?.name || '';
  return name === 'AbortError' || name === 'TimeoutError' || /timeout|network|fetch|aborted/i.test(String(error?.message || ''));
}

/**
 * Sequential chat completion. Retries HTTP 429 / code 1305 and timeouts.
 * The request never includes tools or web_search.
 */
export async function chatCompletion({
  apiKey,
  messages,
  fetchImpl = globalThis.fetch,
  sleepImpl = sleep,
  random = Math.random,
  maxAttempts = 5,
  timeoutMs = 60000,
  disableThinking = true
} = {}) {
  if (!apiKey) {
    const error = new Error('missing_api_key');
    error.code = 'missing_api_key';
    throw error;
  }
  let thinking = disableThinking;
  let last = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const body = {
      model: ZHIPU_MODEL,
      messages,
      temperature: 0.2,
      max_tokens: 512
    };
    if (thinking) body.thinking = {type: 'disabled'};
    try {
      const response = await fetchImpl(ZHIPU_CHAT_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
      const json = await response.json().catch(() => ({}));
      if (response.status === 400 && thinking) {
        thinking = false;
        last = {status: 400, code: json?.error?.code ?? null};
        continue;
      }
      if (overloaded(response.status, json) || response.status >= 500) {
        last = {status: response.status, code: json?.error?.code ?? null};
        if (attempt < maxAttempts) await sleepImpl(backoffMs(attempt, random));
        continue;
      }
      if (!response.ok) {
        const error = new Error(`zhipu_http_${response.status}`);
        error.code = json?.error?.code ?? response.status;
        throw error;
      }
      const text = json?.choices?.[0]?.message?.content;
      if (!String(text || '').trim()) {
        last = {status: response.status, code: 'empty'};
        if (attempt < maxAttempts) await sleepImpl(backoffMs(attempt, random));
        continue;
      }
      return {text: String(text).trim(), model: ZHIPU_MODEL, attempts: attempt};
    } catch (error) {
      if (String(error.message || '').startsWith('zhipu_http_') || error.code === 'missing_api_key') throw error;
      if (!retryableNetwork(error)) throw error;
      last = {status: 0, code: error.name || 'network'};
      if (attempt < maxAttempts) await sleepImpl(backoffMs(attempt, random));
    }
  }
  const error = new Error('zhipu_exhausted');
  error.code = last?.code ?? 'exhausted';
  error.status = last?.status ?? 0;
  throw error;
}
