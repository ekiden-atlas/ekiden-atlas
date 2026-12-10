import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root=new URL('../',import.meta.url),out=new URL('../dist/',import.meta.url);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
// Source JS is bundled below; only the vendored SDK is copied as-is.
for(const file of ['index.html','style.css','favicon.svg','.nojekyll','js/vendor','data','assets']){
 await cp(new URL(file,root),new URL(file,out),{recursive:true});
}
for(const file of ['js/ekiden-course.js','data/ekiden-course-hak.json','data/ekiden-course-izu.json','data/ekiden-course-zen.json']){
 await readFile(new URL(file,root));
}
const analyticsToken=process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN?.trim();
if(analyticsToken){
 if(!/^[a-f0-9]{32}$/i.test(analyticsToken))throw new Error('Expected a Cloudflare Web Analytics site token.');
 const index=new URL('index.html',out);
 const html=await readFile(index,'utf8');
 const beacon=`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${analyticsToken}"}'></script>`;
 await writeFile(index,html.replace('</body>',`${beacon}\n</body>`));
}

// Each file gets its own content-hash cache key (?v=), so a deploy only
// invalidates the files that actually changed.
// Homepage "最近更新" feed, derived from the official-import logs (never hand-written).
const {writeRecentUpdates}=await import('./lib/recent-updates.mjs');
await writeRecentUpdates(new URL('data/recent-updates.js',out));
const versions=await versionStaticFiles();
await bundleScripts(versions);
await versionStylesheet(versions);
for(const file of ['js/app.js','js/ekiden-race-dialog.js','favicon.svg'])versions[file]=hashOf(await readFile(new URL(file,out)));
const buildId=await contentHash(out);
await bustHtmlFile(new URL('index.html',out),versions);

globalThis.localStorage={getItem:()=>null,setItem:()=>{}};
globalThis.document={documentElement:{lang:'ja'}};
const {setLanguage,t}=await import('../js/i18n.js');
const {describeRoute}=await import('../js/seo.js');
setLanguage('ja');

const shellRoutes=[
 {head:'home'},
 {head:'athletes'},
 {head:'results'},
 {head:'schedule'},
 {head:'archive'},
 {head:'archive/school'},
 {head:'archive/alltime'},
 {head:'archive/charts'},
 {head:'archive/timemachine'},
 {head:'guide'},
 {head:'submissions'},
 {head:'fans'},
 {head:'forum'},
 {head:'privacy'},
 {head:'terms'},
 {head:'security'},
 {head:'admin'},
 {head:'ekiden/hak'},
 {head:'ekiden/izu'},
 {head:'ekiden/zen'}
];
const homeHtml=await readFile(new URL('index.html',out),'utf8');
for(const route of shellRoutes) await writeShell(route.head,route.head!=='home');
// Aliases are real files too. Metadata still points at the canonical path.
for(const head of ['ekiden','archive/ekiden','history']) await writeShell(head,true);
let notFound=stampRoute(homeHtml,describeRoute('home'),true);
const indexRobots='<meta name="robots" content="index,follow">';
if(!notFound.includes(indexRobots)) throw new Error('404.html could not find the index robots tag.');
notFound=notFound.replace(indexRobots,'<meta name="robots" content="noindex,nofollow">');
assertDocumentBase(notFound,'404.html');
await writeFile(new URL('404.html',out),notFound);

const indexed=shellRoutes.filter(route=>route.head!=='admin'&&route.head!=='fans').map(route=>describeRoute(route.head));
const today=new Date().toISOString().slice(0,10);
const sitemap=`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexed.map(page=>`  <url><loc>${escapeXml(page.canonical)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`;
await writeFile(new URL('sitemap.xml',out),sitemap);
await writeFile(new URL('robots.txt',out),`User-agent: *
Allow: /
Disallow: /admin/

Sitemap: https://ekiden-atlas.github.io/sitemap.xml
`);
if(t('metaDescription')!==describeRoute('home').description)throw new Error('Home description drifted from i18n.');
const REQUIRED_ARTIFACT_FILES=[
 'index.html','404.html','style.css','favicon.svg','.nojekyll','robots.txt','sitemap.xml',
 'js/app.js','js/ekiden-race-dialog.js','js/vendor/supabase.js',
 'data/ekiden-course-hak.json','data/ekiden-course-izu.json','data/ekiden-course-zen.json',
 'assets/fonts/allura-liene.woff2',
 'athletes/index.html','schedule/index.html','results/index.html',
 'archive/index.html','archive/school/index.html','archive/alltime/index.html','archive/charts/index.html','archive/ekiden/index.html',
 'guide/index.html','submissions/index.html','fans/index.html','forum/index.html',
 'privacy/index.html','terms/index.html','security/index.html','admin/index.html',
 'ekiden/index.html','ekiden/hak/index.html','ekiden/izu/index.html','ekiden/zen/index.html','history/index.html'
];
const listing=await writeArtifactListing(buildId);
console.log(`Prepared dist/ (${buildId}): cache-busted modules, route shells, 404.html, robots.txt and sitemap.xml.`);
console.log(listing.split('\n').slice(0,8).join('\n'));

async function contentHash(directory){
 const hash=createHash('sha256');
 for(const file of (await filesUnder(directory.pathname)).sort()){
  hash.update(file);
  hash.update(await readFile(file));
 }
 return hash.digest('hex').slice(0,12);
}
async function filesUnder(directory, acc=[]){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const path=join(directory,entry.name);
  if(entry.isDirectory())await filesUnder(path,acc);
  else acc.push(path);
 }
 return acc;
}
function hashOf(buffer){return createHash('sha256').update(buffer).digest('hex').slice(0,12);}
// data/*.js modules may import each other; hash each one after its own imports carry their keys.
async function versionStaticFiles(){
 const versions={};
 const dataDir=new URL('data/',out);
 const pending=new Map();
 async function versionData(name){
  if(!pending.has(name))pending.set(name,(async()=>{
   const file=new URL(name,dataDir);
   if(name.endsWith('.js')){
    const code=await readFile(file,'utf8');
    const specs=[...code.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])\.\/([^'"?]+\.js)\1/g)].map(match=>match[2]);
    const keys=Object.fromEntries(await Promise.all(specs.map(async spec=>[spec,await versionData(spec)])));
    const next=code.replace(/(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])\.\/([^'"?]+\.js)\2/g,(full,prefix,quote,spec)=>`${prefix}${quote}./${spec}?v=${keys[spec]}${quote}`);
    if(next!==code)await writeFile(file,next);
    return hashOf(next);
   }
   return hashOf(await readFile(file));
  })());
  return pending.get(name);
 }
 for(const entry of await readdir(dataDir,{withFileTypes:true})){
  if(entry.isDirectory())continue; // e.g. data/import-logs JSON audit trails
  versions[`data/${entry.name}`]=await versionData(entry.name);
 }
 for(const file of await filesUnder(fileURLToPath(new URL('js/vendor/',out))))versions[relative(fileURLToPath(out),file).replaceAll('\\','/')]=hashOf(await readFile(file));
 for(const file of await filesUnder(fileURLToPath(new URL('assets/',out))))versions[relative(fileURLToPath(out),file).replaceAll('\\','/')]=hashOf(await readFile(file));
 return versions;
}
// Bundle and minify the app. Dynamic imports stay separate chunks (catalog, course map,
// forum, zh-Hant copy). data/*.js stay their own files with their own cache keys.
async function bundleScripts(versions){
 const dataModules={
  name:'versioned-data-modules',
  setup(api){
   api.onResolve({filter:/^\.\.\/data\/[^?]+\.js$/},args=>{
    const name=args.path.slice('../'.length);
    if(!versions[name])throw new Error(`No cache key for ${name}`);
    return {path:`../${name}?v=${versions[name]}`,external:true};
   });
  }
 };
 await build({
  entryPoints:[fileURLToPath(new URL('js/app.js',root)),fileURLToPath(new URL('js/ekiden-race-dialog.js',root))],
  outdir:fileURLToPath(new URL('js/',out)),
  entryNames:'[name]',
  // Chunks sit next to the entries, so import.meta.url-relative paths (../data/, ./vendor/) still resolve.
  chunkNames:'[name]-[hash]',
  bundle:true,splitting:true,format:'esm',minify:true,target:'es2022',
  legalComments:'none',logLevel:'warning',
  // Only files fetched by URL at runtime need the map; module imports carry their key in the specifier.
  define:{__ASSET_VERSIONS__:JSON.stringify(Object.fromEntries(Object.entries(versions).filter(([file])=>/^data\/.+\.json$|^js\/vendor\/.+\.js$|^assets\/landmarks\/.+\.webp$/.test(file))))},
  plugins:[dataModules]
 });
}
async function versionStylesheet(versions){
 const file=new URL('style.css',out);
 const css=await readFile(file,'utf8');
 const next=css.replace(/url\((['"]?)([^'")]+)\1\)/g,(full,quote,url)=>{
  if(url.startsWith('data:')||url.includes('?v='))return full;
  const key=versions[url];
  if(!key)throw new Error(`style.css references ${url} without a cache key`);
  return `url(${quote}${url}?v=${key}${quote})`;
 });
 await writeFile(file,next);
 versions['style.css']=hashOf(next);
}
async function bustHtmlFile(file,versions){
 const html=await readFile(file,'utf8');
 await writeFile(file,html.replace(/(src|href)="((?:js|data|assets)\/[^"]+|style\.css|favicon\.svg)"/g,(full,attr,url)=>{
  if(url.includes('?v='))return full;
  if(!versions[url])throw new Error(`index.html references ${url} without a cache key`);
  return `${attr}="${url}?v=${versions[url]}"`;
 }));
}
async function writeShell(head,nested){
 const described=describeRoute(head);
 const html=stampRoute(homeHtml,described,nested);
 const directory=nested?new URL(`${head}/`,out):out;
 await mkdir(directory,{recursive:true});
 await writeFile(new URL('index.html',directory),html);
 if(nested)assertDocumentBase(html,`${head}/index.html`);
}
function assertDocumentBase(html,label){
 if(!html.includes('<base href="/">')) throw new Error(`${label} is missing <base href="/">`);
 if(!/href="style\.css(?:\?v=[0-9a-f]+)?"/.test(html)) throw new Error(`${label} stylesheet is not a root-relative style.css URL`);
 if(!/src="js\/app\.js(?:\?v=[0-9a-f]+)?"/.test(html)) throw new Error(`${label} module is not a root-relative js/app.js URL`);
}
async function writeArtifactListing(buildId){
 const files=(await filesUnder(out.pathname)).map(file=>file.slice(out.pathname.length).replaceAll('\\','/')).sort();
 const missing=REQUIRED_ARTIFACT_FILES.filter(file=>!files.includes(file));
 if(missing.length) throw new Error(`Pages artifact is missing ${missing.join(', ')}`);
 for(const chunk of [/^js\/ekiden-course-[A-Z0-9]+\.js$/,/^js\/forum-[A-Z0-9]+\.js$/,/^js\/i18n-zh-hant-[A-Z0-9]+\.js$/,/^js\/data-catalog-[A-Z0-9]+\.js$/,/^js\/ai-assistant-[A-Z0-9]+\.js$/]){
  if(!files.some(file=>chunk.test(file)))throw new Error(`Pages artifact is missing a lazy chunk matching ${chunk}`);
 }
 const listing=`EKIDEN ATLAS Pages artifact
Build id: ${buildId}
Generated by scripts/build-site.mjs. Not published as a web page.

Static routes are real index.html files, so GitHub Pages returns 200.
/forum/<uuid> has no file; 404.html is the SPA fallback and returns 404 with the app.
Nested HTML includes <base href="/">, so style.css, favicon.svg and js/ resolve at the site root.
JS is bundled and minified by esbuild; lazy chunks sit beside js/app.js. Course JSON still uses the module base '.' against import.meta.url, not the document URL.
Every js/, data/, assets/ and style.css URL carries its own content hash (?v=).

Required files (${REQUIRED_ARTIFACT_FILES.length}):
${REQUIRED_ARTIFACT_FILES.map(file=>`OK  ${file}`).join('\n')}

All files (${files.length}):
${files.join('\n')}
`;
 await writeFile(new URL('../pages-artifact-listing.txt',out),listing);
 return listing;
}
function stampRoute(html,described,nested){
 let next=html;
 if(nested&&!next.includes('<base '))next=next.replace('<head>','<head>\n<base href="/">');
 next=next.replace(/<title>[^<]*<\/title>/,`<title>${escapeHtml(described.title)}</title>`);
 next=replaceMeta(next,'name','description',described.description);
 next=replaceMeta(next,'name','robots',described.robots);
 next=replaceMeta(next,'property','og:title',described.title);
 next=replaceMeta(next,'property','og:description',described.description);
 next=replaceMeta(next,'property','og:url',described.canonical);
 next=replaceMeta(next,'name','twitter:title',described.title);
 next=replaceMeta(next,'name','twitter:description',described.description);
 if(next.includes('rel="canonical"'))next=next.replace(/<link rel="canonical" href="[^"]*">/,`<link rel="canonical" href="${escapeAttr(described.canonical)}">`);
 else next=next.replace('</head>',`<link rel="canonical" href="${escapeAttr(described.canonical)}">\n</head>`);
 return next;
}
function replaceMeta(html,attr,key,content){
 const pattern=new RegExp(`<meta ${attr}="${key}" content="[^"]*">`);
 const tag=`<meta ${attr}="${key}" content="${escapeAttr(content)}">`;
 return pattern.test(html)?html.replace(pattern,tag):html.replace('</head>',`${tag}\n</head>`);
}
function escapeHtml(value){return String(value).replace(/[&<>]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[char]));}
function escapeAttr(value){return escapeHtml(value).replace(/"/g,'&quot;');}
function escapeXml(value){return escapeAttr(value);}
