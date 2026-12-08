import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem:()=>{}};
globalThis.document??={documentElement:{lang:'ja'}};
const D=await import('../js/data.js');
const {ATHLETE_NAME_ALIASES}=await import('../data/athlete-name-aliases.js');
const {OFFICIAL_CLUB_ROSTER}=await import('../data/official-club-roster.js');
await D.ensureCatalog();
D.state.official=JSON.parse(readFileSync(new URL('../data/official-records.json',import.meta.url)));

// 1. Alias table is well formed: every spelling belongs to exactly one athlete, and the
//    canonical spelling is the official club roster spelling whenever the athlete is on it.
const owner=new Map();
for(const [canonical,...variants] of ATHLETE_NAME_ALIASES){
 for(const spelling of [canonical,...variants]){
   const key=D.nameSearch(spelling);
   assert.ok(!owner.has(key)||owner.get(key)===canonical,`${spelling} is listed under two athletes`);
   owner.set(key,canonical);
   assert.equal(D.athleteKey(spelling),D.athleteKey(canonical),`${spelling} shares the key of ${canonical}`);
 }
 const club=OFFICIAL_CLUB_ROSTER.find(row=>D.athleteKey(row.name)===D.athleteKey(canonical));
 if(club)assert.equal(canonical,club.name,`canonical ${canonical} should be the club roster spelling ${club.name}`);
 assert.equal(D.officialAthleteName(canonical),canonical);
 for(const variant of variants)assert.equal(D.officialAthleteName(variant),canonical,`${variant} displays as ${canonical}`);
}

// 2. The reported cases.
assert.equal(D.officialAthleteName('廣瀬夏希'),'広瀬 夏希');
assert.equal(D.officialAthleteName('廣瀨 夏希'),'広瀬 夏希');
assert.equal(D.officialAthleteName('須山向陽'),'須山 向陽');
assert.ok(D.sameAthlete('廣瀬夏希','広瀬 夏希'));
assert.ok(D.sameAthlete('須山向陽','須山 向陽'));

// 3. Similar names of different people stay separate.
for(const [a,b] of [['増子 陽太','増子 陽季'],['山口 竣平','山口 哲平'],['冨田 拓臣','渕田 拓臣'],
  ['伊藤 大志','伊藤大河'],['高橋 和生','高橋 和也'],['吉田 新','吉田 匠'],['木村 涼太','木村 賢太']]){
 assert.ok(!D.sameAthlete(a,b),`${a} and ${b} must not be merged`);
}

// 4. Relay team strings are not athletes and are not renamed.
assert.equal(D.officialAthleteName('大竹・千田・ 関口 ・井上'),'大竹・千田・ 関口 ・井上');

// 5. Results: one row per result once the spellings are merged, and nothing else removed.
const rows=D.personalResults();
const ids=new Set(rows.map(row=>row.id));
for(const dropped of ['auto-waseda-1073-熊倉花萌-5000m-16:56.82-9','auto-waseda-1073-始関千華-5000m-16:35.75-7',
  'selected-47','waseda-verified-557-6','waseda-verified-557-7','earlier-hiro-2023-kanto']){
 assert.ok(!ids.has(dropped),`${dropped} duplicates the same result under another spelling`);
}
for(const kept of ['annual-165','annual-166','workbook-14','selected-46','selected-48','official-waseda-2023-05-12-廣瀬夏希-10000mW-512547']){
 assert.ok(ids.has(kept),`${kept} is kept`);
}
// Same-spelling duplicates that existed before the merge are left alone.
assert.ok(ids.has('earlier-5000-yamaguchi-tomonori')&&ids.has('ob2026-1'));

// 6. Athlete pages: every spelling finds the same results.
const hirose=new Set(rows.filter(row=>D.athleteKey(row.name)===D.athleteKey('広瀬 夏希')).map(row=>row.id));
assert.ok(hirose.size>=9,`広瀬 夏希 results from all spellings: ${hirose.size}`);
for(const spelling of ['廣瀬夏希','廣瀨 夏希','広瀬 夏希']){
 assert.equal(rows.filter(row=>D.athleteKey(row.name)===D.athleteKey(spelling)).length,hirose.size);
}

// 7. Time machine: 廣瀬夏希 and 広瀬 夏希 are one athlete, shown with the roster spelling.
const tm=await import('../js/time-machine.js');
const data=tm.timeMachineData();
const walk=tm.rankAsOf(data,{event:'10000m競歩',date:'2025-01-01',gender:'女'});
const hiroseRows=walk.rows.filter(row=>/瀬夏希$/.test(row.displayName.replace(/\s/g,''))||/瀨夏希$/.test(row.displayName.replace(/\s/g,'')));
assert.equal(hiroseRows.length,1);
assert.equal(hiroseRows[0].displayName,'広瀬 夏希');

console.log('PASS: athlete name aliases (one key and one spelling per athlete, duplicates removed, similar names kept apart).');
