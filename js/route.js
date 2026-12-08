// Hash links stay the in-app default. Path URLs such as /athletes/ are the
// crawlable copies generated at build time. A hash on the site root is left
// untouched so existing #athletes links keep working.
// /forum/<uuid> is not a real file. Pages serves /404.html for it, and the
// router still opens that thread from the path.
const KNOWN = new Set([
  'athletes','results','schedule','guide','admin','submissions','fans','forum',
  'privacy','terms','security','archive','archive/school','archive/alltime',
  'archive/charts','archive/timemachine','archive/ekiden','ekiden','history',
  'ekiden/hak','ekiden/izu','ekiden/zen'
]);
const FORUM_THREAD=/^forum\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CANONICAL = {
  ekiden:'archive',
  'archive/ekiden':'archive',
  history:'archive/alltime'
};

function decode(value){
  try { return decodeURIComponent(value); }
  catch { return value; }
}
function cleanPath(pathname){
  return String(pathname||'').replace(/^\/+/,'').replace(/\/index\.html$/,'').replace(/\/+$/,'');
}
function isPublicRoute(head){
  return KNOWN.has(head) || FORUM_THREAD.test(head);
}
function hashToken(){
  return location.hash.startsWith('#') ? decode(location.hash.slice(1)) : '';
}
export function routeToken(){
  const hash = hashToken();
  if(hash) return hash;
  const path = cleanPath(location.pathname);
  if(path && isPublicRoute(path)){
    const query = location.search.startsWith('?') ? location.search.slice(1) : '';
    return query ? `${path}?${query}` : path;
  }
  return 'home';
}
export function routeHead(){
  return routeToken().split('?')[0] || 'home';
}
export function routeParams(){
  const token = routeToken();
  const index = token.indexOf('?');
  return new URLSearchParams(index<0 ? '' : token.slice(index+1));
}
function publicHead(head){
  return CANONICAL[head] || head;
}
export function pathForToken(token){
  const head = publicHead(token.split('?')[0] || 'home');
  const query = token.includes('?') ? token.slice(token.indexOf('?')) : '';
  if(!head || head==='home') return '/'+query;
  return `/${head}/${query}`;
}
// When a path page is open, fold a newly chosen hash into that path so the
// address stays crawlable. Root hash URLs are not rewritten.
export function preferPathUrl(){
  const hash = hashToken();
  if(!hash) return;
  const path = cleanPath(location.pathname);
  if(!path) return;
  const head = hash.split('?')[0] || 'home';
  if(head!=='home' && !isPublicRoute(head)) return;
  const next = pathForToken(hash);
  if(location.pathname+location.search+location.hash===next) return;
  history.replaceState(history.state,'',next);
}
