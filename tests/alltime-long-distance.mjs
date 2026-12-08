// 歴代ランキング (#archive/alltime) keeps only 長距離 events (Liene, 2026-12-08).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.localStorage??={getItem:()=>null,setItem:()=>{}};
globalThis.document??={documentElement:{lang:'ja'}};
const {ensureCatalog,state,alltimeRankings,alltimeLongDistanceRankings,schoolRecords,isAlltimeLongDistanceRow}=await import('../js/data.js');
const {isLongDistanceEvent}=await import('../scripts/lib/official-import/long-distance.mjs');
const {recordLabel}=await import('../js/record-names.js');
await ensureCatalog();
state.official=JSON.parse(readFileSync(new URL('../data/official-records.json',import.meta.url)));

// Rule examples, including full-width characters.
for(const event of ['800m','1500m','3000m','3000mSC','3000ｍSC','5000m','10000m','5km','20km','ハーフマラソン','マラソン'])
 assert.equal(isAlltimeLongDistanceRow({event}),true,`keep ${event}`);
for(const event of ['100m','200m','300m','400m','110mH','100mH','300mH','400mH','5000mW','10000mW','10kmW','20kｍW','20kmW',
  'ハーフマラソン競歩','4×100mR','4×200mR','4×400mR','走高跳','棒高跳','走幅跳','三段跳','砲丸投','円盤投','ハンマー投','やり投','十種競技','七種競技'])
 assert.equal(isAlltimeLongDistanceRow({event}),false,`hide ${event}`);
// Chinese labels stored in the school snapshot resolve through recordLabel().
assert.equal(isAlltimeLongDistanceRow({event:'半程马拉松'}),true);
assert.equal(isAlltimeLongDistanceRow({event:'马拉松'}),true);
assert.equal(isAlltimeLongDistanceRow({event:'半程马拉松竞走'}),false);

const all=alltimeRankings();
const shown=alltimeLongDistanceRankings();
assert.ok(shown.length>0);
assert.ok(shown.length<all.length,'non-long-distance rows are hidden');
for(const row of shown) assert.ok(isLongDistanceEvent(row.event)||isLongDistanceEvent(recordLabel(row.event)),row.event);
// Every hidden row is non-long-distance, and the source list is not mutated.
const shownSet=new Set(shown);
for(const row of all) if(!shownSet.has(row))
 assert.ok(!isLongDistanceEvent(row.event)&&!isLongDistanceEvent(recordLabel(row.event)),row.event);
assert.ok(all.length>=state.official.rankings.length);
// The 学校記録 tab is unchanged and still lists non-long-distance events.
assert.ok(schoolRecords().some(row=>!isAlltimeLongDistanceRow(row)));

const count=rows=>{const m=new Map();for(const r of rows){const k=recordLabel(r.event);m.set(k,(m.get(k)||0)+1);}return [...m].map(([k,v])=>`${k}:${v}`).join(' ');};
console.log(`alltime rows: ${all.length} total, ${shown.length} shown, ${all.length-shown.length} hidden`);
console.log('shown events:',count(shown));
console.log('hidden events:',count(all.filter(r=>!shownSet.has(r))));
console.log('school tab events:',count(schoolRecords()));
console.log('alltime-long-distance: ok');
