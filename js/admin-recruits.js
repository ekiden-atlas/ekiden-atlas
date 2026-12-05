import {parseTime} from './data.js';
import {recordLabel} from './record-names.js';

const entryYear=2027;
const importHeading='【ekiden_4_athletes.xlsx｜私有成绩导入】';

function importedResults(notes){
 const lines=(notes||'').split('\n');
 const start=lines.indexOf(importHeading);
 if(start<0)return [];
 return lines.slice(start+2).map(line=>line.split('｜'))
   .filter(cells=>cells.length===7&&/^\d{4}/.test(cells[0]))
   .map(([originalDate,meet,event,time,rank,affiliation,check])=>{
     const [status,source]=check.split(' · ');
     const exactDate=/^\d{4}\.\d{2}\.\d{2}$/.test(originalDate);
     return {originalDate,date:exactDate?originalDate.replaceAll('.','-'):'',meet,event,time,rank,affiliation,check,
       source:source?.startsWith('https://')?source:'',verification:status.startsWith('官方')?'primary':''};
   });
}

export async function loadPrivateAthletes(db,slot){
 if(slot!==undefined&&!/^[1-4]$/.test(slot))return [];
 const {data:{session}}=await db.auth.getSession();
 if(!session)return [];
 const {data:allowed,error:authError}=await db.rpc('wsd_atlas_is_google_admin');
 if(authError||allowed!==true)return [];
 let query=db.from('wsd_atlas_recruit_drafts').select('slot,name,school,notes').eq('entry_year',entryYear);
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
     records,chartRecords,privateBests:[...best.values()],pb1500:pb('1500m'),pb5000:pb('5000m'),
     pb10000:pb('10000m'),pbHalf:pb('ハーフマラソン')};
 });
}
