import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const dir=resolve(import.meta.dirname,'..');
globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
globalThis.document={documentElement:{lang:'zh-CN'}};
const {ROSTER,FEATURED}=await import('../data/roster.js');
const {RECENT_EKIDEN}=await import('../data/recent-ekiden.js');
const {t,language,setLanguage,loadLanguage}=await import('../js/i18n.js');
// zh-Hant copy is a lazy chunk; until it loads, setLanguage('zh-Hant') is a no-op.
setLanguage('zh-Hant');
assert.equal(language(),'ja');
await loadLanguage('zh-Hant');
const {footerMailAddresses}=await import('../js/footer-contact.js');
assert.deepEqual(footerMailAddresses(),['yileshi25@gmail.com','Eileen00705@163.com']);
const {courseText,streetViewPanoUrl,streetViewEmbedUrl}=await import('../js/ekiden-course.js');
const {GMAPS_EMBED_KEY}=await import('../js/config.js');
assert.equal(language(),'ja');
const {parseTime,formatPace}=await import('../js/data.js');
assert.equal(ROSTER.length,51);
const {COMPETITIONS}=await import('../data/competition-schedule.js');
const {athleteKey}=await import('../js/athlete-names.js');
const {OFFICIAL_CLUB_ROSTER}=await import('../data/official-club-roster.js');
const rosterKeys=new Set(OFFICIAL_CLUB_ROSTER.filter(row=>row.block==='長距離').map(row=>athleteKey(row.name)));
const hakoneEntry=COMPETITIONS.find(meet=>meet.id==='hakone-2027');
const hakoneAthletes=[
 '工藤 慎作','小平 敦之','山﨑 一吹',
 '大和田 春','瀬間 元輔','山口 竣平','吉倉 ナヤブ直希',
 '鈴木 琉胤','多田 真','堀野 正太','山田 晃央',
 '上杉 敦史','新妻 遼己','本田 桜二郎','増子 陽太','若狭 奏汰'
];
assert.equal(hakoneEntry.entryStatus,'entriesAnnounced');
assert.equal(hakoneEntry.entryHeading,'scheduleRelayEntries');
assert.equal(hakoneEntry.entrySource,'https://www.hakone-ekiden.jp/topics/bfa6ff6ccc5fbed411e4d5f8f04a8d45e32d7653.html');
assert.equal(hakoneEntry.entries.length,1);
assert.equal(hakoneEntry.entries[0].title,'scheduleTeamEntry');
assert.equal(hakoneEntry.entries[0].published,'2026-12-10');
assert.equal(hakoneEntry.entries[0].source,'https://www.hakone-ekiden.jp/_assets/2026/68fa4648555752ea477a8b3387d2a1dd30f01441.pdf');
assert.deepEqual(hakoneEntry.entries[0].athletes,hakoneAthletes);
assert.ok(hakoneAthletes.every(name=>rosterKeys.has(athleteKey(name))));
assert.equal(hakoneAthletes[2].codePointAt(1),0xFA11);
const hakoneGrades=new Map([
 ['工藤 慎作',4],['小平 敦之',4],['山﨑 一吹',4],
 ['大和田 春',3],['瀬間 元輔',3],['山口 竣平',3],['吉倉 ナヤブ直希',3],
 ['鈴木 琉胤',2],['多田 真',2],['堀野 正太',2],['山田 晃央',2],
 ['上杉 敦史',1],['新妻 遼己',1],['本田 桜二郎',1],['増子 陽太',1],['若狭 奏汰',1]
]);
const rosterByKey=new Map(OFFICIAL_CLUB_ROSTER.map(row=>[athleteKey(row.name),row]));
for(const [name,grade] of hakoneGrades)assert.equal(rosterByKey.get(athleteKey(name))?.grade,grade,name);
for(const meet of COMPETITIONS){
 for(const entry of meet.entries||[]){
  for(const name of [...entry.athletes,...(entry.reserves||[])]){
   const grade=rosterByKey.get(athleteKey(name))?.grade;
   assert.ok([1,2,3,4].includes(grade),`${meet.id} ${name} grade ${grade}`);
  }
 }
}
for(const lang of ['ja','zh','zh-Hant']){
 setLanguage(lang);
 for(const year of [1,2,3,4])assert.equal(t('scheduleEntryYear',{year}),`${year}年`,lang);
}
setLanguage('ja');
assert.equal(t('first'),'1年');
setLanguage('zh');
assert.equal(t('first'),'一年级');
assert.equal(t('fourth'),'四年级');
setLanguage('zh-Hant');
assert.equal(t('first'),'一年級');
assert.equal(t('fourth'),'四年級');
setLanguage('ja');
assert.equal(new Set(ROSTER.map(x=>x.name)).size,ROSTER.length);
assert.equal(FEATURED.length,6);
assert.ok(FEATURED.every(x=>ROSTER.some(a=>a.name===x)));
assert.ok(RECENT_EKIDEN.length>=6);
assert.ok(RECENT_EKIDEN.every(r=>r.source.startsWith('https://')&&r.legs.every(l=>l.leg&&l.name&&l.time)));
assert.equal(parseTime('13:17.19'),797.19);
assert.equal(formatPace('13:20.00',5),'2:40/km');
const keys=['navHome','navAthletes','navSchedule','navResults','athleteResults','groupResults','navArchive','archiveDesc','resultCount','sectionRecords','adminTypeComparison','navEkiden','navHistory','navGuide','navAdmin','independent','adminMigration','adminTabImports','adminImportHelp','adminImportEmpty','adminSyncNotice','worldRank','adminNoAccess','adminDelete','historyFailed','notRanked','metaDescription','metaAthletesDescription','metaAthleteDescription','metaAdminDescription','supabaseUnavailable','ecOpenCourse','ecTitle','ecLead','ecApprox','ecBack','ecFull','ecStartE','ecEndE','ecClose','ecStreetView','ecStreetViewOpen','homeCourseHeading','homeCourseIzu','homeCourseZen','homeCourseHak','homeCourseLink','footerAboutBefore','footerFeedbackLink','footerAboutOr','footerAboutMid','footerCiteBefore','footerCiteAfter','footerCredit','footerUpdated','footerContact'];
const forumKeys=['forumTitle','forumIntro','forumOpen','forumAll','forumCatHak','forumCatIzu','forumCatZen','forumCatAthletes','forumCatChat','forumSortLatest','forumSortPopular','forumCompose','forumRateLimit','forumNotReady','forumNew','forumNewReply','forumPinned','forumAdminLog','forumReport','forumLike','forumDeleteBlocked','forumEditExpired','forumAlreadyReported','forumReplyRequired','forumThreadMissing','forumLogSnapshot','forumAutoHideReason'];
for(const lang of ['zh','ja','zh-Hant']){setLanguage(lang);for(const key of [...keys,...forumKeys])assert.notEqual(t(key),key,`${key} absent: ${lang}`);}
setLanguage('zh');
assert.equal(t('forumTitle'),'交流区');
assert.match(t('forumRateLimit'),/频繁/);
assert.match(t('forumNotReady'),/尚未开放/);
setLanguage('ja');
assert.equal(t('submissionTitle'),'投稿');
assert.equal(t('footerAboutOr'),'または');
assert.equal(t('footerFeedbackLink'),'フィードバックフォーム');
assert.equal(t('footerAboutMid'),'からお知らせください。');
assert.match(t('footerCiteBefore'),/引用の際は、EKIDEN ATLAS、該当ページへのリンク、元の出典を明記してください。データをまとめて引用・利用する場合は、事前にメールでご連絡ください。詳しくは /);
setLanguage('zh');
assert.equal(t('submissionTitle'),'投稿');
assert.equal(t('footerAboutOr'),'或');
assert.equal(t('footerFeedbackLink'),'反馈表单');
assert.equal(t('footerAboutMid'),'联系。');
assert.equal(t('footerCiteBefore'),'引用请注明 EKIDEN ATLAS、对应页面链接及原始出处。批量引用或使用数据，请先发邮件联系。详情请参阅 ');
setLanguage('zh-Hant');
assert.equal(t('submissionTitle'),'投稿');
assert.equal(t('footerAboutOr'),'或');
assert.equal(t('footerFeedbackLink'),'回饋表單');
assert.equal(t('footerAboutMid'),'聯絡。');
assert.equal(t('footerCiteBefore'),'引用請註明 EKIDEN ATLAS、對應頁面連結及原始出處。批次引用或使用資料，請先以電子郵件聯絡。詳情請參閱 ');
setLanguage('ja');
assert.equal(t('footerCredit'),'サイト制作・運営');
assert.match(t('footerUpdated'),/最終更新 2026-12-05/);
assert.equal(t('forumTitle'),'交流スペース');
assert.match(t('forumRateLimit'),/しばらく/);
assert.match(t('forumNotReady'),/まだ公開/);
setLanguage('zh-Hant');
assert.equal(t('forumTitle'),'交流區');
assert.match(t('forumRateLimit'),/頻繁/);
assert.match(t('forumNotReady'),/尚未開放/);
const {forumErrorKey,isForumMissing}=await import('../js/forum.js');
assert.equal(forumErrorKey({code:'54000',message:'Too many requests, please wait'}),'forumRateLimit');
assert.equal(forumErrorKey({code:'23505',message:'Already reported'}),'forumAlreadyReported');
assert.equal(forumErrorKey({code:'22023',message:'Edit window has expired'}),'forumEditExpired');
assert.equal(forumErrorKey({code:'22023',message:'Thread has replies from other people'}),'forumDeleteBlocked');
assert.equal(forumErrorKey({code:'22023',message:'Reply has replies from other people'}),'forumDeleteBlocked');
assert.equal(forumErrorKey({code:'42501',message:'not authorized'}),'forumNotAllowed');
assert.equal(forumErrorKey({code:'PGRST205',message:"Could not find the table 'public.wsd_atlas_forum_threads' in the schema cache"}),'forumNotReady');
assert.equal(isForumMissing({code:'PGRST202',message:'Could not find the function public.wsd_atlas_submit_forum_thread'}),true);
assert.equal(forumErrorKey({message:'Failed to fetch'}),'forumUnavailable');
const courseSample={zh:'箱根驿传',ja:'箱根駅伝','zh-Hant':'箱根驛傳'};
setLanguage('ja');
assert.equal(courseText(courseSample),'箱根駅伝');
assert.equal(courseText({zh:'仅中文'}),'仅中文');
setLanguage('zh-Hant');
assert.equal(courseText(courseSample),'箱根驛傳');
setLanguage('zh');
assert.equal(courseText(courseSample),'箱根驿传');
assert.equal(courseText('路线为近似'),'路线为近似');
setLanguage('zh');
assert.equal(t('homeCourseHeading'),'三大驿传路线地图');
assert.equal(t('homeCourseLink',{race:'出云驿传'}),'查看出云驿传的路线与海拔');
setLanguage('ja');
assert.equal(t('homeCourseHeading'),'三大駅伝コースマップ');
assert.equal(t('homeCourseLink',{race:'出雲駅伝'}),'出雲駅伝のコースと高低差');
setLanguage('zh-Hant');
assert.equal(t('homeCourseHeading'),'三大驛傳路線地圖');
assert.equal(t('homeCourseLink',{race:'出雲驛傳'}),'查看出雲驛傳的路線與海拔');
setLanguage('zh');
assert.equal(t('ecFull'),'全程');
assert.equal(t('ecStartE'),'起点海拔');
assert.equal(t('ecEndE'),'终点海拔');
assert.equal(t('ecClose'),'关闭');
assert.equal(t('ecStreetView'),'街景');
assert.equal(t('ecStreetViewOpen'),'在 Google 地图中打开');
setLanguage('ja');
assert.equal(t('ecFull'),'全区間');
assert.equal(t('ecStartE'),'始点標高');
assert.equal(t('ecEndE'),'終点標高');
assert.equal(t('ecClose'),'閉じる');
assert.equal(t('ecStreetView'),'ストリートビュー');
assert.equal(t('ecStreetViewOpen'),'Google マップで開く');
setLanguage('zh-Hant');
assert.equal(t('ecFull'),'全程');
assert.equal(t('ecStartE'),'起點海拔');
assert.equal(t('ecEndE'),'終點海拔');
assert.equal(t('ecClose'),'關閉');
assert.equal(t('ecStreetView'),'街景');
assert.equal(t('ecStreetViewOpen'),'在 Google 地圖中開啟');
const panoSample={lat:35.21727,lng:139.0384,heading:204};
assert.equal(streetViewPanoUrl(panoSample),'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=35.217270,139.038400&heading=204');
assert.equal(streetViewEmbedUrl(panoSample,''),'');
assert.match(GMAPS_EMBED_KEY,/^AIza[0-9A-Za-z_-]{20,}$/);
assert.equal(streetViewEmbedUrl(panoSample),`https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(GMAPS_EMBED_KEY)}&location=35.217270,139.038400&heading=204&pitch=0&fov=90`);
const appSource=readFileSync(join(dir,'js/app.js'),'utf8');
assert.match(appSource,/function renderHomeCourseEntry/);
assert.match(appSource,/schedule-athlete-grade/);
assert.match(appSource,/function entryAthleteGradeLabel\(name\)\{[\s\S]*?return t\('scheduleEntryYear',\{year:grade\}\);\n\}/);
assert.match(appSource,/entryAthleteItem\(name,entry\.orderedLegs/);
assert.match(appSource,/2026-12-10.*第103回箱根駅伝のチームエントリー/);
assert.match(appSource,/hakone-ekiden\.jp\/topics\/bfa6ff6ccc5fbed411e4d5f8f04a8d45e32d7653\.html/);
assert.match(appSource,/cancelForumRender/);
assert.match(appSource,/current==='forum'/);
assert.doesNotMatch(appSource,/fan-board\.js/);
assert.doesNotMatch(readFileSync(join(dir,'js/i18n.js'),'utf8'),/粉丝留言板|ファン掲示板/);
assert.doesNotMatch(readFileSync(join(dir,'js/i18n-zh-hant.js'),'utf8'),/粉絲留言板/);
const forumSource=readFileSync(join(dir,'js/forum.js'),'utf8');
for(const name of ['wsd_atlas_submit_forum_thread','wsd_atlas_submit_forum_reply','wsd_atlas_toggle_forum_like','wsd_atlas_forum_liked_ids','wsd_atlas_submit_forum_report','wsd_atlas_edit_forum_thread','wsd_atlas_edit_forum_reply','wsd_atlas_delete_forum_thread','wsd_atlas_delete_forum_reply','wsd_atlas_moderate_forum_thread','wsd_atlas_moderate_forum_reply','wsd_atlas_admin_delete_forum_thread','wsd_atlas_admin_delete_forum_reply','wsd_atlas_admin_list_forum_moderation_log','wsd_atlas_admin_list_forum_reports','guest_token']){
 assert.match(forumSource,new RegExp(name));
}
assert.match(appSource,/beginner\?`<div class="wrap">\$\{renderEkidenIntro\(\)\}<\/div>`:''/);
setLanguage('zh-Hant');
assert.equal(t('navResults'),'賽事成績');
assert.equal(document.documentElement.lang,'zh-Hant');
setLanguage('ja');
const paths=[];function walk(p){for(const name of readdirSync(p,{withFileTypes:true})){const q=join(p,name.name);if(name.isDirectory()){if(name.name!=='node_modules')walk(q);}else if(!q.endsWith('package-lock.json'))paths.push(q);}}walk(dir);
const sources=paths.filter(x=>/\.(?:js|html|css|svg|json)$/.test(x)).map(x=>[x,readFileSync(x,'utf8')]);
for(const [f,s] of sources){assert.ok(!/sb_secret_[A-Za-z0-9]{8}|service.role\s*[:=]|SUPABASE_SERVICE_ROLE_KEY|waseda-ac\.jp\/diary\/detail\/\d+/.test(s),`Sensitive or excluded material in ${f}`);}
assert.ok(!readFileSync(join(dir,'index.html'),'utf8').includes('<img '));
const publicPaths=sources.filter(([f])=>/^(?:index\.html|style\.css|favicon\.svg|(?:js|data|assets)\/)/.test(f.slice(dir.length+1)));
const emailAddress=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
for(const [file,content] of publicPaths){
 assert.ok(!/mailto:/i.test(content)&&!emailAddress.test(content),`Email address exposed in ${file}`);
}
for(const lang of ['zh','ja','zh-Hant']){
 setLanguage(lang);
 assert.match(t('privacyBody'),/Cloudflare Web Analytics/, `Analytics disclosure missing: ${lang}`);
}
assert.ok(readFileSync(join(dir,'sql/optional-managed-content.sql'),'utf8').includes('ENABLE ROW LEVEL SECURITY'));
const indexHtml=readFileSync(join(dir,'index.html'),'utf8');
setLanguage('ja');
assert.equal([...indexHtml.matchAll(/<meta name="description" content="([^"]*)">/g)][0][1], t('metaDescription'));
assert.match(indexHtml, /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/"/);
assert.match(indexHtml, /property="og:title"/);
assert.match(indexHtml, /property="og:description"/);
assert.match(indexHtml, /property="og:url"/);
assert.match(indexHtml, /name="twitter:card" content="summary"/);
assert.doesNotMatch(indexHtml, /<div id="app"[^>]*aria-live/);
assert.match(indexHtml, /id="route-status"[^>]*aria-live="polite"/);
function navLinks(id){
 const block=indexHtml.match(new RegExp(`<nav\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</nav>`));
 assert.ok(block, id);
 return [...block[0].matchAll(/<a\b([^>]*)>/g)].map(match=>{
  const attrs=match[1];
  return {href:/href="([^"]*)"/.exec(attrs)?.[1]||'', nav:/data-nav="([^"]*)"/.exec(attrs)?.[1]||''};
 });
}
const desktopNav=navLinks('desktop-nav');
const mobileNav=navLinks('mobile-nav');
assert.ok(desktopNav.length>=6);
for(const link of desktopNav){
 assert.equal(link.nav, link.href.replace('#',''), link.href);
 const mobile=mobileNav.find(item=>item.href===link.href);
 assert.ok(mobile, `mobile nav missing ${link.href}`);
 assert.equal(mobile.nav, link.nav);
}
assert.ok(mobileNav.some(link=>link.href==='#schedule'&&link.nav==='schedule'));
assert.ok(desktopNav.some(link=>link.href==='#forum'&&link.nav==='forum'));
assert.ok(mobileNav.some(link=>link.href==='#forum'&&link.nav==='forum'));
assert.equal(mobileNav.find(link=>link.href==='#submissions')?.nav, 'submissions');
const disclaimer=indexHtml.match(/<p class="disclaimer">[\s\S]*?<\/p>/)[0];
assert.match(disclaimer, /href="#submissions"/);
assert.match(disclaimer, /href="#feedback-form"/);
assert.match(disclaimer, /フィードバックフォーム/);
assert.doesNotMatch(disclaimer, /またはメール/);
assert.match(readFileSync(join(dir,'style.css'),'utf8'), /\.site-footer \.footer-cite[^{]*\{[^}]*font-weight:\s*700/);
const dataSource=readFileSync(join(dir,'js/data.js'),'utf8');
assert.match(dataSource, /import\(\s*['"]\.\/data-catalog\.js['"]\s*\)/);
assert.doesNotMatch(dataSource, /roster-race-audit\.js|earlier-athlete-results\.js/);
const sri='sha384-'+createHash('sha384').update(readFileSync(join(dir,'js/vendor/supabase.js'))).digest('base64');
assert.match(readFileSync(join(dir,'js/config.js'),'utf8'), new RegExp(sri.replace(/[+/]/g,'\\$&')));
const built=spawnSync(process.execPath,['scripts/build-site.mjs'],{cwd:dir,encoding:'utf8'});
assert.equal(built.status,0,built.stderr||built.stdout);
const distIndex=readFileSync(join(dir,'dist/index.html'),'utf8');
const version=/js\/app\.js\?v=([0-9a-f]{12})/.exec(distIndex);
assert.ok(version, distIndex.slice(0,500));
// Every cache key is the file's own content hash, not one global build id.
const fileKey=file=>createHash('sha256').update(readFileSync(join(dir,'dist',file))).digest('hex').slice(0,12);
assert.equal(version[1],fileKey('js/app.js'));
assert.match(distIndex,new RegExp(`src="js/ekiden-race-dialog\\.js\\?v=${fileKey('js/ekiden-race-dialog.js')}"`));
assert.match(distIndex,new RegExp(`href="style\\.css\\?v=${fileKey('style.css')}"`));
assert.match(readFileSync(join(dir,'dist/style.css'),'utf8'),new RegExp(`allura-liene\\.woff2\\?v=${fileKey('assets/fonts/allura-liene.woff2')}`));
// JS is bundled and minified; lazy features are separate chunks.
const distJs=readdirSync(join(dir,'dist/js')).filter(name=>name.endsWith('.js'));
const chunk=prefix=>{const name=distJs.find(file=>new RegExp(`^${prefix}-[A-Z0-9]+\\.js$`).test(file));assert.ok(name,`missing ${prefix} chunk`);return name;};
const distApp=readFileSync(join(dir,'dist/js/app.js'),'utf8');
for(const lazy of ['data-catalog','ekiden-course','forum','i18n-zh-hant','ai-assistant'])assert.match(distApp+distJs.filter(name=>name.startsWith('chunk-')).map(name=>readFileSync(join(dir,'dist/js',name),'utf8')).join(''),new RegExp(`import\\(["']\\./${chunk(lazy)}["']\\)`),lazy);
assert.ok(!distJs.includes('route.js')&&!distJs.includes('forum.js')&&!distJs.includes('i18n-zh-hant.js')&&!distJs.includes('ai-assistant.js')&&!distJs.includes('ai-assistant-core.js'),'source modules should be bundled');
assert.doesNotMatch(appSource,/from '\.\/forum\.js'/);
assert.doesNotMatch(appSource,/from '\.\/ai-assistant(?:-core)?\.js'/);
assert.doesNotMatch(readFileSync(join(dir,'js/i18n.js'),'utf8'),/from '\.\/i18n-zh-hant\.js'/);
// data/ modules stay separate files keyed by their own hash, including data-to-data imports.
assert.match(distApp,new RegExp(`\\.\\./data/roster\\.js\\?v=${fileKey('data/roster.js')}`));
assert.match(readFileSync(join(dir,'dist/js',chunk('data-catalog')),'utf8'),new RegExp(`roster-race-audit\\.js\\?v=${fileKey('data/roster-race-audit.js')}`));
assert.match(readFileSync(join(dir,'dist/data/roster.js'),'utf8'),new RegExp(`roster-verified-profiles\\.js\\?v=${fileKey('data/roster-verified-profiles.js')}`));
// Runtime-fetched files (course JSON, archive JSON, vendored SDK) carry their own keys too.
const distAll=distJs.map(name=>readFileSync(join(dir,'dist/js',name),'utf8')).join('\n');
for(const file of ['data/ekiden-course-hak.json','data/ekiden-course-izu.json','data/ekiden-course-zen.json','data/official-records.json','js/vendor/supabase.js'])assert.ok(distAll.includes(`"${file}":"${fileKey(file)}"`),file);
const athletesPage=readFileSync(join(dir,'dist/athletes/index.html'),'utf8');
assert.match(athletesPage, /<base href="\/">/);
assert.match(athletesPage, /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/athletes\/"/);
assert.match(athletesPage, /選手一覧 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/schedule/index.html'),'utf8'), /大会予定 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/admin/index.html'),'utf8'), /noindex,nofollow/);
const sitemap=readFileSync(join(dir,'dist/sitemap.xml'),'utf8');
assert.match(readFileSync(join(dir,'dist/forum/index.html'),'utf8'), /交流スペース \| EKIDEN ATLAS/);
const hakPage=readFileSync(join(dir,'dist/ekiden/hak/index.html'),'utf8');
assert.match(hakPage, /箱根駅伝：コースと高低差 \| EKIDEN ATLAS/);
assert.match(hakPage, /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/ekiden\/hak\/"/);
assert.match(hakPage, /<base href="\/">/);
assert.match(hakPage, /href="style\.css\?v=/);
assert.match(hakPage, /src="js\/app\.js\?v=/);
assert.match(readFileSync(join(dir,'dist/ekiden/izu/index.html'),'utf8'), /出雲駅伝：コースと高低差 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/ekiden/zen/index.html'),'utf8'), /全日本大学駅伝：コースと高低差 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/js/app.js'),'utf8'), /base:['"]\.['"]/);
for(const shell of ['results','archive','archive/school','archive/alltime','archive/charts','archive/timemachine','archive/ekiden','guide','submissions','fans','privacy','terms','security','ekiden','history']){
 const html=readFileSync(join(dir,'dist',shell,'index.html'),'utf8');
 assert.match(html, /<base href="\/">/, shell);
 assert.match(html, /src="js\/app\.js\?v=/, shell);
}
assert.match(readFileSync(join(dir,'dist/ekiden/index.html'),'utf8'), /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/archive\/"/);
assert.match(readFileSync(join(dir,'dist/history/index.html'),'utf8'), /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/archive\/alltime\/"/);
const notFound=readFileSync(join(dir,'dist/404.html'),'utf8');
assert.match(notFound, /<base href="\/">/);
assert.match(notFound, /noindex,nofollow/);
assert.match(notFound, /src="js\/app\.js\?v=/);
assert.doesNotMatch(readFileSync(join(dir,'dist/index.html'),'utf8'), /<base /);
for(const path of ['https://ekiden-atlas.github.io/','https://ekiden-atlas.github.io/athletes/','https://ekiden-atlas.github.io/schedule/','https://ekiden-atlas.github.io/archive/school/','https://ekiden-atlas.github.io/privacy/','https://ekiden-atlas.github.io/forum/','https://ekiden-atlas.github.io/ekiden/hak/','https://ekiden-atlas.github.io/ekiden/izu/','https://ekiden-atlas.github.io/ekiden/zen/']){
 assert.ok(sitemap.includes(`<loc>${path}</loc>`), path);
}
assert.doesNotMatch(sitemap, /\/admin\//);
assert.doesNotMatch(sitemap, /404\.html/);
assert.doesNotMatch(sitemap, /\/history\//);
const listing=readFileSync(join(dir,'pages-artifact-listing.txt'),'utf8');
for(const file of ['404.html','forum/index.html','ekiden/hak/index.html','ekiden/izu/index.html','ekiden/zen/index.html','history/index.html','js/app.js','style.css']){
 assert.match(listing, new RegExp(`OK  ${file.replaceAll('/','\\/')}`), file);
}
const {pathForToken,preferPathUrl,routeHead,routeParams,routeToken}=await import('../js/route.js');
function at(url){
 globalThis.location={pathname:url.pathname||'/',search:url.search||'',hash:url.hash||''};
 globalThis.history={url:null,state:null,replaceState(state,_title,next){this.state=state;this.url=next;}};
}
at({hash:'#forum'});
assert.equal(routeToken(),'forum');
assert.equal(pathForToken('forum'),'/forum/');
preferPathUrl();
assert.equal(history.url,null);
at({pathname:'/ekiden/hak/',hash:'#forum'});
assert.equal(routeToken(),'forum');
preferPathUrl();
assert.equal(history.url,'/forum/');
at({pathname:'/athletes/',hash:'#forum/11111111-2222-4333-8444-555555555555'});
preferPathUrl();
assert.equal(history.url,'/forum/11111111-2222-4333-8444-555555555555/');
at({pathname:'/forum/11111111-2222-4333-8444-555555555555/'});
assert.equal(routeHead(),'forum/11111111-2222-4333-8444-555555555555');
at({pathname:'/athletes/',search:'?name=%E5%B1%B1%E7%94%B0'});
assert.equal(routeParams().get('name'),'山田');
at({pathname:'/ekiden/hak/',hash:'#ekiden/izu?leg=2'});
preferPathUrl();
assert.equal(history.url,'/ekiden/izu/?leg=2');
at({pathname:'/history/'});
assert.equal(routeToken(),'history');
assert.equal(pathForToken('history'),'/archive/alltime/');
at({pathname:'/ekiden/'});
assert.equal(routeToken(),'ekiden');
assert.equal(pathForToken('ekiden'),'/archive/');
at({pathname:'/archive/ekiden/'});
assert.equal(routeToken(),'archive/ekiden');
at({pathname:'/no-such-page/'});
assert.equal(routeToken(),'home');
at({pathname:'/forum/',hash:'#home'});
preferPathUrl();
assert.equal(history.url,'/');
const robots=readFileSync(join(dir,'dist/robots.txt'),'utf8');
assert.match(robots, /Disallow: \/admin\//);
assert.match(robots, /Sitemap: https:\/\/ekiden-atlas\.github\.io\/sitemap\.xml/);
console.log('PASS: roster, races, bilingual essentials, time parsing, no secrets or copied media, RLS migration present.');
{const r=spawnSync(process.execPath,['tests/recent-updates.mjs'],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,r.stderr||r.stdout);}
{const r=spawnSync(process.execPath,['tests/ai-assistant.mjs'],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,r.stderr||r.stdout);}

