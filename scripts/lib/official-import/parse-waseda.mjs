import { splitNameAndGrade, displayName } from './names.mjs';

function stripTags(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&rarr;/g, '→')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function cellText(td) {
  return stripTags(td);
}

/** Remove wind / remark suffixes; keep the mark only. Never keep PB as a write flag. */
export function cleanMark(raw) {
  let text = stripTags(raw);
  text = text.replace(/\([^)]*\)/g, ' '); // wind (+1.2)
  text = text.replace(/\bPB\b/gi, ' ');
  text = text.replace(/[ＷWＲR]/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  // Prefer first time-like token
  const m = text.match(/\d+:\d{2}(?::\d{2})?(?:\.\d+)?|\d+\.\d{2}/);
  return m ? m[0] : text;
}

export function parseRankComment(raw) {
  const text = stripTags(raw);
  const overall = text.match(/全体\s*(\d+)\s*位/);
  const place = text.match(/(\d+)\s*着/);
  const section = text.match(/区間\s*(\d+)/);
  const rank = overall ? Number(overall[1]) : place ? Number(place[1]) : section ? Number(section[1]) : null;
  return { rank, comment: text || null };
}

function parseDateFromTimeTag(html) {
  const m = html.match(/<time[^>]*datetime="([0-9.]+)"[^>]*>/i);
  if (!m) return null;
  const parts = m[1].split('.').map(Number);
  if (parts.length >= 3 && parts.every(Number.isFinite)) {
    const [y, mo, d] = parts;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return null;
}

function parseDateFromBody(text) {
  const m = text.match(/期日[：:]\s*(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/);
  if (!m) return null;
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

/**
 * Parse a waseda-ac.jp competition detail HTML page into structured rows.
 * Facts only — no diary/photo extraction.
 */
export function parseWasedaCompetitionHtml(html, sourceUrl) {
  const title = stripTags((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
  const meetFromH2 = stripTags((html.match(/<h2 class="c-heading__title">([^<]*)<\/h2>/i) || [])[1] || '');
  const meet = meetFromH2 || title.split('|')[0].trim();
  const date = parseDateFromTimeTag(html) || parseDateFromBody(stripTags(html));
  const year = date ? Number(date.slice(0, 4)) : null;

  // Work inside fr-view result blocks after the hr.
  const frViews = [...html.matchAll(/<div class="fr-view">([\s\S]*?)<\/div>/gi)].map(m => m[1]);
  const resultsHtml = frViews.length > 1 ? frViews.slice(1).join('\n') : (frViews[0] || html);

  const rows = [];
  let gender = null;
  let event = null;
  let stage = null;

  const tokens = resultsHtml.split(/(?=<h2\b|<h4\b|<p\b|<table\b)/i);
  for (const token of tokens) {
    if (/^<h2\b/i.test(token)) {
      const label = stripTags(token);
      if (/男子|男子の部/.test(label)) gender = '男';
      else if (/女子|女子の部/.test(label)) gender = '女';
      continue;
    }
    if (/^<h4\b/i.test(token)) {
      event = stripTags(token);
      continue;
    }
    if (/^<p\b/i.test(token)) {
      const label = stripTags(token);
      if (label && label.length <= 40) stage = label;
      continue;
    }
    if (!/^<table\b/i.test(token)) continue;
    const headers = [...token.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(m => stripTags(m[1]));
    const bodyRows = [...token.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].slice(1);
    for (const tr of bodyRows) {
      const cells = [...tr[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => m[1]);
      if (cells.length < 3) continue;
      const mapped = mapCells(headers, cells, event);
      if (!mapped) continue;
      const { name, gradeAtRace } = splitNameAndGrade(mapped.nameRaw);
      if (!name) continue;
      const { rank, comment } = parseRankComment(mapped.rankRaw);
      rows.push({
        meet,
        date,
        year,
        gender,
        event: mapped.event || event,
        stage: mapped.stage || stage,
        name: displayName(name),
        gradeAtRace,
        time: cleanMark(mapped.timeRaw),
        rank,
        comment,
        source: sourceUrl,
        raw: {
          name: stripTags(mapped.nameRaw),
          time: stripTags(mapped.timeRaw),
          rank: stripTags(mapped.rankRaw),
          laneOrSection: mapped.laneRaw ? stripTags(mapped.laneRaw) : null
        }
      });
    }
  }

  return {
    meet,
    date,
    year,
    title,
    bodyText: stripTags(html).slice(0, 4000),
    rows
  };
}

function mapCells(headers, cells, currentEvent) {
  const norm = headers.map(h => h.replace(/\s/g, ''));
  const find = (...labels) => {
    const i = norm.findIndex(h => labels.some(l => h.includes(l)));
    return i >= 0 ? cells[i] : null;
  };
  // Track-style: 組レーン / 氏名 / 記録 / 順位
  // Ekiden-style: 区間 / 氏名 / 記録 / 順位
  const nameRaw = find('氏名', '選手', '名前') || cells[1];
  const timeRaw = find('記録', 'タイム') || cells[2];
  const rankRaw = find('順位', 'コメント', '備考') || cells[3] || '';
  const laneRaw = find('組', 'レーン', '区間') || cells[0];
  let event = currentEvent;
  let stage = null;
  const laneText = stripTags(laneRaw || '');
  if (/区/.test(laneText) && /km/i.test(laneText)) {
    event = laneText; // 1区(8.0km)
    stage = '個人成績';
  }
  if (!stripTags(nameRaw) || !stripTags(timeRaw)) return null;
  return { nameRaw, timeRaw, rankRaw, laneRaw, event, stage };
}
