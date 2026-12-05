const table='wsd_atlas_recruit_drafts';
const entryYear=2027;

export async function renderRecruitRoster(root,db,{t,E}){
 const {data:{session}}=await db.auth.getSession();
 if(!session||!root.isConnected)return;
 const {data:allowed,error:authError}=await db.rpc('wsd_atlas_is_google_admin');
 if(authError||allowed!==true||!root.isConnected)return;
 const {data,error}=await db.from(table).select('name,school').eq('entry_year',entryYear).order('slot');
 if(error||!data?.length||!root.isConnected)return;
 root.innerHTML=`<div class="section-head"><h2 id="recruit-roster-title">${E(t('adminTabRecruits'))}</h2>
 <a class="btn btn-sm" href="#admin?recruits">${E(t('adminRecruitEdit'))}</a></div>
 <div class="table-wrap"><table class="data-table" aria-labelledby="recruit-roster-title">
 <thead><tr><th scope="col">${E(t('adminRecruitName'))}</th><th scope="col">${E(t('adminRecruitSchool'))}</th></tr></thead>
 <tbody>${data.map(row=>`<tr><td>${E(row.name)}</td><td>${E(row.school||'—')}</td></tr>`).join('')}</tbody></table></div>`;
 root.hidden=false;
}

export async function renderRecruitDrafts(root,db,{t,E}){
 const {data:allowed,error:authError}=await db.rpc('wsd_atlas_is_google_admin');
 if(!root.isConnected)return;
 if(authError||allowed!==true){
   root.textContent=t('adminNoAccess');
   return;
 }
 const {data,error}=await db.from(table).select('slot,name,school,notes').eq('entry_year',entryYear);
 if(!root.isConnected)return;
 if(error){
   root.textContent=t('adminRecruitUnavailable');
   return;
 }
 const drafts=new Map(data.map(row=>[row.slot,row]));
 root.innerHTML=`<h2>${E(t('adminTabRecruits'))}</h2><p>${E(t('adminRecruitIntro'))}</p>
 ${[1,2,3,4].map(slot=>{
   const draft=drafts.get(slot);
   return `<details class="card">
   <summary><span data-recruit-title>${E(draft?.name||t('adminRecruitSlot',{slot}))}</span></summary>
   <form class="admin-form" data-slot="${slot}">
   <label class="field">${E(t('adminRecruitName'))}<input name="name" maxlength="120" required value="${E(draft?.name||'')}"></label>
   <label class="field">${E(t('adminRecruitSchool'))}<input name="school" maxlength="160" value="${E(draft?.school||'')}"></label>
   <label class="field">${E(t('adminRecruitNotes'))}<textarea name="notes" maxlength="12000">${E(draft?.notes||'')}</textarea></label>
   <div><button class="btn btn-primary" type="submit">${E(t('adminRecruitSave'))}</button></div>
   <p role="status"></p></form></details>`;
 }).join('')}`;
 for(const form of root.querySelectorAll('form')){
   form.addEventListener('submit',async event=>{
     event.preventDefault();
     const button=form.querySelector('button');
     const status=form.querySelector('[role="status"]');
     const fields=new FormData(form);
     const name=fields.get('name').trim();
     if(!name){form.elements.name.focus();return;}
     button.disabled=true;
     status.textContent=t('loading');
     try{
       const {error:saveError}=await db.from(table).upsert({
         entry_year:entryYear,slot:Number(form.dataset.slot),name,
         school:fields.get('school').trim(),notes:fields.get('notes')
       },{onConflict:'entry_year,slot'});
       if(saveError)throw saveError;
       form.closest('details').querySelector('[data-recruit-title]').textContent=name;
       status.textContent=t('adminRecruitSaved');
     }catch{
       status.textContent=t('adminRecruitUnavailable');
     }finally{
       button.disabled=false;
     }
   });
 }
}
