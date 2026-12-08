// Point-in-time ranking ("time machine"): for a chosen date and event, list Waseda athletes
// ordered by the best mark this site has recorded on or before that date.
// It only reads already-recorded, sourced results. It never derives or writes personal bests.
import {athletes,ekiden,athleteKey,officialAthleteName,parseTime,personalResults,resultGrade} from './data.js';
import {meetLabel,recordLabel} from './record-names.js';
import {TIME_MACHINE_GENDER_SOURCES} from '../data/time-machine-gender.js';
import {t} from './i18n.js';

// [label after recordLabel(), shortest plausible seconds, longest plausible seconds]
// The window only guards against typos and unit mix-ups; it never rewrites a mark.
export const TIME_MACHINE_EVENTS=[
 ['800m',100,200],['1500m',200,360],['3000m',420,800],['3000m障害',480,800],
 ['5000m',750,1500],['10000m',1560,3000],['5km',800,1500],['10km',1600,3000],
 ['ハーフマラソン',3300,6000],['マラソン',7000,14400],
 ['5000m競歩',1000,2400],['10000m競歩',2100,4200]
];
const WINDOWS=new Map(TIME_MACHINE_EVENTS.map(([id,min,max])=>[id,[min,max]]));
const DAY=/^\d{4}-\d{2}-\d{2}$/;

export function timeMachineEvent(raw){
 const label=recordLabel(raw).replace(/[・･][^・･]*の部$/,'').trim();
 return WINDOWS.has(label)?label:'';
}
// A result dated only to a month (or a year) is known to fall somewhere inside that span.
export function dateBounds(date){
 const text=String(date??'').trim();
 if(DAY.test(text))return [text,text];
 const month=/^(\d{4})-(\d{2})$/.exec(text);
 if(month){
   const last=new Date(Date.UTC(Number(month[1]),Number(month[2]),0)).getUTCDate();
   return [`${text}-01`,`${text}-${String(last).padStart(2,'0')}`];
 }
 if(/^\d{4}$/.test(text))return [`${text}-01-01`,`${text}-12-31`];
 return null;
}
export function shiftDay(date,days){
 const [y,m,d]=date.split('-').map(Number);
 return new Date(Date.UTC(y,m-1,d+days)).toISOString().slice(0,10);
}
export function isDay(value){
 return DAY.test(String(value||''))&&shiftDay(String(value),0)===value;
}

// Same fact = same athlete + same date + same time, whatever the event name says (as the importer does).
function preferred(a,b){
 const score=row=>(row.grade?2:0)+(row.verification==='primary'?1:0)+(DAY.test(row.date)?4:0);
 return score(b)>score(a)?b:a;
}
export function buildTimeMachineData(results,{genderOf=()=>''}={}){
 const facts=new Map();
 // Enrolment evidence from every sourced row, whatever its event: used only to leave out
 // athletes who had already left (4th-year season finished, or an OB result) on the chosen date.
 const people=new Map();
 const person=key=>{let known=people.get(key);if(!known){known={student:[],fourth:new Set(),ob:[]};people.set(key,known);}return known;};
 for(const row of results){
   if(!row.source||row.provisional)continue;
   const key=athleteKey(row.name);
   const bounds=dateBounds(row.date);
   if(bounds&&row.status==='OB')person(key).ob.push(bounds);
   if(bounds&&row.status==='student'){
     person(key).student.push(bounds);
     if(resultGrade(row)==='4'&&bounds[0].slice(0,7)===bounds[1].slice(0,7)){
       const [year,month]=bounds[1].split('-').map(Number);
       person(key).fourth.add(month>=4?year:year-1);
     }
   }
   if(row.status!=='student')continue;
   const event=timeMachineEvent(row.event);
   if(!event)continue;
   const seconds=parseTime(row.time);
   const [min,max]=WINDOWS.get(event);
   if(!(seconds>=min&&seconds<=max))continue; // DNS/DNF/DQ and non-numeric marks fall out here
   if(!bounds)continue;
   const entry={key,name:row.name,event,seconds,time:row.time,date:row.date,lo:bounds[0],hi:bounds[1],
     meet:row.meet,grade:resultGrade(row),source:row.source,verification:row.verification,id:row.id};
   const factKey=[entry.key,entry.date,seconds.toFixed(2)].join('|');
   facts.set(factKey,facts.has(factKey)?preferred(facts.get(factKey),entry):entry);
 }
 const byEvent=new Map(TIME_MACHINE_EVENTS.map(([id])=>[id,[]]));
 for(const entry of facts.values())byEvent.get(entry.event).push(entry);
 const names=new Map();
 for(const entry of facts.values()){
   const canonical=officialAthleteName(entry.name);
   if(canonical!==entry.name){names.set(entry.key,canonical);continue;}
   const known=names.get(entry.key);
   if(!known||(!/\s/.test(known)&&/\s/.test(entry.name)))names.set(entry.key,entry.name);
 }
 return {byEvent,names,genderOf,people,size:facts.size};
}
// True when the data shows the athlete had left by `date`: an OB result on or before it, a
// finished 4th-year season with no later student result, or no student result for two years.
// This only decides who appears in a list. It never changes or fills in a mark.
export function hasLeft(data,key,date){
 const info=data.people.get(key);
 if(!info)return false;
 const lastStudent=info.student.filter(bounds=>bounds[1]<=date).map(bounds=>bounds[1]).sort().at(-1)||'';
 if(info.ob.some(bounds=>bounds[1]<=date&&bounds[1]>=lastStudent))return true;
 if(lastStudent&&lastStudent<shiftDay(date,-731))return true;
 for(const year of info.fourth){
   const next=`${year+1}-04-01`;
   if(next<=date&&!info.student.some(bounds=>bounds[0]>=next&&bounds[1]<=date))return true;
 }
 return false;
}

// ranked: best mark per athlete among results certainly dated on or before `date`.
export function rankAsOf(data,{event,date,gender='男'}){
 const entries=data.byEvent.get(event)||[];
 const best=new Map();
 let ambiguous=0;
 const left=new Set();
 for(const entry of entries){
   if(entry.hi>date){
     if(entry.lo<=date)ambiguous++;
     continue;
   }
   if(hasLeft(data,entry.key,date)){left.add(entry.key);continue;}
   const current=best.get(entry.key);
   if(!current||entry.seconds<current.seconds||(entry.seconds===current.seconds&&entry.hi<current.hi))best.set(entry.key,entry);
 }
 const all=[...best.values()].map(entry=>({...entry,gender:data.genderOf(entry.key)||'',displayName:data.names.get(entry.key)||entry.name}))
   .sort((a,b)=>a.seconds-b.seconds||a.hi.localeCompare(b.hi)||a.key.localeCompare(b.key));
 const counts={男:0,女:0,'':0};
 for(const row of all)counts[row.gender]++;
 const rows=all.filter(row=>row.gender===gender);
 let previous=null,rank=0;
 rows.forEach((row,index)=>{
   if(previous===null||row.seconds!==previous){rank=index+1;previous=row.seconds;}
   row.rank=rank;
 });
 return {rows,counts,ambiguous,left:left.size};
}
export function coverage(data,event){
 const entries=data.byEvent.get(event)||[];
 if(!entries.length)return null;
 const dates=entries.map(entry=>entry.hi).sort();
 return {first:dates[0],last:dates.at(-1),count:entries.length,athletes:new Set(entries.map(entry=>entry.key)).size};
}

// Quick dates: eve of each recent 三大駅伝 (race date known), and 4/1 of each season with real data.
export function timeMachinePresets(data,races,today,minAthletes=15){
 // A quick date is offered only when its busiest event already has enough athletes before it.
 const deep=date=>Math.max(0,...[...data.byEvent.values()].map(rows=>new Set(rows.filter(entry=>entry.hi<=date).map(entry=>entry.key)).size))>=minAthletes;
 const eves=[];
 for(const race of races){
   if(!['hak','izu','zen'].includes(race.race))continue;
   const first=/\d{4}-\d{2}-\d{2}/.exec(String(race.date||''))?.[0];
   if(!first||first>today)continue;
   const date=shiftDay(first,-1);
   if(deep(date))eves.push({race:race.race,year:race.year,date});
 }
 eves.sort((a,b)=>b.date.localeCompare(a.date));
 const seasons=[];
 for(let year=Number(today.slice(0,4));year>=2000;year--){
   const date=`${year}-04-01`;
   if(date<=today&&deep(date))seasons.push({year,date});
 }
 return {eves,seasons};
}

let cache=null;
export function timeMachineData(){
 const results=personalResults();
 if(cache?.results===results&&cache.athletes===athletes())return cache.data;
 const roster=athletes();
 const gender=new Map();
 for(const row of roster)if(row.gender)gender.set(athleteKey(row.name),row.gender);
 // 三大駅伝 are men's races; a runner in one of those line-ups is recorded as male.
 const men=new Set();
 for(const race of ekiden())if(['hak','izu','zen'].includes(race.race))for(const leg of race.legs||[])if(leg.name)men.add(athleteKey(leg.name));
 const fromRows=new Map();
 for(const row of results)if(['男','女'].includes(row.gender))fromRows.set(athleteKey(row.name),row.gender);
 // Athletes with no gender in the roster: use the 男子/女子 heading of the official result page.
 const fromSections=new Map(TIME_MACHINE_GENDER_SOURCES.map(([name,g])=>[athleteKey(name),g]));
 const genderOf=key=>gender.get(key)||fromRows.get(key)||(men.has(key)?'男':'')||fromSections.get(key)||'';
 const data=buildTimeMachineData(results,{genderOf});
 const links=new Map(roster.map(row=>[athleteKey(row.name),row.name]));
 data.profileName=key=>links.get(key)||'';
 cache={results,athletes:roster,data};
 return data;
}

const EVE_KEY={hak:'introHak',izu:'introIzu',zen:'introZen'};
const todayText=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const GENDERS=[['男','male'],['女','female'],['','tmGenderUnknown']];

export function renderTimeMachine(host,{E,sourceLink,params,url}){
 const data=timeMachineData();
 const today=todayText();
 const presets=timeMachinePresets(data,ekiden(),today);
 const available=TIME_MACHINE_EVENTS.map(([id])=>id).filter(id=>(data.byEvent.get(id)||[]).length);
 const state={
   date:isDay(params.get('date'))?params.get('date'):today,
   event:available.includes(params.get('event'))?params.get('event'):available.includes('5000m')?'5000m':available[0],
   gender:['男','女',''].includes(params.get('gender')??'男')?(params.get('gender')??'男'):'男'
 };
 const chip=(date,label,title)=>`<button type="button" class="tm-chip" data-date="${E(date)}" title="${E(title||date)}">${E(label)}</button>`;
 const raceLabel=race=>t(EVE_KEY[race]);
 host.innerHTML=`<section class="tm" aria-labelledby="tm-heading">
 <h2 id="tm-heading" class="tm-heading">${E(t('tmBasis'))}</h2>
 <p class="tm-intro">${E(t('tmIntro'))}</p>
 <div class="filterbar tm-controls">
  <label class="field">${E(t('date'))}<input id="tm-date" type="date" max="${E(today)}" value="${E(state.date)}"></label>
  <label class="field">${E(t('event'))}<select id="tm-event">${available.map(id=>`<option value="${E(id)}">${E(id)}</option>`).join('')}</select></label>
  <div class="field tm-gender" role="group" aria-label="${E(t('filterGender'))}"><span>${E(t('filterGender'))}</span>
   <div class="tm-seg">${GENDERS.map(([value])=>`<button type="button" data-gender="${E(value)}"></button>`).join('')}</div></div>
 </div>
 <div class="tm-presets">
  <div class="tm-preset-row"><span class="micro">${E(t('tmPresetQuick'))}</span>${chip(today,t('tmPresetToday'),today)}</div>
  ${presets.eves.length?`<div class="tm-preset-row"><span class="micro">${E(t('tmPresetEve'))}</span>${presets.eves.map(item=>chip(item.date,t('tmPresetEveChip',{race:raceLabel(item.race),year:item.year}),item.date)).join('')}</div>`:''}
  ${presets.seasons.length?`<div class="tm-preset-row"><span class="micro">${E(t('tmPresetSeason'))}</span>${presets.seasons.map(item=>chip(item.date,t('tmPresetSeasonChip',{year:item.year}),item.date)).join('')}</div>`:''}
 </div>
 <div id="tm-result" class="tm-result" aria-live="polite"></div>
 </section>`;
 const $=selector=>host.querySelector(selector);
 $('#tm-event').value=state.event;
 const draw=()=>{
   const view=rankAsOf(data,state);
   const cov=coverage(data,state.event);
   const genderName=state.gender?t(state.gender==='男'?'male':'female'):t('tmGenderUnknown');
   for(const button of host.querySelectorAll('[data-gender]')){
     const value=button.dataset.gender;
     button.textContent=`${t(GENDERS.find(([g])=>g===value)[1])} ${view.counts[value]}`;
     button.setAttribute('aria-pressed',String(value===state.gender));
   }
   for(const button of host.querySelectorAll('.tm-chip'))button.setAttribute('aria-pressed',String(button.dataset.date===state.date));
   const body=view.rows.length?`<div class="tm-head" aria-hidden="true"><span>${E(t('tmColRank'))}</span><span>${E(t('tmColAthlete'))}</span><span>${E(t('tmColMark'))}</span><span>${E(t('tmColMeet'))}</span><span>${E(t('tmColSource'))}</span></div>
   <ol class="tm-list">${view.rows.map(row=>{
     const profile=data.profileName(row.key);
     const name=profile?`<a href="#athletes?name=${encodeURIComponent(profile)}">${E(row.displayName)}</a>`:E(row.displayName);
     const grade=row.grade?t({1:'first',2:'second',3:'third',4:'fourth'}[row.grade]):'';
     return `<li class="tm-row"><span class="tm-rank">${E(row.rank)}</span>
     <div class="tm-who"><strong>${name}</strong>${grade?`<small>${E(t('tmGradeAtMark',{grade}))}</small>`:''}</div>
     <span class="tm-mark mono">${E(row.time)}</span>
     <div class="tm-meet"><span>${E(meetLabel(row.meet))}</span><small>${E(row.date)}</small></div>
     <span class="tm-src">${sourceLink(row.source)}</span></li>`;
   }).join('')}</ol>`:`<p class="tm-empty">${E(t('tmEmpty'))}</p>`;
   const hints=[
     cov?t('tmCoverage',{event:state.event,from:cov.first,to:cov.last,count:cov.count}):'',
     view.counts['']&&state.gender!==''?t('tmUnknownHint',{n:view.counts['']}):'',
     view.left?t('tmLeft',{n:view.left}):'',
     view.ambiguous?t('tmAmbiguous',{n:view.ambiguous}):''
   ].filter(Boolean);
   $('#tm-result').innerHTML=`<h3 class="tm-title">${E(t('tmResultTitle',{date:state.date,event:state.event,gender:genderName}))}
   <span class="tm-count">${E(t('tmCount',{n:view.rows.length}))}</span></h3>${body}
   <p class="note">${E(t('tmNote'))}</p>${hints.map(text=>`<p class="micro tm-hint">${E(text)}</p>`).join('')}`;
 };
 const sync=()=>{
   const query=new URLSearchParams({date:state.date,event:state.event,gender:state.gender});
   const next=location.hash?`#archive/timemachine?${query}`:`/archive/timemachine/?${query}`;
   if(url)url(next);
   draw();
 };
 $('#tm-date').addEventListener('change',event=>{
   if(isDay(event.target.value)){state.date=event.target.value;sync();}
 });
 $('#tm-event').addEventListener('change',event=>{state.event=event.target.value;sync();});
 host.addEventListener('click',event=>{
   const chipButton=event.target.closest('.tm-chip');
   const genderButton=event.target.closest('[data-gender]');
   if(chipButton){state.date=chipButton.dataset.date;$('#tm-date').value=state.date;sync();}
   else if(genderButton){state.gender=genderButton.dataset.gender;sync();}
 });
 draw();
}
