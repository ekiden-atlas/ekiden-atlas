// Rejects a growth summary unless every cited figure is on that athlete's fact sheet.
export const MIN_CHARS = 120;
export const MAX_CHARS = 180;

const FORBIDDEN = [
  '持续进步', '不断进步', '稳步提升', '持续提升', '持续突破', '大幅进步', '明显进步',
  '毕业', '卒業', '年级', '学年',
  '高中期', '初中期', '大学期', '中学期', '高中', '初中', '中学', '高校',
  '最好区间成绩', '最好区间', '区间最好'
];
const NON_UNIVERSITY = [
  /高等学校/, /高校駅伝/, /高校驿传/, /中学校/, /中学駅伝/, /中学驿传/,
  /都道府県/, /都道府县/, /実業団/, /实业团/, /郡市区/
];
const EVENT_RE = /(3000mSC|3000m障碍|10000m|5000m|1500m|3000m|800m|10英里|半程马拉松|全程马拉松|5km|10km)(\d+:\d{2}(?::\d{2})?(?:\.\d+)?)[（(](\d{4})年[）)]/g;
const EVENT_CANON = {
  '3000mSC': '3000mSC', '3000m障碍': '3000mSC', '10000m': '10000m', '5000m': '5000m',
  '1500m': '1500m', '3000m': '3000m', '800m': '800m', '10英里': '10マイル',
  '半程马拉松': 'ハーフマラソン', '全程马拉松': 'マラソン', '5km': '5km', '10km': '10km'
};

export function summaryLength(text) {
  return [...String(text ?? '').replace(/\s/g, '')].length;
}

export function numberTokens(text) {
  return [...new Set(String(text ?? '').match(/\d+(?::\d+)+(?:\.\d+)?|\d+/g) || [])];
}

function normZh(text) {
  return String(text ?? '')
    .replace(/\s/g, '')
    .replace(/賞/g, '赏')
    .replace(/駅/g, '驿')
    .replace(/傳/g, '传')
    .replace(/雲/g, '云')
    .replace(/區/g, '区');
}

function push(issues, code, detail) {
  issues.push(detail ? `${code}:${detail}` : code);
}

/**
 * @returns {{ ok: boolean, issues: string[], chars: number }}
 */
export function checkSummary(text, sheet) {
  const issues = [];
  const raw = String(text ?? '').trim();
  const compact = normZh(raw);
  const chars = summaryLength(raw);
  if (!sheet?.canonicalName || !compact.includes(normZh(sheet.canonicalName))) push(issues, 'missing_name');
  if (chars < MIN_CHARS || chars > MAX_CHARS) push(issues, 'length', String(chars));
  const sentences = compact.endsWith('。') ? compact.split('。').filter(Boolean) : [];
  if (sentences.length !== 3) push(issues, 'sentence_count', String(sentences.length));
  if (/[*#`]/.test(raw)) push(issues, 'format');
  for (const phrase of FORBIDDEN) {
    if (compact.includes(phrase)) push(issues, 'forbidden_phrase', phrase);
  }
  if (/\bOB\b|OB/i.test(raw)) push(issues, 'forbidden_phrase', 'OB');
  for (const pattern of NON_UNIVERSITY) {
    if (pattern.test(raw) || pattern.test(compact)) push(issues, 'non_university_ekiden', pattern.source);
  }
  for (const meet of sheet?.otherEkidenMeets || []) {
    const needle = normZh(meet);
    if (needle.length >= 8 && compact.includes(needle)) push(issues, 'non_university_ekiden', meet);
  }

  const fact = normZh(sheet?.text || '');
  for (const token of numberTokens(compact)) {
    if (!fact.includes(token)) push(issues, 'number_not_in_facts', token);
  }

  const trend = sheet?.trend5000;
  const first = sentences[0] || '';
  if (trend && first) {
    for (const piece of [String(trend.firstYear), trend.firstTime, String(trend.latestYear), trend.latestTime]) {
      if (!first.includes(piece)) push(issues, 'trend_mismatch', piece);
    }
    const times = first.match(/\d+:\d{2}(?::\d{2})?(?:\.\d+)?/g) || [];
    if (times.some(time => time !== trend.firstTime && time !== trend.latestTime)) push(issues, 'trend_mismatch', 'extra_time');
    const years = [...first.matchAll(/(\d{4})年/g)].map(match => Number(match[1]));
    if (years.some(year => year !== trend.firstYear && year !== trend.latestYear)) push(issues, 'trend_year');
    if (!trend.faster && /提升|提高|进步/.test(first)) push(issues, 'trend_direction');
  } else if (!trend) {
    push(issues, 'trend_mismatch', 'no_trend');
  }

  const second = sentences[1] || '';
  const mentioned = [];
  for (const match of second.matchAll(new RegExp(EVENT_RE.source, 'g'))) {
    mentioned.push({event: EVENT_CANON[match[1]], time: match[2], year: Number(match[3])});
  }
  const others = mentioned.filter(row => row.event !== '5000m');
  if (second && (others.length < 2 || others.length > 3)) push(issues, 'other_event_count', String(others.length));
  for (const row of mentioned) {
    const best = (sheet?.bests || []).find(item => item.event === row.event);
    if (!best || best.time !== row.time || best.year !== row.year) {
      push(issues, 'other_event_not_best', `${row.event} ${row.time} ${row.year}`);
    }
  }

  const third = sentences[2] || '';
  const appearances = third.match(/共出场(\d+)次/);
  const awards = third.match(/获得(\d+)次区间赏/);
  if (!appearances || Number(appearances[1]) !== sheet?.big3Count) push(issues, 'appearance_count');
  if (!awards || Number(awards[1]) !== sheet?.sectionAwardCount) push(issues, 'section_award_count');
  const details = [...third.matchAll(/(箱根驿传|出云驿传|全日本大学驿传)(\d{4})年第(\d+)回(\d+)区/g)];
  for (const detail of details) {
    const hit = (sheet?.sectionAwards || []).some(award =>
      award.raceZh === detail[1] && award.year === Number(detail[2]) &&
      award.edition === Number(detail[3]) && award.leg === Number(detail[4]));
    if (!hit) push(issues, 'section_award_detail', detail[0]);
  }
  if (/第\d+回\d+区/.test(third) && !details.length) push(issues, 'section_award_detail', 'unparsed');

  return {ok: issues.length === 0, issues, chars};
}
