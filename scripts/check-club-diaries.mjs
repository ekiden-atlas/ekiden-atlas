import {execFile} from 'node:child_process';
import {appendFile, readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {CLUB_DIARIES} from '../data/club-diaries.js';
import {OFFICIAL_CLUB_ROSTER} from '../data/official-club-roster.js';

const official = 'https://waseda-ac.jp';
const namesMatch = (a, b) => a.replace(/\s/gu, '') === b.replace(/\s/gu, '');
const diaryUrl = id => official + '/diary/detail/' + id;
const diaryFile = new URL('../data/club-diaries.js', import.meta.url);
const listStart = 'export const CLUB_DIARIES=[\n';

export function parseDiaryIndex(html) {
  const articles = [...html.matchAll(/<article\b[^>]*class="c-article c-article--news"[^>]*>([\s\S]*?)<\/article>/g)];
  if (!articles.length) throw new Error('Official diary index contains no recognizable articles.');
  return articles.map(([, article]) => {
    const date = article.match(/<time\b[^>]*datetime="(\d{4}\.\d{2}\.\d{2})"/)?.[1]?.replaceAll('.', '-');
    const link = article.match(/<a href="\/diary\/detail\/(\d+)">([^<]+)<\/a>/);
    if (!date || !link || !article.includes('>部員日記</a>')) {
      throw new Error('Official diary index contains an unrecognized entry.');
    }
    const parsedDate = new Date(date + 'T00:00:00Z');
    const id = Number(link[1]);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
        !Number.isSafeInteger(id) || id < 1) {
      throw new Error('Official diary index contains an invalid date or ID.');
    }
    const separator = link[2].search(/[:：]/u);
    const author = separator < 0 ? '' : link[2].slice(0, separator).trim();
    return {date, id, author};
  });
}

function verifiedLongDistanceProfile(html, name) {
  const profileName = html.match(/<h2\b[^>]*class="c-heading__title c-heading__title--member"[^>]*>\s*<ruby>([^<]+)<rt>/)?.[1];
  const block = html.match(/<dt>\s*ブロック\s*<\/dt>\s*<dd>\s*([^<]+?)\s*<\/dd>/)?.[1];
  if (!profileName || !block) throw new Error('Official athlete profile markup could not be verified.');
  return namesMatch(profileName, name) && block === '長距離';
}

export async function checkClubDiaries(getPage, known = CLUB_DIARIES, roster = OFFICIAL_CLUB_ROSTER) {
  const entries = parseDiaryIndex(await getPage(official + '/diary/category/1'));
  const existing = new Map(known.map(([date, , id]) => [id, date]));
  const seen = new Set();
  const candidates = [];
  const dateChanges = [];
  for (const {date, id, author} of entries) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (existing.has(id)) {
      if (existing.get(id) !== date) dateChanges.push({id, previous: existing.get(id), date});
      continue;
    }

    const matches = roster.filter(member => namesMatch(member.name, author));
    if (matches.length !== 1) continue;
    const member = matches[0];
    if (member.block !== '長距離' ||
        !/^https:\/\/waseda-ac\.jp\/team\/member\/detail\/\d+$/.test(member.source_url)) continue;
    const profile = await getPage(member.source_url);
    if (verifiedLongDistanceProfile(profile, member.name)) {
      candidates.push({date, id, name: member.name, profile: member.source_url});
    }
  }
  return {candidates, dateChanges};
}

export function addDiaryRows(text, candidates) {
  if (candidates.length === 0) return text;
  if (text.split(listStart).length !== 2) throw new Error('Diary data file has an unexpected format.');
  const rows = [...candidates]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map(({date, id, name}) => `  ${JSON.stringify([date, name, id])},\n`)
    .join('');
  return text.replace(listStart, () => listStart + rows);
}

const run = promisify(execFile);
async function fetchOfficialPage(url) {
  const {stdout} = await run('curl', ['--fail', '--silent', '--show-error', '--max-time', '20', url]);
  return stdout;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {candidates, dateChanges} = await checkClubDiaries(fetchOfficialPage);
  const apply = process.argv.includes('--apply');
  if (apply && candidates.length) {
    const text = await readFile(diaryFile, 'utf8');
    await writeFile(diaryFile, addDiaryRows(text, candidates));
  }
  const summary = [
    '## 早稻田竞走部 · 长距离组官方日志',
    '',
    ...(candidates.length ? candidates.map(({date, id, name, profile}) =>
      `- [${date} · ${name}](${diaryUrl(id)}) · [官方长距离组档案](${profile}) · \`${JSON.stringify([date, name, id])}\``) :
      ['没有发现符合收录条件的新日志。']),
    ...dateChanges.map(({id, previous, date}) =>
      `- [已收录日志 #${id}](${diaryUrl(id)})的官网日期为 ${date}，库内为 ${previous}，请复核。`),
    '',
  ].join('\n');
  process.stdout.write(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
}
