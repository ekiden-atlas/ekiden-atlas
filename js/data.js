import {meetLabel,recordLabel} from './record-names.js';
import {isLongDistanceEvent} from '../scripts/lib/official-import/long-distance.mjs';
import {OFFICIAL_CLUB_ROSTER} from '../data/official-club-roster.js';
import {nameSearch,athleteKey,aliasCanonicalName,canonicalAthleteName} from './athlete-names.js';
import {createSupabase} from './supabase-sdk.js';
import {versionedUrl} from './asset-version.js';
import {ROSTER} from '../data/roster.js';
import {RECENT_EKIDEN} from '../data/recent-ekiden.js';
import {VERIFIED_5000M,VERIFIED_SCHOOL_SOURCE,VERIFIED_STUDENT_SOURCE} from '../data/verified.js';
let catalog=null;
let catalogPromise=null;
let supabasePromise;
const derivedCache=new Map();
let derivedGeneration=0;
function invalidateDerived(){derivedGeneration++;derivedCache.clear();}
function memo(name,compute){
  const hit=derivedCache.get(name);
  if(hit&&hit.generation===derivedGeneration)return hit.value;
  const value=compute();
  derivedCache.set(name,{generation:derivedGeneration,value});
  return value;
}
const rowsOf=(key)=>catalog?.[key]??[];
export function isCatalogReady(){return catalog!==null;}
export function ensureCatalog(){
  if(!catalogPromise){
    catalogPromise=import('./data-catalog.js').then(mod=>{
      catalog=mod;
      printProfilesByName=new Map(mod.ATHLETE_PRINT_PROFILES.map(([name,middle_school,high_school,height_cm,weight_kg,birthday,home_prefecture])=>[
        athleteKey(name),{middle_school,high_school,height_cm,weight_kg,birthday,home_prefecture}
      ]));
      invalidateDerived();
      return mod;
    }).catch(error=>{catalogPromise=null;throw error;});
  }
  return catalogPromise;
}
export function getDb(){
  if(!supabasePromise)supabasePromise=createSupabase().then(client=>{state.supabaseSdk='ready';return client;}).catch(error=>{supabasePromise=null;state.supabaseSdk='failed';throw error;});
  return supabasePromise;
}
export function serviceIssueKey(fallback){
  return state.supabaseSdk==='failed'?'supabaseUnavailable':fallback;
}
const stateData={profiles:[],rankings:[],legacyEdits:[],managed:[],managedReady:false,submissionsReady:false,resultRemovalsReady:false,dbOnline:false,official:null,officialOnline:false,supabaseSdk:'unknown'};
const derivedKeys=new Set(['profiles','rankings','legacyEdits','managed','official']);
export const state=new Proxy(stateData,{
  get:(obj,prop)=>obj[prop],
  set(obj,prop,value){
    obj[prop]=value;
    if(derivedKeys.has(prop))invalidateDerived();
    return true;
  }
});
export const managedContentFields='id,kind,record_key,payload,source_url,is_deleted,created_at,updated_at';
export function rememberManagedContent(row){
 const index=state.managed.findIndex(item=>item.kind===row.kind&&item.record_key===row.record_key);
 if(index<0)state.managed.push(row);
 else if(state.managed[index].updated_at<=row.updated_at)state.managed[index]=row;
 invalidateDerived();
}
async function safeSelect(db,table,columns,order){
 const rows=[];
 try {
   for(let start=0;;start+=500){
     const {data,error}=await db.from(table).select(columns).order(order).range(start,start+499);
     if(error)throw error;
     rows.push(...data);
     if(data.length<500)return {ok:true,rows};
   }
 } catch {return {ok:false,rows:[]};}
}
async function officialArchive(){try{
  // Local build artifact: public browser traffic never requests the original personal GitHub repository.
  const url=versionedUrl(new URL('../data/official-records.json',import.meta.url),'data/official-records.json',import.meta.url);
  const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw new Error('Archive HTTP '+r.status);
  const data=await r.json();
  if(!Array.isArray(data.hakone)||!Array.isArray(data.rankings)||!Array.isArray(data.school))throw new Error('Invalid archive');
  if(!data.hakone.length && !data.otherEkiden?.length){state.officialOnline=false;return null;}
  state.officialOnline=true;return data;
}catch{state.officialOnline=false;return null;}}
export async function loadData(){
  const officialTask=officialArchive();
  try{
    const db=await getDb();
    const [a,b,c,d]=await Promise.all([
      safeSelect(db,'wsd_athlete_basic_profiles','athlete_name,birthday,birthplace,hometown,high_school,height_cm,source_url,updated_at','athlete_name'),
      safeSelect(db,'wsd_athlete_world_rankings','id,athlete_name,event_name,world_rank,asia_rank,ranking_points,ranking_date,source_url,rank_basis','id'),
      safeSelect(db,'wsd_open_archive_edits','id,entity_type,record_key,payload,is_deleted,updated_at','id'),
      safeSelect(db,'wsd_public_content',managedContentFields,'id')
    ]);
    const [submissions,removals]=d.ok?await Promise.all([
      db.rpc('wsd_atlas_submissions_ready'),db.rpc('wsd_atlas_result_removals_ready')
    ]):[];
    Object.assign(state,{profiles:a.rows,rankings:b.rows,legacyEdits:c.rows,managed:d.rows,managedReady:d.ok,submissionsReady:submissions?.data===true,resultRemovalsReady:removals?.data===true,dbOnline:a.ok||b.ok||c.ok});
  }catch{Object.assign(state,{dbOnline:false,profiles:[],rankings:[],legacyEdits:[],managed:[],managedReady:false,submissionsReady:false,resultRemovalsReady:false});}
  state.official=await officialTask;
  return state;
}
export {nameSearch,athleteKey,sameAthlete,aliasCanonicalName} from './athlete-names.js';
let printProfilesByName=new Map();
const officialByName=new Map(OFFICIAL_CLUB_ROSTER.map(row=>[athleteKey(row.name),row]));
export const officialAthleteName=canonicalAthleteName;
function basicProfile(name){
 const exact=state.profiles.find(x=>x.athlete_name===name);
 const matches=state.profiles.filter(x=>athleteKey(x.athlete_name)===athleteKey(name));
 return exact||(matches.length===1?matches[0]:{});
}
function applyManaged(kind,records,keyFn,edits=state.managed){
  const items=new Map(records.map(x=>[keyFn(x),x]));
  edits.filter(x=>x.kind===kind).forEach(x=>{
    if(x.is_deleted){items.delete(x.record_key);return;}
    if(x.payload && typeof x.payload==='object' && !Array.isArray(x.payload)){
      items.set(x.record_key,{...(items.get(x.record_key)||{}),...x.payload,_recordKey:x.record_key,...(kind==='world_rank'||kind==='athlete'?{source_url:x.source_url}:{source:x.source_url}),_source:x.source_url,_updatedAt:x.updated_at,_managed:true});
    }
  });return [...items.values()];
}
export function athletes(){return memo('athletes',computeAthletes);}
function computeAthletes(){
 const extras=state.official?.athleteProfiles||[];
 const extraByName=new Map(extras.map(x=>[x.name,x]));
 const baseline=[...ROSTER.map(x=>({...x,...extraByName.get(x.name)})),
   ...extras.filter(x=>!ROSTER.some(row=>row.name===x.name))];
 const rosterNames=new Set(baseline.map(row=>athleteKey(row.name)));
 for(const row of baseline){
   const member=officialByName.get(athleteKey(row.name));
   if(member)Object.assign(row,{...member,name:row.name,source_url:row.source_url||member.source_url,clubSource:member.source_url});
 }
 for(const member of OFFICIAL_CLUB_ROSTER){
   const key=athleteKey(member.name);
   if(!rosterNames.has(key))baseline.push({...member,clubSource:member.source_url});
   rosterNames.add(key);
 }
 for(const row of baseline){
   const verified=catalog?.EARLIER_ATHLETE_PBS?.[row.name];
   if(verified)Object.assign(row,verified,{_pbSources:{...row._pbSources,...verified._pbSources}});
 }
 const profiles=state.profiles.filter(x=>!rosterNames.has(athleteKey(x.athlete_name)))
   .map(x=>({...x,name:x.athlete_name}));
 const withProfiles=baseline.map(athlete=>{
   const basic=Object.fromEntries(Object.entries(basicProfile(athlete.name)).filter(([,value])=>value!=null&&value!==''));
   const officialBirthday=officialByName.get(athleteKey(athlete.name))?.birthday;
   const profile={...athlete,...basic};
   if(officialBirthday)profile.birthday=officialBirthday;
   const guide=printProfilesByName.get(athleteKey(athlete.name));
   if(!guide)return profile;
   const missing=Object.entries(guide).filter(([key,value])=>value!=null&&(profile[key]==null||profile[key]===''));
   return {...profile,...Object.fromEntries(missing)};
 });
 const rows=applyManaged('athlete',[...withProfiles,...profiles],x=>x.name);
 const byKey=new Map(rows.map(x=>[x.name,x]));
 const managedHalfPbs=new Set();
 state.managed.filter(x=>x.kind==='pb').forEach(r=>{
  const x=r.payload||{};const name=x.name,field=x.field;
  if(!name||!['pb1500','pb5000','pb10000','pbHalf'].includes(field)||!byKey.has(name))return;
  if(field==='pbHalf')managedHalfPbs.add(name);
  const old=byKey.get(name);old[field]=r.is_deleted?'':String(x.time||'');
  old._pbSources={...old._pbSources,[field]:r.is_deleted?null:r.source_url};
 });
 const halfMarks=new Map();
 const halfPreviews=new Map();
 const confirmedHalfPbs=new Map();
 for(const row of personalResults()){
   if(recordLabel(row.event)!=='ハーフマラソン'||!row.source||
      !/^(?:\d+:)?\d{1,2}:[0-5]\d$/.test(row.time)||parseTime(row.time)<3000)continue;
   const key=nameSearch(row.name);
   const marks=row.provisional?halfPreviews:halfMarks;
   if(parseTime(row.time)<parseTime(marks.get(key)?.time))marks.set(key,row);
   if(!row.provisional&&row.pb&&row.verification==='primary'&&parseTime(row.time)<parseTime(confirmedHalfPbs.get(key)?.time)){
     confirmedHalfPbs.set(key,row);
   }
 }
 for(const profile of byKey.values()){
   const key=nameSearch(profile.name);
   const confirmed=confirmedHalfPbs.get(key);
   if(confirmed&&!managedHalfPbs.has(profile.name)&&parseTime(confirmed.time)<=parseTime(profile.pbHalf)&&parseTime(confirmed.time)<=parseTime(halfMarks.get(key)?.time)){
     profile.pbHalf=confirmed.time;
     profile._pbSources={...profile._pbSources,pbHalf:confirmed.source};
   }
   const preview=halfPreviews.get(key);
   if(preview&&parseTime(preview.time)<Math.min(parseTime(profile.pbHalf),parseTime(halfMarks.get(key)?.time))){
     profile._halfPreview=preview;
   }
 }
 return [...byKey.values()];
}
export function athlete(name){return athletes().find(x=>x.name===name)||null;}
export const worldRankKey=x=>x._recordKey||[x.athlete_name,x.event_name,x.ranking_date].join(':');
export function worldRankings(name){return memo('world:'+(name||''),()=>computeWorldRankings(name));}
function computeWorldRankings(name){
 // Earlier drafts used undated keys. Resolve those against the matching dated snapshot.
 const byKey=new Map(state.rankings.map(row=>[worldRankKey(row),row]));
 for(const snapshot of rowsOf('VERIFIED_WORLD_RANKINGS')){
   const key=worldRankKey(snapshot);
   byKey.set(key,{...byKey.get(key),...snapshot});
 }
 const prior=[...byKey.values()];
 const edits=state.managed.filter(x=>x.kind==='world_rank');
 const overrides=edits.map(x=>{
   const old=prior.find(r=>[r.athlete_name,r.event_name].join(':')===x.record_key&&
     (!x.payload?.ranking_date||x.payload.ranking_date===r.ranking_date));
   return old?{...x,record_key:worldRankKey(old)}:x;
 });
 const rows=applyManaged('world_rank',prior,worldRankKey,overrides);
 const ranked=rows.filter(x=>x.ranking_date&&x.source_url&&(!name||athleteKey(x.athlete_name)===athleteKey(name)))
   .sort((a,b)=>String(b.ranking_date).localeCompare(String(a.ranking_date))||
     Number(Boolean(b._managed))-Number(Boolean(a._managed))||
     Number(b.rank_basis==='official')-Number(a.rank_basis==='official')||
     (a.world_rank??Infinity)-(b.world_rank??Infinity));
 const latest=new Map();
 for(const row of ranked){
   const key=JSON.stringify([nameSearch(row.athlete_name),recordLabel(row.event_name).replace(/\s/g,'').toLowerCase()]);
   if(!latest.has(key))latest.set(key,row);
 }
 return [...latest.values()];
}
function legacyPatch(kind,list,keyFn){
 const edits=state.legacyEdits.filter(x=>x.entity_type===kind);
 const byKey=new Map(edits.map(x=>[x.record_key,x]));
 const seen=new Set();
 const rows=[];
 for(const row of list){
   const key=keyFn(row);
   const edit=byKey.get(key);
   seen.add(key);
   if(!edit?.is_deleted)rows.push({...row,...edit?.payload,_legacyKey:key});
 }
 for(const edit of edits){
   if(!seen.has(edit.record_key)&&edit.record_key.startsWith('new:')&&!edit.is_deleted&&edit.payload){
     rows.push({...edit.payload,_legacyKey:edit.record_key});
   }
 }
 return rows;
}
export const ekidenKey=row=>row._recordKey||row._legacyKey||'race:'+row.race+':'+row.year;
export const alltimeKey=row=>row._recordKey||row._legacyKey||'rank:'+row.gender+':'+row.event+':'+row.rank+':'+row.athlete;
const legacySchoolKey=row=>'school:'+row.gender+':'+row.event;
export const schoolKey=row=>row._recordKey||row._legacyKey||legacySchoolKey(row);
export function ekiden(){return memo('ekiden',computeEkiden);}
function computeEkiden(){
 const old=state.official?
 [...(state.official.hakone||[]).map(x=>({...x,race:'hak'})),...(state.official.otherEkiden||[]).map(x=>({...x,race:x.type}))]:RECENT_EKIDEN;
 const existing=new Set(old.map(row=>`race:${row.race}:${row.year}`));
 const historical=rowsOf('HISTORICAL_EKIDEN').filter(row=>!existing.has(ekidenKey(row)));
 let rows=legacyPatch('ekiden',[...old,...historical],ekidenKey);
 rows=applyManaged('ekiden',rows,ekidenKey);
 return rows.filter(x=>x?.year && ['hak','izu','zen','other'].includes(x.race)).map(x=>({...x,legs:typeof x.legs_text==='string'?parseLegs(x.legs_text):x.legs||[]})).sort((a,b)=>b.year-a.year||['hak','izu','zen','other'].indexOf(a.race)-['hak','izu','zen','other'].indexOf(b.race));
}
function parseLegs(s){return s.split('\n').map(line=>line.split(/[｜|]/).map(x=>x.trim())).filter(x=>x.length>=4).map(([leg,name,km,time,rank])=>({leg:Number(leg),name,km:km||null,time,rank:rank?Number(rank):null}));}
export function schoolRecords(){return memo('school',computeSchoolRecords);}
function computeSchoolRecords(){
 const snapshot=state.official?.school||[];
 const counts=new Map();
 for(const row of snapshot){
   const key=legacySchoolKey(row);
   counts.set(key,(counts.get(key)||0)+1);
 }
 const rows=snapshot.map(row=>{
   const key=legacySchoolKey(row);
   return counts.get(key)>1?{...row,_recordKey:[key,row.athlete,row.date].join(':')}:row;
 });
 return applyManaged('school_record',legacyPatch('school_record',rows,legacySchoolKey),schoolKey);
}
export function alltimeRankings(){return memo('alltime',computeAlltimeRankings);}
function computeAlltimeRankings(){
 const snapshot=state.official?.rankings||[];
 const known=new Set(snapshot.map(row=>[row.gender,row.event,nameSearch(row.athlete)].join(':')));
 const rows=[...snapshot];
 for(const row of rowsOf('VERIFIED_ALLTIME_TIES')){
   if(known.has([row.gender,row.event,nameSearch(row.athlete)].join(':')))continue;
   const tie=rows.findLastIndex(item=>item.gender===row.gender&&item.event===row.event&&Number(item.rank)===row.rank);
   rows.splice(tie<0?rows.length:tie+1,0,row);
 }
 return applyManaged('alltime_rank',legacyPatch('alltime_rank',rows,alltimeKey),alltimeKey);
}
// 歴代ランキング (#archive/alltime) shows only 長距離 events (Liene, 2026-12-08).
// Same rule as the official importer (#344): 800m and longer, 3000mSC, road races,
// half marathon and marathon; sprints, hurdles, relays, jumps, throws, combined
// events and race walks (競歩) are hidden. Display-time only: the official snapshot
// in data/official-records.json and the 学校記録 tab are untouched.
// Labels are checked both raw and after recordLabel(), which turns Chinese labels
// such as 半程马拉松 into ハーフマラソン.
export function isAlltimeLongDistanceRow(row){
 return isLongDistanceEvent(row?.event)||isLongDistanceEvent(recordLabel(row?.event));
}
export function alltimeLongDistanceRankings(){return alltimeRankings().filter(isAlltimeLongDistanceRow);}
export function comparisonRankings(){return memo('comparison',computeComparisonRankings);}
function computeComparisonRankings(){
 const rows=Object.entries(VERIFIED_5000M).flatMap(([name,row])=>[
   {id:name+':school',name,scope:'schoolRankLabel',rank:row.schoolAllTime,asOf:row.asOf,source:VERIFIED_SCHOOL_SOURCE},
   {id:name+':student',name,scope:'studentSeasonLabel',rank:row.studentSeason,asOf:row.asOf,source:VERIFIED_STUDENT_SOURCE}
 ]);
 return applyManaged('comparison_rank',rows,row=>row.id)
   .filter(row=>['schoolRankLabel','studentSeasonLabel'].includes(row.scope));
}
function legacyResultKey(row){
 return 'ob:'+[row.name,row.date,row.meet,row.event,row.time].map(x=>String(x??'').trim()).join('|').slice(0,178);
}
export function resultGrade(row){
 if(!['student','highSchool','middleSchool','primarySchool'].includes(row.status))return '';
 // Annual imports carry the roster's new academic year. A winter or undated result needs a race-grade override.
 const annualSnapshotGrade=row.id?.startsWith('annual-')&&!/^\d{4}-(?:0[4-9]|1[0-2])(?:-|$)/.test(row.date||'');
 const grade=String(row.gradeAtRace??(annualSnapshotGrade?'':row.grade)??'').normalize('NFKC').trim();
 const value=/^([1-6])(?:年(?:生|級)?)?$/.exec(grade)?.[1]||'';
 const maxGrade={primarySchool:6,student:4,highSchool:3,middleSchool:3}[row.status];
 return Number(value)<=maxGrade?value:'';
}
export function personalResults(){return memo('results',computePersonalResults);}
function datesAgree(a,b){
 const x=String(a||''),y=String(b||'');
 if(!/^\d{4}-\d{2}/.test(x)||!/^\d{4}-\d{2}/.test(y))return false;
 return x===y||(x.length!==y.length&&(x.startsWith(y)||y.startsWith(x)));
}
function variantNameDuplicateIds(rows){
 const drop=new Set();
 const groups=new Map();
 for(const row of rows){
   const seconds=parseTime(row.time);
   if(!Number.isFinite(seconds)||!row.source||row.provisional)continue;
   const key=[athleteKey(row.name),recordLabel(row.event),seconds.toFixed(2)].join('|');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(row);
 }
 const score=row=>(/^\d{4}-\d{2}-\d{2}$/.test(row.date)?4:0)+(row.verification==='primary'?2:0)+(row.gradeAtRace||row.grade?1:0);
 for(const group of groups.values()){
   if(group.length<2)continue;
   const kept=[];
   for(const row of group){
     const twin=kept.find(other=>other.name!==row.name&&datesAgree(other.date,row.date)&&
       (other.rank==null||other.rank===''||row.rank==null||row.rank===''||String(other.rank)===String(row.rank)));
     if(!twin){kept.push(row);continue;}
     if(score(row)>score(twin)){drop.add(twin.id);kept[kept.indexOf(twin)]=row;}
     else drop.add(row.id);
   }
 }
 return drop;
}
function computePersonalResults(){
 if(!catalog)return [];
 const rows=new Map([...catalog.SCHOOL_RESULTS,...catalog.HONDA_SCHOOL_RESULTS,...catalog.SASAKI_SCHOOL_RESULTS,...catalog.KUDO_UNIVERSITY_RESULTS,...catalog.ROSTER_AUDITED_RESULTS,...catalog.EARLIER_ATHLETE_RESULTS,...catalog.ADDITIONAL_RESULTS_2026,...catalog.AOHARU_SCHOOL_RESULTS,...(catalog.AUTO_IMPORTED_RESULTS||[])].map(row=>[row.id,row]));
 const legacy=new Map();
 for(const row of state.official?.results||[]){
   rows.set(row.id,{...row,...catalog.RESULT_CORRECTIONS[row.id],...catalog.ROSTER_RESULT_CORRECTIONS[row.id],...catalog.EARLIER_ATHLETE_CORRECTIONS[row.id]});
   if(/^(?:workbook-|selected-|ob2026-)/.test(row.id)){
     const key=legacyResultKey(row);
     legacy.set(key,[...(legacy.get(key)||[]),row.id]);
   }
 }
 for(const [id,correction] of Object.entries(catalog.RACE_DATE_CORRECTIONS_2026)){
   const row=rows.get(id);
   if(Number(row?.year)===2026)rows.set(id,{...row,...correction});
 }
 for(const edit of state.legacyEdits.filter(x=>x.entity_type==='ob_result')){
   const keys=legacy.get(edit.record_key)||[];
   if(edit.is_deleted){keys.forEach(key=>rows.delete(key));continue;}
   const payload=edit.payload;
   if(!payload||typeof payload!=='object')continue;
   if(!keys.length&&edit.record_key.startsWith('new:')&&payload.link)keys.push('legacy-'+edit.id);
   for(const id of keys){
     const {year,name,grade,gradeAtRace,meet,event,date,time,rank,status,stage,link}=payload;
     const fields=Object.fromEntries(Object.entries({year,name,grade,gradeAtRace,meet,event,date,time,rank,status,stage,source:link})
       .filter(([,value])=>value!==undefined));
     rows.set(id,{...rows.get(id),...fields,id,verification:'legacyEdit',updated_at:edit.updated_at});
   }
 }
 const merged=applyManaged('result',[...rows.values()],x=>x.id);
 // The annual list and specialty archive imported the same four finals.
 const resultsById=new Map(merged.map(row=>[row.id,row]));
 const duplicateIds=new Set();
 for(const [annualId,specialId] of [
   ['annual-30','special-0'],['annual-32','special-1'],
   ['annual-33','special-2'],['annual-34','special-3']
 ]){
   const annual=resultsById.get(annualId),special=resultsById.get(specialId);
   if(!annual||!special||nameSearch(annual.name)!=='佐々木哲'||nameSearch(special.name)!=='佐々木哲'||
      annual.date!==special.date||annual.time!==special.time||annual.rank!==special.rank||
      meetLabel(annual.meet)!==meetLabel(special.meet)||recordLabel(annual.event)!==recordLabel(special.event))continue;
   duplicateIds.add(annual._managed&&!special._managed?specialId:annualId);
 }
 // Keep the archive entry when an approved submission repeats the same Honda result.
 for(const [submissionId,archiveId] of [
   ["submission-9fd926e5-2596-41ce-ab0a-e77e5785926c","honda-school-2024-03-24-5区（5.1km）"],
   ["submission-3a3cc1df-03d9-4d5e-8b41-697314364e77","honda-school-2024-02-04-3区（8km）"],
   ["submission-50742407-a272-4b57-ad19-56f56f3c35e4","honda-school-2023-11-25-5000m"],
   ["submission-dfa7008f-5d0d-44f9-9e05-5e8560e92e7e","honda-school-2023-11-04-7区（5km）"],
   ["submission-3d0e77d7-1966-4371-9ac9-d6336e37224a","honda-school-2023-05-04-3000m"],
   ["submission-68ccc3cd-a75a-4c6b-a5b7-eb382f3c8ea6","honda-school-2023-04-09-3000m"],
   ["submission-8b32efe4-d321-4be7-80c0-8709b992c4a6","honda-school-2023-07-29-3000m"]
 ]){
   const submission=resultsById.get(submissionId),archive=resultsById.get(archiveId);
   if(submission&&archive&&nameSearch(submission.name)==='本田桜二郎'&&nameSearch(archive.name)==='本田桜二郎'&&
      submission.date===archive.date&&parseTime(submission.time)===parseTime(archive.time)){
     duplicateIds.add(submissionId);
   }
 }
 const sorted=merged.filter(row=>!duplicateIds.has(row.id))
   .map(row=>{
     if(row.id==='submission-6d6f9c57-be4a-4916-b4ac-3c5b9daa5768'&&row.date==='2022-11-12'&&
       nameSearch(row.name)==='本田桜二郎'&&row.event==='1区 (3.975km)'&&parseTime(row.time)===729){
       return {...row,meet:'福岡県中学校駅伝競走大会',unit:row.unit||'宅峰中学校',
         rank:row.rank??1,status:row.status||'middleSchool',gradeAtRace:row.gradeAtRace??row.grade??3,
         stage:row.stage||'区間賞'};
     }
     // Fill the verified fields for the original, incomplete Oku-Kuma submission.
     const verified=rows.get(row.id);
     if(row.id!=='submission-3cfa893c-91e8-4f5e-ab56-287f9d825735'||row.event!=='第7区 5.045km'||
       row.date!==verified.date||parseTime(row.time)!==parseTime(verified.time))return row;
     return {...row,meet:verified.meet,event:verified.event,time:verified.time,
       rank:row.rank??verified.rank,status:row.status||verified.status,
       gradeAtRace:row.gradeAtRace??row.grade??verified.gradeAtRace};
   })
   .map(row=>recordLabel(row.event)==='ハーフマラソン'&&
     /^https:\/\/waseda-ac\.jp\/competition\/detail\/(327|557)$/.test(row.source)&&/^\d+:\d{2}\.[0-5]\d$/.test(row.time)
     ?{...row,time:row.time.replace('.',':')}:row)
   .filter(x=>x.id&&x.name&&(x.event||x.verification==='userProvided'))
   .sort((a,b)=>Number(b.year)-Number(a.year)||String(b.date||'').localeCompare(String(a.date||'')));
 const variantDuplicates=variantNameDuplicateIds(sorted);
 return variantDuplicates.size?sorted.filter(row=>!variantDuplicates.has(row.id)):sorted;
}
// The same official result recorded twice under two spellings of one athlete (reviewed aliases only).
// Same athlete key, different spelling, same event, same mark, dates that agree (a month-only date
// agrees with a day inside that month) and rank that does not contradict. Keeps the row with the
// fuller date, then the better-verified one. Rows already spelled the same are left as they are.
export function specialtyPbs(name){return memo('specialty:'+(name||''),()=>computeSpecialtyPbs(name));}
function computeSpecialtyPbs(name){
 return applyManaged('specialty_pb',[...(state.official?.specialtyPb||[]),...rowsOf('EARLIER_SPECIALTY_PBS')],x=>x.id)
   .filter(x=>!name||athleteKey(x.name)===athleteKey(name));
}
export function sectionRecords(){return memo('sections',computeSectionRecords);}
function computeSectionRecords(){
 const records=new Map(rowsOf('HAKONE_SECTION_RECORDS').map(row=>[row.id,row]));
 for(const row of state.official?.sectionRecords||[])records.set(row.id,row);
 return applyManaged('section_record',[...records.values()],x=>x.id);
}
export function legHonors(race,leg){
 if(!leg.name||!leg.time||!race.source)return [];
 const sameLeg=row=>row.race===race.race&&Number(row.year)===Number(race.year)&&
   Number(row.leg)===Number(leg.leg)&&athleteKey(row.name)===athleteKey(leg.name)&&row.time===leg.time;
 const record=rowsOf('EKIDEN_RECORD_HONORS').find(sameLeg);
 const japaneseBest=sectionRecords().find(row=>row.scope==='japanese'&&sameLeg(row));
 const honors=[];
 if(Number(leg.rank)===1){
   honors.push({kind:record?.sharedFirst?'legSharedAward':'legAward',source:record?.sharedFirst?record.source:race.source});
 }
 if(record)honors.push(record);
 if(japaneseBest)honors.push({kind:'legJapaneseBest',source:japaneseBest.source});
 return honors;
}
export function athleteEkidenHonors(name){
 const results=[];
 for(const race of ekiden()){
   for(const leg of race.legs){
     if(athleteKey(leg.name)!==athleteKey(name))continue;
     const honors=legHonors(race,leg);
     if(honors.length)results.push({race:race.race,year:race.year,leg:leg.leg,time:leg.time,honors});
   }
 }
 return results;
}
export function parseTime(s){if(!s)return Infinity;const parts=String(s).trim().split(':').map(Number);if(!parts.length||parts.some(n=>!Number.isFinite(n)))return Infinity;return parts.reduce((a,b)=>a*60+b,0);}
export function formatPace(s,km){const v=parseTime(s);if(!Number.isFinite(v))return null;const n=Math.round(v/km);return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}/km`;}
export async function checkAdmin(db){
 const {data:{user},error}=await db.auth.getUser();if(error||!user)return {ok:false,user:null};
 const providers=user.app_metadata?.providers||[];
 const hasGoogle=user.app_metadata?.provider==='google'||providers.includes('google');
 if(!hasGoogle)return {ok:false,user};
 const {data:row,error:e}=await db.from('wsd_community_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(!e && row)return {ok:true,user};
 // New site-specific grants are checked by a protected SQL function, not user_metadata.
 const {data:atlasAdmin,error:atlasError}=await db.rpc('wsd_atlas_is_google_admin');
 return {ok:!atlasError && atlasAdmin===true,user};
}
