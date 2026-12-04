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
const {t,language,setLanguage}=await import('../js/i18n.js');
assert.equal(language(),'ja');
const {parseTime,formatPace}=await import('../js/data.js');
assert.equal(ROSTER.length,51);
assert.equal(new Set(ROSTER.map(x=>x.name)).size,ROSTER.length);
assert.equal(FEATURED.length,6);
assert.ok(FEATURED.every(x=>ROSTER.some(a=>a.name===x)));
assert.ok(RECENT_EKIDEN.length>=6);
assert.ok(RECENT_EKIDEN.every(r=>r.source.startsWith('https://')&&r.legs.every(l=>l.leg&&l.name&&l.time)));
assert.equal(parseTime('13:17.19'),797.19);
assert.equal(formatPace('13:20.00',5),'2:40/km');
const keys=['navHome','navAthletes','navSchedule','navResults','athleteResults','groupResults','navArchive','archiveDesc','resultCount','sectionRecords','adminTypeComparison','navEkiden','navHistory','navGuide','navAdmin','independent','adminMigration','adminSyncNotice','worldRank','adminNoAccess','adminDelete','historyFailed','notRanked','metaDescription','metaAthletesDescription','metaAthleteDescription','metaAdminDescription','supabaseUnavailable','ecOpenCourse','ecTitle','ecLead','ecApprox','ecBack','ecFull','ecStartE','ecEndE','ecClose','homeCourseHeading','homeCourseIzu','homeCourseZen','homeCourseHak','homeCourseLink'];
for(const lang of ['zh','ja','zh-Hant']){setLanguage(lang);for(const key of keys)assert.notEqual(t(key),key,`${key} absent: ${lang}`);}
setLanguage('zh');
assert.equal(t('homeCourseHeading'),'三大驿传路线');
assert.equal(t('homeCourseLink',{race:'出云驿传'}),'查看出云驿传的路线与海拔');
setLanguage('ja');
assert.equal(t('homeCourseHeading'),'三大駅伝のコース');
assert.equal(t('homeCourseLink',{race:'出雲駅伝'}),'出雲駅伝のコースと高低差');
setLanguage('zh-Hant');
assert.equal(t('homeCourseHeading'),'三大驛傳路線');
assert.equal(t('homeCourseLink',{race:'出雲驛傳'}),'查看出雲驛傳的路線與海拔');
setLanguage('zh');
assert.equal(t('ecFull'),'全程');
assert.equal(t('ecStartE'),'起点海拔');
assert.equal(t('ecEndE'),'终点海拔');
assert.equal(t('ecClose'),'关闭');
setLanguage('ja');
assert.equal(t('ecFull'),'全区間');
assert.equal(t('ecStartE'),'始点標高');
assert.equal(t('ecEndE'),'終点標高');
assert.equal(t('ecClose'),'閉じる');
setLanguage('zh-Hant');
assert.equal(t('ecFull'),'全程');
assert.equal(t('ecStartE'),'起點海拔');
assert.equal(t('ecEndE'),'終點海拔');
assert.equal(t('ecClose'),'關閉');
const appSource=readFileSync(join(dir,'js/app.js'),'utf8');
assert.match(appSource,/function renderHomeCourseEntry/);
assert.match(appSource,/beginner\?`<div class="wrap">\$\{renderEkidenIntro\(\)\}<\/div>`:''/);
setLanguage('zh-Hant');
assert.equal(t('navResults'),'賽事成績');
assert.equal(document.documentElement.lang,'zh-Hant');
setLanguage('ja');
const paths=[];function walk(p){for(const name of readdirSync(p,{withFileTypes:true})){const q=join(p,name.name);if(name.isDirectory())walk(q);else if(!q.endsWith('package-lock.json'))paths.push(q);}}walk(dir);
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
assert.equal(mobileNav.find(link=>link.href==='#submissions')?.nav, 'submissions');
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
assert.match(readFileSync(join(dir,'dist/js/app.js'),'utf8'), new RegExp(`\\./data\\.js\\?v=${version[1]}`));
assert.match(readFileSync(join(dir,'dist/js/data.js'),'utf8'), new RegExp(`\\./data-catalog\\.js\\?v=${version[1]}`));
assert.match(readFileSync(join(dir,'dist/js/data-catalog.js'),'utf8'), new RegExp(`roster-race-audit\\.js\\?v=${version[1]}`));
assert.match(readFileSync(join(dir,'dist/js/app.js'),'utf8'), new RegExp(`\\./ekiden-course\\.js\\?v=${version[1]}`));
assert.match(readFileSync(join(dir,'dist/js/ekiden-course.js'),'utf8'), /import\.meta\.url\)\.search/);
const athletesPage=readFileSync(join(dir,'dist/athletes/index.html'),'utf8');
assert.match(athletesPage, /<base href="\/">/);
assert.match(athletesPage, /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/athletes\/"/);
assert.match(athletesPage, /選手一覧 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/schedule/index.html'),'utf8'), /大会予定 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/admin/index.html'),'utf8'), /noindex,nofollow/);
const sitemap=readFileSync(join(dir,'dist/sitemap.xml'),'utf8');
assert.match(readFileSync(join(dir,'dist/ekiden/hak/index.html'),'utf8'), /箱根駅伝：コースと高低差 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/ekiden/hak/index.html'),'utf8'), /rel="canonical" href="https:\/\/ekiden-atlas\.github\.io\/ekiden\/hak\/"/);
assert.match(readFileSync(join(dir,'dist/ekiden/izu/index.html'),'utf8'), /出雲駅伝：コースと高低差 \| EKIDEN ATLAS/);
assert.match(readFileSync(join(dir,'dist/ekiden/zen/index.html'),'utf8'), /全日本大学駅伝：コースと高低差 \| EKIDEN ATLAS/);
for(const path of ['https://ekiden-atlas.github.io/','https://ekiden-atlas.github.io/athletes/','https://ekiden-atlas.github.io/schedule/','https://ekiden-atlas.github.io/archive/school/','https://ekiden-atlas.github.io/privacy/','https://ekiden-atlas.github.io/ekiden/hak/','https://ekiden-atlas.github.io/ekiden/izu/','https://ekiden-atlas.github.io/ekiden/zen/']){
 assert.ok(sitemap.includes(`<loc>${path}</loc>`), path);
}
assert.doesNotMatch(sitemap, /\/admin\//);
const robots=readFileSync(join(dir,'dist/robots.txt'),'utf8');
assert.match(robots, /Disallow: \/admin\//);
assert.match(robots, /Sitemap: https:\/\/ekiden-atlas\.github\.io\/sitemap\.xml/);
console.log('PASS: roster, races, bilingual essentials, time parsing, no secrets or copied media, RLS migration present.');
