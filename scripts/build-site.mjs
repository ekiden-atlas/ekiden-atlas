import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const root=new URL('../',import.meta.url),out=new URL('../dist/',import.meta.url);
await mkdir(out,{recursive:true});
for(const file of ['index.html','style.css','favicon.svg','.nojekyll','js','data','assets']){
 await cp(new URL(file,root),new URL(file,out),{recursive:true});
}
for(const file of ['js/ekiden-course.js','data/ekiden-course-hak.json','data/ekiden-course-izu.json','data/ekiden-course-zen.json']){
 await readFile(new URL(file,out));
}
const analyticsToken=process.env.CLOUDFLARE_WEB_ANALYTICS_TOKEN?.trim();
if(analyticsToken){
 if(!/^[a-f0-9]{32}$/i.test(analyticsToken))throw new Error('Expected a Cloudflare Web Analytics site token.');
 const index=new URL('index.html',out);
 const html=await readFile(index,'utf8');
 const beacon=`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${analyticsToken}"}'></script>`;
 await writeFile(index,html.replace('</body>',`${beacon}\n</body>`));
}

const buildId=await contentHash(out);
await rewriteTree(out,buildId);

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
 'js/app.js','js/route.js','js/ekiden-course.js',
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
async function rewriteTree(directory,id){
 for(const file of await filesUnder(directory.pathname)){
  if(file.endsWith('.js')){
   const code=await readFile(file,'utf8');
   await writeFile(file,code.replace(
    /(?<prefix>\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(?<q>['"])(?<spec>\.\.?\/[^'"]+?)\k<q>/g,
    (full,prefix,quote,spec)=>spec.includes('?v=')?full:`${prefix}${quote}${spec}?v=${id}${quote}`
   ));
  }else if(file.endsWith('.css')){
   const css=await readFile(file,'utf8');
   await writeFile(file,css.replace(/url\((['"]?)([^'")]+)\1\)/g,(full,quote,url)=>{
    if(url.startsWith('data:')||url.includes('?v='))return full;
    return `url(${quote}${url}?v=${id}${quote})`;
   }));
  }else if(file.endsWith('.html')){
   const html=await readFile(file,'utf8');
   await writeFile(file,bustHtml(html,id));
  }
 }
}
function bustHtml(html,id){
 return html.replace(/(src|href)="((?:js|data|assets)\/[^"]+|style\.css|favicon\.svg)"/g,(full,attr,url)=>{
  if(url.includes('?v='))return full;
  return `${attr}="${url}?v=${id}"`;
 });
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
 const listing=`EKIDEN ATLAS Pages artifact
Build id: ${buildId}
Generated by scripts/build-site.mjs. Not published as a web page.

Static routes are real index.html files, so GitHub Pages returns 200.
/forum/<uuid> has no file; 404.html is the SPA fallback and returns 404 with the app.
Nested HTML includes <base href="/">, so style.css, favicon.svg and js/ resolve at the site root.
Course JSON still uses the module base '.' against import.meta.url, not the document URL.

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
