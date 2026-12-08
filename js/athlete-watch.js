import {COMPETITIONS} from '../data/competition-schedule.js';
import {EKIDEN_COURSES} from '../data/ekiden-courses.js';
import {profileGrowthEvents,renderAthleteComparison} from './analysis-charts.js';
import {athletes,ekiden,athleteKey,officialAthleteName,parseTime,personalResults,specialtyPbs} from './data.js';
import {meetLabel,recordLabel} from './record-names.js';

const storageKey='atlas-athlete-watch';
const readSaved=()=>{
 try{
   const value=JSON.parse(localStorage.getItem(storageKey));
   // Older saves stored nameSearch keys; map reviewed variants onto the shared athlete key.
   return new Set(Array.isArray(value)?value.filter(item=>typeof item==='string').map(athleteKey):[]);
 }catch{return new Set();}
};
const saved=readSaved();
const comparison=new Set();
let event='5000m';
const seasonFilters={name:'',year:'',event:''};

export function setWatchSeasonFilter(field,value){
 if(Object.hasOwn(seasonFilters,field))seasonFilters[field]=value;
 if(field==='name')seasonFilters.event='';
}

export function toggleWatched(name){
 const key=athleteKey(name);
 if(saved.delete(key))comparison.delete(key);
 else saved.add(key);
 try{localStorage.setItem(storageKey,JSON.stringify([...saved]));}catch{}
}

export function setCompared(name,checked){
 const key=athleteKey(name);
 if(!checked)comparison.delete(key);
 else if(saved.has(key)&&comparison.size<3)comparison.add(key);
}

const pbFields=new Map([['1500m','pb1500'],['5000m','pb5000'],['10000m','pb10000'],['ハーフマラソン','pbHalf']]);
const eventMatch=(row,value)=>recordLabel(row.event).replace(/\s/g,'')===value;
const dated=row=>String(row.date||row.year||'');
const byDate=(a,b)=>dated(b).localeCompare(dated(a));
const usable=row=>row.time&&Number.isFinite(parseTime(row.time));
const athleteHref=name=>'#athletes?name='+encodeURIComponent(name);

export function setWatchEvent(value){
 if(profileGrowthEvents.includes(value))event=value;
}

export function watchStar(name,t,E){
 const active=saved.has(athleteKey(name));
 return `<button class="btn btn-sm watch-star" type="button" data-watch-name="${E(name)}"
 aria-pressed="${active}" aria-label="${E(t('watchToggle',{name:officialAthleteName(name)}))}">${active?'★':'☆'}</button>`;
}

// Matched recent editions share the published course and leg distances.
// https://www.hakone-ekiden.jp/course/
// https://www.izumo-ekiden.jp/outline/
// https://daigaku-ekiden.com/about/index.html
const relayEditions={
 hak:{2025:[101,'2025-01-02','2025-01-03'],2026:[102,'2026-01-02','2026-01-03']},
 izu:{2025:[37,'2025-10-13'],2026:[38,'2026-10-12']},
 zen:{2025:[57,'2025-11-02'],2026:[58,'2026-11-01']}
};
function relayRows(selected,raceName){
 const keys=new Set(selected.map(row=>athleteKey(row.name)));
 const groups=new Map();
 for(const race of ekiden()){
   if(!['hak','izu','zen'].includes(race.race)||!race.source)continue;
   for(const leg of race.legs){
     const key=athleteKey(leg.name);
     if(!keys.has(key)||!leg.leg||!usable(leg))continue;
     const edition=relayEditions[race.race][race.year];
     const sameCourse=edition&&(!leg.km||Number(leg.km)===EKIDEN_COURSES[race.race].distances[leg.leg-1]);
     const groupKey=`${race.race}:${sameCourse?'2025-26':race.year}:${leg.leg}`;
     const group=groups.get(groupKey)||{title:`${raceName(race.race)} · ${leg.leg}`,rows:new Map()};
     const rows=group.rows.get(key)||[];
     const date=edition?(race.race==='hak'&&leg.leg>5?edition[2]:edition[1]):race.date;
     rows.push({...leg,source:race.source,date,year:race.year,edition:race.edition||edition?.[0]});
     group.rows.set(key,rows);
     groups.set(groupKey,group);
   }
 }
 return [...groups.values()].filter(group=>group.rows.size>1);
}

function renderWatchUpdates(watched, results, {t,E,sourceLink,today,competitionDate}){
 const names=new Map(watched.map(row=>[athleteKey(row.name),row.name]));
 const athleteLink=name=>`<a href="${athleteHref(name)}">${E(officialAthleteName(name))}</a>`;
 const cutoff=new Date(today+'T00:00:00Z');
 cutoff.setUTCDate(cutoff.getUTCDate()-89);
 const firstDay=cutoff.toISOString().slice(0,10);
 const recent=results.filter(row=>names.has(athleteKey(row.name))&&usable(row)&&
   /^\d{4}-\d{2}-\d{2}$/.test(row.date)&&row.date>=firstDay&&row.date<=today).sort(byDate).slice(0,12);
 const upcoming=COMPETITIONS.filter(meet=>(meet.end||meet.start)>=today)
   .sort((a,b)=>a.start.localeCompare(b.start)).flatMap(meet=>{
     const entries=(meet.entries||[]).flatMap(entry=>{
       const entered=entry.athletes.map(name=>names.get(athleteKey(name))).filter(Boolean);
       const reserves=(entry.reserves||[]).map(name=>names.get(athleteKey(name))).filter(Boolean);
       return (entered.length||reserves.length)&&(entry.source||meet.entrySource)?[{entry,entered,reserves}]:[];
     });
     return entries.length?[{meet,entries}]:[];
   });
 return `<div class="watch-updates">
 <section aria-labelledby="watch-upcoming-heading">
 <h2 id="watch-upcoming-heading">${E(t('watchUpcomingEntries'))}</h2>
 ${upcoming.length?`<ul class="watch-update-list">${upcoming.map(({meet,entries})=>`<li>
   <time class="muted" datetime="${E(meet.start)}">${E(competitionDate(meet))}</time>
   <h3><a href="#schedule?meet=${encodeURIComponent(meet.id)}">${E(meet.title)}</a></h3>
   ${meet.entryStatus?`<span class="tag">${E(t(meet.entryStatus))}</span>`:''}
   <ul class="watch-entry-list">${entries.map(({entry,entered,reserves})=>`<li>
     <strong>${E(entry.title?t(entry.title,{count:entry.athletes.length+(entry.reserves?.length||0)}):recordLabel(entry.event))}</strong>
     ${entry.start?` · ${E(t('scheduleStartTime',{time:entry.start}))}`:''}
     ${entered.length?`<div>${entered.map(athleteLink).join(' · ')}</div>`:''}
     ${reserves.length?`<div>${E(t('scheduleEntryReserves'))} · ${reserves.map(athleteLink).join(' · ')}</div>`:''}
     ${sourceLink(entry.source||meet.entrySource)}</li>`).join('')}</ul>
 </li>`).join('')}</ul>`:`<p class="muted">${E(t('watchUpcomingEmpty'))}</p>`}
 </section>
 <section aria-labelledby="watch-results-heading">
 <h2 id="watch-results-heading">${E(t('watchLatestResults'))}</h2>
 ${recent.length?`<ul class="watch-update-list">${recent.map(row=>`<li>
   <time class="muted" datetime="${E(row.date)}">${E(row.date)}</time>
   <h3>${athleteLink(names.get(athleteKey(row.name)))}</h3>
   <div class="watch-mark"><span>${E(recordLabel(row.event))}</span> <strong class="mono">${E(row.time)}</strong>
   ${row.provisional?`<span class="tag">${E(t('resultProvisional'))}</span>`:''}</div>
   <span class="subline">${E(meetLabel(row.meet))}${row.stage?` · ${E(recordLabel(row.stage))}`:''}</span>
   ${sourceLink(row.source)}
 </li>`).join('')}</ul>`:`<p class="muted">${E(t('watchResultsEmpty'))}</p>`}
 </section>
 </div>`;
}

function renderSeasonReview(watched, results, {t,E,sourceLink,today,athleteRaceEntries,renderAthleteEkiden}){
 const name=watched.find(row=>row.name===seasonFilters.name)?.name||watched[0].name;
 const marks=results.filter(row=>athleteKey(row.name)===athleteKey(name))
   .filter(row=>!row.date||row.date<=today).sort(byDate);
 const relays=athleteRaceEntries(name,marks);
 const yearOf=row=>dated(row).slice(0,4);
 const years=[...new Set([...marks.map(yearOf),...relays.map(({race})=>String(race.year))])]
   .filter(year=>/^\d{4}$/.test(year)&&year<=today.slice(0,4)).sort().reverse();
 const year=years.includes(seasonFilters.year)?seasonFilters.year:years[0]||today.slice(0,4);
 const season=marks.filter(row=>yearOf(row)===year);
 const events=[...new Set(season.map(row=>recordLabel(row.event)).filter(Boolean))].sort();
 const discipline=events.includes(seasonFilters.event)?seasonFilters.event:'';
 const timeline=discipline?season.filter(row=>recordLabel(row.event)===discipline):season;
 const best=new Map();
 for(const row of timeline){
   const key=recordLabel(row.event);
   if(!profileGrowthEvents.includes(key)||row.provisional||!usable(row)||parseTime(row.time)<=0)continue;
   if(!best.has(key)||parseTime(row.time)<parseTime(best.get(key).time))best.set(key,row);
 }
 const filter=(id,label,options,active)=>`<label class="field">${E(t(label))}
   <select id="watch-season-${id}" data-watch-season="${id}">${options.map(([key,text])=>
     `<option value="${E(key)}" ${key===active?'selected':''}>${E(text)}</option>`).join('')}</select></label>`;
 const list=rows=>`<ul class="watch-update-list">${rows.map(row=>`<li>
   <span class="muted">${E(dated(row)||t('watchUnknownDate'))}</span>
   <div class="watch-mark"><strong>${E(recordLabel(row.event))}</strong>
   <strong class="mono">${E(row.time||'—')}</strong>
   ${row.provisional?`<span class="tag">${E(t('resultProvisional'))}</span>`:''}</div>
   <span class="subline">${E(meetLabel(row.meet))}${row.stage?` · ${E(recordLabel(row.stage))}`:''}</span>
   ${sourceLink(row.source)}
 </li>`).join('')}</ul>`;
 const seasonRelays=relays.filter(({race})=>String(race.year)===year&&(!race.date||race.date<=today));
 return `<section class="watch-season-review" aria-labelledby="watch-season-heading">
 <h2 id="watch-season-heading">${E(t('watchSeasonReview'))}</h2>
 <div class="watch-season-filters">
 ${filter('name','profile',watched.map(row=>[row.name,officialAthleteName(row.name)]),name)}
 ${filter('year','years',(years.length?years:[year]).map(value=>[value,value]),year)}
 ${filter('event','event',[['',t('watchAllEvents')],...events.map(value=>[value,value])],discipline)}
 </div>
 <a href="${athleteHref(name)}">${E(t('watchOpenAthlete'))} →</a>
 <div class="watch-updates">
 <section aria-labelledby="watch-season-best"><h3 id="watch-season-best">${E(t('watchSeason',{year}))}</h3>
 ${best.size?list([...best.values()].sort((a,b)=>recordLabel(a.event).localeCompare(recordLabel(b.event)))):
   `<p class="muted">${E(t('watchSeasonBestEmpty'))}</p>`}</section>
 <section aria-labelledby="watch-season-timeline"><h3 id="watch-season-timeline">${E(t('watchSeasonTimeline'))}</h3>
 ${timeline.length?list(timeline.slice(0,6)):`<p class="muted">${E(t('empty'))}</p>`}
 ${timeline.length>6?`<details><summary>${E(t('watchSeasonMore',{count:timeline.length-6}))}</summary>${list(timeline.slice(6))}</details>`:''}
 </section>
 </div>
 ${renderAthleteEkiden(seasonRelays)||`<p class="muted">${E(t('watchSeasonRelayEmpty'))}</p>`}
 </section>`;
}

export function renderWatchPage({t,E,sourceLink,raceName,today,competitionDate,athleteRaceEntries,renderAthleteEkiden}){
 const watched=athletes().filter(row=>saved.has(athleteKey(row.name)));
 const selected=watched.filter(row=>comparison.has(athleteKey(row.name)));
 const comparing=selected.length>=2;
 const year=Number(today.slice(0,4));
 const value=(row,relay=false)=>row?.time?`<strong class="mono">${E(row.time)}</strong>${row.provisional?` <small>${E(t('resultProvisional'))}</small>`:''}
 <span class="subline">${E(relay?(row.edition?t('watchEdition',{year:row.year,edition:row.edition}):row.year):meetLabel(row.meet))}</span>
 <span class="subline">${E(dated(row)||t('watchUnknownDate'))} · ${sourceLink(row.source)||E(t('watchUnknownSource'))}</span>`:'—';
 const rows=watched.length?personalResults():[];
 const pbField=pbFields.get(event);
 const columns=selected.map(athlete=>{
   const key=athleteKey(athlete.name);
   const marks=rows.filter(row=>athleteKey(row.name)===key&&eventMatch(row,event)&&usable(row)).sort(byDate);
   const specialized=pbField?null:specialtyPbs(athlete.name).find(row=>eventMatch(row,event)&&usable(row));
   const racePb=marks.filter(row=>row.pb).sort((a,b)=>parseTime(a.time)-parseTime(b.time))[0];
   const time=(pbField?athlete[pbField]:specialized?.time)||racePb?.time;
   const pbMatch=marks.find(row=>row.time===time&&row.pb)||marks.find(row=>row.time===time&&row.source);
   const pb=time?{...specialized,...pbMatch,time,source:pbMatch?.source||(pbField?athlete._pbSources?.[pbField]:specialized?.source)}:null;
   const best=marks.filter(row=>Number(dated(row).slice(0,4))===year).sort((a,b)=>parseTime(a.time)-parseTime(b.time))[0];
   const recent=[...new Map(marks.filter(row=>dated(row)).map(row=>[[dated(row),meetLabel(row.meet),row.time].join('|'),row])).values()].slice(0,3);
   return {name:athlete.name,marks,pb,best,recent,preview:pbField==='pbHalf'?athlete._halfPreview:null};
 });
 const table=(caption,body)=>`<div class="table-wrap watch-table"><table class="data-table"><caption>${E(caption)}</caption>
 <thead><tr><th scope="col">${E(t('event'))}</th>${selected.map(row=>`<th scope="col"><a href="${athleteHref(row.name)}">${E(officialAthleteName(row.name))}</a></th>`).join('')}</tr></thead>
 <tbody>${body}</tbody></table></div>`;
 const row=(label,cells)=>`<tr><th scope="row">${E(label)}</th>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`;
 const relays=comparing?relayRows(selected,raceName):[];

 return `<a class="btn btn-sm" href="#athletes">← ${E(t('navAthletes'))}</a>
 <h1>${E(t('watchTitle'))}</h1><p>${E(t('watchIntro'))}</p>
 ${watched.length?`<ul class="watch-list">${watched.map(athlete=>{
   const checked=comparison.has(athleteKey(athlete.name));
   return `<li><a href="${athleteHref(athlete.name)}">${E(officialAthleteName(athlete.name))}</a>
   ${watchStar(athlete.name,t,E)} <label><input type="checkbox" data-compare-name="${E(athlete.name)}" aria-label="${E(t('watchCompare')+' '+officialAthleteName(athlete.name))}" ${checked?'checked':selected.length>=3?'disabled':''}> ${E(t('watchCompare'))}</label></li>`;
 }).join('')}</ul>`:`<p>${E(t('watchEmpty'))}</p>`}
 ${watched.length&&!comparing?renderWatchUpdates(watched,rows,{t,E,sourceLink,today,competitionDate})+
   renderSeasonReview(watched,rows,{t,E,sourceLink,today,athleteRaceEntries,renderAthleteEkiden}):''}
 ${comparing?`<label class="field watch-event">${E(t('event'))}<select id="watch-event">${profileGrowthEvents.map(key=>`<option value="${E(key)}" ${event===key?'selected':''}>${E(key)}</option>`).join('')}</select></label>
 ${renderAthleteComparison(columns,event,{t,E,sourceLink})}
 ${table(t('watchComparisonTable'),row(t('pb'),columns.map(c=>value(c.pb)+(c.preview?`<span class="subline">${E(t('halfPreview',{time:c.preview.time}))} ${sourceLink(c.preview.source)}</span>`:'')))+row(t('watchSeason',{year}),columns.map(c=>value(c.best)))+
 row(t('watchRecent'),columns.map(c=>c.recent.length?`<ul>${c.recent.map(r=>`<li>${value(r)}</li>`).join('')}</ul>`:'—')))}
 <h2>${E(t('watchRelay'))}</h2><p>${E(t('watchRelayNote'))}</p>
 ${relays.length?table(t('watchRelay'),relays.map(group=>row(group.title,selected.map(athlete=>{
   const marks=group.rows.get(athleteKey(athlete.name))||[];
   return marks.length?`<ul>${marks.map(mark=>`<li>${value(mark,true)}</li>`).join('')}</ul>`:'—';
 }))).join('')):`<p>${E(t('watchRelayEmpty'))}</p>`}`:''}`;
}
