// Long-distance gate for the official-result importer.
// Liene (2026-12-08): future official imports take only 長距離 results.
//
// Rule (event label of the parsed row):
//   * Track relays (4×100mR, 4×400mR, リレー), hurdles other than steeplechase,
//     jumps, throws and combined events are never long distance.
//   * Race walks (競歩 / …mW) are excluded. The site keeps some walk results for
//     長距離ブロック members, but 時点ランキング is only an event picker, and the
//     homepage 最近更新 feed (#342) excludes walks, so the importer matches it.
//   * Ekiden legs (…区…) are long distance, except short sprint legs under 800m
//     when the leg distance is written in the label. クロスカントリーリレー is excluded.
//   * Otherwise the distance is read from the label (m, km, マイル); 800m or longer
//     is long distance (800m, 1500m, 3000m, 3000mSC, 5000m, 10000m, 5km, 10km,
//     15km, ハーフマラソン, マラソン, cross country …).
//   * Unknown / unreadable labels are not imported (conservative).

const MIN_METRES = 800;
const MILE_METRES = 1609.344;

export function normalizeEventLabel(event) {
  return String(event ?? '')
    .replace(/&times;|&#215;|&#x0*d7;/gi, '×')
    .replace(/&nbsp;/gi, ' ')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .trim();
}

const FIELD_OR_COMBINED = /高跳|幅跳|三段跳|棒高|砲丸|円盤|ハンマー|やり投|投てき|投擲|十種|七種|五種|八種|混成/;
// Track relays (4×100mR, 4×400mR, スウェーデンリレー) and クロスカントリーリレー / mixed relays.
const TRACK_RELAY = /リレー|\d[x×]\d+m?R?$/i;
const HURDLE = /ハードル|^\d+mH$/i;
const WALK = /競歩|\d+(?:\.\d+)?(?:k?m|マイル)W$/i;
const EKIDEN_LEG = /(?:^|駅伝)\d+区(?:[（(][^）)]*[）)])?$/;

function distanceMetres(label) {
  if (/ハーフマラソン/.test(label)) return 21097.5;
  if (/マラソン/.test(label)) return 42195;
  let m = label.match(/(\d+(?:\.\d+)?)マイル/);
  if (m) return Number(m[1]) * MILE_METRES;
  m = label.match(/(\d+(?:\.\d+)?)km/i);
  if (m) return Number(m[1]) * 1000;
  m = label.match(/(\d+(?:\.\d+)?)m(?:SC|W)?(?![a-z])/i);
  if (m) return Number(m[1]);
  return null;
}

/**
 * @param {string} event event label as parsed from the official page
 * @returns {{ longDistance: boolean, reason: string }}
 */
export function classifyLongDistance(event) {
  const label = normalizeEventLabel(event);
  if (!label) return { longDistance: false, reason: 'empty_event' };
  if (FIELD_OR_COMBINED.test(label)) return { longDistance: false, reason: 'field_or_combined' };
  // 駅伝 is a road relay; its legs are long distance.
  if (TRACK_RELAY.test(label) && !/駅伝/.test(label)) return { longDistance: false, reason: 'relay' };
  if (HURDLE.test(label) && !/SC|障害/i.test(label)) return { longDistance: false, reason: 'hurdles' };
  if (EKIDEN_LEG.test(label)) {
    const leg = label.match(/[（(]([^）)]*)[）)]/);
    const legMetres = leg ? distanceMetres(leg[1]) : null;
    if (legMetres != null && legMetres < MIN_METRES) return { longDistance: false, reason: 'short_ekiden_leg' };
    return { longDistance: true, reason: 'ekiden_leg' };
  }
  const metres = distanceMetres(label);
  if (metres == null) return { longDistance: false, reason: 'unknown_event' };
  if (WALK.test(label) || /ウォーク/i.test(label)) return { longDistance: false, reason: 'race_walk' };
  if (metres < MIN_METRES) return { longDistance: false, reason: 'shorter_than_800m' };
  return { longDistance: true, reason: 'running_800m_or_longer' };
}

export function isLongDistanceEvent(event) {
  return classifyLongDistance(event).longDistance;
}
