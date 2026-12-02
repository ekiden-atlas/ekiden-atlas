// Display translations only. The imported labels, source links and record keys stay searchable.
// Standard athletics categories such as U20 and measurement units retain their event notation.
const meetLabels = new Map([
  ["Hong Kong Association of Athletics Affiliates Hong Kong Athletics Series 2023 - Series ２", "香港陸上競技シリーズ2023 第2戦"],
  ["TOKOROZAWAゲームズSpring 2023(1日目)", "所沢ゲームズ春季大会2023（1日目）"],
  ["TOKOROZAWAゲームズSpring 2023(2日目)", "所沢ゲームズ春季大会2023（2日目）"],
  ["2023日本学生陸上競技個人選手権大会兼FISUワールドユニバーシティーゲームズ(成都)日本代表選手選考競技会", "2023日本学生陸上競技個人選手権大会 兼 ワールドユニバーシティーゲームズ（成都）日本代表選考競技会"],
  ["FISUワールドユニバーシティゲームズ", "ワールドユニバーシティゲームズ"],
  ["Meeting International d’Athletisme de la Province de Liege", "リエージュ国際陸上競技大会"],
  ["KBC NACHT Heusden-Zolder(De Veen)", "ヒュースデン＝ゾルダー国際陸上競技大会"],
  ["第11回wttk・田園クラブ中距離記録挑戦会", "第11回ダブリューティーティーケー・田園クラブ中距離記録挑戦会"],
  ["日本グランプリシリーズ グレード1 yogiboアスレチックチャレンジカップ2023", "日本グランプリシリーズ グレード1 ヨギボーアスレチックチャレンジカップ2023"],
  ["Birell 10K Race 2023", "ビレル10kmロードレース2023"],
  ["Copenhagen Half Marathon 2023", "コペンハーゲンハーフマラソン2023"],
  ["日本グランプリシリーズ グレード3 リポビタンSports MIDDLE DISTANCE CIRCUIT in TOKYO2023", "日本グランプリシリーズ グレード3 リポビタンスポーツ ミドルディスタンスサーキット東京2023"],
  ["第12回 wttk・田園クラブ中距離記録挑戦会", "第12回ダブリューティーティーケー・田園クラブ中距離記録挑戦会"],
  ["东京马拉松", "東京マラソン"],
  ["Tokyo Road Race", "東京ロードレース"],
  ["关东IC", "関東学生陸上競技対校選手権大会"],
  ["B.A.A. 10K", "ボストン・アスレチック・アソシエーション10km"],
  ["丸龟半程马拉松", "香川丸亀国際ハーフマラソン"],
  ["Fukuoka Ohori Road Running", "福岡大濠ロードランニング"],
  ["日体大竞技会", "日本体育大学競技会"],
  ["Spring Trial in Waseda", "スプリングトライアル・イン・早稲田"],
  ["六大学对校", "東京六大学対校陸上競技大会"],
  ["延冈GGN", "ゴールデンゲームズ・イン・のべおか"],
  ["日本IC", "日本学生陸上競技対校選手権大会"],
  ["日本选手权", "日本陸上競技選手権大会"],
  ["北联千岁站", "ホクレン・ディスタンスチャレンジ 千歳大会"],
  ["GINZA MILE", "銀座マイル"],
  ["全国大学对校男女混合驿传", "全国大学対校男女混合駅伝競走大会"],
  ["ADELAIDE INVITATIONAL", "アデレード・インビテーショナル"],
  ["金栗纪念GP", "金栗記念選抜陸上中長距離大会（グランプリ）"],
  ["MDC FINAL supported by On", "ミドルディスタンス・サーキット ファイナル（オン協賛）"],
  ["日本グランプリシリーズ MDC GP", "日本グランプリシリーズ ミドルディスタンス・サーキット"],
  ["第19回wttk・田園クラブ中距離記録挑戦会", "第19回ダブリューティーティーケー・田園クラブ中距離記録挑戦会"],
  ["第20回wttk・田園クラブ中距離記録挑戦会", "第20回ダブリューティーティーケー・田園クラブ中距離記録挑戦会"],
  ["第1回東京大学・wttk田園中距離記録挑戦会", "第1回東京大学・ダブリューティーティーケー田園中距離記録挑戦会"],
  ["MDC", "ミドルディスタンス・サーキット"],
  ["U23亚洲锦标赛", "U23アジア陸上競技選手権大会"],
  ["Maurie Plant Meet Melbourne", "モーリー・プラント・ミート（メルボルン）"],
  ["金栗纪念", "金栗記念選抜陸上中長距離大会"],
  ["Tokyo : Speed : Race", "トウキョウ・スピード・レース"],
  ["U20亚洲锦标赛", "U20アジア陸上競技選手権大会"],
  ["U20世界锦标赛", "U20世界陸上競技選手権大会"],
  ["北陆长距离挑战赛千岁站", "ホクレン・ディスタンスチャレンジ 千歳大会"],
  ["唐津10英里路跑", "唐津10マイルロードレース"],
  ["栃木县群市町对抗驿传", "栃木県郡市町対抗駅伝競走大会"],
  ["早大竞技会", "早稲田大学競技会"],
  ["第3回早稻田大学竞技会", "第3回早稲田大学競技会"],
  ["The Road of WASEDA（第4回早稻田大学竞技会）", "第4回早稲田大学競技会（ザ・ロード・オブ・早稲田）"],
  ["第5回早稻田大学竞技会", "第5回早稲田大学競技会"],
  ["第38回出云全日本大学选拔驿传", "第38回出雲全日本大学選抜駅伝競走"],
  ["第58回全日本大学驿传", "第58回全日本大学駅伝対校選手権大会"],
  ["Zevenheuvelenloop（Seven Hills Run）", "ナイメーヘン15kmロードレース（セブンヒルズラン）"],
  ["第253回东海大学长距离竞技会", "第253回東海大学長距離競技会"],
  ["第333回日体大长距离竞技会", "第333回日本体育大学長距離競技会"],
  ["第102回箱根驿传", "第102回東京箱根間往復大学駅伝競走"],
  ["TOKOROZAWAゲームズ2024", "所沢ゲームズ2024"],
  ["令和6年 313回日本体育大学長距離競技会 兼 第8回NITTAIDAI Challenge Games", "令和6年 313回日本体育大学長距離競技会 兼 第8回日体大チャレンジゲームズ"],
  ["第314回日本体育大学長距離競技会 兼 第9回NITTAIDAI Challenge Games", "第314回日本体育大学長距離競技会 兼 第9回日体大チャレンジゲームズ"],
  ["東京ニューイヤーハーフマラソン2025（第25回ハイ テクハーフマラソン）", "東京ニューイヤーハーフマラソン2025（第25回ハイテクハーフマラソン）"],
  ["令和７年321回日本体育大学長距離競技会 兼 第15回NITTAIDAI Challenge Games", "令和7年321回日本体育大学長距離競技会 兼 第15回日体大チャレンジゲームズ"],
  ["令和7年 第322回日本体育大学長距離競技会 兼 第16回NITTAIDAI Challenge Games", "令和7年 第322回日本体育大学長距離競技会 兼 第16回日体大チャレンジゲームズ"],
  ["令和7年第325回日本体育大学長距離競技会 兼 第19回NITTAIDAI Challenge Games", "令和7年第325回日本体育大学長距離競技会 兼 第19回日体大チャレンジゲームズ"],
  ["令和7年第324回日本体育大学長距離競技会 兼 第18回NITTAIDAI Challenge Games", "令和7年第324回日本体育大学長距離競技会 兼 第18回日体大チャレンジゲームズ"],
  ["第107回日本陸上競技選手権大会・クロスカントリー競 走 第39回U20日本陸上競技選手権大会・クロスカントリー競走 兼 ベオグラード2024世界クロスカントリー選手権大会日本代表選 手選考会", "第107回日本陸上競技選手権大会・クロスカントリー競走 第39回U20日本陸上競技選手権大会・クロスカントリー競走 兼 ベオグラード2024世界クロスカントリー選手権大会日本代表選手選考会"],
  ["令和６年318回日本体育大学長距離競技会 兼 第13回NITTAIDAI Challenge Games", "令和6年318回日本体育大学長距離競技会 兼 第13回日体大チャレンジゲームズ"],
  ["大阪マラソン2025〜OSAKA MARATHON2025〜 兼 ジャパンマラソンチャンピオンシップシリーズ・男子G1/女子G2 兼 東京2025世界陸上競技選手権大会 日本代表選手選考競技会（男子）", "大阪マラソン2025 兼 ジャパンマラソンチャンピオンシップシリーズ・男子G1/女子G2 兼 東京2025世界陸上競技選手権大会 日本代表選手選考競技会（男子）"],
  ["第2回Saiki 3000m Trial", "第2回佐伯3000mトライアル"],
  ["第38回士别半程马拉松", "第38回士別ハーフマラソン"],
  ["日本グランプリシリーズ第6戦延岡大会グレード3 第35回ゴールデンゲームズinのべおか大会", "日本グランプリシリーズ第6戦延岡大会グレード3 第35回ゴールデンゲームズ・イン・のべおか大会"],
  ["第３１７回日本体育大学長距離競技会 兼 第１２回NITTAIDAI Challenge Games", "第317回日本体育大学長距離競技会 兼 第12回日体大チャレンジゲームズ"],
  ["令和７年320回日本体育大学長距離競技会 兼 第14回NITTAIDAI Challenge Games", "令和7年320回日本体育大学長距離競技会 兼 第14回日体大チャレンジゲームズ"],
  ["巴黎奥运会", "パリオリンピック"],
  ["瓦伦西亚马拉松", "バレンシアマラソン"],
  ["日本グランプリシリーズ第11戦 グレード3 On Track Nights：MDC", "日本グランプリシリーズ第11戦 グレード3 オン・トラック・ナイツ：ミドルディスタンス・サーキット"],
  ["箱根驿传 · 第101回", "第101回東京箱根間往復大学駅伝競走"],
  ["出云驿传 · 第37回", "第37回出雲全日本大学選抜駅伝競走"],
  ["全日本大学驿传 · 第57回", "第57回全日本大学駅伝対校選手権大会"],
  ["丸龟国际半马 / 日本学生半马", "香川丸亀国際ハーフマラソン／日本学生ハーフマラソン選手権大会"],
  ["立川 City Half Marathon", "立川シティハーフマラソン"],
  ["东京六大学对校田径赛", "東京六大学対校陸上競技大会"],
  ["日本学生个人锦标赛", "日本学生陸上競技個人選手権大会"],
  ["关东学生锦标赛（关东IC）", "関東学生陸上競技対校選手権大会"],
  ["日本学生锦标赛（日本IC）", "日本学生陸上競技対校選手権大会"],
  ["日本田径锦标赛", "日本陸上競技選手権大会"],
  ["2025 田径赛 · 早稻田校纪录", "2025年陸上競技・早稲田大学記録"],
  ["FISU 世界大学生运动会", "ワールドユニバーシティゲームズ"],
  ["上尾 City Half Marathon", "上尾シティハーフマラソン"],
  ["日体大长距离记录会（第325回）", "第325回日本体育大学長距離競技会"],
  ["早稻田大学竞技会（第7回）", "第7回早稲田大学競技会"],
  ["关东 IC 3000mSC", "関東学生陸上競技対校選手権大会"],
  ["日本田径锦标赛 3000mSC", "日本陸上競技選手権大会"],
  ["U23 亚洲锦标赛 3000mSC", "U23アジア陸上競技選手権大会"],
  ["日本学生锦标赛 3000mSC", "日本学生陸上競技対校選手権大会"],
  ["World Athletics Cross Country Championships Belgrade 24", "ベオグラード2024世界クロスカントリー選手権大会"],
]);

export function meetLabel(value) {
  return meetLabels.get(value) ?? String(value??'')
    .replace(/NITTAIDAI Challenge Games/gi,'日体大チャレンジゲームズ')
    .replace(/(\d+)st 日体大チャレンジゲームズ/g,'第$1回日体大チャレンジゲームズ')
    .replace(/^The Road of WASEDA$/i,'ザ・ロード・オブ・早稲田')
    .replace(/^トラックゲームズ in TOKOROZAWA$/i,'トラックゲームズ・イン・所沢');
}

const terminology = [
  ['半程马拉松竞走', 'ハーフマラソン競歩'],
  ['半程马拉松', 'ハーフマラソン'],
  ['半马', 'ハーフマラソン'],
  ['Half Marathon', 'ハーフマラソン'],
  ['Marathon', 'マラソン'],
  ['Road Running', 'ロードランニング'],
  ['马拉松', 'マラソン'],
  ['3000m障碍赛', '3000m障害'],
  ['3000m障碍', '3000m障害'],
  ['3000mSC', '3000m障害'],
  ['全国都道府县男子驿传', '全国都道府県対抗男子駅伝'],
  ['出云驿传', '出雲駅伝'],
  ['驿传', '駅伝'],
  ['英里', 'マイル'],
  ['撑杆跳', '棒高跳'],
  ['三级跳', '三段跳'],
  ['跳高', '走高跳'],
  ['跳远', '走幅跳'],
  ['铅球', '砲丸投'],
  ['铁饼', '円盤投'],
  ['链球', 'ハンマー投'],
  ['标枪', 'やり投'],
  ['十项全能', '十種競技'],
  ['七项全能', '七種競技'],
  ['男子日本陆联注册组', '男子日本陸連登録の部'],
  ['计时决赛', 'タイムレース決勝'],
  ['决赛', '決勝'],
  ['预赛', '予選'],
  ['区间', '区間'],
  ['比赛时', '出場時'],
  ['年级', '年'],
  ['组', '組'],
  ['银牌', '銀メダル'],
  ['日本纪录', '日本記録'],
  ['晋级', '予選通過'],
  ['NCG', '日体大チャレンジゲームズ'],
  ['荷兰·奈梅亨', 'オランダ・ナイメーヘン'],
  ['官网总成绩数字存在「分秒」顺序排版问题，按时分秒规范化', '公式資料の総合タイムを時・分・秒の表記に統一'],
  ['not_participated', '不出場'],
  ['不参加', '不出場'],
];

export function recordLabel(value) {
  let label = String(value ?? '').normalize('NFKC');
  for (const [from, to] of terminology) label = label.replaceAll(from, to);
  return label
    .replace(/第(\d+)区/g, '$1区')
    .replace(/^(\d+m)H$/, '$1ハードル')
    .replace(/^(\d+k?m)W$/, '$1競歩')
    .replace(/^(4×\d+m)R$/, '$1リレー');
}

const englishMeetNames = new Map([
  ['スプリングトライアル・イン・早稲田', 'Spring Trial in Waseda'],
  ['トウキョウ・スピード・レース', 'Tokyo : Speed : Race'],
  ['ヒュースデン=ゾルダー国際陸上競技大会', 'KBC Nacht'],
  ['リエージュ国際陸上競技大会', 'Meeting International de Liège'],
  ['フェスティバル・オブ・ランニング', 'Festival of Running'],
  ['エスジーエイチチャレンジ', 'SGH Challenge'],
  ['グレート・ノース・ラン', 'Great North Run'],
  ['ナイト・オブ・アスレチックス', 'Night of Athletics'],
  ['アデレード・インビテーショナル', 'Adelaide Invitational'],
  ['モーリー・プラント・ミート', 'Maurie Plant Meet'],
  ['モーリー・プラント・ミート(メルボルン)', 'Maurie Plant Meet Melbourne'],
  ['銀座マイル', 'GINZA MILE'],
  ['福岡大濠ロードランニング', 'Fukuoka Ohori Road Running'],
  ['オレゴン2026 U20世界陸上競技選手権大会', 'World Athletics U20 Championships Oregon 2026'],
  ['U20世界陸上競技選手権大会(リマ)', 'World Athletics U20 Championships Lima 2024'],
  ['ミドルディスタンス・サーキット ファイナル(オン協賛)', 'MDC Final supported by On'],
  ['ミドルディスタンスサーキット アドバンス東北', 'Middle Distance Circuit Advance Tohoku'],
  ['ツーラップス・ミドルディスタンスサーキット福島', 'Two Laps Middle Distance Circuit Fukushima'],
  ['トラックゲームズ・イン・所沢', 'Track Games in Tokorozawa'],
  ['所沢トラックゲームズ', 'Track Games in Tokorozawa'],
  ['ところざわアスレチックフェスティバル', 'Tokorozawa Athletics Festival'],
  ['兵庫フィールド記録会・長距離記録会', 'Hyogo Field and Distance Meet'],
  ['マラソングランドチャンピオンシップ', 'Marathon Grand Championship'],
  ['ワールドユニバーシティゲームズ', 'FISU World University Games'],
  ['フィス ワールドユニバーシティゲームズ', 'FISU World University Games'],
  ['ビレル10kmロードレース', 'Birell 10K Race'],
  ['リオデジャネイロオリンピック', 'Rio 2016 Olympic Games'],
  ['仁川アジア競技大会', 'Incheon 2014 Asian Games'],
  ['青梅マラソン', 'Ome Marathon'],
  ['世界クロスカントリー選手権大会', 'World Athletics Cross Country Championships'],
  ['日本陸上競技選手権大会クロスカントリー競走', 'Japan Cross Country Championships'],
  ['日本学生ハーフマラソン選手権大会', 'Japan Intercollegiate Half Marathon Championships'],
  ['兵庫リレーカーニバル', 'Hyogo Relay Carnival'],
  ['上尾シティハーフマラソン', 'Ageo City Half Marathon'],
  ['香川丸亀国際ハーフマラソン', 'Kagawa Marugame International Half Marathon'],
  ['東京レガシーハーフマラソン', 'Tokyo Legacy Half Marathon'],
  ['東京ニューイヤーハーフマラソン', 'Tokyo New Year Half Marathon'],
  ['立川シティハーフマラソン', 'Tachikawa City Half Marathon'],
  ['サフォークランド士別ハーフマラソン大会', 'Suffolk Land Shibetsu Half Marathon'],
  ['金栗杯玉名ハーフマラソン大会', 'Kanakuri Cup Tamana Half Marathon'],
  ['ふかやシティハーフマラソン', 'Fukaya City Half Marathon'],
  ['東京マラソン', 'Tokyo Marathon'],
  ['大阪マラソン', 'Osaka Marathon'],
  ['シカゴマラソン', 'Chicago Marathon'],
  ['コペンハーゲンハーフマラソン', 'Copenhagen Half Marathon'],
  ['ボストンマラソン', 'Boston Marathon'],
  ['バレンシアマラソン', 'Valencia Marathon'],
  ['大町アルプスマラソン', 'Omachi Alps Marathon'],
  ['神奈川マラソン', 'Kanagawa Marathon'],
  ['福岡国際マラソン選手権大会', 'Fukuoka International Marathon'],
  ['熊本城マラソン', 'Kumamoto Castle Marathon'],
  ['延岡西日本マラソン', 'Nobeoka Nishi-Nippon Marathon'],
  ['札幌マラソン', 'Sapporo Marathon'],
  ['函館マラソン', 'Hakodate Marathon'],
  ['円谷幸吉メモリアルマラソン大会', 'Kokichi Tsuburaya Memorial Marathon'],
]);

// Edition and year affixes are shared across recurring meets.
export function meetEnglishLabel(value, suppliedEnglish = '') {
  const label = meetLabel(value).normalize('NFKC');
  if (!/\p{Script=Katakana}/u.test(label)) return '';
  if (suppliedEnglish?.trim()) return suppliedEnglish.trim();
  const direct = englishMeetNames.get(label);
  if (direct) return direct;

  const nittaidai = label.match(/(?:(\d+)回日本体育大学長距離競技会.*?)?第\s*(\d+)回\s*日体大チャレンジゲームズ/);
  if (nittaidai) {
    const [, meet, games] = nittaidai;
    return [meet && `Nittaidai Distance Meet #${meet}`, `NITTAIDAI Challenge Games #${games}`].filter(Boolean).join(' / ');
  }
  if (label.includes('ザ・ロード・オブ・早稲田')) return 'The Road of WASEDA';
  if (/ゴールデンゲームズ\s*(?:・イン・|in)\s*のべおか/i.test(label)) return 'Golden Games in Nobeoka';
  if (/トワイライト・?ゲームス/.test(label)) return 'Twilight Games';

  const hokuren = label.match(/^ホクレン・ディスタンスチャレンジ\s*(\d{4})?\s*(?:第\d+戦)?\s*(士別|深川|北見|網走|千歳)?(?:大会)?$/);
  if (hokuren) {
    const [, year, venue] = hokuren;
    const cities = {士別:'Shibetsu', 深川:'Fukagawa', 北見:'Kitami', 網走:'Abashiri', 千歳:'Chitose'};
    return ['Hokuren Distance Challenge', year, cities[venue]].filter(Boolean).join(' ');
  }

  if (/^東京2020オリンピック$/.test(label)) return 'Tokyo 2020 Olympic Games';
  if (/ワイドー・ズミ/.test(label)) return 'Miyakojima University Ekiden: Waido Zumi';
  if (/エーシーエヌ・エキスポ駅伝/.test(label)) return 'ACN Expo Ekiden';
  if (/ミドルディスタンス・?サーキット/.test(label)) return 'Middle Distance Circuit';
  if (/アスレチックチャレンジカップ/.test(label)) return 'Athletics Challenge Cup';
  if (/ダブリューティーティーケー/.test(label)) return 'WTTK Middle Distance Time Trials';
  if (/全国高等学校リモート陸上競技大会/.test(label)) return 'Japan National High School Remote Athletics Meet';
  if (/^所沢ゲームズ/.test(label)) return label.includes('春季') ? 'Tokorozawa Games Spring' : 'Tokorozawa Games';
  if (/^ザ・トラックゲームズ/.test(label)) return 'The Track Games';
  if (/^\d{4}プレシーズンゲーム$/.test(label)) return `Preseason Games ${label.slice(0,4)}`;

  const edition = label.match(/^第\s*(\d+)回\s*/)?.[1];
  const bareName = label.replace(/^第\s*\d+回\s*(?:記念\s*)?/, '').replace(/^\d{4}\s*/, '').replace(/\s*\d{4}$/, '').replace(/・クロスカントリー/g, 'クロスカントリー');
  const english = englishMeetNames.get(bareName);
  const year = label.match(/(?:^|[^0-9])((?:19|20)\d{2})(?!\d)/)?.[1];
  if (english) return [english, edition && `#${edition}`, year].filter(Boolean).join(' ');
  if (/U20日本陸上競技選手権大会クロスカントリー競走/.test(bareName)) {
    return ['Japan U20 Cross Country Championships', edition && `#${edition}`].filter(Boolean).join(' ');
  }
  if (bareName === 'アジア陸上競技選手権大会') return 'Asian Athletics Championships';
  if (/^U\d+アジア陸上競技選手権大会$/.test(bareName)) {
    return `Asian ${bareName.match(/^U\d+/)[0]} Athletics Championships`;
  }
  return '';
}
