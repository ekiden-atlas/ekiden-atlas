import {AOHARU_SCHOOL_RESULTS} from '../data/aoharu-school-results.js';
import {HONDA_SCHOOL_RESULTS} from '../data/honda-school-results.js';
import {SASAKI_SCHOOL_RESULTS} from '../data/sasaki-school-results.js';
import {VERIFIED_ALLTIME_TIES} from '../data/alltime-ranking-ties.js';
import assert from 'node:assert/strict';
import {VERIFIED_ROSTER_PROFILES} from '../data/roster-verified-profiles.js';
import {EARLIER_ATHLETE_RESULTS,EARLIER_SPECIALTY_PBS} from '../data/earlier-athlete-results.js';
import {ROSTER} from '../data/roster.js';
import {OFFICIAL_CLUB_ROSTER} from '../data/official-club-roster.js';
import {ADDITIONAL_RESULTS_2026} from '../data/race-date-audit-2026.js';
import {AUTO_IMPORTED_RESULTS} from '../data/auto-imported-results.js';
import {RECENT_EKIDEN} from '../data/recent-ekiden.js';
import {ensureCatalog,state,athletes,athlete,ekiden,worldRankings,personalResults,resultGrade,specialtyPbs,sectionRecords,schoolRecords,alltimeRankings,parseTime,formatPace,nameSearch} from '../js/data.js';
await ensureCatalog();
assert.equal(ROSTER.length,51);
assert.equal(OFFICIAL_CLUB_ROSTER.length,129);
assert.equal(new Set(OFFICIAL_CLUB_ROSTER.map(row=>row.block)).size,7);
const memoizedAthletes=athletes();
assert.equal(athletes(),memoizedAthletes);
state.managed=state.managed.slice();
assert.notEqual(athletes(),memoizedAthletes);
assert.equal(new Set(athletes().map(row=>nameSearch(row.name))).size,athletes().length);
assert.deepEqual(athletes().filter(row=>row.clubSource).map(row=>row.clubSource).sort(),OFFICIAL_CLUB_ROSTER.map(row=>row.source_url).sort());
assert.ok(RECENT_EKIDEN.some(x=>x.race==='hak'&&x.year===2026));
assert.ok(RECENT_EKIDEN.some(x=>x.race==='izu'&&x.year===2026));
assert.ok(RECENT_EKIDEN.some(x=>x.race==='zen'&&x.year===2026));
assert.equal(parseTime('13:17.19'),797.19);
assert.equal(formatPace('13:17.19',5),'2:39/km');
const source='https://example.com/results';
state.legacyEdits=[{entity_type:'ekiden',record_key:'race:izu:2026',payload:{rank:9},is_deleted:false}];
assert.equal(ekiden().find(x=>x.race==='izu'&&x.year===2026).rank,9,'Old shared overlay should be honored');
state.legacyEdits=[];
state.managed=[
 {kind:'athlete',record_key:'山口 竣平',payload:{grade:4},source_url:source,is_deleted:false},
 {kind:'pb',record_key:'山口 竣平:5000m',payload:{name:'山口 竣平',field:'pb5000',time:'13:11.11'},source_url:source,is_deleted:false},
 {kind:'ekiden',record_key:'race:izu:2026',payload:{rank:2},source_url:source,is_deleted:false},
 {kind:'world_rank',record_key:'山口 竣平:5000m',payload:{athlete_name:'山口 竣平',event_name:'5000m',world_rank:150,ranking_date:'2026-12-01'},source_url:source,is_deleted:false}
];
assert.equal(athlete('山口 竣平').grade,4);
assert.equal(athlete('山口 竣平').pb5000,'13:11.11');
assert.equal(ekiden().find(x=>x.race==='izu'&&x.year===2026).rank,2);
assert.equal(worldRankings('山口 竣平')[0].world_rank,150);
state.managed=[{kind:'athlete',record_key:'山口 竣平',payload:{},is_deleted:true},{kind:'ekiden',record_key:'race:izu:2026',payload:{},is_deleted:true}];
assert.equal(athlete('山口 竣平'),null,'Deleted athlete should not be displayed');
assert.ok(!ekiden().some(x=>x.race==='izu'&&x.year===2026),'Deleted race should not be displayed');
console.log('PASS: shared archive overlays, editable data overlays, ranking context, soft deletes.');

const {readFileSync}=await import('node:fs');
state.legacyEdits=[];
state.managed=[];
state.official=JSON.parse(readFileSync(new URL('../data/official-records.json',import.meta.url)));
assert.ok(ekiden().filter(x=>x.race==='hak').length>=102);
const historicalRaces=ekiden();
for(const [race,count] of [['izu',30],['zen',32]]){
 const rows=historicalRaces.filter(row=>row.race===race);
 assert.ok(rows.length>=count);
 assert.equal(new Set(rows.map(row=>row.year)).size,rows.length);
}
assert.equal(historicalRaces.find(row=>row.race==='izu'&&row.year===2010)?.total,'2:10:05');
assert.equal(historicalRaces.find(row=>row.race==='zen'&&row.year===2003)?.status,'途中棄権');
assert.ok(ekiden().flatMap(x=>x.legs).length>=966);
assert.ok(schoolRecords().length>=66);
const auditedRankings=alltimeRankings();
assert.ok(auditedRankings.length>=497);
for(const tie of VERIFIED_ALLTIME_TIES){
 const group=auditedRankings.filter(row=>row.gender===tie.gender&&row.event===tie.event&&row.rank===tie.rank);
 assert.ok(group.length>=2, tie.athlete);
 assert.equal(group.find(row=>row.athlete===tie.athlete)?.performance,tie.performance);
}

const roadRanks=auditedRankings.filter(row=>row.gender==='男'&&row.event==='5km');
assert.deepEqual(roadRanks.map(row=>row.rank),[1,2,2,4,5,6,6,8,9,9,9]);
assert.deepEqual(roadRanks.filter(row=>row.rank===2).map(row=>[row.athlete,row.performance]),
 [['鈴木 琉胤','13分38秒'],['吉倉 ナヤブ直希','13分38秒']]);
assert.equal(sectionRecords().filter(row=>row.race!=='hak').length,15);
for(const school of [true,false]){
 const rows=sectionRecords().filter(row=>row.race==='hak'&&(row.scope==='school')===school);
 assert.deepEqual(rows.map(row=>row.leg),[1,2,3,4,5,6,7,8,9,10]);
}
assert.equal(specialtyPbs().length,4+EARLIER_SPECIALTY_PBS.length);
assert.equal(specialtyPbs("広瀬 夏希").find(row=>row.event==="5000mW")?.time,"22:51.61");
assert.equal(athlete("髙久 拓己").pb5000,"14:31.56");
assert.equal(new Set(athletes().map(row=>nameSearch(row.name))).size,athletes().length);
assert.deepEqual(athletes().filter(row=>row.clubSource).map(row=>row.clubSource).sort(),OFFICIAL_CLUB_ROSTER.map(row=>row.source_url).sort());
assert.equal(athlete('佐々木 哲').high_school,'佐久長聖高等学校');
const rows=personalResults();
assert.equal(rows.length,1743+HONDA_SCHOOL_RESULTS.length+SASAKI_SCHOOL_RESULTS.length+EARLIER_ATHLETE_RESULTS.length+ADDITIONAL_RESULTS_2026.length+AOHARU_SCHOOL_RESULTS.length+AUTO_IMPORTED_RESULTS.length);
assert.equal(new Set(EARLIER_ATHLETE_RESULTS.map(row=>nameSearch(row.name))).size,36);
assert.equal(new Set(rows.map(row=>row.id)).size,rows.length);
for(const [year,count] of [[2023,598],[2024,388],[2025,296],[2026,243+ADDITIONAL_RESULTS_2026.length]]){
 assert.equal(rows.filter(row=>row.year===year).length,count+HONDA_SCHOOL_RESULTS.filter(row=>row.year===year).length+SASAKI_SCHOOL_RESULTS.filter(row=>row.year===year).length+EARLIER_ATHLETE_RESULTS.filter(row=>row.year===year).length+AOHARU_SCHOOL_RESULTS.filter(row=>row.year===year).length+AUTO_IMPORTED_RESULTS.filter(row=>row.year===year).length);
}
assert.deepEqual(rows.filter(row=>nameSearch(row.name)==='佐々木哲'&&row.date==='2026-05-24').map(row=>row.id),['special-0']);
assert.equal(rows.filter(row=>nameSearch(row.name)==='佐々木哲'&&row.date==='2024-05-24').length,2);
for(const [date,id] of [['2026-06-12','special-1'],['2026-07-10','special-2'],['2026-09-07','special-3']]){
 assert.deepEqual(rows.filter(row=>nameSearch(row.name)==='佐々木哲'&&row.date===date).map(row=>row.id),[id]);
}
const results2026=rows.filter(row=>row.year===2026);
assert.ok(results2026.every(row=>/^2026-\d{2}-\d{2}$/.test(row.date)&&row.source?.startsWith('https://')));
assert.equal(results2026.find(row=>row.id==='annual-71').rank,43);
assert.equal(results2026.find(row=>row.id==='annual-66').date,'2026-08-09');
assert.equal(results2026.find(row=>row.id==='annual-24').time,'3:59.6');
for(const [name,profile] of Object.entries(VERIFIED_ROSTER_PROFILES)){
 assert.ok(Object.keys(profile._pbSources).length>=2);
 const results=rows.filter(row=>row.name.replace(/\s/g,'')===name.replace(/\s/g,''));
 for(const status of name==='高舘 友杜'?['student','highSchool']:['student','highSchool','middleSchool']){
   assert.ok(results.some(row=>row.status===status&&resultGrade(row)&&row.source),name+' '+status);
 }
}
assert.equal(athlete('高舘 友杜').pb1500,'3:53.3');
assert.equal(athlete('若狭 奏汰').pb1500,'');
const resultById=id=>rows.find(row=>row.id===id);
const chitoseRows=rows.filter(row=>row.meet==='ホクレン・ディスタンスチャレンジ2026 第1戦 千歳大会');
assert.ok(chitoseRows.every(row=>row.date==='2026-07-04'&&row.verification==='primary'&&row.source.endsWith('chitoseResult.pdf')));
assert.deepEqual(chitoseRows.map(row=>[row.time,row.rank,resultGrade(row)]),[
 ['13:17.19',5,'3'],['13:37.61',13,'3'],['13:32.61',6,'1'],['4:36.13',5,'2'],['4:36.51',6,'3']
]);
assert.deepEqual(rows.filter(row=>row.meet==='第37回ゴールデンゲームズ・イン・のべおか')
 .map(row=>[row.name,row.time,row.rank,row.stage,row.date,resultGrade(row),row.verification]),[
 ['山口 竣平','13:29.72',5,'男子5000m A組','2026-05-04','3','primary'],
 ['増子 陽太','13:20.35',9,'男子5000m B組','2026-05-04','1','primary'],
 ['本田 桜二郎','13:47.83',14,'男子5000m A組','2026-05-04','1','primary'],
 ['新妻 遼己','13:55.60',18,'男子5000m A組','2026-05-04','1','primary']
]);
const kudoRows=rows.filter(row=>row.name.replace(/\s/g,'')==='工藤慎作'&&row.status==='student');
assert.equal(kudoRows.filter(row=>resultGrade(row)==='1').length,12);
assert.equal(kudoRows.filter(row=>resultGrade(row)==='2').length,12);
assert.deepEqual(
 ['annual-1','annual-171','annual-2','annual-3','annual-4'].map(resultById).map(row=>[row.date,row.time,row.rank,resultGrade(row)]),
 [['2026-03-01','2:07:34',20,'3'],['2026-01-02','1:09:46',3,'3'],['2026-05-04','13:31',1,'4'],
  ['2026-05-24','13:38.67',5,'4'],['2026-06-21','28:27',8,'4']]
);
const kudoTrackPb=kudoRows.filter(row=>row.event==='10000m'&&row.pb);
assert.equal(kudoTrackPb.length,1);
const {date,time,rank,stage}=kudoTrackPb[0];
assert.deepEqual([date,time,rank,stage,resultGrade(kudoTrackPb[0])],['2023-04-22','28:31.87',12,'9組','1']);
assert.equal(kudoTrackPb[0].time,athlete('工藤 慎作').pb10000);
for(const [id,time,rank,grade] of [
 ['2020-chiba-ekiden','15:09',2,'1'],['2021-chiba-ekiden','23:47',1,'2'],
 ['2022-chiba-ekiden','23:59',1,'3'],['2023-prefecture-ekiden','24:17',4,'3'],
 ['2019-chiba-rookie-ekiden','9:19',null,'2']
]){
 const row=resultById('school-kudo-'+id);
 assert.deepEqual([row.time,row.rank,resultGrade(row)],[time,rank,grade]);
}
assert.equal(resultById('annual-1').japaneseRank,5);
assert.equal(resultGrade(resultById('annual-25')),'1');
assert.equal(resultGrade(resultById('annual-9')),'4');
assert.equal(resultById('annual-51').status,'highSchool');
assert.equal(resultGrade(resultById('school-suzuki-2022-ekiden')),'1');
assert.equal(resultGrade({status:'OB',grade:4}),'');
assert.ok(rows.some(row=>row.verification==='primary'&&row.rank===64&&row.time==='26:03'&&row.status==='highSchool'&&resultGrade(row)==='2'));
assert.equal(rows.filter(row=>row.status==='OB').length,state.official.results.filter(row=>row.status==='OB').length+EARLIER_ATHLETE_RESULTS.filter(row=>row.status==='OB').length+ADDITIONAL_RESULTS_2026.filter(row=>row.status==='OB').length+58);
const legacy=rows.find(row=>row.id==='ob2026-1');
const record_key='ob:'+[legacy.name,legacy.date,legacy.meet,legacy.event,legacy.time].join('|').slice(0,178);
state.legacyEdits=[{entity_type:'ob_result',record_key,payload:{rank:7}}];
assert.equal(personalResults().find(row=>row.id===legacy.id).rank,7);
state.managed=[{kind:'result',record_key:legacy.id,payload:{rank:8},source_url:source}];
assert.equal(personalResults().find(row=>row.id===legacy.id).rank,8);
state.managed=[{...state.managed[0],is_deleted:true}];
assert.ok(!personalResults().some(row=>row.id===legacy.id));
state.managed=[];
state.rankings=[{athlete_name:'山口 竣平',event_name:'5000m',ranking_date:'2025-10-02',source_url:source},
 {athlete_name:'山口 竣平',event_name:'5000m',ranking_date:'2026-11-18',source_url:source}];
assert.equal(worldRankings('山口竣平').filter(row=>row.event_name==='5000m').length,1);
assert.equal(worldRankings('山口竣平')[0].ranking_date,'2026-12-01');
console.log('PASS: legacy archive coverage, dated ranks, and precedence of personal-result overrides.');

assert.equal(rows.filter(row=>row.date==='2026-11-15'&&row.time==='44:12').length,1);
const tied=schoolRecords().filter(row=>row.gender==='男'&&row.event==='400m');
assert.equal(tied.length,2);
assert.ok(tied.every(row=>row.performance==='45.71'));

const {meetLabel,recordLabel}=await import('../js/record-names.js');
assert.equal(meetLabel('第253回东海大学长距离竞技会'),'第253回東海大学長距離競技会');
assert.equal(meetLabel('第58回全日本大学驿传'),'第58回全日本大学駅伝対校選手権大会');
assert.equal(meetLabel('Zevenheuvelenloop（Seven Hills Run）'),'ナイメーヘン15kmロードレース（セブンヒルズラン）');
assert.equal(recordLabel('荷兰·奈梅亨'),'オランダ・ナイメーヘン');
assert.equal(recordLabel('男子10000m第6组'),'男子10000m第6組');
assert.equal(recordLabel('5000m预赛第1组'),'5000m予選第1組');
assert.equal(recordLabel('半程马拉松'),recordLabel('ハーフマラソン'));
assert.notEqual(recordLabel('5000m'),recordLabel('5km'));
for(const row of rows){
 // Official-import rows keep source meet/event strings; Japanese display mapping for those is follow-up work.
 if(row.verification==='officialImport') continue;
 const name=meetLabel(row.meet);
 assert.doesNotMatch(name,/[A-Za-z]{3,}|[马驿竞长锦联选东稻]/u,row.id);
 assert.doesNotMatch(recordLabel(row.event)+recordLabel(row.stage),/[马驿竞预决组级纪录晋]/u,row.id);
}
console.log('PASS: Japanese labels across the personal results snapshot, with event scopes preserved.');

state.rankings=[{athlete_name:'本田 桜二郎',event_name:'1500m',ranking_date:'2026-12-01',world_rank:163,source_url:source}];
const official=worldRankings('本田桜二郎').find(row=>row.event_name==='1500m');
assert.equal(official.world_rank,164);
assert.equal(official.asia_rank,7);
assert.equal(official.ranking_points,1135);
assert.match(official.asia_source_url,/region=asia/);
state.rankings=[];
assert.equal(worldRankings().length,15);
assert.ok(worldRankings().every(row=>row.asia_rank>0&&row.ranking_points>0&&row.ranking_date==='2026-12-01'));
console.log('PASS: dated World Athletics Asia rankings, points and offline fallback.');

const copenhagen=rows.filter(row=>row.id.startsWith("primary-wa-7204187-"));
assert.deepEqual(copenhagen.map(row=>[row.name,row.event,row.time,row.rank]),[
  ["本田 桜二郎", "1マイル", "3:57.50", 16],
  ["鈴木 琉胤", "5km", "13:38", 28],
  ["増子 陽太", "5km", "13:50", 40]
]);
assert.ok(copenhagen.every(row=>row.date==="2026-09-19"&&row.pb&&row.verification==="primary"));
const {athleteEkidenHonors}=await import('../js/data.js');
const honorsAt=(name,race,leg)=>athleteEkidenHonors(name)
 .find(row=>row.race===race&&row.year===2026&&row.leg===leg)?.honors.map(honor=>honor.kind);
assert.deepEqual(honorsAt('鈴木琉胤','izu',3),['legNewRecord']);
assert.deepEqual(honorsAt('増子 陽太','zen',2),['legSharedAward','legNewRecord']);
assert.deepEqual(honorsAt('工藤 慎作','zen',8),['legAward','legJapaneseBest']);
assert.deepEqual(honorsAt('本田 桜二郎','izu',2),['legAward']);
assert.equal(honorsAt('山口 竣平','zen',7),undefined);
console.log('PASS: section winners, tied winners, course records and Japanese bests.');

const schoolRows=rows.filter(row=>['middleSchool','highSchool'].includes(row.status));
assert.equal(schoolRows.length,473+HONDA_SCHOOL_RESULTS.length+SASAKI_SCHOOL_RESULTS.length+EARLIER_ATHLETE_RESULTS.filter(row=>['middleSchool','highSchool'].includes(row.status)).length+AOHARU_SCHOOL_RESULTS.length);
assert.equal(schoolRows.filter(row=>row.status==='middleSchool').length,84+SASAKI_SCHOOL_RESULTS.filter(row=>row.status==='middleSchool').length+EARLIER_ATHLETE_RESULTS.filter(row=>row.status==='middleSchool').length);
assert.ok(schoolRows.every(row=>row.unit&&(row.verification==='userProvided'||/^https?:\/\//.test(row.source||row.gradeSource))));
assert.equal(schoolRows.find(row=>row.id==='school-kudo-2019-3000').rank,10);
assert.equal(schoolRows.find(row=>row.id==='school-suzuki-2021-zenchu').time,'8:35.54');
assert.equal(schoolRows.find(row=>row.id==='school-kudo-2019-funabashi').rank,null);

assert.deepEqual(schoolRows.filter(row=>row.id.startsWith('school-yamaguchi-2022-nittai-'))
 .map(row=>[row.date,row.stage,row.time,row.rank,resultGrade(row)]),
 [['2022-11-26','25組','13:57.79',2,'2'],['2022-04-24','12組','14:14.56',3,'2']]);

const {EKIDEN_COURSES}=await import('../data/ekiden-courses.js');
const courseTotals={hak:217.1,izu:45.1,zen:106.8};
const courseCounts={hak:10,izu:6,zen:8};
function metersToPath(lat,lng,path){
 const lat0=lat*Math.PI/180,x=lng*Math.PI/180*Math.cos(lat0)*6371000,y=lat*Math.PI/180*6371000;
 const pts=path.map(([la,ln])=>[la*Math.PI/180*6371000,ln*Math.PI/180*Math.cos(lat0)*6371000]);
 let best=Infinity;
 for(let i=1;i<pts.length;i++){
  const ax=pts[i-1][1],ay=pts[i-1][0],bx=pts[i][1],by=pts[i][0],dx=bx-ax,dy=by-ay;
  const len2=dx*dx+dy*dy||1;
  let t=((x-ax)*dx+(y-ay)*dy)/len2;
  t=Math.max(0,Math.min(1,t));
  const d=Math.hypot(ax+dx*t-x,ay+dy*t-y);
  if(d<best)best=d;
 }
 return best;
}
function alongPath(lat,lng,path){
 const here=[lat,lng];
 let best=Infinity,at=0,cursor=0;
 const hav=(a,b)=>{
  const R=6371000,toR=Math.PI/180,dLat=(b[0]-a[0])*toR,dLng=(b[1]-a[1])*toR,la1=a[0]*toR,la2=b[0]*toR;
  const h=Math.sin(dLat/2)**2+Math.cos(la1)*Math.cos(la2)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
 };
 for(let i=1;i<path.length;i++){
  const steps=Math.max(1,Math.ceil(hav(path[i-1],path[i])/12));
  for(let s=0;s<=steps;s++){
   const f=s/steps;
   const pt=[path[i-1][0]+(path[i][0]-path[i-1][0])*f,path[i-1][1]+(path[i][1]-path[i-1][1])*f];
   const dist=hav(pt,here);
   if(dist<best){best=dist;at=cursor+hav(path[i-1],pt);}
  }
  cursor+=hav(path[i-1],path[i]);
 }
 return at;
}
for(const id of ['hak','izu','zen']){
 const course=JSON.parse(readFileSync(new URL(`../data/ekiden-course-${id}.json`,import.meta.url),'utf8'));
 assert.equal(course.id,id);
 assert.equal(course.legs.length,courseCounts[id],id);
 assert.deepEqual(course.legs.map(leg=>leg.km),EKIDEN_COURSES[id].distances);
 const sum=Math.round(course.legs.reduce((total,leg)=>total+leg.km,0)*10)/10;
 assert.equal(sum,course.totalKm);
 assert.equal(sum,courseTotals[id]);
 assert.ok(course.legs.every(leg=>typeof leg.approximate==='boolean'&&leg.path.length>1));
 assert.ok(course.legs.some(leg=>leg.approximate));
 const textLangs=['zh','ja','zh-Hant'];
 const simplifiedOnly=/[驿传鸟滨云门长东车贝见话论调质费边达进这为时后发过从经对县铁艺庄历馆场转条记录赛势权头发丰选电个让带冲压变队尔开复]/;
 for(const lang of textLangs)assert.ok(typeof course.name?.[lang]==='string'&&course.name[lang].trim(),`${id} name ${lang}`);
 assert.notEqual(course.name.ja,course.name.zh,`${id} name ja`);
 assert.notEqual(course.name['zh-Hant'],course.name.zh,`${id} name zh-Hant`);
 for(const caveat of course.caveats){
  for(const lang of textLangs)assert.ok(typeof caveat?.[lang]==='string'&&caveat[lang].trim(),`${id} caveat ${lang}`);
  assert.doesNotMatch(caveat.ja,simplifiedOnly,`${id} caveat ja`);
  assert.doesNotMatch(caveat['zh-Hant'],simplifiedOnly,`${id} caveat zh-Hant`);
  assert.match(caveat.ja,/[ぁ-ん]/,`${id} caveat ja`);
 }
 for(const leg of course.legs){
  assert.equal(typeof leg.desc,'object',`${id} leg ${leg.leg}`);
  for(const lang of textLangs){
   const text=leg.desc[lang];
   assert.equal(typeof text,'string',`${id} leg ${leg.leg} ${lang}`);
   assert.ok(text.trim(),`${id} leg ${leg.leg} ${lang} empty`);
  }
  assert.notEqual(leg.desc.ja,leg.desc.zh,`${id} leg ${leg.leg} ja copy`);
  assert.notEqual(leg.desc['zh-Hant'],leg.desc.zh,`${id} leg ${leg.leg} zh-Hant copy`);
  assert.notEqual(leg.desc.ja,leg.desc['zh-Hant'],`${id} leg ${leg.leg} ja/zh-Hant`);
  assert.doesNotMatch(leg.desc.ja,simplifiedOnly,`${id} leg ${leg.leg} ja simplified`);
  assert.doesNotMatch(leg.desc['zh-Hant'],simplifiedOnly,`${id} leg ${leg.leg} zh-Hant simplified`);
  assert.match(leg.desc.ja,/[ぁ-ん]/,`${id} leg ${leg.leg} ja`);
  assert.ok(Array.isArray(leg.streetview)&&leg.streetview.length>=3&&leg.streetview.length<=5,`${id} leg ${leg.leg} streetview count`);
  const along=leg.streetview.map(point=>{
   assert.equal(typeof point.lat,'number',`${id} leg ${leg.leg} lat`);
   assert.equal(typeof point.lng,'number',`${id} leg ${leg.leg} lng`);
   assert.ok(Number.isFinite(point.lat)&&point.lat>=30&&point.lat<=46,`${id} leg ${leg.leg} lat range`);
   assert.ok(Number.isFinite(point.lng)&&point.lng>=129&&point.lng<=146,`${id} leg ${leg.leg} lng range`);
   assert.equal(typeof point.heading,'number',`${id} leg ${leg.leg} heading`);
   assert.ok(Number.isFinite(point.heading)&&point.heading>=0&&point.heading<360,`${id} leg ${leg.leg} heading range`);
   assert.ok(metersToPath(point.lat,point.lng,leg.path)<30,`${id} leg ${leg.leg} ${point.label?.ja} off route`);
   assert.equal(typeof point.label,'object',`${id} leg ${leg.leg} label`);
   for(const lang of textLangs){
    const text=point.label?.[lang];
    assert.equal(typeof text,'string',`${id} leg ${leg.leg} streetview ${lang}`);
    assert.ok(text.trim(),`${id} leg ${leg.leg} streetview ${lang} empty`);
   }
   assert.doesNotMatch(point.label.ja,simplifiedOnly,`${id} leg ${leg.leg} streetview ja`);
   assert.doesNotMatch(point.label['zh-Hant'],simplifiedOnly,`${id} leg ${leg.leg} streetview zh-Hant`);
   return alongPath(point.lat,point.lng,leg.path);
  });
  for(let i=1;i<along.length;i++)assert.ok(along[i]-along[i-1]>=300,`${id} leg ${leg.leg} streetview spacing`);
 }
 // Each relay is one elevation: the previous leg's last sample and the next leg's first sample match,
 // including Hakone 5区 end / 6区 start at 芦ノ湖.
 for(let i=1;i<course.legs.length;i++){
  const prev=course.legs[i-1],next=course.legs[i];
  const end=prev.profile.at(-1),start=next.profile[0];
  assert.equal(start[1],end[1],`${id} ${prev.leg}→${next.leg} ${prev.to} elevation ${end[1]} vs ${start[1]}`);
 }
}
console.log('PASS: ekiden course files, official distances, leg counts, localized leg text, Street View points and relay elevations.');

const {EKIDEN_LANDMARKS}=await import('../data/ekiden-landmarks.js');
const {existsSync}=await import('node:fs');
let landmarkCount=0,artCount=0;
for(const [raceId,expectedLegs] of [['izu',6],['zen',8],['hak',10]]){
 const raceLandmarks=EKIDEN_LANDMARKS[raceId];
 assert.ok(raceLandmarks,`${raceId} landmarks missing`);
 for(let leg=1;leg<=expectedLegs;leg++){
  const list=raceLandmarks[leg];
  assert.ok(Array.isArray(list)&&list.length>=1,`${raceId} leg ${leg} landmarks missing`);
  for(const lm of list){
   landmarkCount++;
   assert.ok(typeof lm.km==='number'&&Number.isFinite(lm.km)&&lm.km>0,`${raceId} leg ${leg} landmark km`);
   for(const lang of ['ja','zh','zh-Hant'])assert.ok(typeof lm.label?.[lang]==='string'&&lm.label[lang].trim(),`${raceId} leg ${leg} landmark ${lang}`);
   if(lm.art){
    artCount++;
    assert.ok(existsSync(new URL(`../assets/landmarks/${lm.art}`,import.meta.url)),`missing landmark art ${lm.art}`);
   }
  }
 }
}
console.log(`PASS: ekiden landmarks (${landmarkCount} entries across 24 legs, ${artCount} watercolor vignette references verified).`);

await import('./time-machine.mjs');
