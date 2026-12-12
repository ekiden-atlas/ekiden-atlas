import {EKIDEN_COURSES} from '../data/ekiden-courses.js';
import {HAKONE_GUIDE_SOURCE} from '../data/hakone-2027-athlete-guide.js';
import {athleteGuide,matchesAthleteSearch} from './athlete-search.js';
import {profileGrowthEvents,renderAthleteGrowth,selectAthleteGrowthResult,renderEkidenRankChart} from './analysis-charts.js';
import {renderWatchPage,watchStar,toggleWatched,setCompared,setWatchEvent,setWatchSeasonFilter} from './athlete-watch.js';
import {CLUB_DIARIES} from '../data/club-diaries.js';
import {RECENT_UPDATES} from '../data/recent-updates.js';
import {forumBoardLink} from './forum-link.js';
import {bindFeedback} from './feedback.js';
import {renderFooterMails} from './footer-contact.js';
import {OFFICIAL_LONG_DISTANCE_SOURCE,OFFICIAL_LONG_DISTANCE_ROSTER} from '../data/official-club-roster.js';
import {renderSubmissions} from './submissions.js';
import {renderTimeMachine} from './time-machine.js';
import {ATHLETE_HIGHLIGHTS} from '../data/athlete-highlights.js';
import {COMPETITIONS} from '../data/competition-schedule.js';
import {ATHLETE_MEDIA} from '../data/athlete-media.js';
import {ATHLETE_SOCIAL_LINKS} from '../data/athlete-social-links.js';
import {OFFICIAL_LINK_GROUPS} from '../data/official-links.js';
import {t,language,setLanguage,loadLanguage,translateStatic,LOCALES,languageTag} from './i18n.js';
import {applyRouteMeta} from './seo.js';
import {pathForToken,preferPathUrl,routeHead,routeParams,routeToken} from './route.js';
import {ensureCatalog,getDb,isCatalogReady,loadData,serviceIssueKey,state,athletes,athlete,worldRankings,ekiden,schoolRecords,alltimeLongDistanceRankings,parseTime,formatPace,personalResults,resultGrade,specialtyPbs,sectionRecords,legHonors,athleteEkidenHonors,nameSearch,athleteKey,officialAthleteName,comparisonRankings} from './data.js';
import {meetLabel,meetEnglishLabel,recordLabel} from './record-names.js';
import {DATA_SNAPSHOT} from '../data/roster.js';
import {renderAdminPage,detachAdmin} from './admin.js';
import {bindRecruitResultsEditor,loadPrivateAthletes,recruitResultForDisplay} from './admin-recruits.js';
const app=document.querySelector('#app');
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validUrl=(v,allowHttp=false)=>{try{const u=new URL(String(v));return (u.protocol==='https:'||(allowHttp&&u.protocol==='http:'))&&!u.username&&!u.password&&!/(?:^|\.)(github\.com|github\.io|githubusercontent\.com)$/.test(u.hostname)?u.href:null;}catch{return null;}};
const sourceLink=(url,label=t('viewSource'))=>{const href=validUrl(url,true);return href?`<a href="${E(href)}" target="_blank" rel="noopener noreferrer">${E(label)} ↗</a>`:'';};
const raceName=r=>t({hak:'introHak',izu:'introIzu',zen:'introZen',other:'otherEkiden'}[r]||'introHak');
const gradeName=n=>t({1:'first',2:'second',3:'third',4:'fourth',5:'fifth',6:'sixth'}[n]||'notRecorded');
function verifiedContext(name){
 const rows=comparisonRankings().filter(row=>row.name===name);
 return rows.length?`<div class="verified-context">${rows.map(row=>`<div>
 <small>${E(t(row.scope))} · ${E(row.asOf)}</small>
 <strong>${E(t('rankPosition',{rank:row.rank}))}</strong>${sourceLink(row.source)}</div>`).join('')}</div>`:'';
}
function toast(s){const x=document.querySelector('#toast');x.textContent=s;x.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>x.hidden=true,4700);}
function pageIntro(k,desc){return `<header class="page-intro"><div class="wrap"><span class="eyebrow">EKIDEN ATLAS · DATA</span><h1>${E(t(k))}</h1><p>${E(t(desc))}</p></div></header>`;}
function yearOption(years){return [...new Set(years)].filter(Boolean).sort((a,b)=>b-a).map(y=>`<option value="${E(y)}">${E(y)}</option>`).join('');}
const clubDiary='https://waseda-ac.jp/diary/';
function renderDiaryList(entries,labels){
 return `<ul class="official-link-list">${entries.map(([date,author,id])=>`<li>
 <time datetime="${E(date)}">${E(date)}</time> · ${sourceLink(clubDiary+'detail/'+id,labels?author:t('clubDiaryRead',{date}))}</li>`).join('')}</ul>`;
}
function renderClubDiary(home=false){
 const latestDates=new Set([...new Set(CLUB_DIARIES.map(([date])=>date))].sort().reverse().slice(0,5));
 const entries=CLUB_DIARIES.filter(([date])=>latestDates.has(date)).sort(([a],[b])=>b.localeCompare(a));
 const relatedHref=home?'#guide?diary=1':'/#home?diary=1';
 const relatedLabel=home?'clubDiaryInGuide':'clubDiaryOnHome';
 return `<section class="section club-diary" aria-labelledby="club-diary-title">
 <div class="section-head"><div><h2 id="club-diary-title" tabindex="-1">${E(t('clubDiaryTitle'))}</h2>
 <p>${E(t('clubDiaryDesc'))}</p></div></div>
 <div class="card">${renderDiaryList(entries,true)}
 <div class="official-link-list"><a href="${relatedHref}">${E(t(relatedLabel))}</a>
 ${sourceLink(clubDiary+'category/1',t('clubDiaryAll'))}</div></div></section>`;
}
function renderAthleteDiaries(name){
 const entries=CLUB_DIARIES.filter(([,author])=>athleteKey(author)===athleteKey(name))
   .sort(([a],[b])=>b.localeCompare(a));
 if(!entries.length)return '';
 const currentYear=new Intl.DateTimeFormat('en',{timeZone:'Asia/Tokyo',year:'numeric'}).format(new Date());
 const years=new Map();
 for(const entry of entries){
   const year=entry[0].slice(0,4);
   if(!years.has(year))years.set(year,[]);
   years.get(year).push(entry);
 }
 const current=years.get(currentYear)||[];
 years.delete(currentYear);
 const archive=[...years].map(([year,rows])=>`<details class="athlete-diary-archive">
 <summary>${E(t('clubDiaryArchive',{year,count:rows.length}))}</summary>${renderDiaryList(rows,false)}</details>`).join('');
 return `<section class="section club-diary" aria-labelledby="athlete-diary-title">
 <h2 id="athlete-diary-title">${E(t('clubDiaryTitle'))}</h2>
 <div class="card">${current.length?renderDiaryList(current,false):''}${archive}</div></section>`;
}
function renderOfficialLinks(showUniversity){
 const groups=showUniversity?OFFICIAL_LINK_GROUPS:OFFICIAL_LINK_GROUPS.slice(0,2);
 return `<section class="section" aria-labelledby="official-links-title">
 <div class="section-head"><h2 id="official-links-title">${E(t('officialLinks'))}</h2>
 ${showUniversity?'':`<a class="btn btn-sm" href="#guide?official=1">${E(t('allOfficialLinks'))} →</a>`}</div>
 <div class="guide-grid">${groups.map(group=>`<div class="card">
 <h3>${E(t(group.title))}</h3>
 <ul class="official-link-list">${group.links.map(([label,url])=>`<li>${sourceLink(url,t(label))}</li>`).join('')}</ul>
 ${showUniversity?`<p class="micro">${sourceLink(group.source,t('viewSource'))}</p>`:''}
 </div>`).join('')}</div></section>`;
}
const ekidenSeason=[
 {race:'izu',key:'Izu',source:'https://www.izumo-ekiden.jp/outline/index.html'},
 {race:'zen',key:'Zen',source:'https://daigaku-ekiden.com/about/index.html'},
 {race:'hak',key:'Hak',source:'https://www.hakone-ekiden.jp/about/'}
];
const raceArchiveLink=(race,year)=>`#archive?race=${encodeURIComponent(race)}${year?`&year=${encodeURIComponent(year)}`:''}`;
function ekidenTerms(){
 return `<dl class="ekiden-terms">${['Leg','Handoff','Award'].map(term=>`<div>
 <dt>${E(t('ekidenTerm'+term))}</dt><dd>${E(t('ekidenTerm'+term+'Desc'))}</dd></div>`).join('')}</dl>`;
}
function renderEkidenRaceReading(race,key,races){
 const course=EKIDEN_COURSES[race];
 const division=race==='hak'?[['outbound',0,5],['returnLeg',5,10]]:[['introCourseLegs',0,course.distances.length]];
 const edition=races.find(row=>row.race===race&&Number(row.year)===2026);
 const examples=course.examples.map(number=>edition?.legs?.find(leg=>Number(leg.leg)===number&&leg.name&&leg.time)).filter(Boolean);
 return `<template data-ekiden-reading>
 <span class="season-month">${E(t('intro'+key+'Month'))}</span>
 <h3>${E(raceName(race))}</h3>
 <p>${E(t('intro'+key+'Route'))}</p>
 <section class="ekiden-reading-section"><h4>${E(t('introCourse'))}</h4>
 ${division.map(([label,start,end])=>`<table class="ekiden-course-table">
 <caption>${E(t(label))}</caption><thead><tr><th scope="col">${E(t('section'))}</th><th scope="col">km</th></tr></thead>
 <tbody>${course.distances.slice(start,end).map((km,i)=>`<tr><th scope="row">${E(t('scheduleEntryLeg',{leg:start+i+1}))}</th><td>${E(km.toFixed(1))}</td></tr>`).join('')}</tbody></table>`).join('')}
 <p class="season-source">${sourceLink(course.source,t('officialWebsite'))}</p></section>
 <section class="ekiden-reading-section"><h4>${E(t('introTactics'))}</h4>
 <ul class="season-sections">${t('intro'+key+'Tactics').map(([title,detail])=>`<li><strong>${E(title)}</strong> ${E(detail)}</li>`).join('')}</ul></section>
 ${examples.length?`<section class="ekiden-reading-section"><h4>${E(t('introWasedaExamples'))}</h4>
 <ul class="ekiden-reading-results">${examples.map(leg=>`<li>${E(t('scheduleEntryLeg',{leg:leg.leg}))} · ${competitionAthlete(leg.name)} · <strong class="mono">${E(leg.time)}</strong>
 ${leg.rank==null?'':` · ${E(t('highlightLegRank',{rank:leg.rank}))}`}</li>`).join('')}</ul>
 <a href="${raceArchiveLink(race,edition.year)}">${E(t('raceEditionLink',{race:raceName(race),year:edition.year}))} →</a></section>`:''}
 <p><strong>${E(t('introWatch'))}</strong> ${E(t('intro'+key+'Watch'))}</p>
 </template>`;
}
function renderEkidenIntro(){
 const races=ekiden();
 return `<section class="section ekiden-intro" aria-labelledby="ekiden-intro-title">
 <div class="section-head"><div><h2 id="ekiden-intro-title" tabindex="-1">${E(t('introLabel'))}</h2><p>${E(t('intro'))}</p></div></div>
 <ol class="ekiden-season">${ekidenSeason.map(({race,key,source})=>`<li data-ekiden-stage="${race}">
 <span class="season-month">${E(t('intro'+key+'Month'))}</span>
 <h3>${E(raceName(race))}</h3>
 <p>${E(t('intro'+key+'Desc'))}</p>
 <ul class="season-sections">${t('intro'+key+'Sections').map(([title,description])=>`<li><strong>${E(title)}</strong> ${E(description)}</li>`).join('')}</ul>
 <p><strong>${E(t('introDatabase'))}</strong> ${E(t('intro'+key+'Archive'))}</p>
 <p><strong>${E(t('introWatch'))}</strong> ${E(t('intro'+key+'Watch'))}</p>
 <div class="ec-actions"><a class="btn btn-sm" href="${raceArchiveLink(race)}">${E(t('raceResultsLink',{race:raceName(race)}))} →</a>
 <a class="btn btn-sm" href="#ekiden/${race}">${E(t('ecOpenCourse'))} →</a></div>
 <div class="season-source">${sourceLink(source,t('officialWebsite'))}</div>
 <button class="btn btn-sm ekiden-enlarge" type="button" aria-haspopup="dialog" aria-label="${E(t('introOpenRace',{race:raceName(race)}))}" data-ekiden-open hidden>${E(t('introOpen'))} ↗</button>
 ${renderEkidenRaceReading(race,key,races)}
 </li>`).join('')}</ol>
 <dialog class="ekiden-race-dialog" aria-labelledby="ekiden-race-dialog-title">
 <form method="dialog" class="ekiden-dialog-close"><button class="btn btn-sm">${E(t('growthCloseChart'))}</button></form>
 <div class="ekiden-dialog-content"></div>
 <nav class="ekiden-dialog-nav" aria-label="${E(t('introLabel'))}">
 <button class="btn" type="button" data-ekiden-step="-1">${E(t('introPrevious'))}</button>
 <button class="btn btn-primary" type="button" data-ekiden-step="1">${E(t('introNext'))}</button>
 </nav>
 </dialog>
 <details class="ekiden-help"><summary>${E(t('ekidenGlossary'))}</summary>${ekidenTerms()}</details>
 <div class="actions"><button class="btn" id="home-next-meet" type="button">${E(t('homeNextMeet'))} ↓</button></div></section>`;
}
function meetEnglishLine(name, english){
 const label=meetEnglishLabel(name,english);
 return label?`<span class="subline" lang="en">${E(label)}</span>`:'';
}
function competitionHref(meet,month){
 const params=new URLSearchParams({meet:meet.id});
 if(month)params.set('month',month);
 return '#schedule?'+params;
}
function competitionToday(){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function competitionMonthHref(month){
 return '#schedule?month='+month;
}
function competitionDate(meet){
 return meet.end?`${meet.start} – ${meet.end}`:meet.start;
}
function competitionCards(events){
 return events.map(meet=>`<article class="result-card">
 <div class="card-top"><time datetime="${E(meet.start)}">${E(competitionDate(meet))}</time>
 <span class="tag">${E(t(meet.phase))}</span></div>
 <h3><a href="${competitionHref(meet)}">${E(meet.title)} →</a>${meetEnglishLine(meet.title,meet.titleEn)}</h3>
 ${meet.venue?`<p>${E(meet.venue)}</p>`:''}
 ${language()==='zh'&&meet.intro?`<p>${E(t(meet.intro))}</p>`:''}</article>`).join('');
}
function competitionCalendar(){
 const today=competitionToday();
 const results=personalResults();
 const relays=ekiden();
 return COMPETITIONS.map(meet=>{
   const relay=meet.race?relays.find(row=>row.race===meet.race&&String(row.year)===meet.start.slice(0,4)):null;
   const marks=meet.resultMeet?results.filter(row=>meetLabel(row.meet)===meet.resultMeet&&row.date>=meet.start&&row.date<=(meet.end||meet.start)):[];
   const phase=(relay?.legs?.length||marks.length)?'scheduleResults':
     (meet.end||meet.start)<today?'scheduleAwaitingResults':meet.entryStatus||'scheduleDateOnly';
   return {...meet,relay,marks,phase};
 });
}
function renderCompetitionList(home=false){
 const calendar=competitionCalendar();
 const next=calendar.filter(meet=>['scheduleDateOnly','entriesAnnounced','entriesProvisional','entriesFinal'].includes(meet.phase)).sort((a,b)=>a.start.localeCompare(b.start));
 const past=calendar.filter(meet=>!next.includes(meet)).sort((a,b)=>b.start.localeCompare(a.start));
 return `<section class="wrap section schedule-list" aria-labelledby="schedule-heading">
 <div class="section-head"><h2 id="schedule-heading" tabindex="-1">${E(t('scheduleUpcoming'))}</h2>
 ${home?`<a class="btn btn-sm" href="#schedule">${E(t('navSchedule'))} →</a>`:''}</div>
 <div class="results-mini">${competitionCards(home?next.slice(0,3):next)||`<p>${E(t('scheduleNoUpcoming'))}</p>`}</div>
 <div class="section-head schedule-past"><h2>${E(t('schedulePast'))}</h2></div>
 <div class="results-mini">${competitionCards(home?past.slice(0,2):past)||`<p>${E(t('empty'))}</p>`}</div>
 ${home&&language()==='zh'?`<div class="actions"><a class="btn" href="#athletes">${E(t('homeMeetAthletes'))} →</a></div>`:''}</section>`;
}
function competitionAthlete(name){
 const match=athlete(name) || athletes().find(row=>athleteKey(row.name)===athleteKey(name));
 return match?`<a href="#athletes?name=${encodeURIComponent(match.name)}">${E(officialAthleteName(name))}</a>`:E(officialAthleteName(name));
}
// School year on an entry list only. Athlete pages keep first/second/third/fourth.
// Hakone's 2026-12-10 team sheet matches these roster grades.
function entryAthleteGradeLabel(name){
 const match=athlete(name)||athletes().find(row=>athleteKey(row.name)===athleteKey(name));
 const grade=Number(match?.grade);
 if(!Number.isInteger(grade)||grade<1||grade>6)return '';
 return t('scheduleEntryYear',{year:grade});
}
function entryAthleteItem(name,prefix=''){
 const grade=entryAthleteGradeLabel(name);
 return `<li>${prefix}${grade?`<span class="schedule-athlete-grade">${E(grade)}</span>`:''}${competitionAthlete(name)}${ekidenRoleBadge(name)}</li>`;
}
const clubNews=[
 {competition:'hakone-2027',date:'2026-12-12',title:['铃木琉胤谈箱根赛前训练','鈴木琉胤談箱根賽前訓練','鈴木琉胤が語る箱根前の練習'],publisher:'読売新聞',url:'https://www.yomiuri.co.jp/hakone-ekiden/news/20261212-GYT1T00310/'},
 {competition:'hakone-2027',date:'2026-12-12',title:['本田桜二郎谈自己的目标','本田桜二郎談自己的目標','本田桜二郎が語る自身の目標'],publisher:'スポーツ報知',url:'https://hochi.news/articles/20261212-OHT1T51248.html'},
 {competition:'hakone-2027',date:'2026-12-12',title:['増子陽太谈早稻田队内的将棋热潮','増子陽太談早稻田隊內的將棋熱潮','増子陽太が語る早大の将棋ブーム'],publisher:'スポーツ報知',url:'https://hochi.news/articles/20261212-OHT1T51240.html'},
 {competition:'hakone-2027',date:'2026-12-11',title:['第103届箱根驿传官方节目册开售','第103屆箱根驛傳官方節目冊開售','第103回箱根駅伝の公式プログラム販売開始'],publisher:'箱根駅伝公式サイト',url:'https://www.hakone-ekiden.jp/topics/48aaa9e1827749500610ac61b8e2a3f1f0cfbb8e.html'},
 {competition:'hakone-2027',date:'2026-12-10',title:['花田胜彦教练谈早稻田三名新生备战箱根','花田勝彥教練談早稻田三名新生備戰箱根','花田勝彦監督が語る早大ルーキー3人の箱根への準備'],publisher:'読売新聞',url:'https://www.yomiuri.co.jp/hakone-ekiden/news/20261210-GYT1T00370/'},
 {competition:'hakone-2027',date:'2026-12-10',title:['第103届箱根驿传公布队伍注册名单','第103屆箱根驛傳公布隊伍註冊名單','第103回箱根駅伝のチームエントリー'],publisher:'箱根駅伝公式サイト',url:'https://www.hakone-ekiden.jp/topics/bfa6ff6ccc5fbed411e4d5f8f04a8d45e32d7653.html'},
 {competition:'nittai-334',date:'2026-11-28',title:['第334回日体大长距离赛早稻田成绩','第334回日體大長距離賽早稻田成績','第334回日体大長距離競技会の早稲田の結果'],publisher:'早稲田大学競走部',url:'https://waseda-ac.jp/competition/detail/1079'},
 {competition:'hakone-2027',date:'2026-11-25',title:['第103届箱根驿传公布竞赛规程','第103屆箱根驛傳公布競賽規程','第103回箱根駅伝の開催要項'],publisher:'箱根駅伝公式サイト',url:'https://www.hakone-ekiden.jp/topics/05faf13c7bfedf84386942d753ba43c6969ada48.html'},
 {competition:'ageo-2026',date:'2026-11-24',title:['上杉敦史回顾首次半马','上杉敦史回顧首次半馬','上杉敦史が振り返る初ハーフ'],publisher:'THE ANSWER',url:'https://the-ans.jp/bukatsu/756597/'},
 {competition:'ageo-2026',date:'2026-11-23',title:['上尾半马赛后报道与瀬間元輔采访','上尾半馬賽後報導與瀬間元輔訪談','上尾ハーフの大会レポートと瀬間元輔のコメント'],publisher:'早稲田スポーツ新聞会',url:'https://wasedasports-sousupo.com/news/trackandfield/athletics/301868/'},
 {competition:'all-japan-58',date:'2026-11-03',title:['全日本大学驿传夺冠发布会','全日本大學驛傳奪冠記者會','全日本大学駅伝の優勝会見'],publisher:'早稲田スポーツ新聞会',url:'https://wasedasports-sousupo.com/news/trackandfield/ekiden/300863/'}
];
function renderClubNews(competition){
 const rows=competition?clubNews.filter(row=>row.competition===competition):clubNews.slice(0,8);
 if(!rows.length)return '';
 const index={zh:0,'zh-Hant':1,ja:2}[language()];
 return `<section class="${competition?'':'wrap section'}" aria-labelledby="club-news-title">
 <div class="section-head"><h2 id="club-news-title">${E(t(competition?'scheduleNews':'clubNewsTitle'))}</h2></div>
 <ul class="official-link-list">${rows.map(row=>`<li>${sourceLink(row.url,row.title[index])}
 <span class="subline"><time datetime="${E(row.date)}">${E(row.date)}</time> · ${E(row.publisher)}${competition?'':` · <a href="#schedule?meet=${encodeURIComponent(row.competition)}">${E(t('navSchedule'))}</a>`}</span></li>`).join('')}</ul></section>`;
}
function renderCompetitionDetail(meet,month){
 const marks=meet.relay?.legs?.length?meet.relay.legs.map(leg=>({
   name:leg.name,event:`${t('section')} ${leg.leg}`,time:leg.time,rank:leg.rank,source:meet.relay.source
 })):meet.marks;
 const headings=['profile','event','resultMark','rank','source'];
 return `<header class="page-intro"><div class="wrap">
 <a href="${month?competitionMonthHref(month):'#schedule'}">← ${E(t('navSchedule'))}</a><h1>${E(meet.title)}</h1>${meetEnglishLine(meet.title,meet.titleEn)}
 <p>${E(competitionDate(meet))}${meet.venue?` · ${E(meet.venue)}`:''}</p>
 ${language()==='zh'&&meet.intro?`<p>${E(t(meet.intro))}</p>`:''}
 ${sourceLink(meet.source,t('scheduleOfficial'))}${meet.spoLive?` · ${sourceLink(meet.spoLive,'SpoLive')}`:''}${meet.timetable?` · ${sourceLink(meet.timetable,t('scheduleFullTimetable'))}`:''}</div></header>
 <div class="wrap section schedule-detail">
 ${meet.liveLinks?.length?`<section aria-labelledby="schedule-live-title"><h2 id="schedule-live-title">${E(t('scheduleLive'))}</h2>
 <div class="actions">${meet.liveLinks.map(([label,url])=>sourceLink(url,t(label))).join('')}</div>
 <p>${E(t('scheduleLiveNote'))} ${sourceLink(meet.liveSource)}</p></section>`:''}
 <section aria-labelledby="schedule-entry-title"><div class="section-head"><h2 id="schedule-entry-title">${E(t(meet.entryHeading||'scheduleEntries'))}</h2></div>
 ${meet.entries?.length?`${meet.entryStatus?`<p><span class="tag">${E(t(meet.entryStatus))}</span> ${sourceLink(meet.entrySource)}</p>`:''}
 ${meet.entries.map(entry=>`<article class="card schedule-entry"><h3>${E(entry.title?t(entry.title,{count:entry.athletes.length+(entry.reserves?.length||0)}):recordLabel(entry.event))}</h3>
 ${entry.published?`<p>${E(t('scheduleEntryPublished',{date:entry.published}))} · ${sourceLink(entry.source)}</p>`:''}
 ${entry.start?`<p>${E(t('scheduleStartTime',{time:entry.start}))}</p>`:''}
 <ul class="schedule-athletes">${entry.athletes.map((name,index)=>entryAthleteItem(name,entry.orderedLegs?`${E(t('scheduleEntryLeg',{leg:index+1}))} · `:'')).join('')}</ul>
 ${entry.reserves?.length?`<h4>${E(t('scheduleEntryReserves'))}</h4>
 <ul class="schedule-athletes">${entry.reserves.map(name=>entryAthleteItem(name)).join('')}</ul>`:''}</article>`).join('')}`
 :`<p>${E(t(marks.length?'scheduleEntriesUnarchived':'scheduleEntriesAwaiting'))}</p>`}</section>
 <section aria-labelledby="schedule-results-title"><div class="section-head"><h2 id="schedule-results-title">${E(t('scheduleResults'))}</h2>
 ${meet.relay?`<a class="btn btn-sm" href="${raceArchiveLink(meet.race,meet.relay.year)}">${E(t('navEkiden'))} →</a>`:''}</div>
 ${meet.id==='nittai-334'?`<p>${E(t('nittai334RankNote'))}</p>`:''}
 ${meet.replayUrl?`<p>${sourceLink(meet.replayUrl,t('scheduleReplay'))}</p>`:''}
 ${marks.some(row=>row.provisional)?`<p>${E(t('scheduleProvisionalMarks'))}</p>`:''}
 ${meet.relay?.total?`<p>${E(t('teamRank'))} ${E(meet.relay.rank??'—')} · ${E(t('time'))} ${E(meet.relay.total)}</p>`:''}
 ${marks.length?`<div class="table-wrap"><table class="data-table"><thead><tr>${headings.map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}</tr></thead>
 <tbody>${marks.map(row=>`<tr><td>${competitionAthlete(row.name)}</td>
 <td>${E(recordLabel(row.event))}${row.stage?`<span class="subline">${E(recordLabel(row.stage))}</span>`:''}</td>
 <td class="mono">${E(row.time||'—')}${row.pb?' · PB':''}</td><td>${E(row.rank??'—')}</td><td>${sourceLink(row.source)}</td></tr>`).join('')}
 </tbody></table></div>`:`<p>${E(t('scheduleAwaitingResults'))}</p>`}</section>
 ${renderClubNews(meet.id)}</div>`;
}
function renderCompetitionMonth(month,today){
 const [year,monthNumber]=month.split('-').map(Number);
 const dateAt=day=>new Date(Date.UTC(year,monthNumber-1,day));
 const first=dateAt(1);
 const offset=first.getUTCDay();
 const total=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();
 const adjacent=step=>new Date(Date.UTC(year,monthNumber-1+step,1)).toISOString().slice(0,7);
 const monthTitle=new Intl.DateTimeFormat(languageTag(),{year:'numeric',month:'long',timeZone:'UTC'}).format(first);
 const weekday=new Intl.DateTimeFormat(languageTag(),{weekday:'short',timeZone:'UTC'});
 const weekdays=Array.from({length:7},(_,i)=>`<div>${E(weekday.format(dateAt(1-offset+i)))}</div>`).join('');
 const events=COMPETITIONS.filter(meet=>meet.start<=month+'-31'&&(meet.end||meet.start)>=month+'-01');
 const cells=Array.from({length:Math.ceil((offset+total)/7)*7},(_,i)=>{
   const day=i-offset+1;
   if(day<1||day>total)return '<div class="schedule-day schedule-day-blank" aria-hidden="true"></div>';
   const date=month+'-'+String(day).padStart(2,'0');
   const dayEvents=events.filter(meet=>meet.start<=date&&(meet.end||meet.start)>=date);
   return `<div class="schedule-day"><time datetime="${date}"${date===today?' aria-current="date"':''}>${day}</time>
   ${dayEvents.map(meet=>`<a class="schedule-day-event" href="${competitionHref(meet,month)}" title="${E(meet.title)}">${E(meet.title)}</a>`).join('')}</div>`;
 }).join('');
 return `<section class="wrap section schedule-month" aria-labelledby="schedule-month-title">
 <div class="schedule-month-header"><h2 id="schedule-month-title">${E(monthTitle)}</h2>
 <div class="schedule-month-controls">
 <a class="btn btn-sm" href="${competitionMonthHref(adjacent(-1))}" aria-label="${E(t('schedulePreviousMonth'))}">‹</a>
 <a class="btn btn-sm" href="${competitionMonthHref(today.slice(0,7))}">${E(t('scheduleToday'))}</a>
 <a class="btn btn-sm" href="${competitionMonthHref(adjacent(1))}" aria-label="${E(t('scheduleNextMonth'))}">›</a>
 </div></div>
 <div class="schedule-month-weekdays">${weekdays}</div>
 <div class="schedule-month-grid">${cells}</div>
 ${events.length?'':`<p>${E(t('scheduleEmptyMonth'))}</p>`}</section>`;
}
function renderSchedule(){
 const params=routeParams();
 const id=params.get('meet');
 const requestedMonth=params.get('month');
 const month=/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(requestedMonth)?requestedMonth:null;
 const meet=id&&competitionCalendar().find(row=>row.id===id);
 if(meet)return renderCompetitionDetail(meet,month);
 const today=competitionToday();
 return `<header class="page-intro"><div class="wrap schedule-intro">
 <div><span class="eyebrow">EKIDEN ATLAS · DATA</span><h1>${E(t('navSchedule'))}</h1>
 <p>${E(t('scheduleDescription'))}</p></div>
 <nav class="schedule-view-switch" aria-label="${E(t('navSchedule'))}">
 <a href="#schedule"${month?'':' aria-current="page"'}><span class="schedule-view-icon schedule-list-icon" aria-hidden="true"></span>${E(t('scheduleListView'))}</a>
 <a href="${competitionMonthHref(month||today.slice(0,7))}"${month?' aria-current="page"':''}><span class="schedule-view-icon schedule-calendar-icon" aria-hidden="true"></span>${E(t('scheduleMonthView'))}</a>
 </nav></div></header>`
 +(id?`<p class="wrap note">${E(t('scheduleMeetMissing'))}</p>`:'')+(month?renderCompetitionMonth(month,today):renderCompetitionList());
}
function renderHomeCourseEntry(){
 const races=[['izu','homeCourseIzu'],['zen','homeCourseZen'],['hak','homeCourseHak']];
 return `<nav class="home-course-entry" aria-labelledby="home-course-label"><div class="home-course-label"><strong id="home-course-label">${E(t('homeCourseHeading'))}</strong><span>${E(t('homeCourseFeatures'))}</span></div><span class="home-course-links">${races.map(([race,key])=>`<a href="#ekiden/${race}" aria-label="${E(t('homeCourseLink',{race:raceName(race)}))}">${E(t(key))}<span aria-hidden="true">→</span></a>`).join('')}</span></nav>`;
}
const RECENT_UPDATES_HOME_LIMIT=8;
function recentUpdateItem(entry){
 const meet=meetLabel(entry.meet);
 // restoreResultView() only applies resultFilter-* when resultPage is present.
 const resultsHref=`#results?resultPage=1&resultFilter-meet=${encodeURIComponent(meet)}`;
 return `<li class="recent-update">
 <span>${E(t('recentUpdatesImported'))} <time datetime="${E(entry.date)}">${E(entry.date.replaceAll('-','.'))}</time></span>
 <span class="recent-update-text"><a href="${E(resultsHref)}">${E(t('recentUpdatesOfficialResult',{meet}))}</a>
 <span class="recent-update-meta">${E(t('recentUpdatesCount',{count:entry.count}))}${entry.resultDates?.length?` · ${E(t('recentUpdatesRaceDate'))} ${entry.resultDates.map(date=>`<time datetime="${E(date)}">${E(date.replaceAll('-','.'))}</time>`).join('、')}`:''}${entry.sourceUrl?` · ${sourceLink(entry.sourceUrl,t('recentUpdatesSource'))}`:''}</span></span></li>`;
}
function renderRecentUpdates(){
 const entries=(Array.isArray(RECENT_UPDATES)?RECENT_UPDATES:[]).filter(entry=>entry&&entry.kind==='officialImport'&&entry.count>0);
 // Nothing to show: omit the block. A later import fills it in again. An empty card would look broken.
 if(!entries.length)return '';
 const shown=entries.slice(0,RECENT_UPDATES_HOME_LIMIT);
 const rest=entries.slice(RECENT_UPDATES_HOME_LIMIT);
 return `<section class="wrap section recent-updates" aria-labelledby="recent-updates-title">
 <div class="section-head"><h2 id="recent-updates-title">${E(t('recentUpdatesTitle'))}</h2></div>
 <div class="card"><ol class="recent-updates-list">${shown.map(recentUpdateItem).join('')}</ol>
 ${rest.length?`<details class="recent-updates-more"><summary>${E(t('recentUpdatesAll',{count:entries.length}))}</summary>
 <ol class="recent-updates-list" start="${shown.length+1}">${rest.map(recentUpdateItem).join('')}</ol></details>`:''}</div></section>`;
}
function renderHome(){
 const beginner=language()==='zh';
 const calendarOrder=['hak','izu','zen'];
 const recent=ekiden().filter(row=>row.total&&calendarOrder.includes(row.race))
   .sort((a,b)=>b.year-a.year||calendarOrder.indexOf(b.race)-calendarOrder.indexOf(a.race)).slice(0,3);
 return `${beginner?`<div class="home-ob-ticker">
 <div class="wrap home-ob-ticker-inner">
 <div class="home-ob-ticker-window"><div class="home-ob-ticker-track">
 <span>${E(t('homeObNotice'))}</span><span aria-hidden="true">${E(t('homeObNotice'))}</span>
 </div></div>
 <button type="button" data-ob-ticker-toggle aria-label="${E(t('homeObPause'))}" aria-pressed="false">⏸</button>
 </div></div>`:''}<section class="hero home-hero ${beginner?'home-hero-guide':'home-hero-results'}">
 <div class="wrap hero-inner"><div class="hero-copy"><h1>${E(t('heroTitle'))}</h1><p>${E(t('heroDesc'))}</p>
 <div class="actions">${beginner
   ?`<button class="btn btn-on-dark" id="ekiden-start" type="button">${E(t('heroAction'))} ↓</button>
     <a class="btn btn-outline-dark" href="#schedule">${E(t('navSchedule'))} →</a>
     <a class="btn btn-outline-dark" href="#athletes">${E(t('navAthletes'))} →</a>`
   :`<a class="btn btn-on-dark" href="#schedule">${E(t('navSchedule'))} →</a>
     <a class="btn btn-outline-dark" href="#archive">${E(t('navEkiden'))} →</a>
     <a class="btn btn-outline-dark" href="#athletes">${E(t('navAthletes'))} →</a>`}
 ${state.submissionsReady?`<a class="btn btn-outline-dark" href="#submissions">${E(t('submissionTitle'))} →</a>`:''}</div>
 ${renderHomeCourseEntry()}</div></div></section>
 ${renderRecentUpdates()}
 ${beginner?`<div class="wrap">${renderEkidenIntro()}</div>`:''}
 ${renderCompetitionList(true)}
 ${renderClubNews()}
 <section class="section ${beginner?'soft-section':''}" aria-labelledby="latest-heading"><div class="wrap">
 <div class="section-head"><h2 id="latest-heading">${E(t('latest'))}</h2><a class="btn btn-sm" href="#archive">${E(t('navEkiden'))} →</a></div>
 <div class="results-mini">${recent.map(r=>`<article class="result-card">
 <h3><a href="${raceArchiveLink(r.race,r.year)}">${E(t('raceEditionLink',{race:raceName(r.race),year:r.year}))} →</a></h3>
 <div class="big">${E(r.total)}</div><p>${E(t('teamRank'))} · ${E(r.rank??t('notRecorded'))}</p>${sourceLink(r.source)}
 </article>`).join('')||`<p>${E(t(dataLoaded?'empty':'historyBusy'))}</p>`}</div></div></section>
 <section class="wrap section" aria-labelledby="club-intro-title">
 <div class="section-head"><h2 id="club-intro-title">${E(t('clubIntroTitle'))}</h2></div>
 <div class="intro-panel"><p><span class="tag">${E(t('clubIntroCoachRole'))}</span> <strong>花田 勝彦</strong></p>
 <p>${E(t('clubIntroBody'))}</p>
 <div class="actions"><a class="btn btn-sm" href="#athletes">${E(t('navAthletes'))}</a>
 ${sourceLink('https://waseda-ac.jp/team/member/block/3',t('clubIntroSource'))}
 ${sourceLink('https://waseda-ac.jp/recruit/',t('clubIntroCoachSource'))}</div></div>
 </section>
 <div class="wrap">${forumBoardLink(t,E)}${renderClubDiary(true)}${renderOfficialLinks(false)}</div><div class="wrap statusbar">${E(t('sourceFallback'))} · ${E(DATA_SNAPSHOT)}</div>`;
}
const rosterDivision=a=>a.graduation_year?'alumni':a.officialGrade==='大学院'?'graduate':String(a.grade??'');
function rosterDivisionLabel(a){
 if(a.privateSlot)return t('privateRecruitLabel');
 const division=rosterDivision(a);
 return division==='alumni'?t('alumniGraduationYear',{year:a.graduation_year}):division==='graduate'?t('graduateStudent'):gradeName(a.grade);
}
const blocks={'短距離':'blockSprint','中距離':'blockMiddle','長距離':'blockLong','ハードル':'blockHurdles','跳躍':'blockJumps','投擲':'blockThrows','混成':'blockCombined'};
function halfPreview(row,showSource=true){
 return row?`<span class="subline">${E(t('halfPreview',{time:row.time}))} ${showSource?sourceLink(row.source):''}</span>`:'';
}
function athleteRows(rows){return rows.map(a=>`<tr><td><a data-roster-profile href="#athletes?${a.privateSlot?'recruit='+a.privateSlot:'name='+encodeURIComponent(a.name)}">${E(a.privateSlot?a.name:officialAthleteName(a.name))}</a>${a.privateSlot?'':ekidenRoleBadge(a.name)+' '+watchStar(a.name,t,E)}<span class="subline">${blocks[a.block]?`${E(t(blocks[a.block]))} · `:''}${E(rosterDivisionLabel(a))} · ${E(t({女:'female',男:'male'}[a.gender]||'notRecorded'))}</span></td><td class="mono">${E(a.pb1500||'—')}</td><td class="mono">${E(a.pb5000||'—')}</td><td class="mono">${E(a.pb10000||'—')}</td><td class="mono">${E(a.pbHalf||'—')}${halfPreview(a._halfPreview,false)}</td><td>${sourceLink(a.clubSource,t('officialAthleteProfile'))||'—'}</td></tr>`).join('');}
const longDistanceRosterNames=new Set(OFFICIAL_LONG_DISTANCE_ROSTER.map(member=>athleteKey(member.name)));
const isCurrentLongDistance=a=>rosterDivision(a)!=='alumni'&&longDistanceRosterNames.has(athleteKey(a.name));
let filter={q:'',grade:'all',gender:'all',metric:'pb5000'};
function renderAthleteTable(){
 const studentBody=document.querySelector('#athlete-rows');
 if(!studentBody)return;
 const query=filter.q;
 const rows=athletes().filter(a=>(!query||matchesAthleteSearch(a.name,query))&&
   (filter.grade==='all'||rosterDivision(a)===filter.grade)&&(filter.gender==='all'||a.gender===filter.gender));
 rows.sort((a,b)=>parseTime(a[filter.metric])-parseTime(b[filter.metric]));
 const privateRows=(studentBody.privateAthletes||[]).filter(a=>filter.grade==='all'&&filter.gender!=='女'&&
   (!query||nameSearch(a.name+' '+a.high_school).includes(nameSearch(query))));
 const students=[...rows.filter(isCurrentLongDistance),...privateRows];
 const alumni=rows.filter(a=>rosterDivision(a)==='alumni'&&String(a.graduation_year)===DATA_SNAPSHOT.slice(0,4));
 for(const [prefix,body,entries] of [['athlete',studentBody,students],['ob',document.querySelector('#ob-rows'),alumni]]){
   document.querySelector(`#${prefix}-section`).hidden=!entries.length;
   document.querySelector(`#${prefix}-count`).textContent=String(entries.length);
   body.innerHTML=athleteRows(entries);
 }
 const empty=document.querySelector('#athlete-empty');
 const hasVisibleRows=students.length+alumni.length>0;
 empty.textContent=hasVisibleRows?'':t('empty');
 empty.hidden=hasVisibleRows;
 const watch=document.querySelector('#roster-watch-link');
 const watchSlot=document.querySelector(students.length?'#athlete-roster-actions':alumni.length?'#ob-roster-actions':'#empty-roster-actions');
 if(watch.parentElement!==watchSlot)watchSlot.append(watch);
}
function rosterWatchLink(){
 return `<a id="roster-watch-link" class="btn btn-primary" href="#athletes?watch=1"><span aria-hidden="true">★</span> ${E(t('watchTitle'))}</a>`;
}
function rosterSection(prefix,title){
 const columns=[t('profile'),'1500m · PB','5000m · PB','10000m · PB','ハーフマラソン · PB',t('source')];
 return `<section id="${prefix}-section" class="roster-section" aria-labelledby="${prefix}-title" hidden>
 <div class="section-head"><h2 id="${prefix}-title">${E(t(title))}</h2>
 <div id="${prefix}-roster-actions" class="roster-heading-actions"><span id="${prefix}-count" class="micro"></span>
 ${prefix==='athlete'?rosterWatchLink():''}</div></div>
 <div class="table-wrap"><table class="data-table" aria-labelledby="${prefix}-title"><thead><tr>
 ${columns.map(column=>`<th scope="col">${E(column)}</th>`).join('')}
 </tr></thead><tbody id="${prefix}-rows"></tbody></table></div></section>`;
}
function renderAthleteMedia(name){
 const normalized=athleteKey(name);
 const items=ATHLETE_MEDIA.filter(row=>row.athletes.some(athlete=>athleteKey(athlete)===normalized)&&validUrl(row.url));
 const locale=language()==='zh'?0:1;
 return `<section class="section athlete-media" aria-labelledby="athlete-media-title">
 <h2 id="athlete-media-title">${E(t('athleteMediaTitle'))}</h2>
 ${items.length?`<ul class="athlete-media-list" id="athlete-media-list">${items.map(row=>`<li class="card">
 <span class="tag">${E(t('athleteMedia'+row.kind))}</span> ${row.paid?`<span class="tag">${E(t('athleteMediaPaid'))}</span>`:''}
 <h3>${sourceLink(row.url,row.title[locale])}</h3>
 <dl><dt>${E(t('athleteMediaPublisher'))}</dt><dd>${E(row.publisher[locale])}</dd>
 <dt>${E(t('athleteMediaDate'))}</dt><dd><time datetime="${E(row.date)}">${E(row.date)}</time></dd>
 <dt>${E(t('meet'))}</dt><dd>${E(row.meet?.[locale]||t('athleteMediaGeneral'))}</dd></dl></li>`).join('')}</ul>${items.length>2?`<button type="button" class="btn btn-sm athlete-media-toggle" aria-controls="athlete-media-list" aria-expanded="false">${E(t('athleteMediaMore'))}</button>`:''}`
 :`<p>${E(t('athleteMediaEmpty'))}</p>`}</section>`;
}
function renderAthleteSocialLinks(name){
 const match=Object.keys(ATHLETE_SOCIAL_LINKS).find(key=>athleteKey(key)===athleteKey(name));
 if(!match)return '';
 return `<div><h3>${E(t('athleteSocialLinks'))}</h3><ul class="official-link-list">
 ${ATHLETE_SOCIAL_LINKS[match].map(([platform,url,source])=>`<li>${sourceLink(url,platform)}
 <small>${sourceLink(source,t('accountSource',{platform}))}</small></li>`).join('')}
 </ul></div>`;
}
function renderAthleteHighlights(name,records){
 const picks=ATHLETE_HIGHLIGHTS[name];
 if(!picks)return '';
 const races=ekiden();
 const cards=picks.map(pick=>{
   if(typeof pick==='string'){
     const row=records.find(record=>record.id===pick);
     if(!row?.time||!validUrl(row.source))return '';
     const rank=row.rank?t(row.japaneseRank?'highlightOverallRank':'rankPosition',{rank:row.rank}):'';
     const japaneseRank=row.japaneseRank?t('japaneseResultRank',{rank:row.japaneseRank}):'';
     return `<li><strong>${E(meetLabel(row.meet))}</strong>${meetEnglishLine(row.meet,row.meetEn)}<span class="row-meta">
     ${E([row.date||row.year,recordLabel(row.event),recordLabel(row.stage),rank,japaneseRank].filter(Boolean).join(' · '))}</span>
     <b class="mono">${E(row.time)}</b>${row.pb?' · PB':''} ${sourceLink(row.source)}</li>`;
   }
   const [race,year,leg]=pick;
   const edition=races.find(row=>row.race===race&&Number(row.year)===year);
   const result=edition?.legs.find(row=>Number(row.leg)===leg&&athleteKey(row.name)===athleteKey(name));
   if(!result?.time||!validUrl(edition.source))return '';
   return `<li><strong><a href="${raceArchiveLink(race,year)}">${E(t('raceEditionLink',{race:raceName(race),year}))}</a></strong>
   <span class="row-meta">${E(t('scheduleEntryLeg',{leg}))}${result.rank?` · ${E(t('highlightLegRank',{rank:result.rank}))}`:''}</span>
   <b class="mono">${E(result.time)}</b> ${sourceLink(edition.source)}
   ${honorBadges(legHonors(edition,result))}</li>`;
 }).filter(Boolean);
 return cards.length?`<section class="athlete-highlights" aria-labelledby="athlete-highlights-title">
 <h2 id="athlete-highlights-title">${E(t('athleteHighlights'))}</h2>
 <ul>${cards.join('')}</ul></section>`:'';
}
const ekidenLeadershipSource='https://waseda-ac.jp/news/detail/751';
const ekidenLeadership=new Map([
 ['小平敦之','profileEkidenCaptain'],
 ['髙尾啓太朗','profileEkidenManager']
]);
function ekidenRoleBadge(name,withSource=false){
 const role=ekidenLeadership.get(athleteKey(name));
 if(!role)return '';
 const label=t(role);
 return ` <span class="tag">${withSource?sourceLink(ekidenLeadershipSource,label):E(label)}</span>`;
}
function profileDetail(name,records,raceEntries,requestedEvent,privateAthlete){
 const a=privateAthlete||athlete(name)||{name};
 const reading=privateAthlete?'':a.reading||athleteGuide(name)?.[1];
 const hometownKey=a.hometown?.trim()?'hometown':'home_prefecture';
 const basics=[['middleSchoolProfile','middle_school'],['school','high_school'],['birthday','birthday'],...(a.affiliation?[['athleteAffiliation','affiliation']]:[]),['birthplace','birthplace'],['hometown',hometownKey],['height','height_cm','cm'],['weight','weight_kg','kg']];
 const mainEvent=recordLabel(a.mainEvent);
 const standard=[['1500m','pb1500'],['5000m','pb5000'],['10000m','pb10000'],['ハーフマラソン','pbHalf']];
 const metrics=new Map();
 for(const [event,key] of standard){
   if(a[key])metrics.set(event,{event,time:a[key],source:a._pbSources?.[key],preview:key==='pbHalf'?a._halfPreview:null});
 }
 const specialty=privateAthlete?privateAthlete.privateBests:[...specialtyPbs(name),...records.filter(row=>row.pb&&recordLabel(row.event)==='マラソン')];
 for(const row of specialty){
   const event=recordLabel(row.event);
   const seconds=parseTime(row.time);
   if(!event||!Number.isFinite(seconds)||seconds<=0||privateAthlete&&!profileGrowthEvents.includes(event))continue;
   const previous=metrics.get(event);
   if(!previous||seconds<parseTime(previous.time)){
     metrics.set(event,{event,time:row.time,source:row.source});
   }else if(seconds===parseTime(previous.time)&&!previous.source){
     previous.source=row.source;
   }
 }
 const marks=[...metrics.values()].sort((x,y)=>Number(y.event===mainEvent)-Number(x.event===mainEvent));
 const racesByMark=new Map();
 for(const row of records){
   if(!validUrl(row.source,true))continue;
   const key=[recordLabel(row.event),parseTime(row.time)].join('|');
   if(!racesByMark.has(key)||row.verification==='primary'&&racesByMark.get(key).verification!=='primary'){
     racesByMark.set(key,row);
   }
 }

 const recent=[...records].filter(row=>row.date&&Number.isFinite(parseTime(row.time))&&parseTime(row.time)>0)
   .sort((x,y)=>y.date.localeCompare(x.date))[0];
 const ekidenBest=raceEntries.filter(({leg})=>leg.time&&Number(leg.rank)>0)
   .sort((x,y)=>Number(x.leg.rank)-Number(y.leg.rank)||Number(y.race.year)-Number(x.race.year))[0];
 const recentCard=recent?`<div class="athlete-overview-recent"><h3>${E(t('athleteOverviewRecent'))}</h3>
 <strong>${E(meetLabel(recent.meet))}</strong><p>${E([recent.date,recordLabel(recent.event),recent.time,
 recordLabel(recent.stage),recent.rank==null?'':`${t('rank')} ${recent.rank}`].filter(Boolean).join(' · '))} ${sourceLink(recent.source)}</p></div>`:'';
 const ekidenCard=ekidenBest?`<div><h3>${E(t('athleteOverviewEkiden'))}</h3>
 <strong>${E(ekidenBest.race.meet?meetLabel(ekidenBest.race.meet):raceName(ekidenBest.race.race))}</strong>
 <p>${E([ekidenBest.race.year,t('scheduleEntryLeg',{leg:ekidenBest.leg.leg}),ekidenBest.leg.time,
 ekidenBest.leg.stage?.includes('区間')?ekidenBest.leg.stage:t('highlightLegRank',{rank:ekidenBest.leg.rank})].filter(Boolean).join(' · '))} ${sourceLink(ekidenBest.source)}</p></div>`:'';
 const field=a.pb5000?'pb5000':a.pb10000?'pb10000':'pb1500';
 const valid=athletes().filter(row=>row.gender===a.gender&&Number.isFinite(parseTime(row[field])))
   .sort((x,y)=>parseTime(x[field])-parseTime(y[field]));
 const pos=privateAthlete?0:valid.findIndex(row=>row.name===name)+1;
 const ranks=privateAthlete?[]:worldRankings(name);
 const comparison=privateAthlete?'':verifiedContext(name);
 const basicRows=[
   ...basics.map(([label,key,unit])=>[label,a[key]&&[a[key],unit].filter(Boolean).join(' '),a._profileSources?.[key]]),
   ['graduated',a.graduation_year,a.graduation_source],
   ['dataUpdated',a.updated_at?.slice(0,10)||(privateAthlete?'':DATA_SNAPSHOT),a.source_url]
 ];
 return `<header class="athlete-profile-heading"><h1>${E(privateAthlete?name:officialAthleteName(name))}${privateAthlete?'':ekidenRoleBadge(a.name,true)}</h1>
 ${reading?`<p class="athlete-reading"><span lang="ja">${E(reading)}</span></p>`:''}
 <p>${E([rosterDivisionLabel(a),a.gender?t({女:'female',男:'male'}[a.gender]||'notRecorded'):'',blocks[a.block]?t(blocks[a.block]):'',mainEvent].filter(Boolean).join(' · '))} ${sourceLink(a.clubSource)}</p></header>
 <div class="athlete-profile-panels">
 <section class="detail-panel athlete-basics" aria-labelledby="athlete-basics-title">
 <h2 id="athlete-basics-title">${E(t('athleteBasicsTitle'))}</h2>
 <dl>${basicRows.filter(([,value])=>value).map(([label,value,source])=>`<div><dt>${E(t(label))}</dt>
 <dd>${E(value)} ${sourceLink(source)}</dd></div>`).join('')}</dl>
 ${privateAthlete?'':renderAthleteSocialLinks(name)}
 </section>
 <section class="detail-panel athlete-overview" aria-labelledby="athlete-overview-title">
 <h2 id="athlete-overview-title">${E(t('athleteOverviewTitle'))}</h2>
 ${marks.length?`<div class="detail-grid">${marks.map(({event,time,source,preview})=>{
   const race=racesByMark.get([event,parseTime(time)].join('|'));
   return `<div class="overview-pb${event===mainEvent?' overview-pb-main':''}"><small>${E(event)} · PB</small><b class="mono">${E(time)}</b>
   ${race?`<small>${E([race.date,meetLabel(race.meet)].filter(Boolean).join(' · '))}</small>`:''}
   ${sourceLink(race?.source||source)}${halfPreview(preview)}</div>`;
 }).join('')}</div>`:''}
 ${ranks.length?`<section class="overview-rankings"><h3>${E(t('globalTitle'))}</h3>
 ${ranks.map(row=>`<div class="overview-ranking-row"><strong>${E(recordLabel(row.event_name))}</strong>
 <span>${E(t('worldRank'))} <b>${E(row.world_rank??'—')}</b></span>
 <span>${E(t('asiaRank'))} <b>${E(row.asia_rank??'—')}</b></span>
 <span>${E(t('rankingPoints'))} <b>${E(row.ranking_points??'—')}</b></span>
 <small>${E(t('rankingDate'))} ${E(row.ranking_date)} · ${sourceLink(row.source_url,t('worldRankingSource'))} ${sourceLink(row.asia_source_url,t('asiaRankingSource'))}</small></div>`).join('')}</section>`:''}
 ${recentCard||ekidenCard?`<div class="athlete-overview-results">${recentCard}${ekidenCard}</div>`:''}
 ${privateAthlete?'':renderAthleteHighlights(name,records)}
 ${comparison||pos||ranks.length?`<details class="overview-profile-details"><summary>${E(t('athleteOverviewDetails'))}</summary>
 ${comparison}${pos?`<p>${E(t('athleteMetric'))} · ${E(t('internalTag',{rank:pos,total:valid.length}))}</p><p>${E(t('internalSort'))}</p>`:''}
 ${ranks.length?`<p>${E(t('globalNote'))} ${E(t('termWorldDesc'))}</p>`:''}
 </details>`:''}</section>
 ${renderAthleteGrowth(name,records,{t,E,sourceLink,mainEvent:a.mainEvent,requestedEvent})}
 </div>`;
}
function honorBadges(honors){
 return honors.map(honor=>`<span class="tag">${sourceLink(honor.source,t(honor.kind))||E(t(honor.kind))}</span>`).join(' ');
}
function renderAthleteHonors(rows){
 if(!rows.length)return '';
 return `<section class="section"><h2>${E(t('ekidenHonors'))}</h2>
 <p>${E(t('ekidenHonorsNote'))}</p>
 <div class="table-wrap"><table class="data-table"><thead><tr>
 ${['years','meet','section','resultMark','ekidenHonors'].map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}
 </tr></thead><tbody>${rows.map(row=>`<tr><td>${E(row.year)}</td><td><a href="${raceArchiveLink(row.race,row.year)}">${E(raceName(row.race))}</a></td>
 <td>${E(row.leg)}</td><td class="mono">${E(row.time)}</td><td>${honorBadges(row.honors)}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function ekidenMeetIdentity(meet){
 const label=meet.normalize('NFKC').replace(/驿传|驛傳/g,'駅伝').replace(/\s/g,'');
 const type=/予選|预选|預選/.test(label)?'':/箱根駅伝|東京箱根間往復大学駅伝/.test(label)?'hak'
   :/出雲(?:全日本大学選抜)?駅伝/.test(label)?'izu'
   :/全日本大学駅伝/.test(label)?'zen':'';
 const edition=label.match(/第(\d+)回/)?.[1];
 const title=label.replace(/^(?:天皇盃|秩父宮賜[盃杯])/,'').replace(/第\d+回/,'')
   .replace(/高等学校/g,'高校').replace(/中学校/g,'中学')
   .replace(/(?:競走大会|競走|大会)$/,'').replace(/[・･]/g,'');
 return {type,edition,title};
}

function athleteRaceEntries(name,records){
 const key=athleteKey(name);
 const entries=ekiden().flatMap(race=>race.legs.filter(leg=>leg.name&&athleteKey(leg.name)===key).map(leg=>({race,leg,source:race.source})));
 for(const [type,year,leg,rank] of athleteGuide(name)?.[2]||[]){
   if(entries.some(entry=>entry.race.race===type&&Number(entry.race.year)===year))continue;
   entries.push({race:{race:type,year},leg:{leg,rank},source:HAKONE_GUIDE_SOURCE});
 }
 for(const row of records){
   const meet=meetLabel(row.meet);
   const details=`${row.event||''} ${row.stage||''}`.normalize('NFKC');
   const segment=details.match(/(\d+)\s*[区區](?![間间])/);
   if(!/駅伝|驿传|驛傳/.test(meet)||/選考|选考|選拔賽|选拔赛/.test(meet)||!segment||!/^\d+(?::[0-5]\d){1,2}(?:\.\d+)?$/.test(String(row.time).trim()))continue;
   const leg=Number(segment[1]);
   if(!leg)continue;
   const identity=ekidenMeetIdentity(meet);
   const match=entries.find(entry=>{
     if(Number(entry.race.year)!==Number(row.year)||Number(entry.leg.leg)!==leg)return false;
     const other=ekidenMeetIdentity(entry.race.meet||'');
     if(identity.edition&&other.edition&&identity.edition!==other.edition)return false;
     if(identity.type&&(entry.race.race===identity.type||other.type===identity.type))return true;
     if(!identity.title||identity.title!==other.title)return false;
     return !/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')||
       !/^\d{4}-\d{2}-\d{2}$/.test(entry.race.date||'')||row.date===entry.race.date;
   });
   if(match){
     if(!match.leg.time){
       match.leg={...match.leg,time:row.time,rank:match.leg.rank??row.rank};
       match.source=row.source||match.source;
     }
     continue;
   }
   entries.push({race:{year:row.year,date:row.date,meet},leg:{leg,rank:row.rank,time:row.time,stage:recordLabel(row.stage)},source:row.source});
 }
 return entries.sort((a,b)=>b.race.year-a.race.year||['zen','izu','hak'].indexOf(a.race.race)-['zen','izu','hak'].indexOf(b.race.race));
}
function renderAthleteEkiden(entries){
 if(!entries.length)return '';
 const place=entry=>Number(entry.leg.rank)||Infinity;
 const best=[...entries].sort((a,b)=>place(a)-place(b)||Number(Boolean(b.race.race))-Number(Boolean(a.race.race))).slice(0,3);
 const remaining=entries.filter(entry=>!best.includes(entry));
 const table=rows=>`<div class="table-wrap"><table class="data-table"><thead><tr>
 ${['years','meet','section','resultMark','legRank','source'].map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}
 </tr></thead><tbody>${rows.map(({race,leg,source})=>`<tr><td>${E(race.year)}</td>
 <td>${race.race?`<a href="${raceArchiveLink(race.race,race.year)}">${E(race.meet?meetLabel(race.meet):raceName(race.race))}</a>`:E(race.meet)}</td>
 <td>${E(leg.leg??'—')}</td><td class="mono">${E(leg.time||'—')}</td><td>${E(leg.rank??'—')}</td><td>${sourceLink(source)}</td></tr>`).join('')}</tbody></table></div>`;
 return `<section class="section"><h2>${E(t('navEkiden'))}</h2>${table(best)}
 ${remaining.length?`<details class="athlete-ekiden-more"><summary>${E(t('athleteEkidenMore',{count:remaining.length}))}</summary>${table(remaining)}</details>`:''}</section>`;
}
let watchingRosterAuth=false;
function loadRosterPrivateAthletes(db,slot){
 if(!watchingRosterAuth){
   db.auth.onAuthStateChange(event=>{
     if(event==='SIGNED_OUT'&&routeHead()==='athletes')queueMicrotask(render);
   });
   watchingRosterAuth=true;
 }
 return loadPrivateAthletes(db,slot);
}
function privateAthleteProfile(a,back){
 const headers=['date','meet','event','resultMark','rank','resultStatus','source'];
 const years=new Map();
 for(const row of [...a.records].sort((a,b)=>b.originalDate.replaceAll('.','-').localeCompare(a.originalDate.replaceAll('.','-')))){
   const year=row.originalDate.slice(0,4);
   if(!years.has(year))years.set(year,[]);
   years.get(year).push(row);
 }
 return `<a class="btn btn-sm" href="${E(back)}">← ${E(t('navAthletes'))}</a>
 ${profileDetail(a.name,a.chartRecords,[],undefined,a)}
 <section class="section"><h2>${E(t('athleteResults'))}</h2>
 <div class="actions">
 <button class="btn btn-sm" type="button" data-recruit-action="add">${E(t('recruitAddResult'))}</button>
 <button class="btn btn-sm" type="button" data-recruit-action="import">${E(t('recruitImport'))}</button></div>
 <div data-recruit-editor></div><p role="status" data-recruit-status></p>
 ${a.records.length?`<div class="table-wrap"><table class="data-table">
 <thead><tr>${headers.map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}</tr></thead>
 <tbody>${[...years].map(([year,rows])=>resultGroupHeading(year,rows.length,headers.length)+rows.map(row=>{
   const event=recordLabel(row.event);
   const pb=row.verification==='primary'&&profileGrowthEvents.includes(event)&&
     a.privateBests.some(best=>recordLabel(best.event)===event&&best.time===row.time);
   const result=recruitResultForDisplay(row,{t,gradeName,pb});
   return `<tr>${resultCells(result)}<td>${sourceLink(row.source)||'—'}
   <div class="admin-actions"><button type="button" data-recruit-action="${row.lineIndex}" aria-label="${E(t('profileResultEdit')+' · '+row.meet+' · '+row.originalDate+' · '+row.event)}">${E(t('profileResultEdit'))}</button></div></td></tr>`;
 }).join('')).join('')}</tbody>
 </table></div>`:`<p>${E(t('empty'))}</p>`}</section>`;
}
function renderAthletes(){
 const params=routeParams();
 if(params.has('watch'))return `<section id="athlete-watch" class="wrap section">${renderWatchPage({t,E,sourceLink,raceName,today:competitionToday(),competitionDate,athleteRaceEntries,renderAthleteEkiden})}</section>`;
 if(params.has('recruit'))return `<section class="wrap section" id="private-athlete"><p role="status">${E(t('loading'))}</p></section>`;
 const name=params.get('name');
 const watchLink=`<a class="btn btn-sm" href="#athletes?watch=1">${E(t('watchTitle'))} →</a>`;
 if(name){
 const matches=athletes().filter(row=>athleteKey(row.name)===athleteKey(name));
 const known=athlete(name)||(matches.length===1?matches[0]:null);
 const canonical=known?.name||name;
 const rosterScroll=params.get('rosterScroll');
 const backToRoster=rosterScroll!==null&&/^\d+$/.test(rosterScroll)
   ? '#athletes?'+new URLSearchParams({returnScroll:rosterScroll})
   : '#athletes';
 const records=athleteResultRows(canonical);
 const honors=athleteEkidenHonors(canonical);
 const raceEntries=athleteRaceEntries(canonical,records);
 return `<section class="wrap section"><a class="btn btn-sm" href="${E(backToRoster)}">← ${E(t('navAthletes'))}</a> ${known?watchStar(canonical,t,E):''} ${watchLink}
 ${known||records.length||honors.length?profileDetail(canonical,records,raceEntries,params.has('growth')?'5000m':undefined):`<p role="status">${E(t(dataLoaded?'empty':'loading'))}</p>`}
 ${known||records.length||honors.length?renderAthleteMedia(canonical)+renderAthleteDiaries(officialAthleteName(canonical)):''}
 ${renderAthleteHonors(honors)}
 ${renderAthleteEkiden(raceEntries)}
 ${known||records.length||honors.length?`<section class="section"><h2>${E(t('athleteResults'))}</h2><p class="muted">${E(t('athleteResultsCoverage'))}</p>${resultPanel(records,false)}</section>`:''}
 </section>`;
 }
 return pageIntro('navTitleAthletes','athletesDesc')+`<div class="wrap section"><div class="filterbar"><label class="field">${E(t('search'))}<input id="filter-q" type="search" value="${E(filter.q)}" placeholder="${E(t('searchPlace'))}"></label><label class="field">${E(t('filterRosterDivision'))}<select id="filter-grade"><option value="all">${E(t('all'))}</option>${[1,2,3,4].map(n=>`<option value="${n}" ${filter.grade===String(n)?'selected':''}>${E(gradeName(n))}</option>`).join('')}<option value="graduate" ${filter.grade==='graduate'?'selected':''}>${E(t('graduateStudent'))}</option><option value="alumni" ${filter.grade==='alumni'?'selected':''}>${E(t('alumni'))}</option></select></label><label class="field">${E(t('filterGender'))}<select id="filter-gender"><option value="all">${E(t('all'))}</option><option value="男">${E(t('male'))}</option><option value="女">${E(t('female'))}</option></select></label><label class="field">${E(t('filterEvent'))}<select id="filter-metric">${[['pb5000','5000m'],['pb10000','10000m'],['pb1500','1500m'],['pbHalf','ハーフマラソン']].map(([v,l])=>`<option value="${v}" ${filter.metric===v?'selected':''}>${l}</option>`).join('')}</select></label></div><p>${E(t('athleteRosterBasis'))} ${sourceLink(OFFICIAL_LONG_DISTANCE_SOURCE)}</p>${rosterSection('athlete','currentClubAthletes')}${rosterSection('ob','alumni')}<p id="athlete-empty" role="status" hidden></p><div id="empty-roster-actions"></div><div class="note">${E(t('sourceFallback'))} · ${E(t('rankDisclosure'))}</div></div>`;}
function renderSectionRecords(){
 const records=sectionRecords().filter(row=>raceFilters.race==='all'||row.race===raceFilters.race);
 if(!records.length)return '';
 const headers=['navEkiden','section','profile','affiliation','years','resultMark','scope','previousMark','source'];
 return `<details class="race-detail"><summary>${E(t('sectionRecords'))}</summary><div class="inside table-wrap"><table class="data-table">
 <thead><tr>${headers.map(key=>`<th>${E(t(key))}</th>`).join('')}</tr></thead>
 <tbody>${records.map(r=>`<tr><td>${E(raceName(r.race))}</td><td>${E(r.leg)}</td>
 <td>${E(r.name)}</td><td>${E(r.unit||'—')}</td><td>${E(r.year)}</td><td>${E(r.time)}</td>
 <td>${E(t(r.scope==='japanese'?'japaneseScope':r.scope==='school'?'hakoneWasedaScope':'meetScope'))}</td>
 <td>${E([r.previous,r.previousHolder].filter(Boolean).join(' · ')||'—')}</td><td>${sourceLink(r.source)}</td></tr>`).join('')||`<tr><td colspan="9">${E(t('empty'))}</td></tr>`}</tbody></table></div></details>`;
}
const resultsPageSize=50;
let resultsPage=0;
let dataLoaded=false;
function athleteResultRows(name){
 return personalResults().filter(row=>athleteKey(row.name)===athleteKey(name));
}
const summaryEvents=['800m','1500m','3000m','5000m','10000m','ハーフマラソン','マラソン'];
function renderTeamGrowth(profiles,results,rows,season,currentSeason,seasonOf,cutoff,today,cell){
 const years=[season-2,season-1,season];
 const groups=new Map();
 if(season===currentSeason){
   for(const [key,profile] of profiles){
     if(Number.isFinite(parseTime(profile.pb5000))&&parseTime(profile.pb5000)>0){
       groups.set(key,{name:officialAthleteName(profile.name),marks:new Map()});
     }
   }
 }
 const offset=(date,year)=>(Number(date.slice(0,4))-year)*12+Number(date.slice(5,7));
 const cutoffOffset=offset(cutoff,season);
 const compare=(a,b)=>parseTime(a.time)-parseTime(b.time)||Number(Boolean(b.source))-Number(Boolean(a.source))||
   Number(Boolean(resultGrade(b)))-Number(Boolean(resultGrade(a)))||
   (a.date||'9999').localeCompare(b.date||'9999');
 for(const row of rows){
   if(recordLabel(row.event)!=='5000m')continue;
   const year=seasonOf(row.date);
   const month=offset(row.date,year);
   if(!years.includes(year)||month>cutoffOffset)continue;
   if(cutoff===today.slice(0,7)&&month===cutoffOffset&&(!row.date.slice(8)||row.date.slice(8)>today.slice(8)))continue;
   const key=athleteKey(row.name);
   if(!groups.has(key))groups.set(key,{name:officialAthleteName(row.name),marks:new Map()});
   const marks=groups.get(key).marks;
   if(!marks.has(year)||compare(row,marks.get(year))<0)marks.set(year,row);
 }
 for(const row of results){
   const group=groups.get(athleteKey(row.name));
   const seconds=parseTime(row.time);
   if(!group||recordLabel(row.event)!=='5000m'||!Number.isFinite(seconds)||seconds<=0||row.date>today)continue;
   if(!group.pb||compare(row,group.pb)<0)group.pb=row;
   if(['highSchool','middleSchool'].includes(row.status)&&(!group.schoolBest||compare(row,group.schoolBest)<0))group.schoolBest=row;
 }
 const ordered=[...groups].sort(([,a],[,b])=>a.name.localeCompare(b.name,'ja'));
 if(!ordered.length)return `<p role="status">${E(t('empty'))}</p>`;
 return `<div class="table-wrap"><table class="data-table team-table" aria-labelledby="team-title">
 <thead><tr><th scope="col">${E(t('navAthletes'))}</th><th scope="col">${E(t('growthTeamPb'))}</th><th scope="col">${E(t('growthSchoolBest'))}</th>
 ${years.map(year=>`<th scope="col">${E(year)} · SB</th>`).join('')}<th scope="col">${E(t('growthTeamChange'))}</th></tr></thead>
 <tbody>${ordered.map(([key,{name,marks,pb,schoolBest}])=>{
   const profile=profiles.get(key);
   const time=profile?.pb5000;
   if(parseTime(time)>0&&parseTime(time)<parseTime(pb?.time))pb={time,source:profile._pbSources?.pb5000||profile.clubSource};
   const delta=marks.has(season)&&marks.has(season-1)
     ?Math.round((parseTime(marks.get(season).time)-parseTime(marks.get(season-1).time))*100):null;
   const change=delta===null?'—':t(delta===0?'growthTeamEqual':delta<0?'growthTeamFaster':'growthTeamSlower',
     {seconds:(Math.abs(delta)/100).toFixed(2)});
   return `<tr><th scope="row"><a href="#athletes?name=${encodeURIComponent(name)}&amp;growth=1">${E(name)}</a></th>
   <td>${cell(pb)}${pb?`<small>${E(pb.status?resultDivision(pb):t('resultGradeUnknown'))}</small>`:''}</td>
   <td>${cell(schoolBest)}${schoolBest?`<small>${E(resultDivision(schoolBest))}</small>`:''}</td>
   ${years.map(year=>{
     const mark=marks.get(year);
     return `<td>${cell(mark)}${mark?`<small>${E(resultDivision(mark))}</small>`:''}</td>`;
   }).join('')}<td>${E(change)}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function renderTeamSummary(params){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 const currentMonth=today.slice(0,7);
 const growth=params.get('view')==='growth';
 const calendar=params.get('period')==='calendar';
 const startMonth=calendar?1:4;
 const seasonOf=date=>Number(date.slice(0,4))-(Number(date.slice(5,7))<startMonth?1:0);
 const currentSeason=seasonOf(today);
 const profiles=new Map(athletes().filter(isCurrentLongDistance).map(row=>[athleteKey(row.name),row]));
 const results=personalResults().filter(row=>profiles.has(athleteKey(row.name))&&row.status!=='OB');
 const rows=results.filter(row=>(row.status==='student'||growth&&['middleSchool','highSchool'].includes(row.status))&&
   /^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(row.date)&&row.date<=today&&
   summaryEvents.includes(recordLabel(row.event))&&Number.isFinite(parseTime(row.time))&&parseTime(row.time)>0);
 const seasons=[...new Set([currentSeason,...rows.map(row=>seasonOf(row.date))])].sort((a,b)=>b-a);
 const requested=Number(params.get('season'));
 const season=seasons.includes(requested)?requested:currentSeason;
 const months=Array.from({length:12},(_,i)=>`${season+Math.floor((i+startMonth-1)/12)}-${String((i+startMonth-1)%12+1).padStart(2,'0')}`).filter(month=>month<=currentMonth);
 const cutoff=months.includes(params.get('month'))?params.get('month'):months.at(-1);
 const team=new Map();
 for(const row of rows){
   if(row.date.slice(0,7)<months[0]||row.date.slice(0,7)>cutoff)continue;
   const name=officialAthleteName(row.name),key=athleteKey(name),event=recordLabel(row.event);
   if(!team.has(key))team.set(key,{name,marks:new Map()});
   const marks=team.get(key).marks;
   const best=marks.get(event);
   if(!best||parseTime(row.time)<parseTime(best.time)||
      (parseTime(row.time)===parseTime(best.time)&&!best.source&&row.source))marks.set(event,row);
 }
 const teamAthletes=[...team.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
 const options=(values,selected)=>values.map(value=>`<option value="${E(value)}"${value===selected?' selected':''}>${E(value)}</option>`).join('');
 const cell=row=>row?`<strong class="mono">${sourceLink(row.source,row.time)||E(row.time)}</strong><small>${E(row.date||t('watchUnknownDate'))}${row.provisional?' · '+E(t('resultProvisional')):''}</small>`:'—';
 const alternate=new URLSearchParams(params);
 if(growth)alternate.delete('view');
 else alternate.set('view','growth');
 return `<section class="wrap section team-summary" aria-labelledby="team-title">
 <a class="btn btn-sm team-controls" href="#results">← ${E(t('navResults'))}</a>
 <a class="btn btn-sm team-controls" href="#results?${E(alternate.toString())}">${E(t(growth?'teamSummary':'growthTeamTitle'))}</a>
 <p class="eyebrow">EKIDEN ATLAS</p><h1 id="team-title">${E(t(growth?'growthTeamTitle':'teamSummary'))}</h1>
 <p>${E(t('teamPeriod',{start:months[0]+'-01',end:cutoff===currentMonth?today:cutoff}))}</p>
 <div class="filterbar team-controls">
 <label class="field">${E(t('teamPeriodType'))}<select id="team-period">
 <option value="academic"${calendar?'':' selected'}>${E(t('teamAcademic'))}</option>
 <option value="calendar"${calendar?' selected':''}>${E(t('teamCalendar'))}</option></select></label>
 <label class="field">${E(t('years'))}<select id="team-season">${options(seasons,season)}</select></label>
 <label class="field">${E(t('teamMonth'))}<select id="team-month">${options(months,cutoff)}</select></label>
 <button type="button" class="btn" id="team-print" hidden>${E(t('teamPrint'))}</button></div>
 <p>${E(t(growth?'growthTeamScope':'teamScope'))}</p>
 ${!growth&&language()==='zh'?`<p class="note">${E(t('teamSeasonExplanation'))}
 <a href="#results?season=2025&amp;period=academic&amp;month=2026-03">${E(t('teamKudoSeasonLink'))}</a></p>`:''}
 ${growth?renderTeamGrowth(profiles,results,rows,season,currentSeason,seasonOf,cutoff,today,cell):teamAthletes.length?`<div class="table-wrap"><table class="data-table team-table" aria-labelledby="team-title">
 <thead><tr><th scope="col">${E(t('navAthletes'))}</th>${summaryEvents.map(event=>`<th scope="col">${E(event==='ハーフマラソン'?t('teamHalf'):event==='マラソン'?t('teamMarathon'):event)}</th>`).join('')}</tr></thead>
 <tbody>${teamAthletes.map(({name,marks})=>`<tr><th scope="row">${E(name)}</th>${summaryEvents.map(event=>`<td>${cell(marks.get(event))}</td>`).join('')}</tr>`).join('')}</tbody>
 </table></div>`:`<p role="status">${E(t('empty'))}</p>`}
 <p class="team-credit">${E(t('teamGenerated',{date:today}))}</p></section>`;
}
function renderResults(){
 const params=routeParams();
 if(params.has('season'))return renderTeamSummary(params);
 return pageIntro('navResults','resultsDesc')+`<section class="wrap section">
 <a class="btn btn-sm team-entry" href="#results?season=current">${E(t('teamSummary'))}</a>
 <a class="btn btn-sm team-entry" href="#results?season=current&amp;view=growth">${E(t('growthTeamTitle'))}</a>
 ${resultPanel(personalResults(),true,params.get('name')||'')}</section>`;
}
function resultDivision(row){
 const grade=resultGrade(row);
 if(row.status==='OB')return 'OB / OG';
 if(row.status==='student')return grade?gradeName(grade):t('resultGradeUnknown');
 if(['primarySchool','middleSchool','highSchool'].includes(row.status)){
   const school=t(row.status);
   return grade?t('schoolResultGrade',{school,grade:gradeName(grade)}):school;
 }
 return t('notRecorded');
}
let canManageProfileResults=false;
const resultFilterIds=['q','year','meet','event','group','status','grade'];

function submissionOrigin(){
 const head=routeHead();
 const params=routeParams();
 if(document.querySelector('#result-rows')){
   params.set('resultPage',String(resultsPage+1));
   for(const field of resultFilterIds){
     const control=document.getElementById('result-'+field);
     if(control)params.set('resultFilter-'+field,control.value);
   }
 }
 params.delete('resultRow');
 params.set('returnScroll',String(Math.round(window.scrollY)));
 return `${head==='home'?'#home':'#'+head}?${params}`;
}

function restoreResultView(){
 const params=routeParams();
 if(!params.has('resultPage'))return;
 for(const field of resultFilterIds){
   const control=document.getElementById('result-'+field);
   if(control&&params.has('resultFilter-'+field)){
     const fallback=control.value;
     control.value=params.get('resultFilter-'+field);
     if(control instanceof HTMLSelectElement&&control.selectedIndex<0)control.value=fallback;
   }
 }
 const page=Number(params.get('resultPage'));
 if(Number.isSafeInteger(page)&&page>0)resultsPage=page-1;
}

function scrollToSubmissionOrigin(){
 const token=routeToken();
 const params=routeParams();
 if(!params.has('resultRow')&&!params.has('returnScroll'))return;
 requestAnimationFrame(()=>{
   if(routeToken()!==token)return;
   const id=params.get('resultRow');
   const row=id&&document.querySelector(`[data-result-row="${CSS.escape(id)}"]`);
   if(row){row.scrollIntoView({block:'center'});return;}
   const top=Number(params.get('returnScroll'));
   if(params.has('returnScroll')&&Number.isFinite(top)&&top>=0)window.scrollTo(0,top);
 });
}

function resultPanel(records,showAthlete,name=''){
 const names=[...new Set(records.map(row=>row.name))].sort((a,b)=>a.localeCompare(b,'ja'));
 const meets=[...new Set(records.map(row=>meetLabel(row.meet)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
 const events=[...new Set(records.map(row=>recordLabel(row.event)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja',{numeric:true}));
 const headers=[...(showAthlete?['profile']:[]),'date','meet','event','resultMark','rank','resultStatus','source'];
 resultsPage=0;
 return `<div class="filterbar results-filters">
 ${showAthlete?`<label class="field">${E(t('resultSearch'))}<input id="result-q" type="search" list="result-names" value="${E(name)}"></label>
 <datalist id="result-names">${names.map(value=>`<option value="${E(value)}"></option>`).join('')}</datalist>`:''}
 <label class="field">${E(t('filterYear'))}<select id="result-year"><option value="">${E(t('all'))}</option>${yearOption(records.map(row=>row.year))}</select></label>
 <label class="field">${E(t('meet'))}<select id="result-meet"><option value="">${E(t('all'))}</option>
 ${meets.map(value=>`<option value="${E(value)}">${E(value)}</option>`).join('')}</select></label>
 <label class="field">${E(t('event'))}<select id="result-event"><option value="">${E(t('all'))}</option>
 ${events.map(value=>`<option value="${E(value)}">${E(value)}</option>`).join('')}</select></label>
 <label class="field">${E(t('groupResults'))}<select id="result-group">
 <option value="year">${E(t('years'))}</option><option value="meet">${E(t('meet'))}</option></select></label>
 <label class="field">${E(t('resultStatus'))}<select id="result-status"><option value="">${E(t('all'))}</option><option value="primarySchool">${E(t('primarySchool'))}</option><option value="middleSchool">${E(t('middleSchool'))}</option><option value="highSchool">${E(t('highSchool'))}</option><option value="student">${E(t('student'))}</option><option value="OB">OB / OG</option></select></label>
 <label class="field">${E(t('filterGrade'))}<select id="result-grade"><option value="">${E(t('all'))}</option>${[1,2,3,4,5,6].map(grade=>`<option value="${grade}">${E(gradeName(grade))}</option>`).join('')}</select></label>
 </div>${showAthlete?`<p>${E(t('resultsMatching'))}</p>`:''}
 <p id="result-count" role="status" tabindex="-1"></p><div class="table-wrap"><table class="data-table">
 <thead><tr>${headers.map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}</tr></thead>
 <tbody id="result-rows">${!dataLoaded?`<tr><td colspan="${headers.length}">${E(t('loading'))}</td></tr>`:''}</tbody></table></div><div class="actions">
 <button id="result-prev" class="btn" type="button" disabled>${E(t('previousPage'))}</button>
 <button id="result-next" class="btn" type="button" disabled>${E(t('nextPage'))}</button></div>`;
}
function resultCells(r){
 return `<td>${E(r.date||r.year||'—')}</td><td>${E(meetLabel(r.meet))}${meetEnglishLine(r.meet,r.meetEn)}<span class="subline">${E([r.location,r.unit].filter(Boolean).map(recordLabel).join(' · '))}</span></td>
 <td>${E(r.event?recordLabel(r.event):'—')}<span class="subline">${E(recordLabel(r.stage))}</span></td><td class="mono">${E(r.time||'—')}${r.pb?' · PB':''}${r.markNote?`<span class="subline">${E(r.markNote)}</span>`:''}</td>
 <td>${E(({冠军:'1',亚军:'2',季军:'3'})[r.rank]??r.rank??'—')}${r.japaneseRank?`<span class="subline">${E(t('japaneseResultRank',{rank:r.japaneseRank}))}</span>`:''}</td>
 <td>${E(r.division||resultDivision(r))}</td>`;
}
function resultGroupHeading(label,count,colspan){
 return `<tr class="result-group-heading"><td colspan="${colspan}"><strong>${E(label)}</strong> · ${count}</td></tr>`;
}
function updateResults(reset=false){
 const root=document.querySelector('#result-rows');
 if(!root)return;
 if(reset)resultsPage=0;
 const name=routeParams().get('name');
 const isProfile=routeHead()==='athletes'&&Boolean(name);
 const records=isProfile?athleteResultRows(name):personalResults();
 const q=nameSearch(document.querySelector('#result-q')?.value);
 const year=document.querySelector('#result-year').value;
 const status=document.querySelector('#result-status').value;
 const grade=document.querySelector('#result-grade').value;
 const meet=document.querySelector('#result-meet').value;
 const event=document.querySelector('#result-event').value;
 const group=document.querySelector('#result-group').value;
 const groups=new Map();
 const matching=records.filter(r=>(!event||recordLabel(r.event)===event)&&(!meet||meetLabel(r.meet)===meet)&&(!year||String(r.year)===year)&&(!status||r.status===status)&&(!grade||resultGrade(r)===grade)&&
   (!q||matchesAthleteSearch(r.name,q)||[r.meet,r.meetAlias,meetEnglishLabel(r.meet,r.meetEn),r.event,r.unit,meetLabel(r.meet),recordLabel(r.event),r.location,recordLabel(r.location)].some(value=>nameSearch(value).includes(q))));
 for(const row of matching){
   const key=(group==='meet'?meetLabel(row.meet):String(row.year||''))||t('notRecorded');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push({row,key});
 }
 const rows=[...groups.values()].flat();
 resultsPage=Math.min(resultsPage,Math.max(0,Math.ceil(rows.length/resultsPageSize)-1));
 const colspan=isProfile?7:8;
 let currentGroup;
 const start=resultsPage*resultsPageSize;
 const canManage=isProfile&&canManageProfileResults;
 const origin=state.submissionsReady||canManage?submissionOrigin():'';
 const submissionLink=(id,remove=false)=>'#submissions?'+new URLSearchParams({
   result:id,from:origin+'&resultRow='+encodeURIComponent(id),...(remove?{remove:'1'}:{})
 });
 const adminLink=(id,action)=>'#admin?'+new URLSearchParams({
   result:id,action,from:origin+'&resultRow='+encodeURIComponent(id)
 });
 root.innerHTML=rows.slice(start,start+resultsPageSize).map(({row:r,key})=>{
 const heading=key===currentGroup?'':resultGroupHeading(key,groups.get(key).length,colspan);
 currentGroup=key;
 return heading+`<tr data-result-row="${E(r.id)}">
 ${isProfile?'':`<td><a href="#athletes?name=${encodeURIComponent(r.name)}">${E(officialAthleteName(r.name))}</a></td>`}
 ${resultCells(r)}
 <td>${r._managed?E(t('resultManaged')):r.verification==='legacyEdit'?E(t('resultLegacyEdit')):r.verification==='contemporaryRecord'?E(t('resultContemporaryRecord')):r.verification==='userProvided'?E(t('resultUserProvided')):r.provisional?E(t('resultProvisional')):''}
 <span class="subline">${E(String(r._updatedAt||r.updated_at||state.official?.meta?.fetched||DATA_SNAPSHOT).slice(0,10))}</span>
 ${sourceLink(r.source)}${canManage?`<div class="admin-actions"><a href="${E(adminLink(r.id,'edit'))}">${E(t('profileResultEdit'))}</a><a href="${E(adminLink(r.id,'delete'))}">${E(t('profileResultDelete'))}</a></div>`:''}${state.submissionsReady&&!canManage?`<div><a href="${E(submissionLink(r.id))}">${E(t('submissionCorrection'))}</a></div>${state.resultRemovalsReady?`<div><a href="${E(submissionLink(r.id,true))}">${E(t('submissionRemoval'))}</a></div>`: ''}`:''}</td></tr>`;}).join('')||`<tr><td colspan="${colspan}">${E(t(records.length||state.officialOnline?'empty':'historyFailed'))}</td></tr>`;
 document.querySelector('#result-count').textContent=t('resultCount',{start:rows.length?start+1:0,end:Math.min(start+resultsPageSize,rows.length),total:rows.length});
 document.querySelector('#result-prev').disabled=!resultsPage;
 document.querySelector('#result-next').disabled=start+resultsPageSize>=rows.length;
}
let raceFilters={race:'all',year:'all',decade:'all'};
const raceDecade=year=>Math.floor(year/10)*10;
function racesInScope(){
 return ekiden().filter(row=>(raceFilters.race==='all'||row.race===raceFilters.race)&&
   (raceFilters.decade==='all'||String(raceDecade(row.year))===raceFilters.decade));
}
let previousArchiveHash;
function applyArchiveRoute(tab){
 if(tab!=='ekiden'){
   previousArchiveHash=undefined;
   return;
 }
 if(previousArchiveHash===routeToken())return;
 previousArchiveHash=routeToken();
 const params=routeParams();
 const race=params.get('race');
 const year=params.get('year');
 raceFilters.decade='all';
 raceFilters.race=race==='other'||ekidenSeason.some(row=>row.race===race)?race:'all';
 raceFilters.year=ekiden().some(row=>(raceFilters.race==='all'||row.race===raceFilters.race)&&String(row.year)===year)?year:'all';
}
function renderRaceDetails(r,rankChart){
 return `${rankChart}<div class="table-wrap"><table class="data-table"><thead><tr><th>${E(t('section'))}</th><th>${E(t('profile'))}</th><th>${E(t('time'))}</th><th>${E(t('legRank'))}</th><th>km</th><th>${E(t('handoffRank'))}</th><th>${E(t('ekidenHonors'))}</th></tr></thead><tbody>${(r.legs||[]).map(l=>`<tr><td>${E(l.leg)}</td><td>${l.name?competitionAthlete(l.name):'—'}</td><td class="mono">${E(l.time)}</td><td>${E(l.rank??'—')}</td><td>${E(l.km??'—')}</td><td>${E(l.team_position??'—')}</td><td>${honorBadges(legHonors(r,l))||'—'}</td></tr>`).join('')||`<tr><td colspan="7">${E(t('notRecorded'))}</td></tr>`}</tbody></table></div><p>${[r.date,r.distance,r.reason||r.status,r.source_format_note].filter(Boolean).map(value=>E(value==='途中棄権'?t('raceDidNotFinish'):recordLabel(value))).join(' · ')}</p>${r.out||r.back?`<p>${E(t('outbound'))} ${E(r.out??'—')} (${E(r.out_rank??'—')}) / ${E(t('returnLeg'))} ${E(r.back??'—')} (${E(r.back_rank??'—')})</p>`:''}<p>${sourceLink(r.source)}</p>`;
}
function renderRaceList(){
 const root=document.querySelector('#race-results');
 if(!root)return;
 const rows=racesInScope().filter(row=>raceFilters.year==='all'||String(row.year)===raceFilters.year);
 const targeted=raceFilters.race!=='all'&&raceFilters.year!=='all';
 root.innerHTML=rows.map(r=>{
   const rankChart=renderEkidenRankChart(r,{t,E});
   const open=Boolean(rankChart)||targeted;
   return `<details class="race-detail"${open?' open':''}><summary><div><span class="micro">${E(r.year)} / ${E(r.meet?meetLabel(r.meet):raceName(r.race))}</span><br><strong>${E(t('teamRank'))} ${E(r.rank??'—')} · ${E(t('time'))} ${E(r.total||'—')}</strong></div><span>⌄</span></summary>
   <div class="inside">${open?renderRaceDetails(r,rankChart):''}</div></details>`;
 }).join('')||`<p class="empty">${E(t('empty'))}</p>`;
 root.querySelectorAll('.race-detail').forEach((details,index)=>{
   if(details.open)return;
   const inside=details.querySelector('.inside');
   details.addEventListener('toggle',function populate(){
     if(!details.open)return;
     inside.innerHTML=renderRaceDetails(rows[index],'');
     details.removeEventListener('toggle',populate);
   });
 });
}
function renderRaceFilters(){
 const years=racesInScope().map(row=>row.year);
 const decades=raceFilters.race==='hak'?[...new Set(ekiden().filter(row=>row.race==='hak').map(row=>raceDecade(row.year)))].sort((a,b)=>b-a):[];
 return `<label class="field">${E(t('filterRace'))}<select id="race-type">
 <option value="all">${E(t('all'))}</option>
 ${['hak','izu','zen','other'].map(race=>`<option value="${race}" ${race===raceFilters.race?'selected':''}>${E(raceName(race))}</option>`).join('')}</select></label>
 ${decades.length?`<label class="field">${E(t('raceDecade'))}<select id="race-decade">
 <option value="all">${E(t('all'))}</option>
 ${decades.map(decade=>`<option value="${decade}" ${String(decade)===raceFilters.decade?'selected':''}>${decade}–${decade+9}</option>`).join('')}</select></label>`:''}
 <label class="field">${E(t('filterYear'))}<select id="race-year">
 <option value="all">${E(t('all'))}</option>${yearOption(years)}</select></label>`;
}
const archiveTabs=[['ekiden','navEkiden','#archive'],['school','schoolRecords','#archive/school'],['alltime','allTime','#archive/alltime'],['charts','archiveCharts','#archive/charts'],['timemachine','timeMachineTitle','#archive/timemachine']];
const rankingFilters={
 school:{gender:'all',event:'',name:''},
 alltime:{gender:'all',event:'',name:''}
};
function archiveTab(path){
 if(path==='history'||path==='archive/alltime')return 'alltime';
 if(path==='archive/school')return 'school';
 if(path==='archive/charts')return 'charts';
 if(path==='archive/timemachine')return 'timemachine';
 if(['archive','archive/ekiden','ekiden'].includes(path))return 'ekiden';
 return null;
}
function renderArchiveCharts(){
 const races=ekiden().map(race=>{
   const plot=renderEkidenRankChart(race,{t,E});
   return plot?`<article class="card"><h2><a href="${raceArchiveLink(race.race,race.year)}">${E(race.year)} ${E(raceName(race.race))}</a></h2>
   ${plot}${sourceLink(race.source)}</article>`:'';
 }).join('');
 return races?`<div class="analysis-chart-grid">${races}</div>`:`<p>${E(t('empty'))}</p>`;
}
function renderArchive(tab){
 const tabs=`<nav class="archive-tabs" aria-label="${E(t('navArchive'))}">
 ${archiveTabs.map(([id,label,href])=>`<a href="${href}" ${tab===id?'aria-current="page"':''}>${E(t(label))}</a>`).join('')}</nav>`;
 if(tab==='timemachine')return pageIntro('timeMachineTitle','timeMachineDesc')+
   `<section class="wrap section archive-section">${tabs}<div id="time-machine-root"></div></section>`;
 if(tab==='charts')return pageIntro('archiveCharts','archiveChartsDesc')+
   `<section class="wrap section archive-section">${tabs}${renderArchiveCharts()}</section>`;
 const controls=tab==='ekiden'?renderRaceFilters():renderRankingFilters(tab);
 const beginner=language()==='zh';
 const records=tab==='ekiden'?`<div id="section-records">${renderSectionRecords()}</div>`:'';

 return pageIntro('navArchive','archiveDesc')+`<section class="wrap section archive-section">
 ${tabs}${tab==='ekiden'&&beginner?`<details class="ekiden-help archive-ekiden-help">
 <summary>${E(t('ekidenGlossary'))}</summary>${ekidenTerms()}</details>`:''}<p class="micro">${E(t('lastChecked'))} · ${E(state.official?.meta?.refreshed||state.official?.meta?.fetched||DATA_SNAPSHOT)}
 ${tab==='ekiden'?'':sourceLink('https://waseda-ac.jp/record/')}</p>
 <div class="filterbar">${controls}</div>
 ${tab==='ekiden'
   ?`${beginner?'':records}<div id="race-results" class="race-grid"></div><p class="note">${E(t('historyNote'))}</p>${beginner?records:''}`
   :'<div id="history-results"></div>'}</section>`;
}
function rankingRows(tab){
 return tab==='school'?schoolRecords():alltimeLongDistanceRankings();
}
function renderRankingFilters(tab){
 const filter=rankingFilters[tab];
 const events=[...new Set(rankingRows(tab).map(row=>recordLabel(row.event)).filter(Boolean))];
 return `<label class="field">${E(t('event'))}<select id="history-event"><option value="">${E(t('all'))}</option>
 ${events.map(event=>`<option value="${E(event)}">${E(event)}</option>`).join('')}</select></label>
 <label class="field">${E(t('filterGender'))}<select id="history-gender">
 <option value="all">${E(t('all'))}</option><option value="男">${E(t('male'))}</option><option value="女">${E(t('female'))}</option></select></label>
 ${tab==='alltime'?`<label class="field">${E(t('search'))}<input id="history-search" type="search" value="${E(filter.name)}"></label>`:''}`;
}
function historyTable(tab){
 const host=document.querySelector('#history-results');
 if(!host)return;
 const filter=rankingFilters[tab];
 const hasRank=tab==='alltime';
 const headers=[...(hasRank?['rank']:[]),'profile','event','resultMark',hasRank?'years':'date','source'];
 const rows=rankingRows(tab).filter(row=>(filter.gender==='all'||row.gender===filter.gender)&&
   (!filter.event||recordLabel(row.event)===filter.event)&&matchesAthleteSearch(row.athlete,filter.name));
 host.innerHTML=`<div class="table-wrap"><table class="data-table">
 <thead><tr>${headers.map(key=>`<th scope="col">${E(t(key))}</th>`).join('')}</tr></thead>
 <tbody>${rows.map(row=>`<tr>${hasRank?`<td>${E(row.rank??'—')}</td>`:''}
 <td>${E(row.athlete?.includes('・')?row.athlete:officialAthleteName(row.athlete))}</td><td>${E(recordLabel(row.event))}</td><td class="mono">${E(row.performance)}</td>
 <td>${E(row.date||row.year||'—')}</td><td>${sourceLink(row.source)}</td></tr>`).join('')||
 `<tr><td colspan="${headers.length}">${E(t(state.officialOnline?'empty':'historyFailed'))}</td></tr>`}</tbody></table></div>`;
}
function renderGuide(){const keys=['PB','Leg','Student','World','Team','Source'];return pageIntro('aboutTitle','guideIntro')+`<section class="wrap section"><div class="guide-grid">${keys.map(k=>`<article class="card"><span class="micro">GLOSSARY / ${E(k.toUpperCase())}</span><h3>${E(t('term'+k))}</h3><p>${E(t('term'+k+'Desc'))}</p></article>`).join('')}</div><article class="intro-panel" style="margin-top:20px"><h3>${E(t('legalTitle'))}</h3><p>${E(t('independent'))}</p><p>${E(t('legalNote'))}</p><p>${sourceLink('https://waseda-ac.jp/record/',t('sourceLabel'))}</p></article>${forumBoardLink(t,E)}${renderClubDiary()}${renderOfficialLinks(true)}</section>`;}
const catalogRoutes=new Set(['home','athletes','results','schedule','archive','submissions','admin']);
let catalogState='idle';
let announcedRoute='';
function startCatalog(){
 if(catalogState!=='idle')return;
 catalogState='pending';
 ensureCatalog().then(()=>{catalogState='ready';render();}).catch(()=>{catalogState='failed';render();});
}
function announceRoute(){
 const slot=document.querySelector('#route-status');
 const message=document.title;
 if(!slot||!message||message===announcedRoute)return;
 announcedRoute=message;
 slot.textContent=message;
}
function appendDbStatus(){
 if(!app||app.querySelector('[data-db-status]'))return;
 const key=state.supabaseSdk==='failed'?'supabaseUnavailable':dataLoaded&&!state.dbOnline&&state.official?'databaseUnavailable':'';
 if(!key)return;
 app.insertAdjacentHTML('beforeend',`<p class="wrap statusbar" data-db-status role="status">${E(t(key))}</p>`);
}
function routeExtras(head,params){
 if(head!=='schedule')return {};
 const meet=COMPETITIONS.find(row=>row.id===params.get('meet'));
 return meet?{meetTitle:meet.title}:{};
}
let ekidenCourse=null;
let ekidenTask=null;
let ekidenKey='';
let forumModule=null;
let aiAssistant=null;
let aiAssistantTask=null;
function syncAiAssistant(){aiAssistant?.sync();}
function openAiAssistant(){
 if(aiAssistant){aiAssistant.toggle();return;}
 const fab=document.querySelector('#ai-fab');
 if(fab)fab.disabled=true;
 // Lazy-loaded chunk: assistant UI and fact engine stay out of the initial page load.
 const task=(aiAssistantTask??=import('./ai-assistant.js').then(mod=>{
   aiAssistant=mod.mountAiAssistant({
     fab,
     t,
     language,
     getContext:()=>({head:routeHead(),params:routeParams()})
   });
   return aiAssistant;
 }).catch(()=>{
   aiAssistantTask=null;
   toast?.(t('aiLoadFailed'));
   return null;
 }).finally(()=>{if(fab)fab.disabled=false;}));
 task.then(instance=>instance?.open());
}
function cancelForumRender(){forumModule?.cancelForumRender();}
async function render(){try{cancelForumRender();preferPathUrl();detachAdmin();canManageProfileResults=false;const path=routeHead();if(path==='fans'){history.replaceState(history.state,'',pathForToken(routeParams().has('review')?'forum?admin=threads':'forum'));return render();}const forumThread=/^forum\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(path);const courseId=/^ekiden\/(hak|izu|zen)$/.exec(path)?.[1]||'';const tab=archiveTab(path);const current=courseId?'ekiden':tab?'archive':forumThread||path==='forum'?'forum':['home','athletes','results','schedule','guide','admin','submissions','privacy','terms','security'].includes(path)?path:'home';const params=routeParams();applyRouteMeta(path,params,routeExtras(path,params));document.querySelectorAll('[data-nav]').forEach(a=>{const on=a.dataset.nav===current;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});document.querySelector('#mobile-nav').hidden=true;document.querySelector('#menu-btn').setAttribute('aria-expanded','false');translateStatic(document);renderFooterMails();document.querySelectorAll('[data-submission-link]').forEach(link=>{link.hidden=!state.submissionsReady;});const courseKey=courseId?`${courseId}:${language()}:${routeParams().get('leg')||''}`:'';if(courseKey){if(ekidenKey===courseKey&&(ekidenTask||app.querySelector('.ec'))){if(ekidenTask)await ekidenTask;return;}ekidenCourse?.destroyEkidenCourse();ekidenKey=courseKey;const requested=courseId;const task=(async()=>{app.innerHTML=`<p class="wrap section" role="status">${E(t('loading'))}</p>`;ekidenCourse??=await import('./ekiden-course.js');if(ekidenKey!==courseKey||routeHead()!==`ekiden/${requested}`)return;await ekidenCourse.renderEkidenCourse(app,{id:requested,t,base:'.',lang:language(),leg:routeParams().get('leg')});})();ekidenTask=task;try{await task;}catch(error){if(ekidenKey===courseKey)ekidenKey='';if(error?.name==='AbortError'||routeHead()!==`ekiden/${requested}`)return;app.innerHTML=`<p class="wrap section" role="status">${E(t('historyFailed'))}</p>`;}finally{if(ekidenTask===task)ekidenTask=null;}return;}if(ekidenKey){ekidenCourse?.destroyEkidenCourse();ekidenKey='';ekidenTask=null;}if(catalogRoutes.has(current))startCatalog();if(current!=='home'&&catalogRoutes.has(current)&&!isCatalogReady()){app.innerHTML=`<p class="wrap section" role="status">${E(t(catalogState==='failed'?'historyFailed':'historyBusy'))}</p>`;return;}if(!dataLoaded&&['results','archive','schedule','submissions'].includes(current)){app.innerHTML=`<p class="wrap section" role="status">${E(t('historyBusy'))}</p>`;return;}if(['privacy','terms','security'].includes(current)){
 app.innerHTML=pageIntro(current+'Title',current+'Intro')+`<article class="wrap section">
 <div class="card">${t(current+'Body').split('|').map(text=>`<p>${E(text)}</p>`).join('')}
 <p><a class="btn btn-sm" href="#submissions">${E(t('submissionTitle'))}</a> <button class="btn btn-sm" type="button" data-open-feedback>${E(t('footerContact'))}</button></p></div></article>`;
 return;
}if(current==='forum'){
 const params=routeParams();
 app.innerHTML='';
 // The forum module (and its Supabase calls) loads only on forum routes.
 forumModule??=await import('./forum.js');
 if(routeHead()!==path)return;
 await forumModule.renderForum(app,{t,E},{threadId:forumThread?.[1]||'',admin:params.has('admin')&&!forumThread,onTitle:title=>applyRouteMeta(path,params,{threadTitle:title})});
 return;
}if(current==='submissions'){
 app.innerHTML=pageIntro('submissionTitle','submissionIntro')+`<section class="wrap section" id="submission-root"><p role="status">${E(t('loading'))}</p></section>`;
 await renderSubmissions(document.querySelector('#submission-root'),{t,E,sourceLink,toast});
 return;
}const isRoster=current==='athletes'&&!params.has('name')&&!params.has('watch')&&!params.has('recruit');
 const rosterTop=isRoster
   ? (app.querySelector('#filter-grade')?window.scrollY:params.get('returnScroll')??history.state?.atlasRosterScroll)
   : null;
 if(current==='home')app.innerHTML=renderHome();if(current==='athletes')app.innerHTML=renderAthletes();if(current==='schedule')app.innerHTML=renderSchedule();if(current==='results'){app.innerHTML=renderResults();restoreResultView();updateResults();}applyArchiveRoute(tab);if(current==='archive')app.innerHTML=renderArchive(tab);if(current==='guide'){
 app.innerHTML=renderGuide();
 if(routeParams().has('official')){
   document.querySelector('#official-links-title').scrollIntoView();
 }
}if((current==='home'||current==='guide')&&params.has('diary')){
 const heading=app.querySelector('#club-diary-title');
 heading.focus({preventScroll:true});
 heading.scrollIntoView({block:'start',behavior:'instant'});
}if(current==='admin'){app.innerHTML=`<section class="wrap section" id="admin-root"><p>${E(t('adminLoading'))}</p></section>`;await renderAdminPage(document.querySelector('#admin-root'),{t,E,sourceLink,toast});return;}
if(current==='athletes'){
 const gender=document.querySelector('#filter-gender');
 if(gender){
   gender.value=filter.gender;
   renderAthleteTable();
   const body=app.querySelector('#athlete-rows');
   getDb().then(db=>loadRosterPrivateAthletes(db)).then(rows=>{
     if(!rows.length||!body.isConnected)return;
     body.privateAthletes=rows;
     renderAthleteTable();
     if(rosterTop!=null&&Number.isFinite(Number(rosterTop)))window.scrollTo({top:Number(rosterTop),behavior:'instant'});
   }).catch(()=>{});
 }
 else if(params.has('recruit')){
   const root=app.querySelector('#private-athlete');
   if(root){
     const top=params.get('rosterScroll');
     const back=top&&/^\d+$/.test(top)?'#athletes?returnScroll='+top:'#athletes';
     const unavailable=()=>{if(root.isConnected)root.innerHTML=`<a class="btn btn-sm" href="#athletes">← ${E(t('navAthletes'))}</a><p role="status">${E(t('empty'))}</p>`;};
     getDb().then(async db=>{
       const [a]=await loadRosterPrivateAthletes(db,params.get('recruit'));
       if(!root.isConnected)return;
       if(!a){unavailable();return;}
       root.innerHTML=privateAthleteProfile(a,back);
       bindRecruitResultsEditor(root,db,a,{t,E,toast,reload:render});
     }).catch(unavailable);
   }
 }
 else if(dataLoaded){
   restoreResultView();
   updateResults();
   const resultsRoot=document.querySelector('#result-rows');
   if(state.managedReady&&resultsRoot){
     getDb().then(db=>db.rpc('wsd_atlas_is_google_admin')).then(({data,error})=>{
       if(!error&&data===true&&resultsRoot.isConnected){
         canManageProfileResults=true;
         updateResults();
       }
     }).catch(()=>{});
   }
 }
}
if(isRoster&&rosterTop!=null&&Number.isFinite(Number(rosterTop))&&Number(rosterTop)>=0){
 window.scrollTo({top:Number(rosterTop),behavior:'instant'});
}else{
 scrollToSubmissionOrigin();
}
if(current==='archive'){
 if(tab==='ekiden'){
   document.querySelector('#race-type').value=raceFilters.race;
   document.querySelector('#race-year').value=raceFilters.year;
   renderRaceList();
 }else if(tab==='timemachine'){
   renderTimeMachine(document.querySelector('#time-machine-root'),{E,sourceLink,params:routeParams(),url:next=>history.replaceState(history.state,'',next)});
 }else if(tab!=='charts'){
   document.querySelector('#history-gender').value=rankingFilters[tab].gender;
   document.querySelector('#history-event').value=rankingFilters[tab].event;
   historyTable(tab);
 }
}
}finally{appendDbStatus();announceRoute();syncAiAssistant();}}
const languageButtons=LOCALES.map(locale=>[locale,document.getElementById('lang-'+locale)]);
for(const [locale,button] of languageButtons){
 button.addEventListener('click',()=>chooseLanguage(locale));
}
let languageRequest=0;
function chooseLanguage(locale){
 const request=++languageRequest;
 const apply=()=>{
   if(request!==languageRequest)return;
   setLanguage(locale);
   for(const [option,button] of languageButtons){
     button.setAttribute('aria-pressed',String(option===language()));
   }
   render();
 };
 // zh-Hant copy loads on first use; the current text stays on screen until it arrives.
 loadLanguage(locale).then(apply,()=>{if(request===languageRequest)toast?.(t('historyFailed'));});
}
document.querySelector('#menu-btn').addEventListener('click',()=>{const n=document.querySelector('#mobile-nav');n.hidden=!n.hidden;document.querySelector('#menu-btn').setAttribute('aria-expanded',String(!n.hidden));});
document.addEventListener('input',e=>{if(e.target?.id==='result-q')updateResults(true);if(e.target?.id==='filter-q'){filter.q=e.target.value;renderAthleteTable();}if(e.target?.id==='history-search'){rankingFilters.alltime.name=e.target.value;historyTable('alltime');}});
document.addEventListener('change',event=>{
 const {id,value}=event.target;
 if(!['team-period','team-season','team-month'].includes(id))return;
 const period=document.querySelector('#team-period').value;
 const season=id==='team-period'?'current':document.querySelector('#team-season').value;
 const params=routeParams();
 params.set('season',season);
 params.set('period',period);
 params.delete('month');
 if(id==='team-month')params.set('month',value);
 location.hash='#results?'+params;
});
document.addEventListener('change',e=>{const id=e.target?.id,v=e.target?.value;if(['result-year','result-status','result-grade','result-meet','result-event','result-group'].includes(id))updateResults(true);if(id==='filter-grade')filter.grade=v;if(id==='filter-gender')filter.gender=v;if(id==='filter-metric')filter.metric=v;if(id?.startsWith('filter-'))renderAthleteTable();if(id==='race-type'||id==='race-decade'){
 if(id==='race-type'){
   raceFilters.race=v;
   raceFilters.decade='all';
   document.querySelector('#section-records').innerHTML=renderSectionRecords();
 }else raceFilters.decade=v;
 raceFilters.year='all';
 const controls=e.target.closest('.filterbar');
 controls.innerHTML=renderRaceFilters();
 controls.querySelector('#'+id)?.focus();
}
if(id==='race-year')raceFilters.year=v;
if(['race-type','race-decade','race-year'].includes(id))renderRaceList();
if(id==='history-gender'||id==='history-event'){
 const tab=archiveTab(routeHead());
 rankingFilters[tab][id==='history-gender'?'gender':'event']=v;
 historyTable(tab);
}
});
window.addEventListener('popstate',()=>{render();});
window.addEventListener('hashchange',event=>{
 preferPathUrl();
 const oldHash=new URL(event.oldURL).hash;
 const newHash=new URL(event.newURL).hash;
 const route=newHash.split('?')[0];
 const previousRoute=oldHash.split('?')[0];
 const params=new URLSearchParams(newHash.split('?')[1]);
 const rosterReturn=routeHead()==='athletes'&&!routeParams().has('name')&&
   !routeParams().has('watch')&&!routeParams().has('recruit')&&Number.isFinite(history.state?.atlasRosterScroll);
 const hasScrollTarget=rosterReturn||params.has('resultRow')||params.has('returnScroll')||
   (route==='#guide'&&params.has('official'))||
   (['#home','#guide'].includes(route)&&params.has('diary'));
 const athleteProfile=hash=>hash.split('?')[0]==='#athletes'&&new URLSearchParams(hash.split('?')[1]).has('name');
 render();
 if(!hasScrollTarget&&(route!==previousRoute||athleteProfile(newHash)||athleteProfile(oldHash)||
    newHash.startsWith('#archive?race=')||newHash.startsWith('#forum')||['#schedule','#fans','#submissions'].includes(route))){
   window.scrollTo({top:0,behavior:'instant'});
 }
});
chooseLanguage(language());
loadData().finally(()=>{
 const url=new URL(location.href);
 if(url.searchParams.get('atlas-submissions')==='1'){
   const destination=sessionStorage.getItem('atlas-submission-return');
   sessionStorage.removeItem('atlas-submission-return');
   url.searchParams.delete('atlas-submissions');
   const submissionReturn=destination==='#fans'?'#forum':destination;
   url.hash=submissionReturn==='#forum'||submissionReturn?.startsWith('#forum')||submissionReturn?.startsWith('#submissions')?submissionReturn:'#submissions';
   history.replaceState(history.state,'',url);
 }
 dataLoaded=true;
 render();
});

function refreshWatch(selector){
 const panel=document.querySelector('#athlete-watch');
 if(!panel)return;
 panel.innerHTML=renderWatchPage({t,E,sourceLink,raceName,today:competitionToday(),competitionDate,athleteRaceEntries,renderAthleteEkiden});
 (panel.querySelector(selector)||panel.querySelector('a'))?.focus({preventScroll:true});
}
document.addEventListener('change',event=>{
 const input=event.target;
 if(input.matches('[data-compare-name]')){
   setCompared(input.dataset.compareName,input.checked);
   refreshWatch(`[data-compare-name="${CSS.escape(input.dataset.compareName)}"]`);
 }
 if(input.matches('[data-watch-season]')){
   setWatchSeasonFilter(input.dataset.watchSeason,input.value);
   refreshWatch('#'+CSS.escape(input.id));
 }
 if(input.id==='watch-event'){
   setWatchEvent(input.value);
   refreshWatch('#watch-event');
 }
});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-ob-ticker-toggle]');
 if(!button)return;
 const paused=button.getAttribute('aria-pressed')!=='true';
 button.setAttribute('aria-pressed',String(paused));
 button.textContent=paused?'▶':'⏸';
 button.closest('.home-ob-ticker').classList.toggle('is-paused',paused);
});
document.addEventListener('click',e=>{
 const profileLink=e.target.closest('a[data-roster-profile]');
 if(profileLink&&!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
   const destination=new URL(profileLink.href);
   const params=new URLSearchParams(destination.hash.split('?')[1]);
   const top=Math.max(0,Math.round(window.scrollY));
   history.replaceState({...history.state,atlasRosterScroll:top},'');
   params.set('rosterScroll',String(top));
   profileLink.hash='athletes?'+params;
 }
 const feedbackLink=e.target.closest('a[href="#feedback-form"]');
 if(feedbackLink&&!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
  e.preventDefault();
  const form=document.querySelector('#feedback-form');
  const field=form?.querySelector('textarea');
  field?.focus({preventScroll:true});
  (field||form)?.scrollIntoView({block:'center',behavior:'instant'});
  return;
 }
 const submissionLink=e.target.closest('a[href="#submissions"]');
 if(submissionLink&&routeHead()!=='submissions'&&
    !e.defaultPrevented&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
   e.preventDefault();
   location.hash='#submissions?'+new URLSearchParams({from:submissionOrigin()});
   return;
 }
 const button=e.target.closest('button');
 if(button?.classList.contains('athlete-media-toggle')){
   const list=document.getElementById(button.getAttribute('aria-controls'));
   const expanded=list.classList.toggle('is-expanded');
   button.setAttribute('aria-expanded',String(expanded));
   button.textContent=t(expanded?'athleteMediaLess':'athleteMediaMore');
   return;
 }
 if(button?.hasAttribute('data-open-feedback')){
   const field=document.querySelector('#feedback-form textarea');
   field.focus({preventScroll:true});
   field.scrollIntoView({block:'center',behavior:'instant'});
   return;
 }
 const id=button?.id;
 if(button?.dataset.watchName){
   toggleWatched(button.dataset.watchName);
   if(button.closest('#athlete-watch'))refreshWatch('[data-watch-name]');
   else{
     const replacement=document.createElement('template');
     replacement.innerHTML=watchStar(button.dataset.watchName,t,E);
     const star=replacement.content.firstElementChild;
     button.replaceWith(star);
     star.focus({preventScroll:true});
   }
 }
 if(id==='team-print')window.print();
 if(id==='result-prev'||id==='result-next'){
   resultsPage+=id==='result-next'?1:-1;
   updateResults();
   const start=document.getElementById('result-count');
   const header=document.querySelector('.topbar');
   start.focus({preventScroll:true});
   window.scrollBy({top:start.getBoundingClientRect().top-header.getBoundingClientRect().bottom-12,behavior:'instant'});
 }
 if(id==='ekiden-start')document.querySelector('#ekiden-intro-title').focus();
 if(id==='home-next-meet'){
   const heading=document.querySelector('#schedule-heading');
   heading.focus({preventScroll:true});
   heading.scrollIntoView({block:'start',behavior:'instant'});
 }
});

bindFeedback(document.querySelector('#feedback-form'));
document.querySelector('#ai-fab')?.addEventListener('click',openAiAssistant);


document.addEventListener('change',event=>{
 const control=event.target;
 if(control.matches('[data-growth-event]')){
   const growth=control.closest('.athlete-growth');
   for(const selector of growth.querySelectorAll('[data-growth-event]'))selector.value=control.value;
   for(const pane of growth.querySelectorAll('[data-growth-pane]')){
     pane.hidden=pane.dataset.growthPane!==control.value;
   }
 }
 if(control.matches('[data-growth-result]')){
   selectAthleteGrowthResult(control.closest('[data-growth-pane]'),control.value);
 }
});
document.addEventListener('click',event=>{
 const open=event.target.closest('[data-growth-open]');
 if(open)open.closest('.athlete-growth').querySelector('dialog').showModal();
 const point=event.target.closest('[data-growth-point]');
 if(point)selectAthleteGrowthResult(point.closest('[data-growth-pane]'),point.dataset.growthPoint);
});
