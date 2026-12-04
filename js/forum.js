import {ROSTER} from '../data/roster.js';
import {getDb,serviceIssueKey} from './data.js';
import {bindSiteLogout,siteLogoutMarkup} from './site-logout.js';
import {routeParams} from './route.js';

const THREADS='wsd_atlas_forum_threads';
const REPLIES='wsd_atlas_forum_replies';
const THREAD_FIELDS='id,category_id,nickname,title,body,status,hidden_reason,pinned,reply_count,like_count,last_activity_at,athlete_key,ekiden_id,leg_no,created_at,updated_at';
const REPLY_FIELDS='id,thread_id,parent_id,quote_reply_id,nickname,body,status,hidden_reason,like_count,created_at,updated_at';
const CATEGORIES=['hak','izu','zen','athletes','chat'];
const LEG_MAX={hak:10,izu:6,zen:8};
const CAT_KEY={hak:'forumCatHak',izu:'forumCatIzu',zen:'forumCatZen',athletes:'forumCatAthletes',chat:'forumCatChat',archive:'forumCatArchive'};
const ACTION_KEY={hide:'forumHide',unhide:'forumUnhide',pin:'forumPin',unpin:'forumUnpin',delete:'forumDelete',auto_hide:'forumLogAutoHide'};
const ITEM_KEY={thread:'forumLogThread',reply:'forumLogReply'};
const STATUS_KEY={open:'forumStatusOpen',reviewed:'forumStatusReviewed',dismissed:'forumStatusDismissed'};
const TOKEN_KEY='atlas-forum-guest';
const OWN_KEY='atlas-forum-own';
const SEEN_KEY='atlas-forum-seen';
const NAME_KEY='atlas-forum-name';
const EDIT_MS=15*60*1000;
const PAGE=20;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ATHLETES=[...new Set(ROSTER.map(row=>row.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'));
const ATHLETE_SET=new Set(ATHLETES);
let ticket=0;
let memoryToken='';
let flashMessage='';
function takeFlash(){const value=flashMessage;flashMessage='';return value;}

export function cancelForumRender(){ticket++;}

export function isForumMissing(error){
  const code=String(error?.code||'');
  const message=`${error?.message||''} ${error?.details||''} ${error?.hint||''}`;
  return ['PGRST202','PGRST204','PGRST205','42P01','42883'].includes(code)
    || /schema cache|could not find the (table|function|column)|does not exist/i.test(message);
}

export function forumErrorKey(error){
  if(isForumMissing(error)) return 'forumNotReady';
  const code=String(error?.code||'');
  const message=`${error?.message||''} ${error?.details||''}`;
  if(code==='54000'||/too many requests/i.test(message)) return 'forumRateLimit';
  if(code==='23505'||/already reported/i.test(message)) return 'forumAlreadyReported';
  if(/edit window/i.test(message)) return 'forumEditExpired';
  if(/other people/i.test(message)) return 'forumDeleteBlocked';
  if(code==='42501'||/not authorized/i.test(message)) return 'forumNotAllowed';
  if(code==='22023') return 'forumInvalid';
  return 'forumUnavailable';
}

function validToken(token){
  return typeof token==='string'&&/^[A-Za-z0-9-]{32,128}$/.test(token)&&token.replace(/-/g,'').length>=32;
}
function randomToken(){
  if(globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
function guestToken(){
  try{
    let token=localStorage.getItem(TOKEN_KEY);
    if(!validToken(token)){
      token=randomToken();
      localStorage.setItem(TOKEN_KEY,token);
    }
    memoryToken=token;
    return token;
  }catch{
    if(!validToken(memoryToken)) memoryToken=randomToken();
    return memoryToken;
  }
}
function readJson(key){
  try{
    const value=JSON.parse(localStorage.getItem(key)||'');
    return value&&typeof value==='object'?value:null;
  }catch{return null;}
}
function writeJson(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));}catch{/* private mode */}
}
function ownBag(){
  const value=readJson(OWN_KEY)||{};
  return {thread:value.thread||{},reply:value.reply||{}};
}
function rememberOwn(kind,id){
  const bag=ownBag();
  bag[kind][id]=Date.now();
  writeJson(OWN_KEY,bag);
}
function canEdit(kind,row){
  if(!ownBag()[kind]?.[row.id]) return false;
  const created=new Date(row.created_at).getTime();
  return Number.isFinite(created)&&Date.now()-created<EDIT_MS;
}
function markSeen(row){
  const seen=readJson(SEEN_KEY)||{};
  seen[row.id]=row.last_activity_at||new Date().toISOString();
  writeJson(SEEN_KEY,seen);
}
function badgeKind(row){
  const seen=readJson(SEEN_KEY)||{};
  const at=seen[row.id];
  if(!at) return 'new';
  if(row.last_activity_at&&new Date(row.last_activity_at)>new Date(at)) return 'reply';
  return '';
}
function savedName(){
  try{return localStorage.getItem(NAME_KEY)||'';}catch{return '';}
}
function saveName(name){
  try{localStorage.setItem(NAME_KEY,name);}catch{/* private mode */}
}
function tokyoParts(date){
  const parts={};
  for(const part of new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date)){
    if(part.type!=='literal') parts[part.type]=part.value;
  }
  return parts;
}
function dayKey(parts){return `${parts.year}-${Number(parts.month)}-${Number(parts.day)}`;}
function formatWhen(iso,t){
  const date=new Date(iso);
  if(Number.isNaN(date.getTime())) return '';
  const parts=tokyoParts(date);
  const hm=`${parts.hour}:${parts.minute}`;
  const key=dayKey(parts);
  if(key===dayKey(tokyoParts(new Date()))) return t('forumTimeToday',{time:hm});
  if(key===dayKey(tokyoParts(new Date(Date.now()-86400000)))) return t('forumTimeYesterday',{time:hm});
  return t('forumTimeDate',{month:parts.month,day:parts.day,time:hm});
}
function wasEdited(row){
  return row.updated_at&&row.created_at&&new Date(row.updated_at)-new Date(row.created_at)>1000;
}
function catText(id,t){return t(CAT_KEY[id]||'forumCatArchive');}
function mentionLinks(row,t){
  const links=[];
  if(row.athlete_key){
    const name=String(row.athlete_key);
    links.push({href:ATHLETE_SET.has(name)?`#athletes?name=${encodeURIComponent(name)}`:'',text:name});
  }
  if(LEG_MAX[row.ekiden_id]){
    const leg=Number(row.leg_no);
    const ok=Number.isInteger(leg)&&leg>=1&&leg<=LEG_MAX[row.ekiden_id];
    links.push({
      href:`#ekiden/${row.ekiden_id}${ok?`?leg=${leg}`:''}`,
      text:ok?`${t(CAT_KEY[row.ekiden_id])} ${t('forumLegN',{leg})}`:t(CAT_KEY[row.ekiden_id])
    });
  }
  return links;
}
function linkHtml(link,E,className=''){
  const text=E(link.text);
  const cls=className?` class="${className}"`:'';
  return link.href?`<a${cls} href="${E(link.href)}">${text}</a>`:`<span${cls}>${text}</span>`;
}
function mentionLine(row,t,E){
  const links=mentionLinks(row,t);
  if(!links.length) return '';
  return `<span>${E(t('forumMentions'))} ${links.map(link=>linkHtml(link,E)).join(' · ')}</span>`;
}
function listHref(cat,sort){
  const params=new URLSearchParams();
  if(cat&&cat!=='all') params.set('cat',cat);
  if(sort==='popular') params.set('sort','popular');
  const query=params.toString();
  return query?`#forum?${query}`:'#forum';
}
function adminHref(tab,extra={}){
  const params=new URLSearchParams();
  params.set('admin',tab);
  for(const [key,value] of Object.entries(extra)) if(value) params.set(key,String(value));
  return `#forum?${params}`;
}
function activeCat(){
  const cat=routeParams().get('cat')||'all';
  return CATEGORIES.includes(cat)||cat==='archive'?cat:'all';
}
function activeSort(){return routeParams().get('sort')==='popular'?'popular':'latest';}
function activeAdminTab(){
  const tab=routeParams().get('admin')||'threads';
  return ['threads','reports','log'].includes(tab)?tab:'threads';
}
function pageOffset(){
  const offset=Number(routeParams().get('offset'));
  return Number.isInteger(offset)&&offset>=0?offset:0;
}
function honeypot(E){
  return `<div class="forum-hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off" value=""></label></div>`;
}
function spam(form){return String(new FormData(form).get('website')||'').trim()!=='';}
function filled(value){return String(value||'').trim();}
function goodText(value,max){
  const text=filled(value);
  return text.length>=1&&text.length<=max&&/\S/.test(text);
}
function intro(title,text,extra=''){
  return `<header class="page-intro"><div class="wrap${extra?` ${extra}`:''}"><span class="eyebrow">EKIDEN ATLAS · COMMUNITY</span>${title}${text}</div></header>`;
}
function notice(text){return `<section class="wrap section forum-board"><p class="notice" role="status">${text}</p></section>`;}
function statusLine(text){return `<p data-forum-status role="status">${text}</p>`;}
function likeButton(kind,id,count,pressed,t,E){
  const attr=kind==='thread'?'data-like-thread':'data-like-reply';
  const n=Number(count)||0;
  return `<button class="btn btn-sm" type="button" ${attr}="${E(id)}" data-count="${n}" aria-pressed="${pressed}">${E(pressed?t('forumLiked'):t('forumLike'))} · ${n}</button>`;
}
function ownButtons(kind,row,t,E){
  if(!canEdit(kind,row)||!UUID.test(row.id)) return '';
  const id=E(row.id);
  return `<button class="btn btn-sm" type="button" data-edit="${kind}" data-id="${id}">${E(t('forumEdit'))}</button><button class="btn btn-sm btn-danger" type="button" data-delete="${kind}" data-id="${id}">${E(t('forumDelete'))}</button>`;
}
function modButtons(kind,row,t,E){
  if(!UUID.test(row.id)) return '';
  const id=E(row.id);
  const hidden=row.status==='hidden';
  const hide=`<button class="btn btn-sm" type="button" data-moderate="${kind}" data-id="${id}" data-status="${hidden?'published':'hidden'}">${E(t(hidden?'forumUnhide':'forumHide'))}</button>`;
  const pin=kind==='thread'?`<button class="btn btn-sm" type="button" data-pin="${row.pinned?'0':'1'}" data-id="${id}">${E(t(row.pinned?'forumUnpin':'forumPin'))}</button>`:'';
  const remove=`<button class="btn btn-sm btn-danger" type="button" data-admin-delete="${kind}" data-id="${id}">${E(t('forumHardDelete'))}</button>`;
  return hide+pin+remove;
}
function categoryOptions(selected,t,E){
  return CATEGORIES.map(id=>`<option value="${id}"${id===selected?' selected':''}>${E(t(CAT_KEY[id]))}</option>`).join('');
}
function legOptions(ekiden,t,E){
  const max=LEG_MAX[ekiden]||0;
  const blank=`<option value="">${E(t('forumMentionNone'))}</option>`;
  if(!max) return blank;
  return blank+Array.from({length:max},(_,index)=>{
    const leg=index+1;
    return `<option value="${leg}">${E(t('forumLegN',{leg}))}</option>`;
  }).join('');
}
function composer(t,E,{reply=false}={}){
  const name=E(savedName());
  const trap=honeypot(E);
  if(reply){
    return `<form class="card admin-form forum-composer" id="forum-reply">
      <h2>${E(t('forumWriteReply'))}</h2>
      <p class="login-hint">${E(t('forumReplyNote'))}</p>
      <p class="login-hint" data-quote-note hidden></p>
      <label class="field">${E(t('forumName'))}<input name="nickname" maxlength="24" required value="${name}" autocomplete="nickname"></label>
      <label class="field">${E(t('forumBody'))}<textarea name="body" maxlength="2000" required placeholder="${E(t('forumReplyPh'))}"></textarea></label>
      ${trap}
      <div class="forum-actions"><button class="btn btn-sm" type="button" data-clear-quote hidden>${E(t('forumCancelQuote'))}</button><button class="btn btn-primary" type="submit">${E(t('forumSendReply'))}</button></div>
      <p role="status"></p>
    </form>`;
  }
  return `<form class="card admin-form forum-composer" id="forum-composer">
    <h2>${E(t('forumCompose'))}</h2>
    <p class="login-hint">${E(t('forumPublishNote'))}</p>
    <label class="field">${E(t('forumName'))}<input name="nickname" maxlength="24" required value="${name}" autocomplete="nickname"></label>
    <label class="field">${E(t('forumThreadTitle'))}<input name="title" maxlength="80" required placeholder="${E(t('forumTitlePh'))}"></label>
    <label class="field">${E(t('forumCategory'))}<select name="category" required>${categoryOptions('hak',t,E)}</select></label>
    <label class="field">${E(t('forumBody'))}<textarea name="body" maxlength="4000" required placeholder="${E(t('forumBodyPh'))}"></textarea></label>
    <div class="forum-mentions">
      <label class="field">${E(t('forumMentionAthlete'))}<input name="athlete" list="forum-athletes" maxlength="80" autocomplete="off"></label>
      <label class="field">${E(t('forumMentionLeg'))}<select name="ekiden"><option value="">${E(t('forumMentionNone'))}</option>${CATEGORIES.filter(id=>LEG_MAX[id]).map(id=>`<option value="${id}">${E(t(CAT_KEY[id]))}</option>`).join('')}</select></label>
      <label class="field">${E(t('forumLegLabel'))}<select name="leg" disabled>${legOptions('',t,E)}</select></label>
    </div>
    <datalist id="forum-athletes">${ATHLETES.map(athlete=>`<option value="${E(athlete)}"></option>`).join('')}</datalist>
    ${trap}
    <div><button class="btn btn-primary" type="submit">${E(t('forumPublish'))}</button></div>
    <p role="status"></p>
  </form>`;
}
function editForm(kind,row,t,E){
  const id=E(row.id);
  if(kind==='reply'){
    return `<form class="forum-edit" data-edit-form="reply" data-id="${id}">
      <label class="field">${E(t('forumBody'))}<textarea name="body" maxlength="2000" required>${E(row.body)}</textarea></label>
      <div class="forum-actions"><button class="btn btn-primary btn-sm" type="submit">${E(t('forumSave'))}</button><button class="btn btn-sm" type="button" data-reload>${E(t('forumCancel'))}</button></div>
      <p role="status"></p></form>`;
  }
  const category=CATEGORIES.includes(row.category_id)?row.category_id:'chat';
  return `<form class="forum-edit" data-edit-form="thread" data-id="${id}">
    <label class="field">${E(t('forumThreadTitle'))}<input name="title" maxlength="80" required value="${E(row.title)}"></label>
    <label class="field">${E(t('forumCategory'))}<select name="category">${categoryOptions(category,t,E)}</select></label>
    <label class="field">${E(t('forumBody'))}<textarea name="body" maxlength="4000" required>${E(row.body)}</textarea></label>
    <div class="forum-actions"><button class="btn btn-primary btn-sm" type="submit">${E(t('forumSave'))}</button><button class="btn btn-sm" type="button" data-reload>${E(t('forumCancel'))}</button></div>
    <p role="status"></p></form>`;
}
function reasonForm(kind,id,t,E){
  return `<form class="forum-edit" data-admin-delete="${kind}" data-id="${E(id)}">
    <label class="field">${E(t('forumDeleteReason'))}<textarea name="reason" maxlength="500" required placeholder="${E(t('forumReasonPh'))}"></textarea></label>
    <div class="forum-actions"><button class="btn btn-danger btn-sm" type="submit">${E(t('forumHardDelete'))}</button><button class="btn btn-sm" type="button" data-reload>${E(t('forumCancel'))}</button></div>
    <p role="status"></p></form>`;
}
function reportForm(kind,id,t,E){
  return `<form class="forum-edit" data-report-form="${kind}" data-id="${E(id)}">
    <label class="field">${E(t('forumReportReason'))}<textarea name="reason" maxlength="500" required placeholder="${E(t('forumReportPh'))}"></textarea></label>
    ${honeypot(E)}
    <div class="forum-actions"><button class="btn btn-danger btn-sm" type="submit">${E(t('forumReportSend'))}</button><button class="btn btn-sm" type="button" data-reload>${E(t('forumCancel'))}</button></div>
    <p role="status"></p></form>`;
}
function rowTitle(row,t,E,titleHtml=''){
  const badge=badgeKind(row);
  return `<div class="forum-row-title">
    ${row.pinned?`<span class="pin-badge">${E(t('forumPinned'))}</span>`:''}
    ${row.status==='hidden'?`<span class="hidden-badge">${E(t('forumHidden'))}</span>`:''}
    <span class="tag">${E(catText(row.category_id,t))}</span>
    <h2>${titleHtml||E(row.title)}</h2>
    ${badge?`<span class="new-badge">${E(t(badge==='reply'?'forumNewReply':'forumNew'))}</span>`:''}
  </div>`;
}
function rowMeta(row,t,E){
  return `<div class="forum-meta"><span>${E(row.nickname)}</span><time datetime="${E(row.created_at)}">${E(formatWhen(row.last_activity_at||row.created_at,t))}</time>${mentionLine(row,t,E)}</div>`;
}
function rowStats(row,t,E){
  return `<div class="forum-stats" aria-label="${E(t('forumStatsLabel'))}"><span><b>${Number(row.reply_count)||0}</b>${E(t('forumReplyCount'))}</span><span><b>${Number(row.like_count)||0}</b>${E(t('forumLikeCount'))}</span></div>`;
}
function publicRow(row,t,E){
  if(!UUID.test(row.id)) return '';
  return `<a class="card forum-row" href="#forum/${row.id}"><div>${rowTitle(row,t,E)}${rowMeta(row,t,E)}</div>${rowStats(row,t,E)}</a>`;
}
function toolbar(cat,sort,isAdmin,t,E){
  const tabs=[['all','forumAll'],...CATEGORIES.map(id=>[id,CAT_KEY[id]])].map(([id,key])=>{
    const on=(cat==='archive'?false:cat===id)||(cat==='all'&&id==='all');
    return `<a class="forum-cat${on?' is-active':''}" role="tab" href="${listHref(id,sort)}" aria-selected="${on}"${on?' aria-current="page"':''}>${E(t(key))}</a>`;
  }).join('');
  return `<div class="forum-toolbar">
    <div class="forum-cats" role="tablist" aria-label="${E(t('forumCategory'))}">${tabs}</div>
    <div class="forum-sort" role="group" aria-label="${E(t('forumSortLabel'))}">
      <a class="btn btn-sm" href="${listHref(cat,'latest')}" aria-pressed="${sort!=='popular'}">${E(t('forumSortLatest'))}</a>
      <a class="btn btn-sm" href="${listHref(cat,'popular')}" aria-pressed="${sort==='popular'}">${E(t('forumSortPopular'))}</a>
      ${isAdmin?`<a class="btn btn-sm" href="#forum?admin=threads">${E(t('forumAdmin'))}</a>`:''}
      <button class="btn btn-primary btn-sm" type="button" data-scroll="forum-composer">${E(t('forumCompose'))}</button>
    </div></div>`;
}
function adminTabs(tab,t,E){
  return `<div class="admin-tabs" role="tablist">${[['threads','forumAdminThreads'],['reports','forumAdminReports'],['log','forumAdminLog']].map(([id,key])=>`<a role="tab" href="${adminHref(id)}" aria-selected="${tab===id}">${E(t(key))}</a>`).join('')}</div>`;
}
function pager(offset,total,hrefFor,t,E){
  const prev=offset>0?`<a class="btn btn-sm" href="${hrefFor(Math.max(0,offset-PAGE))}">${E(t('forumPrev'))}</a>`:'';
  const next=offset+PAGE<total?`<a class="btn btn-sm" href="${hrefFor(offset+PAGE)}">${E(t('feedbackMore'))}</a>`:'';
  return prev||next?`<div class="forum-actions">${prev}${next}</div>`:'';
}
function reasonText(reason,t){
  if(!reason) return t('forumLogNoReason');
  if(reason==='Reached report threshold') return t('forumAutoHideReason');
  return reason;
}
function snapshotHtml(snapshot,E){
  if(!snapshot||typeof snapshot!=='object') return '';
  const blocks=[];
  const write=row=>{
    if(!row||typeof row!=='object') return;
    const head=[row.nickname,row.title].filter(Boolean).join(' · ');
    blocks.push(`<p><strong>${E(head)}</strong></p><p>${E(row.body||'')}</p>`);
  };
  write(snapshot.thread);
  write(snapshot.reply);
  for(const row of [...(snapshot.replies||[]),...(snapshot.child_replies||[])]) write(row);
  return blocks.join('');
}
function orderedReplies(rows){
  const byId=new Map(rows.map(row=>[row.id,row]));
  const kids=new Map();
  const tops=[];
  for(const row of rows){
    if(row.parent_id&&byId.has(row.parent_id)&&!byId.get(row.parent_id).parent_id){
      const list=kids.get(row.parent_id)||[];
      list.push(row);
      kids.set(row.parent_id,list);
    }else tops.push(row);
  }
  const out=[];
  const seen=new Set();
  for(const top of tops){
    out.push({row:top,nested:Boolean(top.parent_id)});
    seen.add(top.id);
    for(const child of kids.get(top.id)||[]){
      out.push({row:child,nested:true});
      seen.add(child.id);
    }
  }
  for(const row of rows) if(!seen.has(row.id)) out.push({row,nested:Boolean(row.parent_id)});
  return {out,byId};
}
function quoteHtml(row,byId,t,E){
  const quoted=row.quote_reply_id&&byId.get(row.quote_reply_id);
  if(!quoted) return '';
  const text=String(quoted.body||'').replace(/\s+/g,' ').trim();
  const snippet=text.length>140?`${text.slice(0,140)}…`:text;
  return `<blockquote class="quote"><strong>${E(t('forumQuoteOf',{name:quoted.nickname}))}</strong>${E(snippet)}</blockquote>`;
}
function articleHead(row,t,E){
  return `<header><strong>${E(row.nickname)}</strong>${wasEdited(row)?`<span class="forum-edited">${E(t('forumEdited'))}</span>`:''}${row.status==='hidden'?`<span class="hidden-badge">${E(t('forumHidden'))}</span>`:''}<time datetime="${E(row.created_at)}">${E(formatWhen(row.created_at,t))}</time></header>`;
}
function setStatus(root,text){
  const slot=root.querySelector('[data-forum-status]');
  if(slot) slot.textContent=text;
}
function tell(form,text){
  const slot=form.querySelector('[role=status]');
  if(slot) slot.textContent=text;
}
function mentionsFrom(form,t){
  const athlete=filled(form.athlete?.value);
  const ekiden=form.ekiden?.value||'';
  const legRaw=form.leg?.value||'';
  if(athlete&&!ATHLETE_SET.has(athlete)) return {error:'forumAthleteUnknown'};
  if(ekiden&&!LEG_MAX[ekiden]) return {error:'forumInvalid'};
  if(legRaw&&!ekiden) return {error:'forumInvalid'};
  let leg=null;
  if(legRaw){
    leg=Number(legRaw);
    if(!Number.isInteger(leg)||leg<1||leg>LEG_MAX[ekiden]) return {error:'forumInvalid'};
  }
  return {athlete:athlete||null,ekiden:ekiden||null,leg};
}
async function loadLiked(db,threadIds,replyIds){
  if(!threadIds.length&&!replyIds.length) return {threads:new Set(),replies:new Set()};
  const {data,error}=await db.rpc('wsd_atlas_forum_liked_ids',{guest_token:guestToken(),thread_ids:threadIds,reply_ids:replyIds});
  const threads=new Set();
  const replies=new Set();
  if(error||!Array.isArray(data)) return {threads,replies};
  for(const row of data){
    if(row.thread_id) threads.add(row.thread_id);
    if(row.reply_id) replies.add(row.reply_id);
  }
  return {threads,replies};
}
async function isAdmin(db){
  try{
    const {data,error}=await db.rpc('wsd_atlas_is_google_admin');
    return {ok:!error&&data===true,error};
  }catch(error){return {ok:false,error};}
}
function bind(root,ctx){
  root.onclick=event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled||button.type==='submit') return;
    if(button.dataset.scroll){ctx.scroll(button);return;}
    if(button.dataset.clearQuote!=null){ctx.clearQuote();return;}
    if(button.dataset.likeThread){ctx.like(button,'thread',button.dataset.likeThread);return;}
    if(button.dataset.likeReply){ctx.like(button,'reply',button.dataset.likeReply);return;}
    if(button.dataset.report){ctx.openReport(button);return;}
    if(button.dataset.quote){ctx.quote(button);return;}
    if(button.dataset.edit){ctx.openEdit(button);return;}
    if(button.dataset.delete){ctx.removeOwn(button);return;}
    if(button.dataset.moderate){ctx.moderate(button);return;}
    if(button.dataset.pin!=null){ctx.pin(button);return;}
    if(button.dataset.adminDelete){ctx.openAdminDelete(button);return;}
    if(button.dataset.reload!=null) ctx.reload();
    if(button.dataset.more!=null) ctx.more(button);
  };
  root.onsubmit=event=>{
    const form=event.target;
    if(!(form instanceof HTMLFormElement)) return;
    if(form.id==='forum-composer'){event.preventDefault();ctx.postThread(form);return;}
    if(form.id==='forum-reply'){event.preventDefault();ctx.postReply(form);return;}
    if(form.dataset.editForm){event.preventDefault();ctx.saveEdit(form);return;}
    if(form.dataset.reportForm){event.preventDefault();ctx.sendReport(form);return;}
    if(form.dataset.adminDelete){event.preventDefault();ctx.adminDelete(form);}
  };
  root.onchange=event=>{
    if(event.target?.name!=='ekiden') return;
    const leg=event.target.form?.elements?.leg;
    if(!leg) return;
    leg.disabled=!LEG_MAX[event.target.value];
    leg.innerHTML=legOptions(event.target.value,ctx.t,ctx.E);
  };
}
function mountSession(db,slot,t,E){
  db.auth.getSession().then(({data})=>{
    if(!slot?.isConnected||!data?.session) return;
    slot.innerHTML=siteLogoutMarkup(t,E);
    bindSiteLogout(slot,db,t,()=>slot.replaceChildren());
  }).catch(()=>{});
}

export function forumBoardLink(t,E){
  return `<section class="section forum-board-link" aria-labelledby="forum-board-link-title">
    <h2 id="forum-board-link-title">${E(t('forumTitle'))}</h2><p>${E(t('forumIntro'))}</p>
    <a class="btn" href="#forum">${E(t('forumOpen'))} →</a></section>`;
}

export async function renderForum(root,{t,E},{threadId='',admin=false,onTitle}={}){
  const mine=++ticket;
  const alive=()=>mine===ticket&&root.isConnected&&root.dataset.forumTicket===String(mine);
  const paint=html=>{
    if(!alive()) return false;
    root.innerHTML=html;
    return true;
  };
  root.dataset.forumTicket=String(mine);
  root.innerHTML=`<p class="wrap section" role="status">${E(t('loading'))}</p>`;
  const ready=()=>notice(E(t('forumNotReady')));
  const failed=key=>notice(E(t(serviceIssueKey(key))));
  try{
    const db=await getDb();
    if(!alive()) return;
    if(threadId) await showThread(db);
    else if(admin) await showAdmin(db);
    else await showList(db);
  }catch{
    paint(intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`)+failed('forumUnavailable'));
  }

  async function showList(db,{append=false,offset=0}={}){
    const cat=activeCat();
    const sort=activeSort();
    let query=db.from(THREADS).select(THREAD_FIELDS).eq('status','published');
    if(cat!=='all') query=query.eq('category_id',cat);
    query=query.order('pinned',{ascending:false});
    if(sort==='popular') query=query.order('like_count',{ascending:false});
    query=query.order('last_activity_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+PAGE-1);
    const [listed,adminState]=await Promise.all([query,isAdmin(db)]);
    if(!alive()) return;
    if(listed.error){
      paint(intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`)+(isForumMissing(listed.error)?ready():failed(forumErrorKey(listed.error))));
      return;
    }
    const rows=listed.data||[];
    if(append){
      const list=root.querySelector('[data-forum-list]');
      const more=root.querySelector('[data-more]');
      if(!list||!more) return;
      list.insertAdjacentHTML('beforeend',rows.map(row=>publicRow(row,t,E)).join(''));
      more.hidden=rows.length<PAGE;
      more.disabled=false;
      more.dataset.offset=String(offset);
      return;
    }
    const head=intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`);
    const body=`<section class="wrap section forum-board">
      <div data-forum-session></div>
      ${toolbar(cat,sort,adminState.ok,t,E)}
      ${statusLine(rows.length?'':E(t('forumEmpty')))}
      <div class="forum-list" data-forum-list>${rows.map(row=>publicRow(row,t,E)).join('')}</div>
      <button class="btn" type="button" data-more data-offset="0"${rows.length<PAGE?' hidden':''}>${E(t('feedbackMore'))}</button>
      ${composer(t,E)}
    </section>`;
    if(!paint(head+body)) return;
    mountSession(db,root.querySelector('[data-forum-session]'),t,E);
    bind(root,listContext(db));
  }
  function listContext(db){
    return {t,E,reload:()=>showList(db),more:button=>{
      button.disabled=true;
      const offset=Number(button.dataset.offset||0)+PAGE;
      showList(db,{append:true,offset});
    },scroll(button){
      document.getElementById(button.dataset.scroll)?.scrollIntoView({behavior:'smooth',block:'start'});
    },async postThread(form){
      const button=form.querySelector('[type=submit]');
      if(button.disabled) return;
      if(spam(form)){tell(form,t('forumInvalid'));return;}
      const name=filled(form.nickname.value);
      const title=filled(form.title.value);
      const body=filled(form.body.value);
      const category=form.category.value;
      if(!goodText(name,24)||!goodText(title,80)||!goodText(body,4000)||!CATEGORIES.includes(category)){tell(form,t('forumRequired'));return;}
      const mention=mentionsFrom(form,t);
      if(mention.error){tell(form,t(mention.error));return;}
      button.disabled=true;
      const args={public_name:name,thread_title:title,thread_body:body,thread_category:category,guest_token:guestToken()};
      if(mention.athlete) args.mention_athlete=mention.athlete;
      if(mention.ekiden) args.mention_ekiden=mention.ekiden;
      if(mention.leg) args.mention_leg=mention.leg;
      const {data,error}=await db.rpc('wsd_atlas_submit_forum_thread',args);
      if(!form.isConnected) return;
      button.disabled=false;
      if(error||!UUID.test(String(data||''))){tell(form,t(forumErrorKey(error||{code:'22023'})));return;}
      saveName(name);
      rememberOwn('thread',data);
      location.hash=`#forum/${data}`;
    }};
  }

  async function showThread(db){
    if(!UUID.test(threadId)){paint(intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`)+notice(E(t('forumThreadMissing'))));return;}
    const [threadResult,replyResult,adminState]=await Promise.all([
      db.from(THREADS).select(THREAD_FIELDS).eq('id',threadId).limit(1),
      db.from(REPLIES).select(REPLY_FIELDS).eq('thread_id',threadId).order('created_at',{ascending:true}).order('id',{ascending:true}),
      isAdmin(db)
    ]);
    if(!alive()) return;
    if(threadResult.error||replyResult.error){
      const error=threadResult.error||replyResult.error;
      paint(intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`)+(isForumMissing(error)?ready():failed(forumErrorKey(error))));
      return;
    }
    const row=threadResult.data?.[0];
    if(!row){paint(intro(`<h1>${E(t('forumTitle'))}</h1>`,`<p>${E(t('forumIntro'))}</p>`)+notice(E(t('forumThreadMissing'))));return;}
    markSeen(row);
    onTitle?.(row.title);
    const replies=replyResult.data||[];
    const liked=await loadLiked(db,[row.id],replies.map(item=>item.id));
    if(!alive()) return;
    const {out,byId}=orderedReplies(replies);
    const head=`<header class="page-intro"><div class="wrap forum-thread-head">
      <p class="crumb"><a href="#forum">${E(t('forumTitle'))}</a> · ${E(catText(row.category_id,t))}</p>
      <span class="eyebrow">EKIDEN ATLAS · COMMUNITY</span>
      <h1>${E(row.title)}</h1>
      <div class="mention">
        ${row.pinned?`<span class="pin-badge">${E(t('forumPinned'))}</span>`:''}
        ${row.status==='hidden'?`<span class="hidden-badge">${E(t('forumHidden'))}</span>`:''}
        <span class="tag">${E(catText(row.category_id,t))}</span>
        ${mentionLinks(row,t).map(link=>linkHtml(link,E,'tag')).join('')}
      </div>
      <p>${E(t('forumThreadStats',{replies:row.reply_count,likes:row.like_count,time:formatWhen(row.last_activity_at,t)}))}</p>
    </div></header>`;
    const opActions=`<div class="forum-actions">
      ${row.status==='published'?likeButton('thread',row.id,row.like_count,liked.threads.has(row.id),t,E):''}
      <button class="btn btn-sm" type="button" data-scroll="forum-reply" data-clear-quote>${E(t('forumReply'))}</button>
      <button class="btn btn-sm btn-danger" type="button" data-report="thread" data-id="${E(row.id)}">${E(t('forumReport'))}</button>
      ${ownButtons('thread',row,t,E)}
      ${adminState.ok?modButtons('thread',row,t,E):''}
    </div>`;
    const replyHtml=out.map(({row:item,nested})=>`<article class="card forum-reply${nested?' is-nested':''}" id="reply-${E(item.id)}">
      ${articleHead(item,t,E)}
      ${quoteHtml(item,byId,t,E)}
      <p class="forum-body">${E(item.body)}</p>
      <div class="forum-actions">
        ${item.status==='published'?likeButton('reply',item.id,item.like_count,liked.replies.has(item.id),t,E):''}
        <button class="btn btn-sm" type="button" data-quote="${E(item.id)}" data-parent="${E(item.parent_id||item.id)}" data-name="${E(item.nickname)}">${E(t('forumQuote'))}</button>
        <button class="btn btn-sm btn-danger" type="button" data-report="reply" data-id="${E(item.id)}">${E(t('forumReport'))}</button>
        ${ownButtons('reply',item,t,E)}
        ${adminState.ok?modButtons('reply',item,t,E):''}
      </div></article>`).join('');
    const body=`<section class="wrap section forum-board forum-thread">
      ${statusLine(E(takeFlash()))}
      <article class="card forum-op" data-kind="thread" data-id="${E(row.id)}">${articleHead(row,t,E)}<p class="forum-body">${E(row.body)}</p>${opActions}</article>
      <h2 class="eyebrow">${E(t('forumReply'))}</h2>
      <div class="forum-replies">${replyHtml}</div>
      ${row.status==='published'?composer(t,E,{reply:true}):''}
    </section>`;
    if(!paint(head+body)) return;
    const kept={row,replies};
    bind(root,threadContext(db,kept));
  }
  function threadContext(db,kept){
    const reload=()=>showThread(db);
    return {t,E,reload,scroll(button){
      if(button.dataset.clearQuote!=null) this.clearQuote();
      document.getElementById(button.dataset.scroll)?.scrollIntoView({behavior:'smooth',block:'start'});
    },clearQuote(){
      const form=root.querySelector('#forum-reply');
      if(!form) return;
      delete form.dataset.quote;
      delete form.dataset.parent;
      const note=form.querySelector('[data-quote-note]');
      if(note){note.hidden=true;note.textContent='';}
      const clear=form.querySelector('[data-clear-quote]');
      if(clear) clear.hidden=true;
    },quote(button){
      const form=root.querySelector('#forum-reply');
      if(!form) return;
      form.dataset.quote=button.dataset.quote;
      form.dataset.parent=button.dataset.parent||'';
      const note=form.querySelector('[data-quote-note]');
      if(note){note.hidden=false;note.textContent=t('forumQuoting',{name:button.dataset.name||''});}
      const clear=form.querySelector('[data-clear-quote]');
      if(clear) clear.hidden=false;
      form.scrollIntoView({behavior:'smooth',block:'start'});
      form.elements.body?.focus();
    },async like(button,kind,id){
      button.disabled=true;
      const args={guest_token:guestToken()};
      if(kind==='thread') args.target_thread=id; else args.target_reply=id;
      const {data,error}=await db.rpc('wsd_atlas_toggle_forum_like',args);
      if(!button.isConnected) return;
      button.disabled=false;
      if(error||typeof data!=='boolean'){setStatus(root,t(forumErrorKey(error||{code:'22023'})));return;}
      const count=Math.max(0,Number(button.dataset.count)+(data?1:-1));
      button.dataset.count=String(count);
      button.setAttribute('aria-pressed',String(data));
      button.textContent=`${data?t('forumLiked'):t('forumLike')} · ${count}`;
    },openReport(button){
      root.querySelectorAll('[data-report-form],[data-edit-form],[data-admin-delete]').forEach(node=>node.remove());
      button.closest('article')?.insertAdjacentHTML('beforeend',reportForm(button.dataset.report,button.dataset.id,t,E));
    },openEdit(button){
      const kind=button.dataset.edit;
      const source=kind==='thread'?kept.row:kept.replies.find(item=>item.id===button.dataset.id);
      const article=button.closest('article');
      if(!source||!article) return;
      article.querySelector('.forum-body')?.setAttribute('hidden','');
      article.querySelector('.forum-actions')?.setAttribute('hidden','');
      article.insertAdjacentHTML('beforeend',editForm(kind,source,t,E));
    },async removeOwn(button){
      if(!confirm(t('forumDeleteConfirm'))) return;
      button.disabled=true;
      const kind=button.dataset.delete;
      const name=kind==='thread'?'wsd_atlas_delete_forum_thread':'wsd_atlas_delete_forum_reply';
      const {error}=await db.rpc(name,{target:button.dataset.id,guest_token:guestToken()});
      if(error){if(button.isConnected) button.disabled=false;setStatus(root,t(forumErrorKey(error)));return;}
      if(kind==='thread') location.hash='#forum';
      else reload();
    },openAdminDelete(button){
      root.querySelectorAll('[data-admin-delete],[data-report-form],[data-edit-form]').forEach(node=>node.remove());
      button.closest('article')?.insertAdjacentHTML('beforeend',reasonForm(button.dataset.adminDelete,button.dataset.id,t,E));
    },async moderate(button){await moderateTarget(db,button,reload,t);},
    async pin(button){await pinTarget(db,button,reload,t);},
    async postReply(form){await sendReply(db,form,threadId,reload,t);},
    async saveEdit(form){await saveEditForm(db,form,reload,t);},
    async sendReport(form){await sendReportForm(db,form,reload,t);},
    async adminDelete(form){await adminDeleteForm(db,form,()=>{if(form.dataset.adminDelete==='thread') location.hash='#forum?admin=threads'; else reload();},t);}
    };
  }

  async function showAdmin(db){
    const adminState=await isAdmin(db);
    if(!alive()) return;
    if(isForumMissing(adminState.error)){paint(intro(`<h1>${E(t('forumAdminTitle'))}</h1>`,`<p>${E(t('forumAdminIntro'))}</p>`)+ready());return;}
    if(adminState.error){paint(intro(`<h1>${E(t('forumAdminTitle'))}</h1>`,`<p>${E(t('forumAdminIntro'))}</p>`)+failed('forumUnavailable'));return;}
    if(!adminState.ok){paint(intro(`<h1>${E(t('forumAdminTitle'))}</h1>`,`<p>${E(t('forumAdminIntro'))}</p>`)+notice(E(t('adminNoAccess'))));return;}
    const tab=activeAdminTab();
    const offset=pageOffset();
    const head=intro(`<h1>${E(t('forumAdminTitle'))}</h1>`,`<p>${E(t('forumAdminIntro'))}</p>`);
    let panel='';
    if(tab==='threads') panel=await adminThreads(db,offset);
    else if(tab==='reports') panel=await adminReports(db,offset);
    else panel=await adminLog(db,offset);
    if(!alive()||panel==null) return;
    if(!paint(`${head}<section class="wrap section forum-board forum-admin">${adminTabs(tab,t,E)}${statusLine('')}${panel}<p><a class="btn btn-sm" href="#forum">${E(t('forumTitle'))}</a></p></section>`)) return;
    bind(root,{t,E,reload:()=>showAdmin(db),
      openAdminDelete(button){
        root.querySelectorAll('[data-admin-delete]').forEach(node=>node.remove());
        button.closest('article')?.insertAdjacentHTML('beforeend',reasonForm(button.dataset.adminDelete,button.dataset.id,t,E));
      },
      async moderate(button){await moderateTarget(db,button,()=>showAdmin(db),t);},
      async pin(button){await pinTarget(db,button,()=>showAdmin(db),t);},
      async adminDelete(form){await adminDeleteForm(db,form,()=>showAdmin(db),t);}
    });
    bindAdminFilters(root);
  }
  async function adminThreads(db,offset){
    const {data,error}=await db.from(THREADS).select(THREAD_FIELDS).order('pinned',{ascending:false}).order('last_activity_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+PAGE);
    if(error) return isForumMissing(error)?ready():failed(forumErrorKey(error));
    const extra=(data||[]).length>PAGE;
    const rows=(data||[]).slice(0,PAGE);
    const cards=rows.map(row=>{
      const title=UUID.test(row.id)?`<a href="#forum/${row.id}">${E(row.title)}</a>`:E(row.title);
      return `<article class="card forum-admin-card">${rowTitle(row,t,E,title)}${rowMeta(row,t,E)}${rowStats(row,t,E)}<div class="forum-actions">${modButtons('thread',row,t,E)}</div></article>`;
    }).join('');
    const hrefFor=next=>adminHref('threads',{offset:next||''});
    return `${rows.length?'':`<p>${E(t('forumEmpty'))}</p>`}<div class="forum-list">${cards}</div>${pager(offset,offset+(extra?PAGE+1:rows.length),hrefFor,t,E)}`;
  }
  async function adminReports(db,offset){
    const status=routeParams().get('status')||'open';
    const args={page_size:PAGE,page_offset:offset};
    if(status==='all') args.filter_status=null;
    else if(STATUS_KEY[status]) args.filter_status=status;
    const {data,error}=await db.rpc('wsd_atlas_admin_list_forum_reports',args);
    if(error) return isForumMissing(error)?ready():failed(forumErrorKey(error));
    const rows=Array.isArray(data)?data:[];
    const replyIds=rows.map(row=>row.reply_id).filter(id=>UUID.test(id||''));
    let threadOf=new Map();
    if(replyIds.length){
      const found=await db.from(REPLIES).select('id,thread_id').in('id',replyIds);
      if(!found.error) threadOf=new Map((found.data||[]).map(row=>[row.id,row.thread_id]));
    }
    const filters=`<div class="forum-filters"><label class="field">${E(t('forumFilterStatus'))}<select data-admin-filter="status">${['open','reviewed','dismissed','all'].map(id=>`<option value="${id}"${status===id?' selected':''}>${E(t(id==='all'?'forumAll':STATUS_KEY[id]))}</option>`).join('')}</select></label></div>`;
    const cards=rows.map(row=>{
      const thread=row.thread_id||threadOf.get(row.reply_id);
      const href=UUID.test(thread||'')?`#forum/${thread}`:'';
      return `<article class="card forum-log-item"><header><span class="tag">${E(t(STATUS_KEY[row.status]||'forumStatusOpen'))}</span><span>${E(t(row.has_account?'forumAccount':'forumGuest'))}</span><time datetime="${E(row.created_at)}">${E(formatWhen(row.created_at,t))}</time></header><p>${E(row.reason)}</p>${href?`<p><a href="${href}">${E(t('forumOpen'))}</a></p>`:''}</article>`;
    }).join('');
    const total=Number(rows[0]?.total_count||0);
    return `${filters}${rows.length?`<div class="forum-log">${cards}</div>`:`<p>${E(t('forumReportsEmpty'))}</p>`}${pager(offset,total,next=>adminHref('reports',{status:status==='open'?'':status,offset:next||''}),t,E)}`;
  }
  async function adminLog(db,offset){
    const action=ACTION_KEY[routeParams().get('action')]?routeParams().get('action'):'';
    const type=ITEM_KEY[routeParams().get('type')]?routeParams().get('type'):'';
    const args={page_size:PAGE,page_offset:offset};
    if(action) args.filter_action=action;
    if(type) args.filter_item_type=type;
    const {data,error}=await db.rpc('wsd_atlas_admin_list_forum_moderation_log',args);
    if(error) return isForumMissing(error)?ready():failed(forumErrorKey(error));
    const rows=Array.isArray(data)?data:[];
    const actionOptions=['',...Object.keys(ACTION_KEY)].map(id=>`<option value="${id}"${action===id?' selected':''}>${E(t(id?ACTION_KEY[id]:'forumAll'))}</option>`).join('');
    const typeOptions=['','thread','reply'].map(id=>`<option value="${id}"${type===id?' selected':''}>${E(t(id?ITEM_KEY[id]:'forumAll'))}</option>`).join('');
    const filters=`<div class="forum-filters">
      <label class="field">${E(t('forumFilterAction'))}<select data-admin-filter="action">${actionOptions}</select></label>
      <label class="field">${E(t('forumFilterType'))}<select data-admin-filter="type">${typeOptions}</select></label>
    </div>`;
    const cards=rows.map(row=>{
      const snap=snapshotHtml(row.snapshot,E);
      const who=row.admin_email?E(row.admin_email):E(t('forumLogSystem'));
      return `<article class="card forum-log-item"><header><span class="tag">${E(t(ACTION_KEY[row.action]||'forumLogAutoHide'))}</span><span class="tag">${E(t(ITEM_KEY[row.item_type]||'forumLogThread'))}</span><strong>${who}</strong><time datetime="${E(row.created_at)}">${E(formatWhen(row.created_at,t))}</time></header>
        <p><span class="micro">${E(t('forumLogReason'))}</span> ${E(reasonText(row.reason,t))}</p>
        ${snap?`<details><summary>${E(t('forumLogSnapshot'))}</summary><div class="forum-snap">${snap}</div></details>`:''}
      </article>`;
    }).join('');
    const total=Number(rows[0]?.total_count||0);
    return `${filters}${rows.length?`<div class="forum-log">${cards}</div>`:`<p>${E(t('forumLogEmpty'))}</p>`}${pager(offset,total,next=>adminHref('log',{action,type,offset:next||''}),t,E)}`;
  }
}

function bindAdminFilters(root){
  const go=()=>{
    const action=root.querySelector('[data-admin-filter=action]')?.value||'';
    const type=root.querySelector('[data-admin-filter=type]')?.value||'';
    const status=root.querySelector('[data-admin-filter=status]')?.value||'';
    if(root.querySelector('[data-admin-filter=status]')) location.hash=adminHref('reports',{status:status==='open'?'':status});
    else location.hash=adminHref('log',{action,type});
  };
  root.querySelectorAll('[data-admin-filter]').forEach(select=>{select.onchange=go;});
}

async function moderateTarget(db,button,reload,t){
  button.disabled=true;
  const kind=button.dataset.moderate;
  const name=kind==='thread'?'wsd_atlas_moderate_forum_thread':'wsd_atlas_moderate_forum_reply';
  const {error}=await db.rpc(name,{target:button.dataset.id,new_status:button.dataset.status});
  if(error){if(button.isConnected) button.disabled=false;setStatus(button.closest('#app')||document,t(forumErrorKey(error)));return;}
  reload();
}
async function pinTarget(db,button,reload,t){
  button.disabled=true;
  const {error}=await db.rpc('wsd_atlas_moderate_forum_thread',{target:button.dataset.id,make_pinned:button.dataset.pin==='1'});
  if(error){if(button.isConnected) button.disabled=false;setStatus(button.closest('#app')||document,t(forumErrorKey(error)));return;}
  reload();
}
async function sendReply(db,form,threadId,reload,t){
  const button=form.querySelector('[type=submit]');
  if(button.disabled) return;
  if(spam(form)){tell(form,t('forumInvalid'));return;}
  const name=filled(form.nickname.value);
  const body=filled(form.body.value);
  if(!goodText(name,24)||!goodText(body,2000)){tell(form,t('forumReplyRequired'));return;}
  button.disabled=true;
  const args={public_name:name,target_thread:threadId,reply_body:body,guest_token:guestToken()};
  if(UUID.test(form.dataset.parent||'')) args.reply_parent=form.dataset.parent;
  if(UUID.test(form.dataset.quote||'')) args.reply_quote=form.dataset.quote;
  const {data,error}=await db.rpc('wsd_atlas_submit_forum_reply',args);
  if(!form.isConnected) return;
  if(error||!UUID.test(String(data||''))){button.disabled=false;tell(form,t(forumErrorKey(error||{code:'22023'})));return;}
  saveName(name);
  rememberOwn('reply',data);
  reload();
}
async function saveEditForm(db,form,reload,t){
  const button=form.querySelector('[type=submit]');
  if(button.disabled) return;
  const id=form.dataset.id;
  button.disabled=true;
  let error;
  if(form.dataset.editForm==='reply'){
    const body=filled(form.body.value);
    if(!goodText(body,2000)){button.disabled=false;tell(form,t('forumInvalid'));return;}
    ({error}=await db.rpc('wsd_atlas_edit_forum_reply',{target:id,reply_body:body,guest_token:guestToken()}));
  }else{
    const title=filled(form.title.value);
    const body=filled(form.body.value);
    const category=form.category.value;
    if(!goodText(title,80)||!goodText(body,4000)||!CATEGORIES.includes(category)){button.disabled=false;tell(form,t('forumInvalid'));return;}
    ({error}=await db.rpc('wsd_atlas_edit_forum_thread',{target:id,thread_title:title,thread_body:body,guest_token:guestToken(),thread_category:category}));
  }
  if(!form.isConnected) return;
  if(error){button.disabled=false;tell(form,t(forumErrorKey(error)));return;}
  reload();
}
async function sendReportForm(db,form,reload,t){
  const button=form.querySelector('[type=submit]');
  if(button.disabled) return;
  if(spam(form)){tell(form,t('forumInvalid'));return;}
  const reason=filled(form.reason.value);
  if(!goodText(reason,500)){tell(form,t('forumInvalid'));return;}
  button.disabled=true;
  const args={report_reason:reason,guest_token:guestToken()};
  if(form.dataset.reportForm==='thread') args.target_thread=form.dataset.id;
  else args.target_reply=form.dataset.id;
  const {error}=await db.rpc('wsd_atlas_submit_forum_report',args);
  if(!form.isConnected) return;
  if(error){button.disabled=false;tell(form,t(forumErrorKey(error)));return;}
  flashMessage=t('forumReportSent');
  reload();
}
async function adminDeleteForm(db,form,reload,t){
  const button=form.querySelector('[type=submit]');
  if(button.disabled) return;
  const reason=filled(form.reason.value);
  if(!goodText(reason,500)){tell(form,t('forumInvalid'));return;}
  button.disabled=true;
  const name=form.dataset.adminDelete==='thread'?'wsd_atlas_admin_delete_forum_thread':'wsd_atlas_admin_delete_forum_reply';
  const {error}=await db.rpc(name,{target:form.dataset.id,reason});
  if(!form.isConnected) return;
  if(error){button.disabled=false;tell(form,t(forumErrorKey(error)));return;}
  reload();
}
