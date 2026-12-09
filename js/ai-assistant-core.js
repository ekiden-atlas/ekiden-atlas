// Public fact-retrieval engine & optional HTTPS proxy client for the EKIDEN ATLAS AI assistant.
// Strictly read-only over public data: never imports or reads admin-only 2027 recruit drafts.
import {
  ensureCatalog,
  isCatalogReady,
  athletes,
  athlete,
  ekiden,
  personalResults,
  worldRankings,
  schoolRecords,
  alltimeLongDistanceRankings,
  comparisonRankings,
  specialtyPbs,
  sectionRecords,
  legHonors,
  athleteEkidenHonors,
  parseTime,
  nameSearch,
  athleteKey,
  officialAthleteName,
  resultGrade,
  state
} from './data.js';
import {athleteGuide, athleteSearchKey} from './athlete-search.js';
import {meetLabel, meetEnglishLabel, recordLabel} from './record-names.js';
import {AI_ASSISTANT_ENDPOINT} from './config.js';
import {CLUB_DIARIES} from '../data/club-diaries.js';
import {COMPETITIONS} from '../data/competition-schedule.js';
import {DATA_SNAPSHOT} from '../data/roster.js';
import {EKIDEN_COURSES} from '../data/ekiden-courses.js';

const DIARY_BASE = 'https://waseda-ac.jp/diary/';
const DIARY_ALL_URL = DIARY_BASE + 'category/1';
const CLUB_RECORD_URL = 'https://waseda-ac.jp/record/';

// Extended Simplified / Traditional / Japanese kanji variant folding for assistant queries.
const EXTRA_CHAR_GROUPS = [
  '傑杰', '慎愼', '竣駿骏', '駅驛驿', '伝傳传', '雲云', '歴歷历', '記记', '録錄录',
  '区區', '賞赏', '学學', '長长', '競竞', '総總总', '対對对', '較较', '順顺',
  '積积', '陸陆', '連聯联', '馬马', '稲稻', '東东', '漢汉', '賽赛', '誌志',
  '紀纪', '績绩', '実實实', '況况', '國国', '鐵鉄铁', '勝胜', '個个', '體体',
  '組组', '級级', '預预', '決决', '選选', '員员', '資资', '料', '問问', '題题',
  '見见', '発發发', '経經经', '進进', '達达', '轉转', '際际', '戦戰战', '優优',
  '宮宫', '橋桥', '岡冈', '飛飞', '広廣广', '桜櫻樱', '増增', '鈴铃', '陽阳',
  '﨑崎', '髙高', '瀬瀨濑', '間间', '輔辅', '冨富', '倉仓', '斉齊齋齐斋',
  '狭狹', '徳德', '啓啟启', '寿壽', '遼辽', '寛寬宽', '舘館馆', '強强', '浅淺',
  '涼凉', '綾绫', '関關关', '華华', '規规', '純纯', '凛凜', '楓枫', '樹树',
  '響响', '亜亞亚', '鶴鹤', '巻卷', '蔵藏', '絢绚', '滝瀧泷', '澤沢泽', '貴贵',
  '悦悅', '諒谅', '嶋嶌島岛', '圖図图', '奥奧', '謙谦', '聖圣', '羅罗', '権權权',
  '葉叶', '織织', '渕淵渊', '場场', '遥遙', '樂楽乐', '濱浜滨', '壮壯', '歩步',
  '蓮莲', '蔣蒋', '篤笃', '竜龍龙', '郎郞', '眞真', '邊辺邉边', '栁柳',
  '佐', '木', '哲', '吹'
];
const EXTRA_CHAR_MAP = new Map(
  EXTRA_CHAR_GROUPS.flatMap(group => [...group].map(ch => [ch, group[0]]))
);

// Verified kana readings for long-distance & OB athletes beyond HAKONE_GUIDE_ATHLETES,
// plus common surname readings so kana-only queries (e.g. すずき / スズキ) disambiguate accurately.
const EXTRA_READINGS = new Map([
  ['鈴木 翔瑛', 'すずき しょうえい'],
  ['鈴木 勇飛', 'すずき ゆうひ'],
  ['鈴木 翼沙', 'すずき つばさ'],
  ['鈴木 真帆', 'すずき まほ'],
  ['山口 智規', 'やまぐち とものり'],
  ['間瀬田 純平', 'ませだ じゅんぺい'],
  ['宮岡 凛太', 'みやおか りんた'],
  ['伊藤 幸太郎', 'いとう こうたろう'],
  ['大迫 傑', 'おおさこ すぐる'],
  ['髙尾 啓太朗', 'たかお けいたろう'],
  ['高橋 優喜', 'たかはし ゆうき'],
  ['武田 知典', 'たけだ とものり'],
  ['浅川 京平', 'あさかわ きょうへい'],
  ['佐藤 広人', 'さとう ひろと'],
  ['立迫 大徳', 'たてさこ ひろのり'],
  ['辻 陽介', 'つじ ようすけ'],
  ['神先 強志', 'かんざき つよし'],
  ['安食 光翔', 'あじき こうしょう'],
  ['桑原 マテウス大地', 'くわばら まてうすだいち'],
  ['桑原マテウス大地', 'くわばら まてうすだいち'],
  ['谷川 航太', 'たにがわ こうた'],
  ['高舘 友杜', 'たかだて ゆうと'],
  ['髙久 拓己', 'たかく たくみ'],
  ['木暮 耀幸', 'こぐれ てるゆき'],
  ['八谷 謙太朗', 'やたに けんたろう'],
  ['広瀬 夏希', 'ひろせ なつき'],
  ['中島 橙子', 'なかじま とうこ'],
  ['金野 真綾', 'こんの まあや'],
  ['金野真綾', 'こんの まあや'],
  ['熊倉 花萌', 'くまくら かほ'],
  ['始関 千華', 'しせき ちか'],
  ['田村 るう', 'たむら るう']
].map(([name, reading]) => [athleteKey(name), reading]));

const SURNAME_KANA_MAP = new Map([
  ['すずき', '鈴木'],
  ['やまぐち', '山口'],
  ['くどう', '工藤'],
  ['ましこ', '増子'],
  ['ささき', '佐々木'],
  ['やまざき', '山﨑'],
  ['ほんだ', '本田'],
  ['にいづま', '新妻'],
  ['よしくら', '吉倉'],
  ['こだいら', '小平'],
  ['ほりの', '堀野'],
  ['せま', '瀬間'],
  ['おおさこ', '大迫'],
  ['やまだ', '山田'],
  ['うえすぎ', '上杉'],
  ['たかはし', '高橋'],
  ['さとう', '佐藤'],
  ['たけだ', '武田'],
  ['みやもと', '宮本'],
  ['やすえ', '安江'],
  ['おおわだ', '大和田'],
  ['たてさこ', '立迫'],
  ['つじ', '辻'],
  ['とみた', '冨田'],
  ['ただ', '多田'],
  ['さいとう', '斉藤'],
  ['わだ', '和田'],
  ['わかさ', '若狭'],
  ['みずいで', '水出'],
  ['ませだ', '間瀬田'],
  ['みやおか', '宮岡'],
  ['いとう', '伊藤'],
  ['たかお', '髙尾'],
  ['たかく', '髙久'],
  ['たかだて', '高舘'],
  ['あさかわ', '浅川'],
  ['あじき', '安食'],
  ['かんざき', '神先'],
  ['くわばら', '桑原'],
  ['たにがわ', '谷川'],
  ['ひろせ', '広瀬'],
  ['なかじま', '中島'],
  ['こんの', '金野'],
  ['こぐれ', '木暮'],
  ['やたに', '八谷']
]);

// Expand Japanese iteration mark 「々」 (e.g. 佐々木 -> 佐佐木, 奈々 -> 奈奈).
export function expandIterationMark(text) {
  let out = String(text ?? '');
  let prev = '';
  while (out !== prev) {
    prev = out;
    out = out.replace(/(.)々/gu, '$1$1');
  }
  return out;
}

export function toHiragana(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function normalizeQueryText(text) {
  const expanded = expandIterationMark(String(text ?? '').normalize('NFKC'));
  const base = athleteSearchKey(expanded);
  return Array.from(base, ch => EXTRA_CHAR_MAP.get(ch) ?? ch).join('');
}

function splitNameParts(name) {
  const display = officialAthleteName(name);
  const raw = String(display || name || '').trim();
  if (raw.includes(' ')) {
    const [surname, ...rest] = raw.split(/\s+/);
    return { surname, given: rest.join('') };
  }
  // Handle names without space (e.g. 吉倉ナヤブ直希, 桑原マテウス大地, 金野真綾)
  const kanaIndex = raw.search(/[ァ-ヶぁ-ん]/);
  if (kanaIndex >= 2) {
    return { surname: raw.slice(0, kanaIndex), given: raw.slice(kanaIndex) };
  }
  if (raw.length >= 3) {
    return { surname: raw.slice(0, 2), given: raw.slice(2) };
  }
  return { surname: raw, given: '' };
}

function athleteReading(row) {
  const guide = athleteGuide(row.name)?.[1] || athleteGuide(officialAthleteName(row.name))?.[1];
  const extra = EXTRA_READINGS.get(athleteKey(row.name));
  return row.reading || guide || extra || '';
}

function isLongDistanceOrRoster(row) {
  return Boolean(
    row.block === '長距離' ||
    row.graduation_year ||
    row.pb5000 ||
    row.pb10000 ||
    row.pbHalf
  );
}

function buildSearchIndex() {
  const list = athletes();
  return list.map(row => {
    const display = officialAthleteName(row.name);
    const { surname, given } = splitNameParts(display);
    const reading = athleteReading(row);
    const readingParts = reading ? reading.trim().split(/\s+/) : [];
    const readingFull = toHiragana(reading);
    const readingSurname = toHiragana(readingParts[0] || '');
    const readingGiven = toHiragana(readingParts.slice(1).join(''));
    return {
      row,
      display,
      key: athleteKey(row.name),
      normFull: normalizeQueryText(display),
      normRaw: normalizeQueryText(row.name),
      normSurname: normalizeQueryText(surname),
      normGiven: normalizeQueryText(given),
      readingFull,
      readingSurname,
      readingGiven,
      priority: (row.block === '長距離' ? 4 : 0) + (row.pb5000 || row.pb10000 ? 2 : 0) + (row.graduation_year ? 1 : 0)
    };
  });
}

function sortCandidates(items) {
  return [...items].sort((a, b) =>
    b.priority - a.priority ||
    (a.row.pb5000 ? parseTime(a.row.pb5000) : Infinity) - (b.row.pb5000 ? parseTime(b.row.pb5000) : Infinity) ||
    (b.row.grade || 0) - (a.row.grade || 0) ||
    a.display.localeCompare(b.display, 'ja')
  );
}

function findAthleteMatches(query) {
  const index = buildSearchIndex();
  const normQ = normalizeQueryText(query);
  const kanaQ = toHiragana(query);
  const fullMatches = [];
  const fullKeys = new Set();

  // 1. Full name matches (kanji variants, 々 expansion, or full kana reading)
  for (const item of index) {
    if (fullKeys.has(item.key)) continue;
    const hitKanji = item.normFull.length >= 2 && (normQ.includes(item.normFull) || (item.normRaw && normQ.includes(item.normRaw)));
    const hitKana = item.readingFull.length >= 4 && kanaQ.includes(item.readingFull);
    if (hitKanji || hitKana) {
      fullMatches.push(item);
      fullKeys.add(item.key);
    }
  }

  // Track query text with already-matched full names removed, so we can detect additional surname mentions
  // (e.g., "铃木 和 増子阳太 对比" -> full match 増子陽太 + ambiguous surname 鈴木).
  let residualNorm = normQ;
  let residualKana = kanaQ;
  for (const item of fullMatches) {
    if (item.normFull) residualNorm = residualNorm.replaceAll(item.normFull, ' ');
    if (item.normRaw) residualNorm = residualNorm.replaceAll(item.normRaw, ' ');
    if (item.readingFull) residualKana = residualKana.replaceAll(item.readingFull, ' ');
  }

  // 2. Surname matches (kanji or kana) on residual query
  const surnameGroups = new Map();
  for (const item of index) {
    if (fullKeys.has(item.key)) continue;
    let matchedToken = '';
    if (item.normSurname.length >= 2 && residualNorm.includes(item.normSurname)) {
      matchedToken = item.normSurname;
    } else if (item.readingSurname.length >= 3 && residualKana.includes(item.readingSurname)) {
      matchedToken = item.normSurname || item.readingSurname;
    } else {
      // Check SURNAME_KANA_MAP in case an athlete has no individual reading stored
      for (const [kana, kanji] of SURNAME_KANA_MAP) {
        if (residualKana.includes(kana) && item.normSurname === normalizeQueryText(kanji)) {
          matchedToken = item.normSurname;
          break;
        }
      }
    }
    if (matchedToken) {
      if (!surnameGroups.has(matchedToken)) surnameGroups.set(matchedToken, []);
      surnameGroups.get(matchedToken).push(item);
    }
  }

  // 3. Unique given-name matches (only if no full/surname match and >= 2 chars, e.g. "琉胤" / "竣平")
  if (!fullMatches.length && !surnameGroups.size) {
    const givenHits = index.filter(item =>
      item.normGiven.length >= 2 && normQ.includes(item.normGiven)
    );
    if (givenHits.length === 1) {
      fullMatches.push(givenHits[0]);
      fullKeys.add(givenHits[0].key);
    } else if (givenHits.length > 1) {
      surnameGroups.set(givenHits[0].normGiven, givenHits);
    }
  }

  // Resolve unambiguous single-person surnames vs ambiguous multi-person surnames
  const unambiguous = [...fullMatches];
  const ambiguous = [];

  for (const [token, group] of surnameGroups) {
    const sorted = sortCandidates(group);
    if (sorted.length === 1) {
      // Avoid false positives for generic words like "山田" only when unambiguous
      unambiguous.push(sorted[0]);
    } else {
      // STRICT DISAMBIGUATION: never silently pick one when multiple athletes share a surname!
      ambiguous.push({ token, candidates: sorted });
    }
  }

  return {
    exact: sortCandidates(unambiguous),
    ambiguous
  };
}

// Public page context resolver: STRICTLY excludes ?recruit= (4 admin-only 2027 recruits).
export function resolvePublicContext(route) {
  if (!route) return null;
  const head = String(route.head || '');
  const params = route.params instanceof URLSearchParams
    ? route.params
    : new URLSearchParams(route.params || '');

  // Physical isolation guard: never expose or attach context on private recruit routes.
  if (params.has('recruit')) return null;

  if (head === 'athletes' && params.has('name')) {
    const rawName = params.get('name') || '';
    const found = athlete(rawName) || athletes().find(row => athleteKey(row.name) === athleteKey(rawName));
    if (!found) return null;
    return {
      kind: 'athlete',
      name: officialAthleteName(found.name),
      canonicalName: found.name
    };
  }

  const courseMatch = /^ekiden\/(hak|izu|zen)$/.exec(head);
  if (courseMatch) {
    return { kind: 'ekiden', race: courseMatch[1] };
  }
  if (head === 'archive' && ['hak', 'izu', 'zen'].includes(params.get('race'))) {
    return { kind: 'ekiden', race: params.get('race') };
  }
  return null;
}

function normalizeLang(lang) {
  if (lang === 'zh' || lang === 'zh-Hant' || lang === 'ja') return lang;
  return 'ja';
}

const LABELS = {
  ja: {
    races: { hak: '箱根駅伝', izu: '出雲駅伝', zen: '全日本大学駅伝', other: 'その他駅伝' },
    honors: { legAward: '区間賞', legSharedAward: '区間賞（同タイム）', legNewRecord: '区間新', legJapaneseBest: '日本人最高' },
    block: { '長距離': '長距離', '中距離': '中距離', '短距離': '短距離', '障害': '障害', '跳躍': '跳躍', '投擲': '投擲', '競歩': '競歩' },
    grade: g => g ? `${g}年` : 'OB',
    grad: y => `${y}年卒 OB`,
    profileLink: name => `${name}の選手ページ`,
    officialProfile: '公式選手プロフィール',
    source: '出典',
    courseMap: 'コースマップ',
    scheduleLink: '大会予定を見る',
    diaryPageLink: '部員日記一覧（サイト内）',
    diaryOfficialAll: '公式部員日記一覧',
    archiveEkiden: '駅伝アーカイブ',
    archiveSchool: '学校記録一覧',
    archiveAlltime: '長距離歴代ランキング',
    pbSnapshotNote: `※自己ベストは ${DATA_SNAPSHOT} スナップショットおよび確認済み公開記録に基づきます（公式のチーム内順位ではありません）。`,
    rankingScopesNote: '※順位の口径は別個です：①自己ベスト比較（収録スナップショット）、②学校記録、③早稲田長距離歴代ランキング、④2026年日本学生年間ランキング（歴代順位ではありません）、⑤世界陸連ポイントランキング（PB順位ではありません）。',
    diaryNote: '※著作権保護のため日記の本文・タイトルは転載せず、長距離ブロック確認済み部員の公開日と公式リンクのみ案内します。',
    disambigTitle: count => `同姓の選手が ${count} 名見つかりました`,
    disambigBody: '成績の混同を防ぐため、選手ごとに分けて表示しています。確認したい選手を選択してください。',
    compareTitle: (a, b) => `${a} vs ${b}（公開データ比較）`,
    notFoundTitle: '該当する公開データが見つかりませんでした',
    notFoundBody: '選手名（漢字・異体字・かな）、三大駅伝の年・区間（例：2026 箱根 4区）、各種ランキング（学校記録／長距離歴代／学生年榜／世界陸連）、大会予定、長距離部員日記から検索できます。'
  },
  zh: {
    races: { hak: '箱根驿传', izu: '出云驿传', zen: '全日本大学驿传', other: '其他驿传' },
    honors: { legAward: '区间赏', legSharedAward: '并列区间赏', legNewRecord: '区间新纪录', legJapaneseBest: '日本人最高' },
    block: { '長距離': '长距离组', '中距離': '中距离组', '短距離': '短距离组', '障害': '跨栏/障碍组', '跳躍': '跳跃组', '投擲': '投掷组', '競歩': '竞走组' },
    grade: g => g ? `${g}年级` : 'OB',
    grad: y => `${y}届 OB`,
    profileLink: name => `查看 ${name} 档案页`,
    officialProfile: '官方选手档案',
    source: '来源',
    courseMap: '路线与海拔图',
    scheduleLink: '查看赛事日程',
    diaryPageLink: '站内日志入口',
    diaryOfficialAll: '竞走部官方日志目录',
    archiveEkiden: '驿传记录档案',
    archiveSchool: '学校纪录表',
    archiveAlltime: '长距离历代榜',
    pbSnapshotNote: `注：PB 依据 ${DATA_SNAPSHOT} 快照与已公开核验记录整理，仅作资料参考，并非官方队内排名。`,
    rankingScopesNote: '注：以下 5 类榜单口径严格区分：①PB 快照（非官方队内排名）、②学校纪录、③早稻田长距离历代榜、④2026 日本学生年榜（非日本学生历代榜）、⑤World Athletics 积分排名（按积分计算，非 PB 排名）。',
    diaryNote: '注：仅收录经官方名册或日志确认为长距离组的公开链接，不复制日志标题与正文。',
    disambigTitle: count => `找到 ${count} 位同姓选手，请选择具体选手`,
    disambigBody: '为避免混淆不同选手的 PB 与战绩，已逐位列出。点击下方按钮一键切换查询：',
    compareTitle: (a, b) => `${a} vs ${b}（公开数据对比）`,
    notFoundTitle: '暂未检索到对应的公开资料',
    notFoundBody: '可以尝试查询：选手姓名（支持简繁日异体字、假名与「々」，如 铃木 / 佐佐木哲 / 山崎一吹）、三大驿传年份与区间（如 2026 箱根 4区）、学校纪录 / 长距离历代榜 / 学生年榜 / WA 积分排名、近期赛程或长距离组官方日志链接。'
  },
  'zh-Hant': {
    races: { hak: '箱根驛傳', izu: '出雲驛傳', zen: '全日本大學驛傳', other: '其他驛傳' },
    honors: { legAward: '區間賞', legSharedAward: '並列區間賞', legNewRecord: '區間新紀錄', legJapaneseBest: '日本人最高' },
    block: { '長距離': '長距離組', '中距離': '中距離組', '短距離': '短距離組', '障害': '跨欄/障礙組', '跳躍': '跳躍組', '投擲': '投擲組', '競歩': '競走組' },
    grade: g => g ? `${g}年級` : 'OB',
    grad: y => `${y}屆 OB`,
    profileLink: name => `查看 ${name} 檔案頁`,
    officialProfile: '官方選手檔案',
    source: '來源',
    courseMap: '路線與海拔圖',
    scheduleLink: '查看賽事日程',
    diaryPageLink: '站內日誌入口',
    diaryOfficialAll: '競走部官方日誌目錄',
    archiveEkiden: '驛傳記錄檔案',
    archiveSchool: '學校紀錄表',
    archiveAlltime: '長距離歷代榜',
    pbSnapshotNote: `註：PB 依據 ${DATA_SNAPSHOT} 快照與已公開核驗記錄整理，僅作資料參考，並非官方隊內排名。`,
    rankingScopesNote: '註：以下 5 類榜單口徑嚴格區分：①PB 快照（非官方隊內排名）、②學校紀錄、③早稻田長距離歷代榜、④2026 日本學生年榜（非日本學生歷代榜）、⑤World Athletics 積分排名（按積分計算，非 PB 排名）。',
    diaryNote: '註：僅收錄經官方名冊或日誌確認為長距離組的公開連結，不複製日誌標題與正文。',
    disambigTitle: count => `找到 ${count} 位同姓選手，請選擇具體選手`,
    disambigBody: '為避免混淆不同選手的 PB 與戰績，已逐位列出。點擊下方按鈕一鍵切換查詢：',
    compareTitle: (a, b) => `${a} vs ${b}（公開資料對比）`,
    notFoundTitle: '暫未檢索到對應的公開資料',
    notFoundBody: '可以嘗試查詢：選手姓名（支援簡繁日異體字、假名與「々」，如 鈴木 / 佐佐木哲 / 山崎一吹）、三大驛傳年份與區間（如 2026 箱根 4區）、學校紀錄 / 長距離歷代榜 / 學生年榜 / WA 積分排名、近期賽程或長距離組官方日誌連結。'
  }
};

function athleteBadge(row, lang) {
  const L = LABELS[lang];
  const parts = [];
  if (row.block) parts.push(L.block[row.block] || row.block);
  if (row.graduation_year) parts.push(L.grad(row.graduation_year));
  else if (row.officialGrade) parts.push(row.officialGrade);
  else if (row.grade) parts.push(L.grade(row.grade));
  return parts.join(' · ');
}

function formatPbSummary(row, lang) {
  const specs = specialtyPbs(row.name);
  const parts = [];
  if (row.pb1500) parts.push(`1500m ${row.pb1500}`);
  if (row.pb5000) parts.push(`5000m ${row.pb5000}`);
  if (row.pb10000) parts.push(`10000m ${row.pb10000}`);
  if (row.pbHalf) parts.push(`${lang === 'ja' ? 'ハーフ' : '半马'} ${row.pbHalf}`);
  for (const s of specs) {
    if (s.event && s.time) parts.push(`${recordLabel(s.event)} ${s.time}`);
  }
  return parts.length ? parts.join(' / ') : (lang === 'ja' ? 'PB未登録' : lang === 'zh' ? '暂未收录 PB' : '暫未收錄 PB');
}

function formatMeet(meet, lang) {
  const jp = meetLabel(meet);
  const en = meetEnglishLabel(meet);
  if (en && en !== jp) return `${jp} (${en})`;
  return jp || meet || '';
}

function athleteRecentResults(name, limit = 5) {
  const key = athleteKey(name);
  return personalResults()
    .filter(row => athleteKey(row.name) === key)
    .sort((a, b) => String(b.date || b.year || '').localeCompare(String(a.date || a.year || '')))
    .slice(0, limit);
}

function athleteEkidenRuns(name) {
  const key = athleteKey(name);
  const runs = [];
  for (const race of ekiden()) {
    for (const leg of race.legs || []) {
      if (athleteKey(leg.name) === key) {
        runs.push({
          race: race.race,
          year: race.year,
          edition: race.edition || null,
          teamRank: race.rank,
          teamTotal: race.total,
          leg: leg.leg,
          time: leg.time,
          legRank: leg.rank,
          honors: legHonors(race, leg),
          source: race.source || ''
        });
      }
    }
  }
  return runs.sort((a, b) => b.year - a.year || ['hak', 'zen', 'izu', 'other'].indexOf(a.race) - ['hak', 'zen', 'izu', 'other'].indexOf(b.race));
}

function athleteDiaries(name, limit = 5) {
  const key = athleteKey(name);
  return CLUB_DIARIES
    .filter(([, author]) => athleteKey(author) === key)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, limit)
    .map(([date, author, id]) => ({
      date,
      author: officialAthleteName(author),
      url: DIARY_BASE + 'detail/' + id
    }));
}

function safeHttps(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
  } catch {
    return '';
  }
}

function dedupeLinks(links) {
  const seen = new Set();
  const out = [];
  for (const item of links) {
    if (!item?.href || seen.has(item.href)) continue;
    seen.add(item.href);
    out.push(item);
  }
  return out;
}

function detectIntentFlags(query) {
  const norm = normalizeQueryText(query);
  const raw = String(query || '').toLowerCase();
  const hasCompare = /对比|比較|比较|vs|versus|誰快|谁快|谁更|誰更|差多少|差距|和.+比|与.+比|と.+比/.test(query) || /\bvs\.?\b/i.test(raw);
  const hasPb = /\bpb\b|ベスト|最佳|个人最好|個人最好|最好成绩|最好成績/.test(raw) || /自己ベスト/.test(query);
  const hasRecent = /近况|近況|最近|近期|最新成绩|最新成績|近几场|近幾場|直近|調子|状态|狀態/.test(query);
  const hasEkiden = /駅伝|驿传|驛傳|箱根|出云|出雲|全日本|区间|區間|区間|往路|復路|复路|山登|山下|第\d+回/.test(query);
  const hasDiary = /日记|日記|日志|日誌|部员|部員|diary/i.test(query);
  const hasSchedule = /赛程|賽程|日程|大会予定|予定|接下来|接下來|下场|下場|时间表|時間表|上尾|汉祭|漢祭|日体大|東海大|东海大|schedule/i.test(query);
  const hasWorldRank = /世界田联|世界田聯|世界陸連|世界排名|世界順位|亚洲排名|亞洲排名|アジア順位|积分排名|積分排名|ポイント|\bwa\b|world athletics/i.test(query);
  const hasStudentSeason = /学生年榜|學生年榜|年間ランキング|学生排名|學生排名|日本学生|日本學生/.test(query);
  const hasSchoolRecord = /学校纪录|學校紀錄|学校記録|校纪录|校紀錄|校記録|早大纪录|早大紀錄/.test(query);
  const hasAlltime = /历代|歷代|歴代|all[- ]?time/i.test(query);
  const hasRankingGeneric = /排名|榜单|榜單|ランキング|口径|口徑/.test(query);
  const hasSectionRecord = /区间纪录|區間紀錄|区間記録|区间新|區間新|区間新/.test(query);
  return {
    hasCompare, hasPb, hasRecent, hasEkiden, hasDiary, hasSchedule,
    hasWorldRank, hasStudentSeason, hasSchoolRecord, hasAlltime, hasRankingGeneric, hasSectionRecord,
    norm
  };
}

function detectRace(query, context) {
  if (/箱根|hakone|\bhak\b/i.test(query)) return 'hak';
  if (/出云|出雲|izumo|\bizu\b/i.test(query)) return 'izu';
  if (/全日本|伊勢|伊势|熱田|热田|zennihon|\bzen\b/i.test(query)) return 'zen';
  if (context?.kind === 'ekiden') return context.race;
  return '';
}

function detectYear(query, allRaces = []) {
  const m = /\b(19\d{2}|20\d{2})\b/.exec(query);
  if (m) return Number(m[1]);
  const ed = /第(\d{1,3})[回届屆]/.exec(query);
  if (ed) {
    const n = Number(ed[1]);
    const race = detectRace(query, null);
    if (race && allRaces.length) {
      const hit = allRaces.find(r => r.race === race && Number(r.edition) === n);
      if (hit) return Number(hit.year);
    }
    if (/箱根/.test(query) && n >= 1 && n <= 120) return n + 1924;
    if (/全日本/.test(query) && n >= 1 && n <= 80) return n + 1968;
    if (/出云|出雲/.test(query) && n >= 1 && n <= 60) return n + 1988;
  }
  return null;
}

function detectLeg(query) {
  const m = /(?:第\s*)?([1-9]|10)\s*[区區棒]/.exec(query);
  if (m) return Number(m[1]);
  if (/山登り|上山/.test(query)) return 5;
  if (/山下り|下山/.test(query)) return 6;
  return null;
}

function detectEvent(query) {
  const q = String(query || '').toLowerCase();
  if (/3000\s*m?\s*sc|3000m?障害|3000米障碍|3000m障碍|障碍/i.test(query)) return '3000m障害';
  if (/10000\s*m|一万米|一萬米|1万/i.test(query)) return '10000m';
  if (/5000\s*m/i.test(q) || /5000米/.test(query)) return '5000m';
  if (/5\s*km/i.test(q)) return '5km';
  if (/3000\s*m/i.test(q)) return '3000m';
  if (/1500\s*m/i.test(q) || /1500米/.test(query)) return '1500m';
  if (/800\s*m/i.test(q)) return '800m';
  if (/ハーフ|半马|半馬|half/i.test(query)) return 'ハーフマラソン';
  if (/マラソン|马拉松|馬拉松|marathon/i.test(query)) return 'マラソン';
  return '';
}

function detectGender(query) {
  if (/女子|女性|女/.test(query)) return '女';
  if (/男子|男性|男/.test(query)) return '男';
  return '男';
}

function buildDisambiguationResponse(ambiguousEntry, query, exactOthers, flags, lang) {
  const L = LABELS[lang];
  const candidates = ambiguousEntry.candidates;
  const intentSuffix = flags.hasPb ? ' PB'
    : flags.hasDiary ? (lang === 'ja' ? ' 部員日記' : ' 官方日志')
      : flags.hasEkiden ? (lang === 'ja' ? ' 三大駅伝' : ' 三大驿传')
        : flags.hasRecent ? (lang === 'ja' ? ' 近況' : ' 近况')
          : flags.hasWorldRank ? (lang === 'ja' ? ' 世界陸連' : ' WA 排名')
            : '';

  const lines = [L.disambigBody];
  const highlights = [];
  const switches = [];
  const links = [];

  for (const item of candidates) {
    const badge = athleteBadge(item.row, lang);
    const pbLine = isLongDistanceOrRoster(item.row) ? formatPbSummary(item.row, lang) : '';
    const desc = [badge, pbLine].filter(Boolean).join(' · ');
    lines.push(`• ${item.display}${desc ? `（${desc}）` : ''}`);
    highlights.push({
      label: item.display,
      value: desc || badge || '—'
    });
    const targetQuery = exactOthers.length === 1 && flags.hasCompare
      ? `${item.display} vs ${exactOthers[0].display}`
      : `${item.display}${intentSuffix}`;
    switches.push({
      label: item.display,
      sublabel: badge,
      query: targetQuery,
      href: `#athletes?name=${encodeURIComponent(item.row.name)}`
    });
    links.push({
      label: item.display,
      href: `#athletes?name=${encodeURIComponent(item.row.name)}`,
      external: false
    });
  }

  return {
    mode: 'local',
    intent: 'disambiguate',
    lang,
    title: L.disambigTitle(candidates.length),
    answer: lines.join('\n'),
    highlights,
    switches,
    links: dedupeLinks(links),
    scopeNote: L.pbSnapshotNote,
    factsForLlm: {
      intent: 'disambiguate',
      candidates: candidates.map(c => ({
        name: c.display,
        block: c.row.block || '',
        grade: c.row.grade ?? null,
        graduation_year: c.row.graduation_year ?? null,
        pb5000: c.row.pb5000 || '',
        pb10000: c.row.pb10000 || ''
      }))
    }
  };
}

function buildAthleteResponse(item, flags, lang) {
  const L = LABELS[lang];
  const row = item.row;
  const display = item.display;
  const badge = athleteBadge(row, lang);
  const specs = specialtyPbs(row.name);
  const recent = athleteRecentResults(row.name, 5);
  const runs = athleteEkidenRuns(row.name);
  const wa = worldRankings(row.name);
  const comp = comparisonRankings().filter(r => athleteKey(r.name) === item.key);
  const alltime = alltimeLongDistanceRankings().filter(r => athleteKey(r.athlete) === item.key);
  const diaries = athleteDiaries(row.name, 5);

  const lines = [];
  const highlights = [];
  const links = [{ label: L.profileLink(display), href: `#athletes?name=${encodeURIComponent(row.name)}`, external: false }];
  if (safeHttps(row.clubSource || row.source_url)) {
    links.push({ label: L.officialProfile, href: safeHttps(row.clubSource || row.source_url), external: true });
  }

  // Diary-focused reply (strictly confirmed 長距離ブロック links only, never diary body)
  if (flags.hasDiary && !flags.hasPb && !flags.hasEkiden && !flags.hasRecent) {
    if (!diaries.length) {
      const msg = row.block && row.block !== '長距離'
        ? (lang === 'ja'
          ? `${display}（${badge}）は長距離ブロックではないため、部員日記リンクの収録対象外です。`
          : lang === 'zh'
            ? `${display}（${badge}）不属于长距离组，不在本站已确认长距离组官方日志收录范围内。`
            : `${display}（${badge}）不屬於長距離組，不在本站已確認長距離組官方日誌收錄範圍內。`)
        : (lang === 'ja'
          ? `${display}の確認済み長距離部員日記リンクは現時点で収録されていません。`
          : lang === 'zh'
            ? `暂未收录 ${display} 的已确认长距离组官方日志链接。`
            : `暫未收錄 ${display} 的已確認長距離組官方日誌連結。`);
      return {
        mode: 'local',
        intent: 'diary',
        lang,
        title: `${display} · ${lang === 'ja' ? '部員日記' : lang === 'zh' ? '官方日志链接' : '官方日誌連結'}`,
        answer: msg,
        highlights: [],
        switches: [
          { label: `${display} PB`, query: `${display} PB` },
          { label: lang === 'ja' ? '最新の長距離日記' : lang === 'zh' ? '最新长距离日志' : '最新長距離日誌', query: lang === 'ja' ? '最新部員日記' : '最新长距离日志' }
        ],
        links: dedupeLinks([...links, { label: L.diaryOfficialAll, href: DIARY_ALL_URL, external: true }]),
        scopeNote: L.diaryNote,
        factsForLlm: { intent: 'diary', athlete: display, block: row.block || '', diaries: [] }
      };
    }
    lines.push(lang === 'ja'
      ? `${display}（${badge}）の確認済み長距離部員日記リンク（最新 ${diaries.length} 件）：`
      : lang === 'zh'
        ? `${display}（${badge}）已确认的长距离组官方日志链接（最新 ${diaries.length} 篇）：`
        : `${display}（${badge}）已確認的長距離組官方日誌連結（最新 ${diaries.length} 篇）：`);
    for (const d of diaries) {
      lines.push(`• ${d.date} · ${d.author}`);
      links.push({ label: `${d.date} ${d.author}`, href: d.url, external: true });
    }
    return {
      mode: 'local',
      intent: 'diary',
      lang,
      title: `${display} · ${lang === 'ja' ? '部員日記リンク' : lang === 'zh' ? '官方日志链接' : '官方日誌連結'}`,
      answer: lines.join('\n'),
      highlights: diaries.map(d => ({ label: d.date, value: d.author })),
      switches: [
        { label: `${display} PB`, query: `${display} PB` },
        { label: `${display} ${lang === 'ja' ? '三大駅伝' : '三大驿传'}`, query: `${display} ${lang === 'ja' ? '三大駅伝' : '三大驿传'}` }
      ],
      links: dedupeLinks([...links, { label: L.diaryOfficialAll, href: DIARY_ALL_URL, external: true }]),
      scopeNote: L.diaryNote,
      factsForLlm: { intent: 'diary', athlete: display, diaries }
    };
  }

  // Header info
  const metaParts = [badge, row.high_school || ''].filter(Boolean);
  if (metaParts.length) {
    lines.push(`${display}（${metaParts.join(' / ')}）`);
  }

  // PB section
  const showAll = !flags.hasPb && !flags.hasRecent && !flags.hasEkiden && !flags.hasWorldRank && !flags.hasAlltime && !flags.hasStudentSeason;
  if (showAll || flags.hasPb) {
    const pbEntries = [
      ['1500m', row.pb1500, row._pbSources?.pb1500],
      ['5000m', row.pb5000, row._pbSources?.pb5000],
      ['10000m', row.pb10000, row._pbSources?.pb10000],
      [lang === 'ja' ? 'ハーフマラソン' : lang === 'zh' ? '半程马拉松' : '半程馬拉松', row.pbHalf, row._pbSources?.pbHalf],
      ...specs.map(s => [recordLabel(s.event), s.time, s.source])
    ].filter(([, time]) => Boolean(time));

    if (pbEntries.length) {
      lines.push(lang === 'ja' ? '【自己ベスト（PBスナップショット）】' : lang === 'zh' ? '【个人最佳 PB（快照）】' : '【個人最佳 PB（快照）】');
      for (const [ev, time, src] of pbEntries) {
        lines.push(`• ${ev}: ${time}`);
        highlights.push({ label: ev, value: time });
        if (safeHttps(src)) links.push({ label: `${ev} ${L.source}`, href: safeHttps(src), external: true });
      }
    } else if (flags.hasPb) {
      lines.push(lang === 'ja' ? 'PB記録は現時点で未登録です。' : lang === 'zh' ? '暂未收录该选手的公开 PB 记录。' : '暫未收錄該選手的公開 PB 記錄。');
    }
  }

  // Ekiden section
  if (showAll || flags.hasEkiden) {
    if (runs.length) {
      lines.push(lang === 'ja' ? '【三大駅伝 出場履歴】' : lang === 'zh' ? '【三大驿传出场履历】' : '【三大驛傳出場履歷】');
      for (const r of runs.slice(0, 6)) {
        const honorText = r.honors.map(h => L.honors[h.kind] || h.kind).join('・');
        const rankText = r.legRank != null ? (lang === 'ja' ? `区間${r.legRank}位` : lang === 'zh' ? `区间第${r.legRank}位` : `區間第${r.legRank}位`) : '';
        lines.push(`• ${r.year} ${L.races[r.race]} ${r.leg}${lang === 'ja' ? '区' : lang === 'zh' ? '区' : '區'}: ${r.time}${rankText ? ` (${rankText})` : ''}${honorText ? ` [${honorText}]` : ''}`);
        if (safeHttps(r.source)) links.push({ label: `${r.year} ${L.races[r.race]}`, href: safeHttps(r.source), external: true });
      }
    } else if (flags.hasEkiden) {
      lines.push(lang === 'ja' ? '三大駅伝の出場記録は収録データ内に見当たりません。' : lang === 'zh' ? '公开档案中暂未收录该选手的三大驿传出战记录。' : '公開檔案中暫未收錄該選手的三大驛傳出戰記錄。');
    }
  }

  // Recent results section
  if (showAll || flags.hasRecent) {
    if (recent.length) {
      lines.push(lang === 'ja' ? '【直近の公開競技結果】' : lang === 'zh' ? '【近期公开比赛成绩】' : '【近期公開比賽成績】');
      for (const r of recent.slice(0, flags.hasRecent ? 6 : 3)) {
        const dateStr = r.date || String(r.year || '');
        const ev = recordLabel(r.event);
        const meet = formatMeet(r.meet, lang);
        const rankStr = r.rank != null && r.rank !== '' ? (lang === 'ja' ? ` ${r.rank}位` : ` 第${r.rank}名`) : '';
        lines.push(`• ${dateStr} ${meet} ${ev}: ${r.time}${rankStr}`);
        if (safeHttps(r.source)) links.push({ label: `${dateStr} ${ev}`, href: safeHttps(r.source), external: true });
      }
    } else if (flags.hasRecent) {
      lines.push(lang === 'ja' ? '直近の競技結果は未収録です。' : lang === 'zh' ? '暂未收录近期公开比赛成绩。' : '暫未收錄近期公開比賽成績。');
    }
  }

  // Rankings section (strictly separated by scope!)
  if (showAll || flags.hasWorldRank || flags.hasAlltime || flags.hasStudentSeason || flags.hasRankingGeneric) {
    const rankLines = [];
    for (const c of comp) {
      if (c.scope === 'schoolRankLabel') {
        rankLines.push(lang === 'ja'
          ? `• [早稲田男子5000m歴代] 第${c.rank}位（${c.asOf} 確認）`
          : lang === 'zh'
            ? `• [早稻田男子5000m校历代榜] 第 ${c.rank} 位（截至 ${c.asOf}）`
            : `• [早稻田男子5000m校歷代榜] 第 ${c.rank} 位（截至 ${c.asOf}）`);
      } else if (c.scope === 'studentSeasonLabel') {
        rankLines.push(lang === 'ja'
          ? `• [2026日本学生男子5000m年榜※歴代ではありません] 第${c.rank}位（${c.asOf} 時点）`
          : lang === 'zh'
            ? `• [2026日本学生男子5000m年榜（非日本学生历代）] 第 ${c.rank} 位（截至 ${c.asOf}）`
            : `• [2026日本學生男子5000m年榜（非日本學生歷代）] 第 ${c.rank} 位（截至 ${c.asOf}）`);
      }
      if (safeHttps(c.source)) links.push({ label: `${c.scope === 'schoolRankLabel' ? L.archiveAlltime : (lang === 'ja' ? '学生年榜出典' : '学生年榜来源')}`, href: safeHttps(c.source), external: true });
    }
    if (!comp.length && alltime.length) {
      for (const a of alltime.slice(0, 3)) {
        rankLines.push(lang === 'ja'
          ? `• [早稲田長距離歴代 ${recordLabel(a.event)}] 第${a.rank}位 ${a.performance}（${a.year || ''}）`
          : lang === 'zh'
            ? `• [早稻田长距离历代 ${recordLabel(a.event)}] 第 ${a.rank} 位 ${a.performance}${a.year ? `（${a.year}）` : ''}`
            : `• [早稻田長距離歷代 ${recordLabel(a.event)}] 第 ${a.rank} 位 ${a.performance}${a.year ? `（${a.year}）` : ''}`);
      }
    }
    for (const w of wa) {
      rankLines.push(lang === 'ja'
        ? `• [世界陸連ポイントランキング ${w.event_name}] 世界${w.world_rank}位 / アジア${w.asia_rank}位 / ${w.ranking_points}pt（${w.ranking_date}・PB順位ではありません）`
        : lang === 'zh'
          ? `• [World Athletics 积分排名 ${w.event_name}] 世界第 ${w.world_rank} / 亚洲第 ${w.asia_rank} / ${w.ranking_points} 分（${w.ranking_date}，非 PB 排名）`
          : `• [World Athletics 積分排名 ${w.event_name}] 世界第 ${w.world_rank} / 亞洲第 ${w.asia_rank} / ${w.ranking_points} 分（${w.ranking_date}，非 PB 排名）`);
      if (safeHttps(w.source_url)) links.push({ label: `WA ${w.event_name} (${w.ranking_date})`, href: safeHttps(w.source_url), external: true });
    }
    if (rankLines.length) {
      lines.push(lang === 'ja' ? '【確認済みランキング（口径別）】' : lang === 'zh' ? '【已核验榜单（按口径区分）】' : '【已核驗榜單（按口徑區分）】');
      lines.push(...rankLines);
    }
  }

  // Latest club diary links (metadata + link only, never body)
  if (showAll && diaries.length) {
    lines.push(lang === 'ja'
      ? `【確認済み長距離部員日記】最新 ${diaries[0].date}（全${CLUB_DIARIES.filter(([, a]) => athleteKey(a) === item.key).length}件・リンクのみ）`
      : lang === 'zh'
        ? `【已确认长距离官方日志】最新 ${diaries[0].date}（共 ${CLUB_DIARIES.filter(([, a]) => athleteKey(a) === item.key).length} 篇，仅提供官方链接）`
        : `【已確認長距離官方日誌】最新 ${diaries[0].date}（共 ${CLUB_DIARIES.filter(([, a]) => athleteKey(a) === item.key).length} 篇，僅提供官方連結）`);
    links.push({ label: `${diaries[0].date} ${lang === 'ja' ? '部員日記' : '官方日志'}`, href: diaries[0].url, external: true });
  }

  const switches = [
    { label: `${display} ${lang === 'ja' ? '三大駅伝' : '三大驿传'}`, query: `${display} ${lang === 'ja' ? '三大駅伝' : '三大驿传'}` },
    { label: `${display} ${lang === 'ja' ? '近況' : '近期成绩'}`, query: `${display} ${lang === 'ja' ? '近況' : '近期成绩'}` }
  ];
  if (diaries.length) {
    switches.push({ label: `${display} ${lang === 'ja' ? '部員日記' : '官方日志'}`, query: `${display} ${lang === 'ja' ? '部員日記' : '官方日志'}` });
  }

  const upcomingEntries = COMPETITIONS
    .filter(c => (c.entries || []).some(g =>
      [...(g.athletes || []), ...(g.reserves || [])].some(n => athleteKey(n) === item.key)
    ))
    .map(c => ({ title: c.title, start: c.start, end: c.end || '', venue: c.venue || '' }));

  return {
    mode: 'local',
    intent: 'athlete',
    lang,
    title: `${display}${badge ? ` · ${badge}` : ''}`,
    answer: lines.join('\n'),
    highlights,
    switches,
    links: dedupeLinks(links),
    scopeNote: (wa.length || comp.length) ? `${L.pbSnapshotNote} ${L.rankingScopesNote}` : L.pbSnapshotNote,
    factsForLlm: {
      intent: 'athlete',
      athlete: {
        name: display,
        block: row.block || '',
        gender: row.gender || '',
        grade: row.grade ?? null,
        graduation_year: row.graduation_year ?? null,
        high_school: row.high_school || '',
        home_prefecture: row.home_prefecture || '',
        birthday: row.birthday || '',
        pb: { pb1500: row.pb1500 || '', pb5000: row.pb5000 || '', pb10000: row.pb10000 || '', pbHalf: row.pbHalf || '', specialty: specs.map(s => ({ event: recordLabel(s.event), time: s.time })) },
        ekiden: runs.slice(0, 10).map(r => ({ race: r.race, year: r.year, leg: r.leg, time: r.time, legRank: r.legRank, teamRank: r.teamRank, teamTotal: r.teamTotal, honors: r.honors.map(h => h.kind) })),
        recent: recent.slice(0, 8).map(r => ({ date: r.date || r.year, meet: formatMeet(r.meet, lang), event: recordLabel(r.event), time: r.time, rank: r.rank })),
        alltimeRankings: alltime.slice(0, 5).map(a => ({ event: recordLabel(a.event), rank: a.rank, performance: a.performance, year: a.year || '' })),
        comparisonRankings: comp,
        worldRankings: wa.map(w => ({ event: w.event_name, world_rank: w.world_rank, asia_rank: w.asia_rank, points: w.ranking_points, date: w.ranking_date })),
        upcomingEntries,
        diaryCount: CLUB_DIARIES.filter(([, a]) => athleteKey(a) === item.key).length,
        latestDiaryDate: diaries[0]?.date || ''
      },
      dataSnapshot: DATA_SNAPSHOT
    }
  };
}

function buildCompareResponse(a, b, lang) {
  const L = LABELS[lang];
  const runsA = athleteEkidenRuns(a.row.name);
  const runsB = athleteEkidenRuns(b.row.name);
  const waA = worldRankings(a.row.name);
  const waB = worldRankings(b.row.name);
  const compA = comparisonRankings().filter(r => athleteKey(r.name) === a.key);
  const compB = comparisonRankings().filter(r => athleteKey(r.name) === b.key);
  const recentA = athleteRecentResults(a.row.name, 2);
  const recentB = athleteRecentResults(b.row.name, 2);

  const fields = [
    ['1500m', 'pb1500'],
    ['5000m', 'pb5000'],
    ['10000m', 'pb10000'],
    [lang === 'ja' ? 'ハーフ' : lang === 'zh' ? '半马' : '半馬', 'pbHalf']
  ];

  const lines = [
    `${a.display}（${athleteBadge(a.row, lang)}） vs ${b.display}（${athleteBadge(b.row, lang)}）`,
    lang === 'ja' ? '【PBスナップショット比較】' : lang === 'zh' ? '【PB 快照对比】' : '【PB 快照對比】'
  ];
  const highlights = [];

  for (const [label, key] of fields) {
    const va = a.row[key] || '—';
    const vb = b.row[key] || '—';
    if (va === '—' && vb === '—') continue;
    lines.push(`• ${label}: ${a.display} ${va} ｜ ${b.display} ${vb}`);
    highlights.push({ label, value: `${va} vs ${vb}` });
  }

  lines.push(lang === 'ja' ? '【三大駅伝 出場数・最新】' : lang === 'zh' ? '【三大驿传出战次数与最近一次】' : '【三大驛傳出戰次數與最近一次】');
  const fmtRun = (name, runs) => {
    if (!runs.length) return `• ${name}: 0`;
    const top = runs[0];
    return `• ${name}: ${runs.length}${lang === 'ja' ? '回' : '次'}（${top.year} ${L.races[top.race]} ${top.leg}${lang === 'ja' ? '区' : lang === 'zh' ? '区' : '區'} ${top.time}${top.legRank != null ? ` / ${top.legRank}${lang === 'ja' ? '位' : '名'}` : ''}）`;
  };
  lines.push(fmtRun(a.display, runsA));
  lines.push(fmtRun(b.display, runsB));

  if (waA.length || waB.length) {
    const asiaWord = lang === 'ja' ? 'アジア' : lang === 'zh' ? '亚洲' : '亞洲';
    lines.push(lang === 'ja' ? '【世界陸連ポイントランキング（PB順位とは別）】' : lang === 'zh' ? '【World Athletics 积分排名（非 PB 排名）】' : '【World Athletics 積分排名（非 PB 排名）】');
    for (const [name, list] of [[a.display, waA], [b.display, waB]]) {
      if (list.length) {
        const w = list[0];
        lines.push(`• ${name}: ${w.event_name} ${lang === 'ja' ? '世界' : '世界'}#${w.world_rank} / ${asiaWord}#${w.asia_rank} / ${w.ranking_points}pt (${w.ranking_date})`);
      }
    }
  }

  const links = [
    { label: L.profileLink(a.display), href: `#athletes?name=${encodeURIComponent(a.row.name)}`, external: false },
    { label: L.profileLink(b.display), href: `#athletes?name=${encodeURIComponent(b.row.name)}`, external: false }
  ];

  return {
    mode: 'local',
    intent: 'compare',
    lang,
    title: L.compareTitle(a.display, b.display),
    answer: lines.join('\n'),
    highlights,
    switches: [
      { label: a.display, query: a.display },
      { label: b.display, query: b.display }
    ],
    links: dedupeLinks(links),
    scopeNote: `${L.pbSnapshotNote} ${L.rankingScopesNote}`,
    factsForLlm: {
      intent: 'compare',
      athletes: [a, b].map((x, idx) => ({
        name: x.display,
        badge: athleteBadge(x.row, lang),
        high_school: x.row.high_school || '',
        pb: { pb1500: x.row.pb1500 || '', pb5000: x.row.pb5000 || '', pb10000: x.row.pb10000 || '', pbHalf: x.row.pbHalf || '' },
        ekidenCount: (idx === 0 ? runsA : runsB).length,
        latestEkiden: (idx === 0 ? runsA : runsB)[0] || null,
        recent: (idx === 0 ? recentA : recentB).map(r => ({ date: r.date || r.year, meet: formatMeet(r.meet, lang), event: recordLabel(r.event), time: r.time, rank: r.rank })),
        comparisonRankings: idx === 0 ? compA : compB,
        worldRankings: (idx === 0 ? waA : waB).map(w => ({ event: w.event_name, world_rank: w.world_rank, asia_rank: w.asia_rank, points: w.ranking_points, date: w.ranking_date }))
      }))
    }
  };
}

function buildEkidenResponse(query, context, flags, lang) {
  const L = LABELS[lang];
  const allRaces = ekiden();
  const raceId = detectRace(query, context);
  const year = detectYear(query, allRaces);
  const legNum = detectLeg(query);
  const legUnit = lang === 'ja' ? '区' : lang === 'zh' ? '区' : '區';

  // Section record query
  if (flags.hasSectionRecord) {
    const rows = sectionRecords().filter(row =>
      (!raceId || row.race === raceId) && (!legNum || Number(row.leg) === legNum)
    );
    if (rows.length) {
      const lines = [lang === 'ja' ? '【区間記録（公式・学校別口径）】' : lang === 'zh' ? '【区间纪录（区分大会/学校口径）】' : '【區間紀錄（區分大會/學校口徑）】'];
      const links = [];
      const highlights = [];
      for (const r of rows.slice(0, 10)) {
        const scopeTag = r.scope === 'school'
          ? (lang === 'ja' ? '早稲田記録' : lang === 'zh' ? '早稻田校纪录' : '早稻田校紀錄')
          : r.scope === 'japanese'
            ? '日本人最高'
            : (lang === 'ja' ? '大会区間記録' : lang === 'zh' ? '大会区间纪录' : '大會區間紀錄');
        lines.push(`• ${L.races[r.race]} ${r.leg}${legUnit} [${scopeTag}]: ${r.time} ${r.name}${r.unit ? ` (${r.unit})` : ''} (${r.year})`);
        highlights.push({ label: `${L.races[r.race]} ${r.leg}${legUnit} (${scopeTag})`, value: `${r.time} · ${r.name}` });
        if (safeHttps(r.source)) links.push({ label: `${L.races[r.race]} ${L.source}`, href: safeHttps(r.source), external: true });
      }
      if (raceId) {
        links.push({ label: `${L.races[raceId]} ${L.courseMap}`, href: `#ekiden/${raceId}${legNum ? `?leg=${legNum}` : ''}`, external: false });
      }
      return {
        mode: 'local',
        intent: 'ekiden',
        lang,
        title: `${raceId ? L.races[raceId] : (lang === 'ja' ? '三大駅伝' : lang === 'zh' ? '三大驿传' : '三大驛傳')}${legNum ? ` ${legNum}${legUnit}` : ''} · ${lang === 'ja' ? '区間記録' : lang === 'zh' ? '区间纪录' : '區間紀錄'}`,
        answer: lines.join('\n'),
        highlights,
        switches: raceId ? [{ label: `2026 ${L.races[raceId]}`, query: `2026 ${L.races[raceId]}` }] : [],
        links: dedupeLinks(links),
        scopeNote: lang === 'ja' ? '※区間距離・コースは年代により変更される場合があります。' : lang === 'zh' ? '注：各届赛道与区间距离可能随年代调整，比较不同年份成绩时请核对赛道说明。' : '註：各屆賽道與區間距離可能隨年代調整，比較不同年份成績時請核對賽道說明。',
        factsForLlm: { intent: 'ekiden_section_records', rows: rows.slice(0, 10) }
      };
    }
  }

  // Filter races by raceId and year
  let candidates = allRaces.filter(r => (!raceId || r.race === raceId) && (!year || Number(r.year) === year));
  if (!candidates.length && year && !raceId) {
    candidates = allRaces.filter(r => Number(r.year) === year);
  }
  if (!candidates.length && raceId && !year) {
    candidates = allRaces.filter(r => r.race === raceId).slice(0, 1);
  }
  if (!candidates.length) {
    return null;
  }

  // If year specified without race and multiple races exist in that year, show summary of all races that year
  if (!raceId && year && candidates.length > 1 && !legNum) {
    const lines = [];
    const highlights = [];
    const switches = [];
    const links = [];
    for (const r of candidates) {
      const status = r.status ? ` (${r.status})` : '';
      const rankStr = r.rank != null ? (lang === 'ja' ? `総合${r.rank}位` : lang === 'zh' ? `综合第${r.rank}名` : `綜合第${r.rank}名`) : status;
      lines.push(`• ${r.year} ${L.races[r.race]}: ${rankStr} ${r.total || ''}`.trim());
      highlights.push({ label: `${r.year} ${L.races[r.race]}`, value: `${rankStr} ${r.total || ''}`.trim() });
      switches.push({ label: `${r.year} ${L.races[r.race]}`, query: `${r.year} ${L.races[r.race]}` });
      if (safeHttps(r.source)) links.push({ label: `${r.year} ${L.races[r.race]} ${L.source}`, href: safeHttps(r.source), external: true });
    }
    return {
      mode: 'local',
      intent: 'ekiden',
      lang,
      title: `${year} ${lang === 'ja' ? '三大駅伝 成績一覧' : lang === 'zh' ? '三大驿传战绩汇总' : '三大驛傳戰績彙總'}`,
      answer: lines.join('\n'),
      highlights,
      switches,
      links: dedupeLinks([...links, { label: L.archiveEkiden, href: '#archive', external: false }]),
      scopeNote: '',
      factsForLlm: { intent: 'ekiden_year', year, races: candidates.map(r => ({ race: r.race, year: r.year, rank: r.rank, total: r.total, status: r.status || '' })) }
    };
  }

  const target = candidates[0];
  const raceLabel = L.races[target.race] || target.race;
  const links = [
    { label: L.archiveEkiden, href: `#archive?race=${encodeURIComponent(target.race)}&year=${encodeURIComponent(target.year)}`, external: false }
  ];
  if (['hak', 'izu', 'zen'].includes(target.race)) {
    links.push({ label: `${raceLabel} ${L.courseMap}`, href: `#ekiden/${target.race}${legNum ? `?leg=${legNum}` : ''}`, external: false });
  }
  if (safeHttps(target.source)) {
    links.push({ label: `${target.year} ${raceLabel} ${L.source}`, href: safeHttps(target.source), external: true });
  }

  // Specific leg requested
  if (legNum != null) {
    const leg = (target.legs || []).find(l => Number(l.leg) === legNum);
    if (leg) {
      const displayRunner = officialAthleteName(leg.name);
      const honors = legHonors(target, leg).map(h => L.honors[h.kind] || h.kind);
      const km = leg.km || EKIDEN_COURSES[target.race]?.distances?.[legNum - 1] || '';
      const teamRankStr = target.rank != null ? (lang === 'ja' ? `総合${target.rank}位` : lang === 'zh' ? `团队综合第${target.rank}名` : `團隊綜合第${target.rank}名`) : (target.status || '');
      const legRankStr = leg.rank != null ? (lang === 'ja' ? `区間${leg.rank}位` : lang === 'zh' ? `区间第${leg.rank}名` : `區間第${leg.rank}名`) : '';
      const lines = [
        `${target.year} ${raceLabel} ${legNum}${legUnit}${km ? `（${km}km）` : ''}`,
        `• ${lang === 'ja' ? '走者' : lang === 'zh' ? '选手' : '選手'}: ${displayRunner}`,
        `• ${lang === 'ja' ? '区間タイム' : lang === 'zh' ? '区间用时' : '區間用時'}: ${leg.time}${legRankStr ? `（${legRankStr}）` : ''}${honors.length ? ` [${honors.join('・')}]` : ''}`,
        `• ${lang === 'ja' ? '早稲田チーム成績' : lang === 'zh' ? '早稻田团队成绩' : '早稻田團隊成績'}: ${teamRankStr}${target.total ? ` ${target.total}` : ''}`
      ];
      const known = athlete(leg.name) || athletes().find(a => athleteKey(a.name) === athleteKey(leg.name));
      if (known) {
        links.unshift({ label: L.profileLink(displayRunner), href: `#athletes?name=${encodeURIComponent(known.name)}`, external: false });
      }
      return {
        mode: 'local',
        intent: 'ekiden',
        lang,
        title: `${target.year} ${raceLabel} ${legNum}${legUnit}`,
        answer: lines.join('\n'),
        highlights: [
          { label: lang === 'ja' ? '走者' : lang === 'zh' ? '选手' : '選手', value: displayRunner },
          { label: lang === 'ja' ? '記録' : lang === 'zh' ? '用时' : '用時', value: `${leg.time}${legRankStr ? ` · ${legRankStr}` : ''}` },
          { label: lang === 'ja' ? 'チーム' : lang === 'zh' ? '团队' : '團隊', value: `${teamRankStr} ${target.total || ''}`.trim() }
        ],
        switches: [
          ...(known ? [{ label: displayRunner, query: displayRunner }] : []),
          { label: `${target.year} ${raceLabel}`, query: `${target.year} ${raceLabel}` }
        ],
        links: dedupeLinks(links),
        scopeNote: '',
        factsForLlm: { intent: 'ekiden_leg', race: target.race, year: target.year, teamRank: target.rank, teamTotal: target.total, leg: { ...leg, name: displayRunner, km, honors } }
      };
    }
  }

  // Full race summary
  const teamRankStr = target.rank != null ? (lang === 'ja' ? `総合${target.rank}位` : lang === 'zh' ? `综合第${target.rank}名` : `綜合第${target.rank}名`) : (target.status || '');
  const lines = [
    `${target.year} ${raceLabel}：${teamRankStr}${target.total ? `（${target.total}）` : ''}`
  ];
  const highlights = [
    { label: lang === 'ja' ? '総合' : lang === 'zh' ? '综合成绩' : '綜合成績', value: `${teamRankStr} ${target.total || ''}`.trim() }
  ];
  for (const leg of target.legs || []) {
    const runner = officialAthleteName(leg.name);
    const honors = legHonors(target, leg).map(h => L.honors[h.kind] || h.kind);
    const lr = leg.rank != null ? (lang === 'ja' ? `${leg.rank}位` : `第${leg.rank}`) : '';
    lines.push(`• ${leg.leg}${legUnit} ${runner}: ${leg.time}${lr ? ` (${lr})` : ''}${honors.length ? ` [${honors.join('・')}]` : ''}`);
  }
  return {
    mode: 'local',
    intent: 'ekiden',
    lang,
    title: `${target.year} ${raceLabel}${target.edition ? `（第${target.edition}回）` : ''}`,
    answer: lines.join('\n'),
    highlights,
    switches: (target.legs || []).slice(0, 3).map(l => ({
      label: `${l.leg}${legUnit} ${officialAthleteName(l.name)}`,
      query: `${target.year} ${raceLabel} ${l.leg}${legUnit}`
    })),
    links: dedupeLinks(links),
    scopeNote: '',
    factsForLlm: {
      intent: 'ekiden_race',
      race: target.race,
      year: target.year,
      edition: target.edition || null,
      rank: target.rank,
      total: target.total,
      status: target.status || '',
      legs: (target.legs || []).map(l => ({ leg: l.leg, name: officialAthleteName(l.name), time: l.time, rank: l.rank }))
    }
  };
}

function buildRankingResponse(query, flags, lang) {
  const L = LABELS[lang];
  const event = detectEvent(query);
  const gender = detectGender(query);

  // Meta-question explaining the 5 distinct ranking scopes
  if (/口径|口徑|区別|区别|區別|どう違|不同|怎么看排名|怎麼看排名/.test(query) && !flags.hasWorldRank && !flags.hasSchoolRecord && !flags.hasAlltime && !flags.hasStudentSeason) {
    const answer = lang === 'ja'
      ? [
          'EKIDEN ATLAS では、対象・算出方法が異なる 5 種類の指標を厳密に分けています：',
          `1. PBスナップショット：収録選手（${DATA_SNAPSHOT}時点）の自己ベスト並び替え。公式チーム内順位ではありません。`,
          '2. 学校記録：早稲田大学競走部の男女種目別学校記録（全ブロック）。',
          '3. 早稲田長距離歴代ランキング：800m以上の長距離種目のみ掲載する校内歴代上位リスト。',
          '4. 2026年日本学生年間ランキング：特定日付時点の学生年間リスト（日本学生歴代順位ではありません）。',
          '5. 世界陸連（World Athletics）ポイントランキング：一定期間の競技ポイントによる世界・アジア順位（PB順位とは別）。'
        ].join('\n')
      : lang === 'zh'
        ? [
            'EKIDEN ATLAS 严格区分以下 5 种不同口径的成绩/榜单，绝不混用：',
            `1. PB 快照：基于 ${DATA_SNAPSHOT} 快照整理，仅作资料对照，并非官方队内排名。`,
            '2. 学校纪录：早稻田大学竞走部各项目男女校纪录。',
            '3. 早稻田长距离历代榜：仅收录 800m 及以上长距离项目的校内历代前列。',
            '4. 2026 日本学生年榜：仅代表注明日期时的赛季年榜快照，绝非日本学生历代排名。',
            '5. World Athletics 积分排名：按世界田联积分规则计算的带日期世界/亚洲排名，与单场 PB 排名不同。'
          ].join('\n')
        : [
            'EKIDEN ATLAS 嚴格區分以下 5 種不同口徑的成績/榜單，絕不混用：',
            `1. PB 快照：基於 ${DATA_SNAPSHOT} 快照整理，僅作資料對照，並非官方隊內排名。`,
            '2. 學校紀錄：早稻田大學競走部各項目男女校紀錄。',
            '3. 早稻田長距離歷代榜：僅收錄 800m 及以上長距離項目的校內歷代前列。',
            '4. 2026 日本學生年榜：僅代表註明日期時的賽季年榜快照，絕非日本學生歷代排名。',
            '5. World Athletics 積分排名：按世界田聯積分規則計算的帶日期世界/亞洲排名，與單場 PB 排名不同。'
          ].join('\n');
    return {
      mode: 'local',
      intent: 'glossary',
      lang,
      title: lang === 'ja' ? 'ランキング口径の違い' : lang === 'zh' ? '榜单口径区分说明' : '榜單口徑區分說明',
      answer,
      highlights: [],
      switches: [
        { label: L.archiveSchool, query: lang === 'ja' ? '5000m 学校記録' : '5000m 学校纪录' },
        { label: L.archiveAlltime, query: lang === 'ja' ? '5000m 長距離歴代' : '5000m 长距离历代榜' },
        { label: 'World Athletics', query: lang === 'ja' ? '世界陸連ポイントランキング' : 'WA 积分排名' }
      ],
      links: [
        { label: L.archiveSchool, href: '#archive/school', external: false },
        { label: L.archiveAlltime, href: '#archive/alltime', external: false },
        { label: lang === 'ja' ? 'データの見方' : '数据说明', href: '#guide', external: false }
      ],
      scopeNote: L.rankingScopesNote,
      factsForLlm: { intent: 'ranking_glossary', dataSnapshot: DATA_SNAPSHOT }
    };
  }

  // 1. World Athletics points ranking
  if (flags.hasWorldRank) {
    const rows = worldRankings().filter(r => !event || recordLabel(r.event_name).toLowerCase() === recordLabel(event).toLowerCase() || r.event_name.toLowerCase().includes(event.toLowerCase()));
    const list = rows.length ? rows : worldRankings();
    const lines = [lang === 'ja'
      ? `【世界陸連（World Athletics）ポイントランキング】`
      : lang === 'zh'
        ? `【World Athletics 积分排名（带日期快照，非 PB 排名）】`
        : `【World Athletics 積分排名（帶日期快照，非 PB 排名）】`];
    const highlights = [];
    const links = [];
    const asiaWord = lang === 'ja' ? 'アジア' : lang === 'zh' ? '亚洲' : '亞洲';
    for (const r of list.slice(0, 8)) {
      const name = officialAthleteName(r.athlete_name);
      lines.push(`• ${name} (${r.event_name}): 世界#${r.world_rank} / ${asiaWord}#${r.asia_rank} / ${r.ranking_points}pt (${r.ranking_date})`);
      highlights.push({ label: `${name} · ${r.event_name}`, value: `#${r.world_rank} (${r.ranking_points}pt)` });
      if (safeHttps(r.source_url)) links.push({ label: `WA ${r.event_name}`, href: safeHttps(r.source_url), external: true });
    }
    return {
      mode: 'local',
      intent: 'ranking',
      lang,
      title: lang === 'ja' ? '世界陸連ポイントランキング' : lang === 'zh' ? 'World Athletics 积分排名' : 'World Athletics 積分排名',
      answer: lines.join('\n'),
      highlights,
      switches: [
        { label: L.archiveAlltime, query: lang === 'ja' ? '5000m 長距離歴代' : '5000m 长距离历代榜' },
        { label: lang === 'ja' ? '2026 学生年榜' : '2026 学生年榜', query: '2026 日本学生 5000m 年榜' }
      ],
      links: dedupeLinks(links),
      scopeNote: L.rankingScopesNote,
      factsForLlm: { intent: 'world_ranking', scope: 'World Athletics points ranking (NOT PB rank)', rows: list.slice(0, 10) }
    };
  }

  // 2. 2026 Japanese Student Seasonal List
  if (flags.hasStudentSeason) {
    const rows = comparisonRankings().filter(r => r.scope === 'studentSeasonLabel').sort((a, b) => a.rank - b.rank);
    const lines = [lang === 'ja'
      ? '【2026年日本学生男子5000m年間ランキング（※日本学生歴代順位ではありません）】'
      : lang === 'zh'
        ? '【2026 日本学生男子 5000m 年榜（注：仅代表对应日期的赛季年榜快照，非日本学生历代榜）】'
        : '【2026 日本學生男子 5000m 年榜（註：僅代表對應日期的賽季年榜快照，非日本學生歷代榜）】'];
    const highlights = [];
    const links = [];
    for (const r of rows) {
      const a = athlete(r.name);
      lines.push(`• 第${r.rank}位 ${officialAthleteName(r.name)}${a?.pb5000 ? ` (${a.pb5000})` : ''} · ${r.asOf}`);
      highlights.push({ label: officialAthleteName(r.name), value: `#${r.rank} (${r.asOf})` });
      if (safeHttps(r.source)) links.push({ label: L.source, href: safeHttps(r.source), external: true });
    }
    return {
      mode: 'local',
      intent: 'ranking',
      lang,
      title: lang === 'ja' ? '2026年日本学生男子5000m年榜' : lang === 'zh' ? '2026 日本学生男子 5000m 年榜' : '2026 日本學生男子 5000m 年榜',
      answer: lines.join('\n'),
      highlights,
      switches: [
        { label: L.archiveAlltime, query: lang === 'ja' ? '5000m 長距離歴代' : '5000m 长距离历代榜' },
        { label: 'World Athletics', query: 'World Athletics 5000m' }
      ],
      links: dedupeLinks(links),
      scopeNote: L.rankingScopesNote,
      factsForLlm: { intent: 'student_season_ranking', scope: '2026 Japanese student 5000m seasonal list snapshot (NOT student all-time)', rows }
    };
  }

  // 3. School Records (学校纪录)
  if (flags.hasSchoolRecord) {
    const targetEvent = event || '5000m';
    let rows = schoolRecords().filter(r =>
      recordLabel(r.event) === recordLabel(targetEvent) && (!/女子|男子/.test(query) || r.gender === gender)
    );
    if (!rows.length && !event) {
      rows = schoolRecords().filter(r => ['1500m', '5000m', '10000m', 'ハーフマラソン', 'マラソン'].includes(recordLabel(r.event)) && r.gender === gender);
    }
    const lines = [lang === 'ja' ? '【早稲田大学 学校記録】' : lang === 'zh' ? '【早稻田大学 学校纪录】' : '【早稻田大學 學校紀錄】'];
    const highlights = [];
    const links = [{ label: L.archiveSchool, href: '#archive/school', external: false }];
    for (const r of rows.slice(0, 8)) {
      lines.push(`• [${r.gender}] ${recordLabel(r.event)}: ${r.performance} ${officialAthleteName(r.athlete)} (${r.date || '—'})`);
      highlights.push({ label: `${r.gender} ${recordLabel(r.event)}`, value: `${r.performance} · ${officialAthleteName(r.athlete)}` });
      if (safeHttps(r.source)) links.push({ label: L.source, href: safeHttps(r.source), external: true });
    }
    if (!rows.length) {
      lines.push(lang === 'ja' ? '該当種目の学校記録が見つかりませんでした。' : lang === 'zh' ? '暂未找到该项目的学校纪录。' : '暫未找到該項目的學校紀錄。');
    }
    links.push({ label: L.source, href: CLUB_RECORD_URL, external: true });
    return {
      mode: 'local',
      intent: 'ranking',
      lang,
      title: `${lang === 'ja' ? '早稲田 学校記録' : lang === 'zh' ? '早稻田 学校纪录' : '早稻田 學校紀錄'}${event ? ` · ${event}` : ''}`,
      answer: lines.join('\n'),
      highlights,
      switches: [
        { label: `5000m ${L.archiveAlltime}`, query: '5000m 长距离历代榜' },
        { label: `10000m ${L.archiveSchool}`, query: '10000m 学校纪录' }
      ],
      links: dedupeLinks(links),
      scopeNote: L.rankingScopesNote,
      factsForLlm: { intent: 'school_records', scope: 'Waseda University school records', rows: rows.slice(0, 8) }
    };
  }

  // 4. Waseda Long-Distance All-Time Rankings (早稻田长距离历代榜)
  if (flags.hasAlltime || (flags.hasRankingGeneric && !flags.hasPb)) {
    const targetEvent = event || '5000m';
    const rows = alltimeLongDistanceRankings()
      .filter(r => recordLabel(r.event) === recordLabel(targetEvent) && r.gender === gender)
      .sort((a, b) => Number(a.rank) - Number(b.rank))
      .slice(0, 10);
    const lines = [lang === 'ja'
      ? `【早稲田長距離歴代ランキング（${gender} ${targetEvent}）】`
      : lang === 'zh'
        ? `【早稻田长距离历代榜（${gender}子 ${targetEvent}，仅收录长距离项目）】`
        : `【早稻田長距離歷代榜（${gender}子 ${targetEvent}，僅收錄長距離項目）】`];
    const highlights = [];
    const links = [{ label: L.archiveAlltime, href: '#archive/alltime', external: false }];
    for (const r of rows) {
      const name = officialAthleteName(r.athlete);
      lines.push(`• 第${r.rank}位 ${name}: ${r.performance}${r.year ? ` (${r.year})` : ''}`);
      if (highlights.length < 5) highlights.push({ label: `#${r.rank} ${name}`, value: r.performance });
      if (safeHttps(r.source)) links.push({ label: L.source, href: safeHttps(r.source), external: true });
    }
    if (!rows.length) {
      lines.push(lang === 'ja'
        ? '※歴代ランキングは長距離種目（800m以上・3000mSC・ロード・ハーフ・マラソン）のみ掲載しています。'
        : lang === 'zh'
          ? '注：本站历代榜仅收录长距离项目（800m及以上、3000m障碍、路跑、半马、马拉松），非长距离项目未收录。'
          : '註：本站歷代榜僅收錄長距離項目（800m及以上、3000m障礙、路跑、半馬、馬拉松），非長距離項目未收錄。');
    }
    return {
      mode: 'local',
      intent: 'ranking',
      lang,
      title: `${lang === 'ja' ? '早稲田長距離歴代ランキング' : lang === 'zh' ? '早稻田长距离历代榜' : '早稻田長距離歷代榜'} · ${targetEvent}`,
      answer: lines.join('\n'),
      highlights,
      switches: [
        { label: `${targetEvent} ${L.archiveSchool}`, query: `${targetEvent} 学校纪录` },
        { label: '2026 学生年榜', query: '2026 日本学生 5000m 年榜' },
        { label: 'WA 积分排名', query: 'World Athletics 5000m' }
      ],
      links: dedupeLinks(links),
      scopeNote: L.rankingScopesNote,
      factsForLlm: { intent: 'alltime_long_distance', scope: 'Waseda long-distance all-time list', gender, event: targetEvent, rows }
    };
  }

  // 5. PB Snapshot sort (explicitly marked as PB snapshot, NOT official team rank)
  if (flags.hasPb) {
    const fieldMap = { '1500m': 'pb1500', '5000m': 'pb5000', '10000m': 'pb10000', 'ハーフマラソン': 'pbHalf' };
    const ev = event && fieldMap[event] ? event : '5000m';
    const field = fieldMap[ev];
    const activeOnly = !/OB|毕业|畢業|卒業/i.test(query);
    const list = athletes()
      .filter(a => a[field] && a.gender === gender && (!activeOnly || !a.graduation_year))
      .sort((a, b) => parseTime(a[field]) - parseTime(b[field]))
      .slice(0, 8);
    const lines = [lang === 'ja'
      ? `【収録PBスナップショット順（${gender} ${ev}・公式チーム順位ではありません）】`
      : lang === 'zh'
        ? `【已收录 PB 快照对照（${gender}子 ${ev}，非官方队内排名）】`
        : `【已收錄 PB 快照對照（${gender}子 ${ev}，非官方隊內排名）】`];
    const highlights = [];
    const links = [{ label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false }];
    for (const a of list) {
      const display = officialAthleteName(a.name);
      lines.push(`• ${display}（${athleteBadge(a, lang)}）: ${a[field]}`);
      if (highlights.length < 5) highlights.push({ label: display, value: a[field] });
    }
    return {
      mode: 'local',
      intent: 'ranking',
      lang,
      title: `${ev} PB ${lang === 'ja' ? 'スナップショット' : '快照'}`,
      answer: lines.join('\n'),
      highlights,
      switches: list.slice(0, 3).map(a => ({ label: officialAthleteName(a.name), query: officialAthleteName(a.name) })),
      links: dedupeLinks(links),
      scopeNote: L.pbSnapshotNote,
      factsForLlm: { intent: 'pb_snapshot', scope: 'Site PB snapshot only (NOT official team ranking)', event: ev, dataSnapshot: DATA_SNAPSHOT, rows: list.map(a => ({ name: officialAthleteName(a.name), time: a[field], grade: a.grade })) }
    };
  }

  return null;
}

function buildScheduleResponse(query, lang) {
  const L = LABELS[lang];
  const sorted = [...COMPETITIONS].sort((a, b) => String(b.start).localeCompare(String(a.start)));
  const normQ = normalizeQueryText(query);
  const filtered = sorted.filter(c => {
    const tNorm = normalizeQueryText(c.title);
    if (/箱根/.test(query) && c.id.includes('hakone')) return true;
    if (/上尾/.test(query) && c.id.includes('ageo')) return true;
    if (/汉祭|漢祭|漢|早稲田大学競技会/.test(query) && c.id.includes('waseda')) return true;
    if (/日体大|日本体育大学/.test(query) && c.id.includes('nittai')) return true;
    if (/東海|东海/.test(query) && c.id.includes('tokai')) return true;
    if (/全日本/.test(query) && c.id.includes('all-japan')) return true;
    return normQ.length >= 3 && tNorm.includes(normQ);
  });
  const list = filtered.length ? filtered : sorted.slice(0, 6);
  const lines = [lang === 'ja' ? '【大会予定・直近の主要日程】' : lang === 'zh' ? '【赛事日程与近期赛程】' : '【賽事日程與近期賽程】'];
  const highlights = [];
  const links = [{ label: L.scheduleLink, href: '#schedule', external: false }];
  for (const c of list) {
    const dateRange = c.end ? `${c.start}〜${c.end}` : c.start;
    const entryCount = (c.entries || []).reduce((n, g) => n + (g.athletes?.length || 0), 0);
    lines.push(`• ${dateRange} ${c.title}${c.venue ? `（${c.venue}）` : ''}${entryCount ? ` · ${lang === 'ja' ? `エントリー収録 ${entryCount}名` : `已收录名单 ${entryCount}人`}` : ''}`);
    highlights.push({ label: dateRange, value: c.title });
    if (safeHttps(c.source)) links.push({ label: `${c.start} ${L.source}`, href: safeHttps(c.source), external: true });
    if (safeHttps(c.entrySource)) links.push({ label: `${c.start} ${lang === 'ja' ? 'エントリー' : '参赛名单'}`, href: safeHttps(c.entrySource), external: true });
  }
  return {
    mode: 'local',
    intent: 'schedule',
    lang,
    title: lang === 'ja' ? '大会予定・スケジュール' : lang === 'zh' ? '赛事日程' : '賽事日程',
    answer: lines.join('\n'),
    highlights,
    switches: [
      { label: '2027 箱根', query: '2027 箱根 赛程' },
      { label: '2026 漢祭り', query: '汉祭 赛程' }
    ],
    links: dedupeLinks(links),
    scopeNote: lang === 'ja' ? '※日程・エントリーは主催者・競走部の最新公式発表をご確認ください。' : lang === 'zh' ? '注：赛程与参赛名单以赛事主办方及竞走部最新公告为准。' : '註：賽程與參賽名單以賽事主辦方及競走部最新公告為準。',
    factsForLlm: { intent: 'schedule', competitions: list.map(c => ({ id: c.id, title: c.title, start: c.start, end: c.end || '', venue: c.venue || '', source: c.source || '' })) }
  };
}

function buildDiaryListResponse(lang) {
  const L = LABELS[lang];
  const entries = [...CLUB_DIARIES]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 6)
    .map(([date, author, id]) => ({
      date,
      author: officialAthleteName(author),
      url: DIARY_BASE + 'detail/' + id
    }));
  const lines = [lang === 'ja'
    ? '【確認済み長距離ブロック部員日記（最新リンク）】'
    : lang === 'zh'
      ? '【已确认长距离组官方日志（最新链接）】'
      : '【已確認長距離組官方日誌（最新連結）】'];
  const highlights = [];
  const links = [{ label: L.diaryPageLink, href: '#home?diary=1', external: false }];
  for (const d of entries) {
    lines.push(`• ${d.date} · ${d.author}`);
    highlights.push({ label: d.date, value: d.author });
    links.push({ label: `${d.date} ${d.author}`, href: d.url, external: true });
  }
  links.push({ label: L.diaryOfficialAll, href: DIARY_ALL_URL, external: true });
  return {
    mode: 'local',
    intent: 'diary',
    lang,
    title: lang === 'ja' ? '長距離ブロック 部員日記リンク' : lang === 'zh' ? '长距离组官方日志链接' : '長距離組官方日誌連結',
    answer: lines.join('\n'),
    highlights,
    switches: entries.slice(0, 3).map(d => ({ label: d.author, query: d.author })),
    links: dedupeLinks(links),
    scopeNote: L.diaryNote,
    factsForLlm: { intent: 'diary_list', diaries: entries }
  };
}

function compactAthleteSummary(a) {
  const specs = specialtyPbs(a.name).map(s => `${recordLabel(s.event)}:${s.time}`);
  const out = {
    name: officialAthleteName(a.name),
    grade: a.graduation_year ? `OB(${a.graduation_year})` : (a.grade ?? null),
    gender: a.gender || ''
  };
  if (a.high_school) out.school = a.high_school;
  if (a.pb1500) out.pb1500 = a.pb1500;
  if (a.pb5000) out.pb5000 = a.pb5000;
  if (a.pb10000) out.pb10000 = a.pb10000;
  if (a.pbHalf) out.pbHalf = a.pbHalf;
  if (specs.length) out.specialty = specs;
  return out;
}

export function buildPublicSiteDigest(query, context, lang) {
  const all = athletes();
  const ldActive = all.filter(a => a.block === '長距離' && !a.graduation_year);
  const byGrade = {};
  for (const g of [4, 3, 2, 1]) {
    const group = ldActive
      .filter(a => Number(a.grade) === g)
      .sort((a, b) => parseTime(a.pb5000) - parseTime(b.pb5000) || parseTime(a.pb10000) - parseTime(b.pb10000));
    byGrade[`grade${g}`] = {
      count: group.length,
      leaders: group.slice(0, 5).map(compactAthleteSummary)
    };
  }
  const obPublic = all
    .filter(a => a.graduation_year)
    .sort((a, b) => parseTime(a.pb5000) - parseTime(b.pb5000))
    .slice(0, 5)
    .map(compactAthleteSummary);

  const top5000Active = ldActive
    .filter(a => a.pb5000 && a.gender === '男')
    .sort((a, b) => parseTime(a.pb5000) - parseTime(b.pb5000))
    .slice(0, 10)
    .map(a => ({ name: officialAthleteName(a.name), grade: a.grade, pb5000: a.pb5000, pb10000: a.pb10000 || '', pbHalf: a.pbHalf || '' }));

  const top10000Active = ldActive
    .filter(a => a.pb10000 && a.gender === '男')
    .sort((a, b) => parseTime(a.pb10000) - parseTime(b.pb10000))
    .slice(0, 8)
    .map(a => ({ name: officialAthleteName(a.name), grade: a.grade, pb10000: a.pb10000, pbHalf: a.pbHalf || '' }));

  const recentEkiden = ekiden()
    .filter(r => r.year >= 2025 && ['hak', 'izu', 'zen'].includes(r.race))
    .slice(0, 6)
    .map(r => ({
      year: r.year,
      race: r.race,
      rank: r.rank,
      total: r.total,
      highlights: (r.legs || [])
        .map(l => ({ leg: l.leg, name: officialAthleteName(l.name), time: l.time, rank: l.rank, honors: legHonors(r, l).map(h => h.kind) }))
        .filter(l => l.rank === 1 || l.honors.length > 0 || (r.race === 'hak' && r.year === 2026 && l.rank <= 6))
    }));

  const schoolKeyEvents = ['1500m', '5000m', '10000m', 'ハーフマラソン', 'マラソン'];
  const schoolRecs = schoolRecords()
    .filter(r => r.gender === '男' && schoolKeyEvents.includes(recordLabel(r.event)))
    .map(r => ({ event: recordLabel(r.event), performance: r.performance, athlete: officialAthleteName(r.athlete), date: r.date || '' }));

  const comp = comparisonRankings();
  const waTop = worldRankings()
    .slice(0, 8)
    .map(w => ({ name: officialAthleteName(w.athlete_name), event: w.event_name, world: w.world_rank, asia: w.asia_rank, points: w.ranking_points, date: w.ranking_date }));

  const upcomingSchedule = [...COMPETITIONS]
    .sort((a, b) => String(b.start).localeCompare(String(a.start)))
    .slice(0, 5)
    .map(c => ({ title: c.title, start: c.start, end: c.end || '', venue: c.venue || '' }));

  const latestDiaries = [...CLUB_DIARIES]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 4)
    .map(([date, author]) => ({ date, author: officialAthleteName(author) }));

  return {
    intent: 'public_site_digest',
    site: {
      name: 'EKIDEN ATLAS',
      unofficial: true,
      dataSnapshot: DATA_SNAPSHOT,
      private2027RecruitsExcluded: true,
      scopeRules: 'Distinguish PB snapshot (not official team rank), school records, Waseda long-distance all-time, 2026 Japanese student seasonal list (NOT student all-time), and World Athletics points ranking (NOT PB rank). Never fabricate unrecorded data or diary bodies.'
    },
    activeLongDistanceCounts: {
      total: ldActive.length,
      men: ldActive.filter(a => a.gender === '男').length,
      women: ldActive.filter(a => a.gender === '女').length
    },
    byGrade,
    notablePublicOB: obPublic,
    top5000ActiveMenPbSnapshot: top5000Active,
    top10000ActiveMenPbSnapshot: top10000Active,
    recentThreeMajorEkiden: recentEkiden,
    ekidenCourses: {
      izu: { legs: EKIDEN_COURSES.izu.distances.length, totalKm: 45.1, month: 'October' },
      zen: { legs: EKIDEN_COURSES.zen.distances.length, totalKm: 106.8, month: 'Early November' },
      hak: { legs: EKIDEN_COURSES.hak.distances.length, totalKm: 217.1, dates: 'Jan 2-3 (Out 1-5, Back 6-10)' }
    },
    verifiedRankingsByScope: {
      waseda5000Alltime: comp.filter(r => r.scope === 'schoolRankLabel').map(r => ({ name: officialAthleteName(r.name), rank: r.rank, asOf: r.asOf })),
      student2026Season5000_notAlltime: comp.filter(r => r.scope === 'studentSeasonLabel').map(r => ({ name: officialAthleteName(r.name), rank: r.rank, asOf: r.asOf })),
      worldAthleticsPoints_notPbRank: waTop
    },
    schoolRecordsMenLongDistance: schoolRecs,
    schedule: upcomingSchedule,
    latestLongDistanceDiariesMetadataOnly: latestDiaries,
    ...(context ? { pageContext: context } : {})
  };
}

export function capFactsForProxy(facts, maxChars = 8500) {
  if (!facts || typeof facts !== 'object') return {};
  if (JSON.stringify(facts).length <= maxChars) return facts;
  const copy = { ...facts };
  for (const dropKey of ['latestLongDistanceDiariesMetadataOnly', 'schoolRecordsMenLongDistance', 'notablePublicOB', 'top10000ActiveMenPbSnapshot', 'schedule', 'ekidenCourses']) {
    if (dropKey in copy) {
      delete copy[dropKey];
      if (JSON.stringify(copy).length <= maxChars) return copy;
    }
  }
  if (copy.byGrade) {
    const slim = {};
    for (const [k, v] of Object.entries(copy.byGrade)) {
      slim[k] = { count: v.count, leaders: (v.leaders || []).slice(0, 3) };
    }
    copy.byGrade = slim;
  }
  return copy;
}

function detectGradeFilter(query) {
  if (/一年级|一年級|1年|大一|新人|ルーキー/.test(query)) return 1;
  if (/二年级|二年級|2年|大二/.test(query)) return 2;
  if (/三年级|三年級|3年|大三/.test(query)) return 3;
  if (/四年级|四年級|4年|大四/.test(query)) return 4;
  if (/\bOB\b|毕业|畢業|卒業|校友/i.test(query)) return 'OB';
  return null;
}

function detectTimeThreshold(query) {
  // e.g. "5000m 13分30", "13:30以内", "28分台", "10000m 28分30", "61分"
  const ev = detectEvent(query);
  const mmss = /(\d{1,2})\s*[:分]\s*(\d{2})/.exec(query);
  if (mmss) {
    const mins = Number(mmss[1]);
    const secs = Number(mmss[2]);
    const total = mins * 60 + secs;
    if (ev === '5000m' || (!ev && mins >= 12 && mins <= 15)) return { event: '5000m', field: 'pb5000', maxSec: total, label: `${mins}:${String(secs).padStart(2, '0')}` };
    if (ev === '10000m' || (!ev && mins >= 27 && mins <= 31)) return { event: '10000m', field: 'pb10000', maxSec: total, label: `${mins}:${String(secs).padStart(2, '0')}` };
    if (ev === '1500m' || (!ev && mins >= 3 && mins <= 4)) return { event: '1500m', field: 'pb1500', maxSec: total, label: `${mins}:${String(secs).padStart(2, '0')}` };
  }
  const bucket = /(13|14|27|28|29|60|61|62)\s*分[台臺以内內下]/.exec(query);
  if (bucket) {
    const m = Number(bucket[1]);
    if (m === 13 || m === 14) return { event: '5000m', field: 'pb5000', maxSec: (m + 1) * 60 - 0.01, label: `${m}分台` };
    if (m >= 27 && m <= 29) return { event: '10000m', field: 'pb10000', maxSec: (m + 1) * 60 - 0.01, label: `${m}分台` };
    if (m >= 60 && m <= 62) return { event: 'ハーフマラソン', field: 'pbHalf', maxSec: (m + 1) * 60 - 0.01, label: `${m}分台` };
  }
  return null;
}

function buildEkidenGuideResponse(query, context, lang) {
  const L = LABELS[lang];
  const digest = buildPublicSiteDigest(query, context, lang);
  const answer = lang === 'ja'
    ? [
        '大学三大駅伝の概要（早稲田の2026年成績を含む）：',
        '• 出雲駅伝（10月・6区／45.1km）：スピード重視の短期決戦。2026年は早稲田が 2:05:56 で優勝。',
        '• 全日本大学駅伝（11月第1日曜・8区／106.8km）：後半7区・8区の長距離区間が鍵。2026年は早稲田が 5:03:31 で優勝。',
        '• 箱根駅伝（1月2–3日・10区／217.1km）：往路5区山登り・復路6区山下りと10位以内のシード権争いが見どころ。2026年は総合4位（10:44:29）。',
        '• 同一シーズンに3大会すべて優勝することを「三冠」と呼びます。'
      ].join('\n')
    : lang === 'zh'
      ? [
          '日本大学三大驿传概览（附早稻田 2026 战绩）：',
          '• 出云驿传（10月 · 6区 / 45.1km）：距离最短、节奏最快的速度战。2026 年早稻田 2:05:56 夺冠。',
          '• 全日本大学驿传（11月首个周日 · 8区 / 106.8km）：后半程 7 区 17.6km 与 8 区 19.7km 决定胜负。2026 年早稻田 5:03:31 夺冠。',
          '• 箱根驿传（1月2–3日 · 10区 / 217.1km）：往路 5 区上山、复路 6 区下山以及前 10 名种子权是核心看点。2026 年早稻田综合第 4（10:44:29）。',
          '• 同一赛季包揽三项冠军称为「大学驿传三冠」。'
        ].join('\n')
      : [
          '日本大學三大驛傳概覽（附早稻田 2026 戰績）：',
          '• 出雲驛傳（10月 · 6區 / 45.1km）：距離最短、節奏最快的速度戰。2026 年早稻田 2:05:56 奪冠。',
          '• 全日本大學驛傳（11月首個週日 · 8區 / 106.8km）：後半程 7 區 17.6km 與 8 區 19.7km 決定勝負。2026 年早稻田 5:03:31 奪冠。',
          '• 箱根驛傳（1月2–3日 · 10區 / 217.1km）：往路 5 區上山、復路 6 區下山以及前 10 名種子權是核心看點。2026 年早稻田綜合第 4（10:44:29）。',
          '• 同一賽季包攬三項冠軍稱為「大學驛傳三冠」。'
        ].join('\n');

  return {
    mode: 'local',
    intent: 'guide',
    lang,
    title: lang === 'ja' ? '三大駅伝ガイド' : lang === 'zh' ? '三大驿传观赛指南' : '三大驛傳觀賽指南',
    answer,
    highlights: [
      { label: L.races.izu, value: '6区 · 45.1km (2026 #1)' },
      { label: L.races.zen, value: '8区 · 106.8km (2026 #1)' },
      { label: L.races.hak, value: '10区 · 217.1km (2026 #4)' }
    ],
    switches: [
      { label: `2026 ${L.races.izu}`, query: `2026 ${L.races.izu}` },
      { label: `2026 ${L.races.zen}`, query: `2026 ${L.races.zen}` },
      { label: `2026 ${L.races.hak}`, query: `2026 ${L.races.hak}` }
    ],
    links: [
      { label: `${L.races.izu} ${L.courseMap}`, href: '#ekiden/izu', external: false },
      { label: `${L.races.zen} ${L.courseMap}`, href: '#ekiden/zen', external: false },
      { label: `${L.races.hak} ${L.courseMap}`, href: '#ekiden/hak', external: false },
      { label: lang === 'ja' ? 'データの見方' : '数据说明', href: '#guide', external: false }
    ],
    scopeNote: '',
    factsForLlm: capFactsForProxy({ ...digest, intent: 'ekiden_guide' })
  };
}

function buildTeamOverviewResponse(query, context, lang) {
  const L = LABELS[lang];
  const digest = buildPublicSiteDigest(query, context, lang);

  // Explicit guard for queries about unannounced / admin-only 2027 incoming recruits
  if (/2027\s*(?:年度)?(?:新入生|新生|入部|入学|入學|4[位名个個]|私有|草稿|recruit)/i.test(query)) {
    const answer = lang === 'ja'
      ? '公開版AIアシスタントは、公式サイト等で公開済みの現役部員・OB記録のみを参照します。未公開の2027年度新入生下書きは物理的に隔離されており参照対象外です。'
      : lang === 'zh'
        ? '公开版 AI 资料助手仅检索已公开的现役选手与公开档案，未公开的 2027 级新生内部资料已物理隔离，不在检索范围内。'
        : '公開版 AI 資料助手僅檢索已公開的現役選手與公開檔案，未公開的 2027 級新生內部資料已物理隔離，不在檢索範圍內。';
    return {
      mode: 'local',
      intent: 'overview',
      lang,
      title: lang === 'ja' ? '公開データの範囲について' : lang === 'zh' ? '公开数据范围说明' : '公開資料範圍說明',
      answer,
      highlights: [],
      switches: [
        { label: lang === 'ja' ? '現役1年生の主力' : lang === 'zh' ? '现役一年级主力' : '現役一年級主力', query: lang === 'ja' ? '1年生 主力' : '现役一年级主力' },
        { label: lang === 'ja' ? '2026年 戦力概要' : lang === 'zh' ? '早稻田主力阵容' : '早稻田主力陣容', query: lang === 'ja' ? '早稲田 戦力' : '早稻田主力阵容' }
      ],
      links: [{ label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false }],
      scopeNote: L.pbSnapshotNote,
      factsForLlm: { intent: 'public_scope_boundary', private2027RecruitsExcluded: true, dataSnapshot: DATA_SNAPSHOT, activeLongDistanceCounts: digest.activeLongDistanceCounts }
    };
  }

  // Performance threshold filter (e.g. "5000m 跑进 13分30", "10000m 28分台")
  const threshold = detectTimeThreshold(query);
  if (threshold) {
    const matched = athletes()
      .filter(a => a[threshold.field] && !a.graduation_year && parseTime(a[threshold.field]) <= threshold.maxSec)
      .sort((a, b) => parseTime(a[threshold.field]) - parseTime(b[threshold.field]));
    const lines = [lang === 'ja'
      ? `【現役PBスナップショット：${threshold.event} ${threshold.label}以内（${matched.length}名）】`
      : lang === 'zh'
        ? `【现役 PB 快照筛选：${threshold.event} ${threshold.label} 以内（共 ${matched.length} 人）】`
        : `【現役 PB 快照篩選：${threshold.event} ${threshold.label} 以內（共 ${matched.length} 人）】`];
    for (const a of matched.slice(0, 12)) {
      lines.push(`• ${officialAthleteName(a.name)}（${athleteBadge(a, lang)}）: ${a[threshold.field]}`);
    }
    if (!matched.length) {
      lines.push(lang === 'ja' ? '該当する現役選手の公開PBは収録されていません。' : lang === 'zh' ? '公开快照中暂无达到该标准的现役选手。' : '公開快照中暫無達到該標準的現役選手。');
    }
    return {
      mode: 'local',
      intent: 'overview',
      lang,
      title: `${threshold.event} ${threshold.label}`,
      answer: lines.join('\n'),
      highlights: matched.slice(0, 5).map(a => ({ label: officialAthleteName(a.name), value: a[threshold.field] })),
      switches: matched.slice(0, 4).map(a => ({ label: officialAthleteName(a.name), query: officialAthleteName(a.name) })),
      links: [{ label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false }],
      scopeNote: L.pbSnapshotNote,
      factsForLlm: capFactsForProxy({
        intent: 'threshold_filter',
        threshold,
        matchedActiveAthletes: matched.map(compactAthleteSummary),
        dataSnapshot: DATA_SNAPSHOT
      })
    };
  }

  // Honors / Leg winners query (e.g. "谁拿过区间赏", "2026 区间新")
  if (/区間賞|区间赏|區間賞|区間新|区间新|區間新|日本人最高|夺冠|奪冠|優勝|三冠/.test(query) && !detectGradeFilter(query)) {
    const yearFilter = detectYear(query, ekiden());
    const honorRows = [];
    for (const r of ekiden().filter(x => x.year >= 2024 && (!yearFilter || x.year === yearFilter))) {
      for (const leg of r.legs || []) {
        const hs = legHonors(r, leg);
        if (hs.length) {
          honorRows.push({
            year: r.year,
            race: r.race,
            leg: leg.leg,
            name: officialAthleteName(leg.name),
            time: leg.time,
            rank: leg.rank,
            honors: hs.map(h => h.kind)
          });
        }
      }
    }
    const lines = [lang === 'ja' ? '【近年の三大駅伝 区間賞・区間新・主要栄誉】' : lang === 'zh' ? '【近年三大驿传区间赏与区间新纪录汇总】' : '【近年三大驛傳區間賞與區間新紀錄彙總】'];
    for (const h of honorRows.slice(0, 12)) {
      const tag = h.honors.map(k => L.honors[k] || k).join('・');
      lines.push(`• ${h.year} ${L.races[h.race]} ${h.leg}${lang === 'ja' ? '区' : lang === 'zh' ? '区' : '區'} ${h.name}: ${h.time} [${tag}]`);
    }
    return {
      mode: 'local',
      intent: 'overview',
      lang,
      title: lang === 'ja' ? '三大駅伝 区間賞・区間新' : lang === 'zh' ? '三大驿传区间赏与区间新纪录' : '三大驛傳區間賞與區間新紀錄',
      answer: lines.join('\n'),
      highlights: honorRows.slice(0, 5).map(h => ({ label: `${h.year} ${L.races[h.race]} ${h.leg}区`, value: `${h.name} ${h.time}` })),
      switches: [
        { label: `2026 ${L.races.izu}`, query: `2026 ${L.races.izu}` },
        { label: `2026 ${L.races.zen}`, query: `2026 ${L.races.zen}` },
        { label: `2026 ${L.races.hak}`, query: `2026 ${L.races.hak}` }
      ],
      links: [{ label: L.archiveEkiden, href: '#archive', external: false }],
      scopeNote: '',
      factsForLlm: capFactsForProxy({ ...digest, intent: 'ekiden_honors_summary', honorRows })
    };
  }

  // Grade-specific overview (e.g. "一年级主力", "四年级有哪些人", "OB有哪些")
  const grade = detectGradeFilter(query);
  if (grade) {
    const rows = grade === 'OB'
      ? athletes().filter(a => a.graduation_year).sort((a, b) => parseTime(a.pb5000) - parseTime(b.pb5000))
      : athletes().filter(a => a.block === '長距離' && !a.graduation_year && Number(a.grade) === grade)
          .sort((a, b) => parseTime(a.pb5000) - parseTime(b.pb5000) || parseTime(a.pb10000) - parseTime(b.pb10000));
    const gradeLabel = grade === 'OB' ? 'OB' : L.grade(grade);
    const lines = [lang === 'ja'
      ? `【早稲田 長距離 ${gradeLabel}（公開収録 ${rows.length}名）】`
      : lang === 'zh'
        ? `【早稻田长距离组 ${gradeLabel}（公开收录 ${rows.length} 人）】`
        : `【早稻田長距離組 ${gradeLabel}（公開收錄 ${rows.length} 人）】`];
    for (const a of rows.slice(0, 10)) {
      lines.push(`• ${officialAthleteName(a.name)}: ${formatPbSummary(a, lang)}`);
    }
    return {
      mode: 'local',
      intent: 'overview',
      lang,
      title: `${lang === 'ja' ? '長距離ブロック' : lang === 'zh' ? '早稻田长距离组' : '早稻田長距離組'} · ${gradeLabel}`,
      answer: lines.join('\n'),
      highlights: rows.slice(0, 5).map(a => ({ label: officialAthleteName(a.name), value: a.pb5000 || a.pb10000 || a.pb1500 || '—' })),
      switches: rows.slice(0, 4).map(a => ({ label: officialAthleteName(a.name), query: officialAthleteName(a.name) })),
      links: [{ label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false }],
      scopeNote: L.pbSnapshotNote,
      factsForLlm: capFactsForProxy({
        ...digest,
        intent: 'grade_overview',
        selectedGrade: grade,
        selectedGradeAthletes: rows.map(compactAthleteSummary)
      })
    };
  }

  // General team / season / lineup overview
  const top5k = digest.top5000ActiveMenPbSnapshot.slice(0, 5);
  const lines = lang === 'ja'
    ? [
        `早稲田大学競走部 長距離ブロック 公開データ概要（現役長距離 ${digest.activeLongDistanceCounts.total}名）：`,
        '• 2026年三大駅伝：出雲 1位（2:05:56）、全日本 1位（5:03:31）、箱根 4位（10:44:29）。',
        `• 現役男子5000m PB上位（スナップショット）：${top5k.map(a => `${a.name} ${a.pb5000}`).join('、')}。`
      ]
    : lang === 'zh'
      ? [
          `早稻田大学竞走部长距离组公开概况（现役长距离 ${digest.activeLongDistanceCounts.total} 人）：`,
          '• 2026 三大驿传战绩：出云第 1（2:05:56）、全日本第 1（5:03:31）、箱根第 4（10:44:29）。',
          `• 现役男子 5000m PB 快照前列：${top5k.map(a => `${a.name} ${a.pb5000}`).join('、')}。`
        ]
      : [
          `早稻田大學競走部長距離組公開概況（現役長距離 ${digest.activeLongDistanceCounts.total} 人）：`,
          '• 2026 三大驛傳戰績：出雲第 1（2:05:56）、全日本第 1（5:03:31）、箱根第 4（10:44:29）。',
          `• 現役男子 5000m PB 快照前列：${top5k.map(a => `${a.name} ${a.pb5000}`).join('、')}。`
        ];

  return {
    mode: 'local',
    intent: 'overview',
    lang,
    title: lang === 'ja' ? '早稲田長距離 戦力・実績概要' : lang === 'zh' ? '早稻田长距离阵容与赛季概况' : '早稻田長距離陣容與賽季概況',
    answer: lines.join('\n'),
    highlights: [
      { label: `2026 ${L.races.izu}`, value: '#1 · 2:05:56' },
      { label: `2026 ${L.races.zen}`, value: '#1 · 5:03:31' },
      { label: `2026 ${L.races.hak}`, value: '#4 · 10:44:29' }
    ],
    switches: top5k.slice(0, 4).map(a => ({ label: a.name, query: a.name })),
    links: [
      { label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false },
      { label: L.archiveEkiden, href: '#archive', external: false },
      { label: L.scheduleLink, href: '#schedule', external: false }
    ],
    scopeNote: `${L.pbSnapshotNote} ${L.rankingScopesNote}`,
    factsForLlm: capFactsForProxy({ ...digest, intent: 'team_overview' })
  };
}

export async function retrieveFacts(rawQuery, options = {}) {
  const lang = normalizeLang(options.lang);
  const query = String(rawQuery || '').trim();
  if (!isCatalogReady()) {
    await ensureCatalog().catch(() => {});
  }
  const context = resolvePublicContext(options.route) || (options.context?.kind ? options.context : null);
  const L = LABELS[lang];

  if (!query) {
    return {
      mode: 'local',
      intent: 'fallback',
      lang,
      title: L.notFoundTitle,
      answer: L.notFoundBody,
      highlights: [],
      switches: [],
      links: [],
      scopeNote: '',
      factsForLlm: { intent: 'empty' }
    };
  }

  const flags = detectIntentFlags(query);
  const { exact, ambiguous } = findAthleteMatches(query);

  // 1. Strict surname disambiguation takes precedence whenever an ambiguous surname is asked!
  if (ambiguous.length) {
    return buildDisambiguationResponse(ambiguous[0], query, exact, flags, lang);
  }

  // 2. Two-athlete head-to-head comparison
  if (exact.length >= 2) {
    return buildCompareResponse(exact[0], exact[1], lang);
  }
  if (exact.length === 1 && flags.hasCompare && context?.kind === 'athlete') {
    const ctxRow = athlete(context.canonicalName || context.name);
    if (ctxRow && athleteKey(ctxRow.name) !== exact[0].key) {
      const ctxItem = {
        row: ctxRow,
        display: officialAthleteName(ctxRow.name),
        key: athleteKey(ctxRow.name)
      };
      return buildCompareResponse(ctxItem, exact[0], lang);
    }
  }

  // 3. Explicit single-athlete match
  if (exact.length === 1) {
    return buildAthleteResponse(exact[0], flags, lang);
  }

  // 4. Contextual public athlete page query (e.g. "他的PB", "近况", "三大驿传", "日记")
  // Strictly excluded on ?recruit= because resolvePublicContext returns null.
  if (context?.kind === 'athlete' && !flags.hasSchedule && !flags.hasSchoolRecord && !detectYear(query)) {
    const contextualCue = flags.hasPb || flags.hasRecent || flags.hasEkiden || flags.hasDiary || flags.hasWorldRank || flags.hasAlltime || flags.hasStudentSeason ||
      /他|她|这位|這位|この選手|本人|档案|檔案|プロフィール|成绩|成績|記録|战绩|戰績|特点|特點|强项|強項|表现|表現|分析|怎么|怎麼/.test(query);
    if (contextualCue) {
      const ctxRow = athlete(context.canonicalName || context.name);
      if (ctxRow) {
        return buildAthleteResponse({
          row: ctxRow,
          display: officialAthleteName(ctxRow.name),
          key: athleteKey(ctxRow.name)
        }, flags, lang);
      }
    }
  }

  // 5. Explicit guard for 2027 incoming/private recruit queries (physical isolation)
  if (/2027\s*(?:年度)?(?:新入生|新生|入部|入学|入學|4[位名个個]|私有|草稿|recruit)/i.test(query)) {
    return buildTeamOverviewResponse(query, context, lang);
  }

  // 6. Schedule queries (check before ekiden when schedule keywords are explicit e.g. "2027 箱根 赛程")
  if (flags.hasSchedule) {
    return buildScheduleResponse(query, lang);
  }

  // 7. Club diary list query (verified 長距離ブロック links only)
  if (flags.hasDiary) {
    return buildDiaryListResponse(lang);
  }

  // 8. Beginner / Three Major Ekiden viewing guide & differences (do not intercept ranking-scope glossary queries)
  const hasRankingCue = flags.hasWorldRank || flags.hasStudentSeason || flags.hasSchoolRecord || flags.hasAlltime || flags.hasRankingGeneric;
  if (
    !hasRankingCue &&
    !detectYear(query) &&
    !detectLeg(query) &&
    (/第一次看|观赛|觀賽|観戦|入门|入門|什么是三冠|什麼是三冠|三冠とは|シード|种子权|種子權/.test(query) ||
      (/怎么看|怎麼看|区别|區別|違い/.test(query) && /三大|驿传|驛傳|駅伝|箱根|出云|出雲|全日本/.test(query)))
  ) {
    return buildEkidenGuideResponse(query, context, lang);
  }

  // 9. Threshold / grade / lineup / honors / team-overview open questions
  if (
    !flags.hasSchoolRecord &&
    !flags.hasAlltime &&
    !flags.hasStudentSeason &&
    !flags.hasWorldRank &&
    (detectTimeThreshold(query) ||
      detectGradeFilter(query) ||
      /主力|阵容|陣容|战力|戰力|戦力|王牌|エース|注目|亮点|亮點|优势|優勢|隐忧|隱憂|表现如何|表現如何|怎么样|怎麼樣|三冠|区间赏|區間賞|区間賞|谁最快|誰最快|谁最强|誰最強|总结|總結|まとめ|概况|概況|展望|机会|機會/.test(query))
  ) {
    return buildTeamOverviewResponse(query, context, lang);
  }

  // 10. Three Major Ekiden by year/race/leg or section records
  if (flags.hasEkiden || flags.hasSectionRecord || detectRace(query, null) || detectLeg(query)) {
    const ekidenResp = buildEkidenResponse(query, context, flags, lang);
    if (ekidenResp) return ekidenResp;
  }

  // 11. Rankings & strict scope separation
  if (flags.hasWorldRank || flags.hasStudentSeason || flags.hasSchoolRecord || flags.hasAlltime || flags.hasRankingGeneric || flags.hasPb) {
    const rankResp = buildRankingResponse(query, flags, lang);
    if (rankResp) return rankResp;
  }

  // 12. Year-only query (e.g. "2026") -> Three Major Ekiden summary for that year
  if (detectYear(query)) {
    const ekidenResp = buildEkidenResponse(query, context, flags, lang);
    if (ekidenResp) return ekidenResp;
  }

  // 13. Open-ended fallback: attach a rich, capped public site fact digest so optional Gemini proxy
  // can answer free-form questions naturally while staying strictly grounded in public data.
  const digest = buildPublicSiteDigest(query, context, lang);
  return {
    mode: 'local',
    intent: 'fallback',
    lang,
    title: L.notFoundTitle,
    answer: L.notFoundBody,
    highlights: [],
    switches: [
      { label: lang === 'ja' ? '鈴木（同姓確認）' : '铃木（同姓区分）', query: lang === 'ja' ? '鈴木' : '铃木' },
      { label: lang === 'ja' ? '2026 箱根 4区' : '2026 箱根 4区', query: '2026 箱根 4区' },
      { label: lang === 'ja' ? '早稲田 戦力概要' : '早稻田主力阵容', query: lang === 'ja' ? '早稲田 戦力概要' : '早稻田主力阵容' },
      { label: lang === 'ja' ? '5000m 長距離歴代' : '5000m 长距离历代榜', query: lang === 'ja' ? '5000m 長距離歴代' : '5000m 长距离历代榜' }
    ],
    links: [
      { label: lang === 'ja' ? '選手一覧' : '选手一览', href: '#athletes', external: false },
      { label: L.archiveEkiden, href: '#archive', external: false },
      { label: L.scheduleLink, href: '#schedule', external: false }
    ],
    scopeNote: '',
    factsForLlm: capFactsForProxy({ ...digest, intent: 'open_public_query' })
  };
}

export function resolveEndpoint(explicitEndpoint) {
  const raw = String(explicitEndpoint ?? AI_ASSISTANT_ENDPOINT ?? '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return u.href;
  } catch {
    return '';
  }
}

export async function askAssistant(query, options = {}) {
  const localPack = await retrieveFacts(query, options);
  const endpoint = resolveEndpoint(options.endpoint);

  // Pure local mode when no HTTPS proxy is configured, or for strict surname disambiguation
  // (deterministic local disambiguation prevents any LLM from mixing same-surname athletes).
  if (!endpoint || localPack.intent === 'disambiguate') {
    return localPack;
  }

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ...localPack, fallbackReason: 'unavailable' };
  }

  const history = Array.isArray(options.history)
    ? options.history.slice(-4).map(item => ({
        role: item.role === 'assistant' ? 'assistant' : 'user',
        content: String(item.content || '').slice(0, 300)
      }))
    : [];

  const cappedFacts = capFactsForProxy(localPack.factsForLlm, 8500);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: String(query || '').slice(0, 300),
        lang: localPack.lang,
        context: resolvePublicContext(options.route),
        history,
        facts: cappedFacts
      }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(options.timeoutMs || 12000)
        : undefined
    });

    if (response.status === 429) {
      return { ...localPack, mode: 'local', fallbackReason: 'rateLimit' };
    }
    if (!response.ok) {
      return { ...localPack, mode: 'local', fallbackReason: 'unavailable' };
    }
    const payload = await response.json();
    const remoteAnswer = typeof payload?.answer === 'string' ? payload.answer.trim() : '';
    if (!remoteAnswer) {
      return { ...localPack, mode: 'local', fallbackReason: 'unavailable' };
    }
    return {
      ...localPack,
      mode: 'remote',
      answer: remoteAnswer,
      localAnswer: localPack.answer,
      model: typeof payload.model === 'string' ? payload.model : ''
    };
  } catch {
    return { ...localPack, mode: 'local', fallbackReason: 'unavailable' };
  }
}
