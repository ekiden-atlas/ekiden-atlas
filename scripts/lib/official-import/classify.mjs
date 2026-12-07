/**
 * Official vs preliminary classification.
 * Never import 速報 / preliminary. Prefer explicit 公式/公式記録 when present.
 */
const SKIP = /速報値?|暫定(?:結果|記録)?|preliminary|unofficial|非公式/i;
const OFFICIAL = /公式記録|公式結果|正式結果|正式記録|公式/i;

/**
 * @param {{ title?: string, bodyText?: string, sourceUrl?: string, forceOfficial?: boolean }} input
 * @returns {{ status: 'official'|'preliminary', reason: string }}
 */
export function classifyOfficialness(input = {}) {
  if (input.forceOfficial) {
    return { status: 'official', reason: 'operator_force_official' };
  }
  const blob = [input.title, input.bodyText, input.sourceUrl].filter(Boolean).join('\n');
  if (SKIP.test(blob)) {
    return { status: 'preliminary', reason: 'matched_skip_signal' };
  }
  if (OFFICIAL.test(blob)) {
    return { status: 'official', reason: 'matched_official_signal' };
  }
  // Waseda competition detail pages publish club final tables without always saying 公式.
  try {
    const url = new URL(input.sourceUrl || '');
    if (url.hostname === 'waseda-ac.jp' && /^\/competition\/detail\/\d+\/?$/.test(url.pathname)) {
      return { status: 'official', reason: 'waseda_competition_detail_default' };
    }
  } catch {}
  return { status: 'preliminary', reason: 'no_official_signal' };
}
