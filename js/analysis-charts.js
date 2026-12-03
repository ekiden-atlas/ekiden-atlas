import {nameSearch,officialAthleteName,parseTime} from './data.js';
import {meetLabel,recordLabel} from './record-names.js';

const growthAthletes=new Set(['鈴木琉胤','増子陽太']);
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
const width=480,height=240,left=52,right=456,top=23,bottom=200;

function chart({points,ticks,xLabels,yLabel,label,line,plotWidth=width,plotRight=right},E){
 const coords=rows=>rows.map(({x,y})=>`${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
 return `<svg class="analysis-plot" viewBox="0 0 ${plotWidth} ${height}" role="img" aria-label="${E(label)}">
 <text x="${left}" y="13">${E(yLabel)}</text>
 ${ticks.map(({y,text})=>`<line class="analysis-grid" x1="${left}" x2="${plotRight}" y1="${y}" y2="${y}"/><text x="${left-7}" y="${y}" text-anchor="end" dominant-baseline="middle">${E(text)}</text>`).join('')}
 ${xLabels.map(({x,text})=>`<text x="${x}" y="${bottom+25}" text-anchor="middle">${E(text)}</text>`).join('')}
 <polyline class="analysis-line" points="${coords(line)}"/>
 ${points.map(({x,y,tip,value,muted})=>`<circle class="analysis-point${muted?' analysis-point-muted':''}" cx="${x}" cy="${y}" r="4"><title>${E(tip)}</title></circle>
 ${value==null?'':`<text class="analysis-value" x="${x}" y="${y+17}" text-anchor="middle">${E(value)}</text>`}`).join('')}
 </svg>`;
}

export function renderGrowthChart(name,records,{t,E,sourceLink,showAll=false}){
 if(!showAll&&!growthAthletes.has(nameSearch(name)))return '';
 const meets=new Map();
 for(const row of records){
   if(recordLabel(row.event)!=='5000m'||!dayPattern.test(row.date)||!row.source||
     !['primary','cited'].includes(row.verification)||!Number.isFinite(parseTime(row.time))||parseTime(row.time)<=0)continue;
   const key=[row.date,row.time].join(':');
   if(!meets.has(key)||row.verification==='primary')meets.set(key,row);
 }
 const rows=[...meets.values()].sort((a,b)=>a.date.localeCompare(b.date)||parseTime(a.time)-parseTime(b.time));
 if(rows.length<(showAll?1:2))return '';
 const firstYear=Number(rows[0].date.slice(0,4));
 const lastYear=Number(rows.at(-1).date.slice(0,4));
 const start=Date.UTC(firstYear,0,1),end=Date.UTC(lastYear+1,0,1);
 const x=date=>left+(right-left)*(Date.parse(date)-start)/(end-start);
 const times=rows.map(row=>parseTime(row.time));
 const min=Math.floor(Math.min(...times)/30)*30,max=Math.ceil(Math.max(...times)/30)*30;
 const y=time=>top+(bottom-top)*(time-min)/Math.max(max-min,30);
 const ticks=Array.from({length:(max-min)/30+1},(_,index)=>{
   const seconds=min+index*30;
   return {y:y(seconds),text:`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`};
 });
 const xLabels=Array.from({length:lastYear-firstYear+1},(_,index)=>{
   const year=firstYear+index;
   return {x:x(`${year}-01-01`),text:String(year)};
 });
 const points=rows.map((row,index)=>({x:x(row.date),y:y(times[index]),tip:`${row.date} · ${meetLabel(row.meet)} · ${row.time}`}));
 const line=[];
 for(const point of points){
   point.muted=line.length>0&&point.y>=line.at(-1).y;
   if(!point.muted)line.push(point);
 }
 const best=rows[points.indexOf(line.at(-1))];
 const title=t('growthChartTitle');
 return `<section class="card analysis-card" aria-label="${E(title)}">
 <h2>${E(title)}</h2>
 <p class="analysis-best">${E(t('growthChartBest'))} <strong class="mono">${E(best.time)}</strong> <span>${E(best.date)}</span></p>
 <p>${E(t(showAll?'growthScatterNote':'growthChartNote'))}</p>
 ${chart({points,ticks,xLabels,yLabel:t('resultMark'),label:`${officialAthleteName(name)} · ${title}`,line:showAll?[]:line},E)}
 <details><summary>${E(t('chartSources'))}</summary><ul class="analysis-sources">
 ${rows.map(row=>`<li>${E(row.date)} · ${E(meetLabel(row.meet))} · <strong>${E(row.time)}</strong> ${sourceLink(row.source)}</li>`).join('')}
 </ul></details></section>`;
}

const profileGrowthEvents=['5000m','1500m','3000m','10000m','800m','3000mSC','5km','10km','ハーフマラソン','マラソン','5000mW','10000mW','10kmW','20kmW','ハーフマラソン競歩'].map(recordLabel);

export function renderAthleteGrowth(name,records,{t,E,sourceLink,mainEvent,requestedEvent}){
 const primary=recordLabel(mainEvent);
 const events=new Map();
 for(const row of records){
   const event=recordLabel(row.event);
   const seconds=parseTime(row.time);
   if(!(profileGrowthEvents.includes(event)||event&&event===primary)||!dayPattern.test(row.date)||!Number.isFinite(Date.parse(row.date))||
      !Number.isFinite(seconds)||seconds<=0)continue;
   if(!events.has(event))events.set(event,new Map());
   const matches=events.get(event);
   const key=[row.date,meetLabel(row.meet),seconds].join('|');
   if(!matches.has(key)||row.verification==='primary')matches.set(key,row);
 }
 if(!events.size)return '';
 const latestYear=Math.max(...[...events.values()].flatMap(group=>[...group.values()].map(row=>Number(row.date.slice(0,4)))));
 const recentCount=event=>[...events.get(event).values()].filter(row=>Number(row.date.slice(0,4))>=latestYear-1).length;
 const preferred=events.has(requestedEvent)?requestedEvent:primary;
 const available=[...events.keys()].sort((a,b)=>Number(b===preferred)-Number(a===preferred)||
   recentCount(b)-recentCount(a)||events.get(b).size-events.get(a).size||a.localeCompare(b,'ja',{numeric:true}));
 const renderPane=(event,index,rows,annual=false)=>{
   const plotWidth=annual?width:1320;
   const plotRight=plotWidth-(width-right);
   const times=rows.map(row=>parseTime(row.time));
   const datePosition=row=>Date.parse(annual?`${row.date.slice(0,4)}-01-01`:row.date);
   const start=datePosition(rows[0]),end=datePosition(rows.at(-1));
   const fastest=Math.min(...times),slowest=Math.max(...times);
   const step=[1,2,5,10,15,30,60,120,300,600].find(value=>value*4>=slowest-fastest)||Math.ceil((slowest-fastest)/4);
   const min=Math.floor(fastest/step)*step,max=Math.max(min+step,Math.ceil(slowest/step)*step);
   const x=date=>end===start?(left+plotRight)/2:left+(plotRight-left)*(date-start)/(end-start);
   const y=time=>top+8+(bottom-top-16)*(time-min)/(max-min);
   const ticks=Array.from({length:(max-min)/step+1},(_,i)=>{
     const seconds=min+i*step;
     return {y:y(seconds),text:`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`};
   });
   const firstYear=Number(rows[0].date.slice(0,4)),lastYear=Number(rows.at(-1).date.slice(0,4));
   const labelStep=Math.max(1,Math.ceil((lastYear-firstYear)/5));
   const xLabels=[];
   for(let year=firstYear;year<=lastYear;year+=labelStep){
     xLabels.push({x:x(Math.max(start,Date.UTC(year,0,1))),text:year});
   }
   const points=rows.map((row,i)=>({
     x:x(datePosition(row)),y:y(times[i]),index:i,tip:`${row.date} · ${meetLabel(row.meet)} · ${row.time}`
   }));
   const best=rows[times.indexOf(fastest)];
   const last=rows.length-1;
   const byYear=new Map();
   for(const point of [...points].reverse()){
     const year=rows[point.index].date.slice(0,4);
     if(!byYear.has(year))byYear.set(year,[]);
     byYear.get(year).push(`<option value="${point.index}" ${point.index===last?'selected':''}>${E(point.tip)}</option>`);
   }
   return `<div data-growth-pane="${index}" ${index?'hidden':''}>
   ${annual?`<p>${E(t('growthAnnualBestDesc'))}</p>`
     :`<p class="analysis-best">${E(t('growthChartBest'))} <strong class="mono">${E(best.time)}</strong> <span>${E(best.date)}</span></p>`}
   ${annual?'':`<p class="growth-scroll-hint">${E(t('growthScrollHint'))}</p>
   <div class="growth-plot-scroll">`}
   <div class="athlete-growth-plot">
   ${chart({points,ticks,xLabels,yLabel:t('resultMark'),label:`${name} · ${recordLabel(event)}`,line:points,plotWidth,plotRight},E)}
   ${points.map(point=>`<button type="button" class="growth-point-control" data-growth-point="${point.index}"
   style="left:${point.x/plotWidth*100}%;top:${point.y/height*100}%" aria-label="${E(point.tip)}" aria-pressed="${point.index===last}"></button>`).join('')}
   </div>${annual?'':'</div>'}
   <label class="field growth-result-select">${E(t(annual?'growthAnnualBest':'growthAllResults'))}<select data-growth-result>
   ${[...byYear].map(([year,options])=>annual?options.join(''):`<optgroup label="${E(year)}">${options.join('')}</optgroup>`).join('')}</select></label>
   <div class="growth-result-detail" aria-live="polite">
   ${rows.map((row,i)=>`<p data-growth-detail="${i}" ${i===last?'':'hidden'}><strong>${E(meetLabel(row.meet))}</strong>
   <span>${E([row.date,row.time,recordLabel(row.stage),row.rank==null?'':`${t('rank')} ${row.rank}`].filter(Boolean).join(' · '))} ${sourceLink(row.source)}</span></p>`).join('')}
   </div></div>`;
 };
 const summaries=[];
 const panes=[];
 available.forEach((event,index)=>{
   const rows=[...events.get(event).values()].sort((a,b)=>a.date.localeCompare(b.date));
   const annualBest=new Map();
   for(const row of rows){
     const year=row.date.slice(0,4);
     const previous=annualBest.get(year);
     if(!previous||parseTime(row.time)<parseTime(previous.time))annualBest.set(year,row);
   }
   summaries.push(renderPane(event,index,[...annualBest.values()],true));
   panes.push(renderPane(event,index,rows));
 });
 const eventSelector=`<label class="field">${E(t('event'))}<select data-growth-event>
 ${available.map((event,index)=>`<option value="${index}">${E(recordLabel(event))}</option>`).join('')}</select></label>`;
 return `<section class="card analysis-card athlete-growth" aria-labelledby="athlete-growth-title">
 <div class="athlete-growth-head"><h2 id="athlete-growth-title">${E(t('athleteGrowthTitle'))}</h2>${eventSelector}</div>
 ${summaries.join('')}
 <div class="growth-chart-action">
 <button type="button" class="btn btn-sm" data-growth-open aria-haspopup="dialog" aria-describedby="growth-chart-hint">${E(t('growthOpenChart'))}</button>
 <small id="growth-chart-hint">${E(t('growthOpenChartHint'))}</small>
 </div>
 <dialog class="growth-dialog" aria-labelledby="growth-dialog-title">
 <div class="athlete-growth-head"><h2 id="growth-dialog-title">${E(t('athleteGrowthTitle'))}</h2>
 <form method="dialog"><button class="btn btn-sm" autofocus>${E(t('growthCloseChart'))}</button></form></div>
 ${eventSelector}${panes.join('')}</dialog></section>`;
}

export function selectAthleteGrowthResult(pane,index){
 pane.querySelector('[data-growth-result]').value=index;
 for(const point of pane.querySelectorAll('[data-growth-point]')){
   point.setAttribute('aria-pressed',String(point.dataset.growthPoint===index));
 }
 for(const detail of pane.querySelectorAll('[data-growth-detail]')){
   detail.hidden=detail.dataset.growthDetail!==index;
 }
}

export function renderEkidenRankChart(race,{t,E}){
 if(race.year!==2026||!['izu','zen'].includes(race.race))return '';
 const legs=race.legs||[];
 const ranks=legs.map(leg=>Number(leg.team_position));
 if(legs.length<2||ranks.some(rank=>!Number.isInteger(rank)||rank<1))return '';
 const max=Math.max(2,...ranks);
 const y=rank=>top+(bottom-top-16)*(rank-1)/(max-1);
 const points=legs.map((leg,index)=>({
   x:left+(right-left)*index/(legs.length-1),y:y(ranks[index]),value:ranks[index],
   tip:`${leg.leg} · ${officialAthleteName(leg.name)} · ${t('handoffRank')} ${ranks[index]} · ${t('legRank')} ${leg.rank??'—'}`
 }));
 const ticks=Array.from({length:max},(_,index)=>({y:y(index+1),text:index+1}));
 const xLabels=points.map((point,index)=>({x:point.x,text:t('rankChartLeg',{leg:legs[index].leg})}));
 const title=t('rankChartTitle');
 return `<figure class="analysis-card ekiden-rank-chart">
 <figcaption><strong>${E(title)}</strong><p>${E(t('rankChartNote'))}</p></figcaption>
 ${chart({points,ticks,xLabels,yLabel:t('teamRank'),label:`${race.year} · ${title} · ${ranks.join(' → ')}`,line:points},E)}
 </figure>`;
}
