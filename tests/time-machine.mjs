import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem:()=>{}};
globalThis.document??={documentElement:{lang:'ja'}};
const {ensureCatalog,state,personalResults,ekiden,nameSearch}=await import('../js/data.js');
const {setLanguage,t,loadLanguage}=await import('../js/i18n.js');
const tm=await import('../js/time-machine.js');

// ---- pure logic on a small synthetic archive ----
const row=(id,name,date,event,time,extra={})=>({id,name,date,event,time,status:'student',meet:'テスト記録会',source:'https://waseda-ac.jp/competition/detail/1',verification:'primary',gradeAtRace:2,...extra});
const results=[
 row('a1','山田 太郎','2024-05-01','5000m','14:00.00'),
 row('a2','山田 太郎','2024-09-01','5000m','13:50.00'),
 row('a3','山田太郎','2024-09-01','5000m','13:50.00'),                 // same fact, other spelling: counted once
 row('a4','山田 太郎','2024-09-01','5000m・大学生男子の部','13:50.00'),  // same fact, other event label
 row('b1','鈴木 一郎','2024-06','5000m','14:10.00'),                    // month only
 row('b2','鈴木 一郎','2024-10-20','5000m','DNS'),                      // non-finish
 row('c1','佐藤 花子','2024-06-10','5000m','15:30.00',{gender:'女'}),
 row('d1','高橋 次郎','2024-06-10','5000m','14:00.00'),                 // tie with 山田 on 2024-05-01 mark
 row('e1','大迫 傑','2013-11-17','5000m','13:20.80',{gradeAtRace:4}),
 row('e2','大迫 傑','2015-05-01','5000m','13:10.00',{status:'OB'}),
 row('f1','田中 三郎','2024-07-01','5000m','13:00.00',{status:'highSchool'}), // not a Waseda mark
 row('g1','木村 四郎','2024-07-01','5000m','13:30.00',{source:''}),          // unsourced
 row('h1','山田 太郎','2024-07-01','10000m','28:30.00'),
 row('h2','山田 太郎','2024-07-02','5000m','1:00.00')                        // implausible for the event
];
const gender={'佐藤花子':'女'};
const data=tm.buildTimeMachineData(results,{genderOf:key=>gender[key]||(key==='山田太郎'||key==='鈴木一郎'||key==='高橋次郎'||key==='大迫傑'?'男':'')});
assert.equal(tm.timeMachineEvent('5000m・大学生男子の部'),'5000m');
assert.equal(tm.timeMachineEvent('駅伝1区'),'');
assert.deepEqual(tm.dateBounds('2024-02'),['2024-02-01','2024-02-29']);
assert.deepEqual(tm.dateBounds('2024'),['2024-01-01','2024-12-31']);
assert.equal(tm.dateBounds('soon'),null);
assert.equal(tm.shiftDay('2024-01-01',-1),'2023-12-31');
assert.equal(tm.isDay('2024-02-30'),false);

let view=tm.rankAsOf(data,{event:'5000m',date:'2024-06-30',gender:'男'});
assert.deepEqual(view.rows.map(r=>[r.rank,r.displayName,r.time]),[[1,'山田 太郎','14:00.00'],[1,'高橋 次郎','14:00.00'],[3,'鈴木 一郎','14:10.00']],'ties share a rank; month-only marks count once the month is over');
assert.equal(view.ambiguous,0);
view=tm.rankAsOf(data,{event:'5000m',date:'2024-06-15',gender:'男'});
assert.deepEqual(view.rows.map(r=>r.displayName),['山田 太郎','高橋 次郎'],'a mark dated only to June is not used on 15 June');
assert.equal(view.ambiguous,1);
view=tm.rankAsOf(data,{event:'5000m',date:'2024-12-31',gender:'男'});
assert.deepEqual(view.rows.map(r=>[r.displayName,r.time]),[['山田 太郎','13:50.00'],['高橋 次郎','14:00.00'],['鈴木 一郎','14:10.00']]);
assert.equal(view.rows[0].date,'2024-09-01');
assert.equal(view.rows[0].grade,'2');
assert.equal(data.byEvent.get('5000m').filter(r=>r.key==='山田太郎'&&r.time==='13:50.00').length,1,'one fact per athlete, date and time');
assert.equal(tm.rankAsOf(data,{event:'5000m',date:'2024-12-31',gender:'女'}).rows.length,1);
assert.equal(tm.rankAsOf(data,{event:'5000m',date:'2024-12-31',gender:''}).rows.length,0);
assert.equal(tm.rankAsOf(data,{event:'5000m',date:'2024-12-31',gender:'男'}).rows.some(r=>r.key==='田中三郎'||r.key==='木村四郎'),false);
// A former student with an OB result is not listed once that result exists.
assert.deepEqual(tm.rankAsOf(data,{event:'5000m',date:'2014-01-01',gender:'男'}).rows.map(r=>r.displayName),['大迫 傑']);
view=tm.rankAsOf(data,{event:'5000m',date:'2024-12-31',gender:'男'});
assert.ok(!view.rows.some(r=>r.key==='大迫傑'));
assert.equal(view.left,1);
// 4th-year season finished, nothing later: left from the next April.
const grads=tm.buildTimeMachineData([row('x1','卒業 生','2024-10-01','5000m','14:00.00',{gradeAtRace:4})],{genderOf:()=>'男'});
assert.equal(tm.rankAsOf(grads,{event:'5000m',date:'2025-03-31',gender:'男'}).rows.length,1);
assert.equal(tm.rankAsOf(grads,{event:'5000m',date:'2025-04-01',gender:'男'}).rows.length,0);
assert.equal(tm.rankAsOf(tm.buildTimeMachineData([row('x1','卒業 生','2024-10-01','5000m','14:00.00',{gradeAtRace:4}),row('x2','卒業 生','2025-06-01','10000m','29:00.00',{gradeAtRace:4})],{genderOf:()=>'男'}),{event:'5000m',date:'2025-07-01',gender:'男'}).rows.length,1,'a later student result means still enrolled');
// Two silent years: not listed.
const quiet=tm.buildTimeMachineData([row('y1','休眠 者','2022-01-10','5000m','14:30.00')],{genderOf:()=>'男'});
assert.equal(tm.rankAsOf(quiet,{event:'5000m',date:'2023-12-31',gender:'男'}).rows.length,1);
assert.equal(tm.rankAsOf(quiet,{event:'5000m',date:'2024-02-01',gender:'男'}).rows.length,0);
// Nothing here may be presented as a personal best.
assert.ok(!('pb' in view.rows[0]));

// ---- real archive ----
await ensureCatalog();
state.official=JSON.parse(readFileSync(new URL('../data/official-records.json',import.meta.url)));
const real=tm.timeMachineData();
assert.ok(real.size>1000);
const sample=tm.rankAsOf(real,{event:'5000m',date:'2026-12-08',gender:'男'});
assert.ok(sample.rows.length>=30);
for(const item of sample.rows){
 assert.ok(item.source.startsWith('https://'),`${item.displayName} needs a source`);
 assert.ok(item.hi<='2026-12-08');
 assert.ok(Number.isFinite(item.seconds)&&item.seconds>=750&&item.seconds<=1500);
}
for(let i=1;i<sample.rows.length;i++)assert.ok(sample.rows[i-1].seconds<=sample.rows[i].seconds);
for(const event of tm.TIME_MACHINE_EVENTS.map(([id])=>id)){
 const keys=new Set();
 for(const item of real.byEvent.get(event)){
   const fact=[item.key,item.date,item.seconds].join('|');
   assert.ok(!keys.has(fact),`duplicate fact ${fact}`);keys.add(fact);
 }
}
// No non-finish and no PB flag ever reaches the ranking.
for(const item of real.byEvent.get('5000m'))assert.ok(!/DNS|DNF|DQ/.test(item.time));
// A name spelled with and without a space is the same athlete.
assert.equal(nameSearch('須山 向陽'),nameSearch('須山向陽'));
const presets=tm.timeMachinePresets(real,ekiden(),'2026-12-08');
assert.ok(presets.eves.some(item=>item.race==='hak'&&item.date==='2026-01-01'));
assert.ok(presets.eves.every(item=>item.date<'2026-12-08'));
assert.ok(presets.seasons.some(item=>item.date==='2026-04-01'));
assert.ok(personalResults().length>0);

// ---- gender read from official 男子/女子 section headings ----
const {TIME_MACHINE_GENDER_SOURCES}=await import('../data/time-machine-gender.js');
assert.ok(TIME_MACHINE_GENDER_SOURCES.length>=20);
for(const [name,gender,source,heading,pages] of TIME_MACHINE_GENDER_SOURCES){
 assert.ok(['男','女'].includes(gender),name);
 assert.match(source,/^https:\/\/(www\.)?waseda-ac\.(jp|org)\//,`${name}: only official Waseda pages`);
 assert.ok(heading.includes(gender==='男'?'男子':'女子'),`${name}: heading must show the gender`);
 assert.ok(pages>=1);
}
assert.equal(new Set(TIME_MACHINE_GENDER_SOURCES.map(row=>nameSearch(row[0]))).size,TIME_MACHINE_GENDER_SOURCES.length);
for(const name of ['栗原周平','川端春叶']){
 const row=TIME_MACHINE_GENDER_SOURCES.find(item=>nameSearch(item[0])===nameSearch(name));
 assert.equal(row[1],'男');
 assert.equal(row[2],'https://waseda-ac.jp/competition/detail/118');
 assert.equal(real.genderOf(nameSearch(name)),'男');
}
// Nobody in the ranking is left without a gender any more.
const unresolved=new Set();
for(const rows of real.byEvent.values())for(const entry of rows)if(!real.genderOf(entry.key))unresolved.add(entry.key);
assert.deepEqual([...unresolved],[]);

// ---- copy ----
await loadLanguage('zh-Hant');
const keys=['timeMachineTitle','timeMachineDesc','tmBasis','tmIntro','tmPresetQuick','tmPresetToday','tmPresetEve','tmPresetEveChip','tmPresetSeason','tmPresetSeasonChip','tmGenderUnknown','tmColRank','tmColAthlete','tmColMark','tmColMeet','tmColSource','tmGradeAtMark','tmResultTitle','tmCount','tmEmpty','tmNote','tmCoverage','tmUnknownHint','tmLeft','tmAmbiguous'];
for(const lang of ['zh','ja','zh-Hant']){
 setLanguage(lang);
 for(const key of keys){
   const text=t(key,{n:1,date:'d',event:'e',gender:'g',race:'r',year:2026,grade:'g',from:'a',to:'b',count:1});
   assert.notEqual(text,key,`${key} missing in ${lang}`);
   assert.ok(!/自己ベスト|自己最佳|个人最佳|個人最佳|\bPB\b/i.test(text),`${key} must not mention personal bests (${lang})`);
 }
}
setLanguage('zh');assert.equal(t('tmBasis'),'截至该日本站收录的最好成绩');
setLanguage('ja');assert.equal(t('tmBasis'),'その日までに本サイトが収録した最高記録');
setLanguage('zh-Hant');assert.equal(t('tmBasis'),'截至該日本站收錄的最好成績');
setLanguage('ja');
console.log('PASS: time machine ranking (dedupe, month-only dates, non-finishes, enrolment, gender, presets, copy).');
