import {parseTime} from './data.js';
import {recordLabel} from './record-names.js';

const entryYear=2027;
const table='wsd_atlas_recruit_drafts';
const revisionPrefix='【ATLAS-RESULTS-REVISION:';
const importHeading='【ekiden_4_athletes.xlsx｜私有成绩导入】';

function importedResults(notes){
 const lines=(notes||'').split('\n');
 const start=lines.indexOf(importHeading);
 if(start<0)return [];
 return lines.slice(start+2).map((line,index)=>({cells:line.split('｜'),lineIndex:start+2+index}))
   .filter(({cells})=>cells.length===7&&/^\d{4}/.test(cells[0]))
   .map(({cells:[originalDate,meet,event,time,rank,affiliation,check],lineIndex})=>{
     const [status,source]=check.split(' · ');
     const exactDate=/^\d{4}[.-]\d{2}[.-]\d{2}$/.test(originalDate);
     return {lineIndex,originalDate,date:exactDate?originalDate.replaceAll('.','-'):'',meet,event,time,rank,affiliation,check,
       source:source?.startsWith('https://')?source:'',verification:status.startsWith('官方')?'primary':''};
   });
}

export async function loadPrivateAthletes(db,slot){
 if(slot!==undefined&&!/^[1-4]$/.test(slot))return [];
 const {data:{session}}=await db.auth.getSession();
 if(!session)return [];
 const {data:allowed,error:authError}=await db.rpc('wsd_atlas_is_google_admin');
 if(authError||allowed!==true)return [];
 let query=db.from(table).select('slot,name,school,notes').eq('entry_year',entryYear);
 if(slot!==undefined)query=query.eq('slot',Number(slot));
 const {data,error}=await query.order('slot');
 if(error)return [];
 return data.map(row=>{
   const records=importedResults(row.notes);
   const chartRecords=records.filter(record=>record.verification==='primary'&&
     /^\d+(?::[0-5]\d)(?:\.\d+)?$/.test(record.time));
   const best=new Map();
   for(const record of chartRecords){
     const event=recordLabel(record.event);
     if(!best.has(event)||parseTime(record.time)<parseTime(best.get(event).time))best.set(event,record);
   }
   const pb=event=>best.get(event)?.time;
   return {privateSlot:row.slot,name:row.name,high_school:row.school,gender:'男',
     ...(slot===undefined?{}:{notes:row.notes}),records,chartRecords,privateBests:[...best.values()],pb1500:pb('1500m'),pb5000:pb('5000m'),
     pb10000:pb('10000m'),pbHalf:pb('ハーフマラソン')};
 });
}

const fields=['date','meet','event','resultMark','rank','affiliation','source'];

function resultCells(values,verified=false){
 const [date,meet,event,time,rank,affiliation,source='']=values.map(value=>value.trim());
 if(values.length<4||values.length>7||!/^\d{4}(?:[.\-年]\d{1,2}(?:[.\-月]\d{1,2}日?)?)?(?:[—–〜~].+)?$/.test(date)||
    !meet||!event||!time||values.some(value=>/[｜\r\n\t]/.test(value))||verified&&!source)return null;
 if(source){
   try{
     const url=new URL(source);
     if(url.protocol!=='https:'||url.username||url.password||/\s/.test(source))return null;
   }catch{return null;}
 }
 return [date,meet,event,time,rank||'',affiliation||'',[verified?'官方已核':'待原始来源核验',source].filter(Boolean).join(' · ')];
}

function resultKey(cells){
 return [cells[0].replace(/\./g,'-'),...cells.slice(1,4)].map(value=>value.normalize('NFKC').replace(/\s+/g,'').toLowerCase()).join('｜');
}

export function prepareRecruitResults(athlete,entries,lineIndex){
 const lines=athlete.notes.split('\n');
 const existing=importedResults(athlete.notes);
 const original=existing.find(row=>row.lineIndex===lineIndex);
 if(lineIndex!==undefined&&!original)return {error:'recruitSaveConflict'};
 const keys=new Set(existing.filter(row=>row!==original).map(row=>resultKey(lines[row.lineIndex].split('｜'))));
 const additions=[];
 let skipped=0;
 for(const cells of entries){
   const key=resultKey(cells);
   if(keys.has(key)){
     if(original)return {error:'recruitDuplicate'};
     skipped++;
     continue;
   }
   keys.add(key);
   additions.push(cells.join('｜'));
 }
 if(!additions.length)return {skipped};
 if(original)lines[lineIndex]=additions[0];
 else{
   if(!lines.includes(importHeading))lines.push(importHeading,'日期｜赛事｜项目｜成绩｜名次或备注｜参赛身份｜核对状态与来源');
   lines.push(...additions);
 }
 // The short revision keeps the conditional PATCH URL independent of notes size.
 const revisionPattern=/^【ATLAS-RESULTS-REVISION:[a-f0-9-]{36}】$/;
 const previousRevision=lines.find(line=>revisionPattern.test(line));
 const next=lines.filter(line=>!revisionPattern.test(line));
 next.push(revisionPrefix+crypto.randomUUID()+'】');
 const notes=next.join('\n');
 if([...notes].length>12000)return {error:'recruitSaveLimit'};
 return {notes,previousRevision,skipped};
}

async function saveRecruitResults(db,slot,{notes,previousRevision}){
 const {data:allowed,error:authError}=await db.rpc('wsd_atlas_is_google_admin');
 if(authError||allowed!==true)return 'adminNoAccess';
 let query=db.from(table).update({notes}).eq('entry_year',entryYear).eq('slot',slot);
 query=previousRevision?query.like('notes','%'+previousRevision):query.not('notes','like','%'+revisionPrefix+'%');
 const {data,error}=await query.select('slot').maybeSingle();
 return error?'adminRecruitUnavailable':data?'':'recruitSaveConflict';
}

export function bindRecruitResultsEditor(root,db,athlete,{t,E,toast,reload}){
 const panel=root.querySelector('[data-recruit-editor]');
 const status=root.querySelector('[data-recruit-status]');
 let saving=false;
 const save=async(entries,lineIndex)=>{
   if(saving)return;
   const change=prepareRecruitResults(athlete,entries,lineIndex);
   if(change.error||!change.notes){
     status.textContent=t(change.error||'recruitDuplicate');
     return;
   }
   saving=true;
   panel.querySelector('fieldset').disabled=true;
   status.textContent=t('loading');
   try{
     const error=await saveRecruitResults(db,athlete.privateSlot,change);
     if(!root.isConnected)return;
     if(error){status.textContent=t(error);return;}
     toast(change.skipped?t('recruitSavedSkipped',{count:change.skipped}):t('adminSaved'));
     reload();
   }catch{
     status.textContent=t('adminRecruitUnavailable');
   }finally{
     saving=false;
     const fieldset=panel.querySelector('fieldset');
     if(fieldset)fieldset.disabled=false;
   }
 };
 root.addEventListener('click',event=>{
   const button=event.target.closest('[data-recruit-action]');
   if(!button||saving)return;
   const action=button.dataset.recruitAction;
   if(action==='cancel'){
     panel.replaceChildren();
     status.textContent='';
     root.querySelector('[data-recruit-action="add"]').focus();
     return;
   }
   status.textContent='';
   const row=athlete.records.find(record=>String(record.lineIndex)===action);
   const batch=action==='import';
   const values=row?[row.originalDate,row.meet,row.event,row.time,row.rank,row.affiliation,row.source]:[];
   const content=batch
     ? `<label class="field">${E(t('recruitPasteHint'))}<textarea name="batch" rows="6" required></textarea></label>`
     : fields.map((key,index)=>`<label class="field">${E(t(key))}
       <input name="${key}" ${index<4?'required':''} ${key==='source'?'type="url"':''} value="${E(values[index]||'')}"></label>`).join('')+
       `<label><input type="checkbox" name="verified" ${row?.verification==='primary'?'checked':''}> ${E(t('recruitVerified'))}</label>`;
   panel.innerHTML=`<form class="admin-form"><fieldset><legend>${E(t(batch?'recruitImport':row?'recruitEditResult':'recruitAddResult'))}</legend>
     ${content}<div class="actions"><button class="btn btn-primary" type="submit">${E(t('adminSave'))}</button>
     <button class="btn" type="button" data-recruit-action="cancel">${E(t('recruitCancel'))}</button></div></fieldset></form>`;
   const form=panel.querySelector('form');
   form.querySelector('input,textarea').focus();
   form.onsubmit=event=>{
     event.preventDefault();
     const data=new FormData(form);
     const entries=batch
       ? data.get('batch').split(/\r?\n/).filter(line=>line.trim()).map(line=>resultCells(line.split('\t')))
       : [resultCells(fields.map(key=>data.get(key)),data.has('verified'))];
     const invalid=entries.indexOf(null);
     if(!entries.length||invalid!==-1){
       status.textContent=t(batch?'recruitInvalidRow':'recruitInvalidResult',{row:invalid+1});
       return;
     }
     save(entries,row?.lineIndex);
   };
 });
}

// Translate the imported spreadsheet fields into the regular result columns.
export function recruitResultForDisplay(row,{t,gradeName,pb}){
 const affiliation=row.affiliation.normalize('NFKC');
 const [,school,year]=/\(([^()]*)[・·]([^()]*)\)\s*$/.exec(affiliation)||[];
 const grades={一:1,二:2,三:3,'1':1,'2':2,'3':3};
 const academicYear=/(初|中学|高|高校)([一二三123])(?:年(?:生|級|级)?)?/.exec(year||'');
 const status=academicYear&&(academicYear[1].startsWith('高')?'highSchool':'middleSchool');
 const endGrade=/至(?:初|中学|高|高校)([一二三123])/.exec(year||'');
 const startGrade=academicYear&&gradeName(grades[academicYear[2]]);
 const division=endGrade&&status?t('schoolResultGrade',{school:t(status),grade:startGrade+'–'+gradeName(grades[endGrade[1]])}):'';
 const rankText=row.rank.normalize('NFKC');
 const finishRank=/(?:^|[\s;组組])(?:区[间間]|小組|小组|初一組|初一组|全国)?第\s*(\d+)(?:名|位)?(?=$|[\s;])/.exec(rankText)?.[1];
 const rank=finishRank||
   (/^\d+$/.test(rankText)?rankText:({'冠军':1,'亚军':2,'季军':3})[rankText]);
 const heat=/第?(\d+)[组組]/.exec(rankText)?.[1];
 const stages=[/決勝|决赛/.test(rankText)?t('recruitFinal'):'',heat?t('recruitHeat',{heat}):''].filter(Boolean);
 if(/^\d+区/.test(row.event)&&rank)stages.push(t('recruitLegRank'));
 const originalRecord=/(?:区[间間]新(?:纪录|紀錄|記録)|大会(?:纪录|紀錄|記録)|[^；;]+県(?:中学|高校)(?:纪录|紀錄|記録))/.exec(rankText)?.[0];
 const markNote=originalRecord?.startsWith('区')?t('legNewRecord'):
   originalRecord?.startsWith('大会')?t('recruitMeetRecord'):
   originalRecord?.replace(/纪录|紀錄|記録/,t('recruitRecordSuffix'));
 return {date:row.date||row.originalDate,meet:row.meet,event:row.event,unit:school||(year?'':affiliation),
   time:row.time,pb,rank,stage:stages.join(' · '),status,grade:academicYear&&grades[academicYear[2]],division,markNote};
}
