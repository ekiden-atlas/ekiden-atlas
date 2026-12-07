import { assertAllowlisted, fetchHtml, ALLOWED_HOSTS } from './run-one.mjs';

const WASEDA_RESULT_LIST = 'https://waseda-ac.jp/competition/result';

/**
 * Discover recent Waseda competition detail URLs from the official result list.
 * Hakone URLs are never auto-discovered (must be curated 公式 links in sources JSON).
 */
export async function discoverWasedaCompetitionUrls({ limit = 15, html } = {}) {
  const page = html ?? await fetchHtml(WASEDA_RESULT_LIST);
  const ids = [...page.matchAll(/\/competition\/detail\/(\d+)/g)].map(m => m[1]);
  const unique = [...new Set(ids)];
  // Prefer higher (newer) ids when the list is unordered.
  unique.sort((a, b) => Number(b) - Number(a));
  return unique.slice(0, limit).map(id => `https://waseda-ac.jp/competition/detail/${id}`);
}

export function loadCuratedSources(repoRoot, fs, path) {
  const file = path.join(repoRoot, 'data', 'official-import-sources.json');
  if (!fs.existsSync(file)) return { sources: [], discoverWaseda: true, discoverLimit: 15 };
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const sources = (raw.sources || [])
    .filter(s => s && s.enabled !== false && s.url)
    .map(s => {
      assertAllowlisted(s.url);
      return { url: s.url, note: s.note || '', fixture: s.fixture || null };
    });
  return {
    sources,
    discoverWaseda: raw.discoverWaseda !== false,
    discoverLimit: Number(raw.discoverLimit) > 0 ? Number(raw.discoverLimit) : 15,
    delayMs: Number(raw.delayMs) >= 0 ? Number(raw.delayMs) : 1500
  };
}

export function mergeUrlLists(curated, discovered) {
  const seen = new Set();
  const out = [];
  for (const item of [...curated, ...discovered.map(url => ({ url }))]) {
    const host = new URL(item.url).hostname;
    if (!ALLOWED_HOSTS.has(host)) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
}
