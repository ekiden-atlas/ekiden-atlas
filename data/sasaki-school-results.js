const blog='https://tyouseiekidenouen.blog.fc2.com/blog-entry-837.html';
const nagano='https://nrk-dir.jp/pdf/2022/22172009m.pdf';
const junior='https://gold.jaic.org/gunma/menu/results/r_21/r210818JHS/records.pdf';
const lima='https://worldathletics.org/competitions/world-athletics-u20-championships/world-athletics-u20-championships-7180313/results/men/3000-metres-steeplechase/';
const east2022Results='https://nrk-dir.jp/pdf/2022/22172003m.pdf';
const east2023Results='https://nrk-dir.jp/pdf/2023/23172003m.pdf';
const east2024Results='https://nrk-dir.jp/pdf/2024/24172003m.pdf';
const east='東信高等学校陸上競技大会';
const naganoHigh2024Results='https://nrk-dir.jp/pdf/2024/24171001m.pdf';
const naganoHigh='長野県高等学校陸上競技対校選手権大会';
const regional='北信越高等学校陸上競技対校選手権大会';
const national='全国高等学校陸上競技対校選手権大会';
const spring='長野県春季陸上競技大会';
const tokai='東海大学長距離競技会';
const nittai='日本体育大学長距離競技会';
const heisei='平成国際大学長距離競技会';
const world='U20世界陸上競技選手権大会（リマ）';

// The support blog lists meets and marks, but generally omits finishing positions.
const races=[
 ['2025-03-29','5000m','13:59.73','モーリー・プラント・ミート','決勝',16,'https://worldathletics.org/competition/calendar-results/results/7216747?eventId=10229609'],
 ['2022-05-14','800m','2:01.95',east,'オープン決勝',2,east2022Results+'#page=27','primary','2022-05-15'],
 ['2022-05-13','1500m','4:10.97',east,'予選1組・決勝進出',3,east2022Results+'#page=11'],
 ['2022-05-13','1500m','4:06.22',east,'決勝',6,east2022Results+'#page=11'],
 ['2022-05-27','1500m','4:07.47',naganoHigh,'決勝',10,'https://nrk-dir.jp/pdf/2022/22171001m.pdf#page=11'],
 ['2022-06-04','1500m','4:01.99',heisei],
 ['2022-09-19','1500m','4:05.80',heisei],
 ['2022-04-23','3000m','8:40.96',spring,'少年男子B・2組・総合2位',2,'https://nrk-dir.jp/pdf/2022/22170003m.pdf#page=10','primary','2022-04-24'],
 ['2022-06-26','3000m','8:29.82',heisei],
 ['2022-07-23','3000m','8:41.16','佐久長距離競技会','3組・総合14位',14,'https://nrk-dir.jp/prompt_report/2022/22171705_4643.pdf#page=3'],
 ['2022-09-11','5000m','15:26.17','東信高等学校新人陸上競技大会','オープン決勝',8,nagano+'#page=25'],
 ['2022-11-26','5000m','14:36.33','第301回'+nittai,'14組',3,'http://ld.nssu-athletic.com/uploads/2022/2022-11-26_result.pdf'],
 ['2022-12-04','5000m','14:30.74','第215回東海大学長距離競技会'],
 ['2022-12-26','5000m','14:34.57','エスジーエイチチャレンジ'],
 ['2022-09-10','3000mSC','9:36.20','東信高等学校新人陸上競技大会','決勝',1,nagano+'#page=10'],
 ['2023-05-12','1500m','4:08.24',east,'オープン決勝2組',9,east2023Results],
 ['2023-06-04','3000m','8:25.37',tokai],
 ['2023-04-15','5000m','15:03.93',spring],
 ['2023-05-14','5000m','15:12.88',east,'オープン決勝',6,east2023Results],
 ['2023-09-24','5000m','14:58.39','第308回'+nittai,'14組',38,'http://ld.nssu-athletic.com/uploads/2023/2023-09-23_result.pdf'],
 ['2023-11-25','5000m','14:03.51','第310回'+nittai,'19組',null,'https://ekidenfan.japan42195.com/2023/11/25/%E3%83%BB%E7%AC%AC%EF%BC%93%EF%BC%91%EF%BC%90%E5%9B%9E%E6%97%A5%E6%9C%AC%E4%BD%93%E8%82%B2%E5%A4%A7%E5%AD%A6%E9%95%B7%E8%B7%9D%E9%9B%A2%E7%AB%B6%E6%8A%80%E4%BC%9A%E3%80%80%E7%94%B7%E5%AD%905000m/','cited'],
 ['2023-04-16','3000mSC','9:38.55',spring],
 ['2023-05-13','3000mSC','9:26.46',east,'決勝',3,east2023Results],
 ['2023-05-27','3000mSC','9:26.39',naganoHigh,'予選2組・決勝進出',1,'https://nrk-dir.jp/pdf/2023/23171001m.pdf'],
 ['2023-05-27','3000mSC','9:03.76',naganoHigh,'決勝',3,'https://nrk-dir.jp/pdf/2023/23171001m.pdf'],
 ['2023-06-17','3000mSC','9:12.33',regional,'予選'],
 ['2023-06-18','3000mSC','9:01.90',regional,'決勝'],
 ['2023-08-05','3000mSC','9:07.63',national,'予選1組・決勝進出',1,'https://www.jaaf.or.jp/files/competition/document/1762-7.pdf'],
 ['2023-08-06','3000mSC','9:01.58',national,'決勝',8,'https://www.jaaf.or.jp/files/competition/document/1762-7.pdf'],
 ['2024-05-10','1500m','3:52.91',east,'決勝',2,east2024Results],
 ['2024-05-24','1500m','4:03.93',naganoHigh,'予選2組・決勝進出',1,naganoHigh2024Results],
 ['2024-05-24','1500m','3:50.33',naganoHigh,'決勝',2,naganoHigh2024Results],
 ['2024-04-21','3000m','8:18.84',tokai],
 ['2024-05-12','5000m','14:57.37',east,'オープン決勝',1,east2024Results],
 ['2024-07-20','2000mSC','5:44.66','佐久中長距離ナイター'],
 ['2024-04-14','3000mSC','8:59.71',spring],
 ['2024-05-11','3000mSC','9:02.51',east,'決勝',1,east2024Results],
 ['2024-05-25','3000mSC','9:39.56',naganoHigh,'予選1組・決勝進出',1,naganoHigh2024Results],
 ['2024-05-25','3000mSC','8:50.04',naganoHigh,'決勝',1,naganoHigh2024Results],
 ['2024-06-15','3000mSC','9:06.93',regional],
 ['2024-06-16','3000mSC','8:39.15',regional],
 ['2024-07-31','3000mSC','9:07.17',national,'予選'],
 ['2024-08-28','3000mSC','8:41.48',world,'予選1組・決勝進出',4,lima+'heats/result'],
 ['2024-08-31','3000mSC','9:16.20',world,'決勝',16,lima+'final/result'],
];

export const SASAKI_SCHOOL_RESULTS=races.map(([date,event,time,meet,stage='',rank=null,source=blog,verification=source===blog?'cited':'primary',idDate=date])=>{
 const year=Number(date.slice(0,4));
 return {id:`sasaki-school-${idDate}-${event}-${time.replace(/[:.]/g,'-')}`,name:'佐々木 哲',
   year,date,gradeAtRace:Math.min(year-2021,3),status:'highSchool',unit:'佐久長聖高等学校',meet,event,time,stage,rank,source,
   verification};
});

SASAKI_SCHOOL_RESULTS.push(
 {id:'sasaki-middle-2021-zenchu-3000',name:'佐々木 哲',year:2021,date:'2021-08-19',gradeAtRace:3,
   status:'middleSchool',unit:'愛工大名電中学校',meet:'第48回全日本中学校陸上競技選手権大会',
   event:'3000m',time:'8:37.34',stage:'決勝',rank:2,source:junior,verification:'primary'}
);

const juniorResults = [
  ["nagoya-class-1500", "2019-04-06", 1, "TSM", "1500m", "4:54.98", 15, "2019年度名古屋地区クラス別競技会", "タイムレース14組", "https://www.aichi-rk.jp/photo/2019nagoyaclassbetsurikujou_keka.pdf"],
  ["nagoya-class-800", "2019-04-07", 1, "TSM", "800m", "2:27.24", 6, "2019年度名古屋地区クラス別競技会", "タイムレース23組", "https://www.aichi-rk.jp/photo/2019nagoyaclassbetsurikujou_keka.pdf"],
  ["nagoya-autumn-3000", "2020-10-03", 2, "愛工大名電中学校", "3000m", "8:56.89", 3, "第1回名古屋地区秋季競技会", "タイムレース2組", "https://aichi-rk.jp/2020nagoyasyuki/RS3_0_7_2_0_0.html"],
  ["nagoya-championship-800", "2020-10-17", 2, "TSM", "800m", "2:04.53", 4, "2020年度名古屋地区選手権兼記録会", "記録会・2組1着・総合4位", "https://www.aichi-rk.jp/photo/2020_48nagoyarikukyo_keka.pdf"],
  ["preseason-1500", "2021-03-21", 2, "TSM", "1500m", "4:09.23", 8, "2021プレシーズンゲーム", "タイムレース総合（2組）", "https://aichi-rk.jp/2021preseason/TT2.html"],
  ["nagoya-class-3000", "2021-04-11", 3, "TSM", "3000m", "8:43.68", 1, "2021年度第2回名古屋地区クラス別競技会", "中学男子・タイムレース1組", "https://aichi-rk.jp/2021_No2class/RS4_0_7_1_0_0.html"],
  ["aichi-kokutai-3000", "2021-04-17", 3, "TSM", "3000m", "8:46.66", 1, "2021年度国民体育大会愛知県選手選考競技会", "少年B男子・決勝", "https://aichi-rk.jp/photo/2021/aichi/2021_0417_kokumintaikutaikaisensyusenkou_result.pdf"],
  ["nagoya-summer-800", "2021-06-12", 3, "TSM", "800m", "1:59.15", 1, "2021年度名古屋地区夏季陸上競技大会", "タイムレース3組", "https://aichi-rk.jp/photo/2021/nagoya/2021_0612_nagoyachikukakirikujokyogitaikai_result.pdf"],
  ["nagoya-summer-1500", "2021-06-13", 3, "TSM", "1500m", "3:55.36", 6, "2021年度名古屋地区夏季陸上競技大会", "タイムレース1組6着・総合6位", "https://aichi-rk.jp/photo/2021/nagoya/2021_0612_nagoyachikukakirikujokyogitaikai_result.pdf"],
  ["aichi-junior-3000", "2021-07-24", 3, "愛工大名電中学校", "3000m", "8:52.61", 1, "第75回愛知県中学校総合体育大会 陸上競技大会", "決勝・大会新", "https://aitairen.jp/wp-content/uploads/2021/08/d5f1a5c50ce4323fbdaaf035d1e03925.pdf"],
  ["tokai-junior-3000", "2021-08-07", 3, "愛工大名電中学校", "3000m", "8:56.92", 1, "第43回東海中学校総合体育大会 陸上競技", "共通男子・決勝", "https://www.scyuuta.com/images/705.pdf"],
  ["zenchu-3000-heat", "2021-08-18", 3, "愛工大名電中学校", "3000m", "8:44.75", 1, "第48回全日本中学校陸上競技選手権大会", "予選3組・決勝進出", "https://www.jaaf.or.jp/files/competition/document/1564-7.pdf"],
  ["aichi-u16-1000-heat", "2021-09-04", 3, "TSM", "1000m", "2:43.30", 1, "第42回愛知県ジュニアオリンピック陸上競技大会", "U16男子・予選3組・決勝進出", "https://www.aichi-rk.jp/photo/2021/aichi/2021_0904_aichijrorinpic_result.pdf"],
  ["aichi-u16-1000-final", "2021-09-04", 3, "TSM", "1000m", "2:37.30", 1, "第42回愛知県ジュニアオリンピック陸上競技大会", "U16男子・決勝", "https://www.aichi-rk.jp/photo/2021/aichi/2021_0904_aichijrorinpic_result.pdf"],
  ["toyokawa-3000", "2021-09-20", 3, "TSM", "3000m", "8:38.02", 1, "2021年度東海強化豊川長距離競技会", "中学・高校男子・12組1着・総合1位", "https://tsriku.stars.ne.jp/pdfR3/210920.pdf"],
  ["u16-1000-heat", "2021-10-22", 3, "TSM", "1000m", "2:33.24", 6, "第52回U16陸上競技大会", "予選2組・タイムで決勝進出", "https://www.jaaf.or.jp/files/upload/202110/22_203158.pdf"],
  ["u16-1000-final", "2021-10-22", 3, "TSM", "1000m", "2:35.27", 9, "第52回U16陸上競技大会", "決勝", "https://www.jaaf.or.jp/files/upload/202110/22_203158.pdf"],
  ["nara-400", "2021-11-03", 3, "TSM", "400m", "54.13", null, "第4回奈良市記録会", "愛知陸協年度ランキング掲載記録", "https://www.aichi-rk.jp/info_kiroku/ranking/220225_rank_jh_m.htm"],
].map(([id,date,gradeAtRace,unit,event,time,rank,meet,stage,source])=>({
  id:'sasaki-middle-'+date.slice(0,4)+'-'+id,name:'佐々木 哲',year:Number(date.slice(0,4)),date,
  status:'middleSchool',gradeAtRace,unit,event,time,rank,meet,stage,source,verification:'primary'
}));

SASAKI_SCHOOL_RESULTS.push(...juniorResults);
