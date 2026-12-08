import {t,language,languageTag} from './i18n.js';
import {canonicalAthleteName} from './athlete-names.js';

export const SITE_ORIGIN = 'https://ekiden-atlas.github.io';

const LOCALES = {ja:'ja_JP',zh:'zh_CN','zh-Hant':'zh_TW'};
const ARCHIVE = {
  archive:['navArchive','archiveDesc','/archive/'],
  'archive/ekiden':['navEkiden','archiveDesc','/archive/'],
  ekiden:['navEkiden','archiveDesc','/archive/'],
  'archive/school':['schoolRecords','archiveDesc','/archive/school/'],
  'archive/alltime':['allTime','archiveDesc','/archive/alltime/'],
  history:['allTime','archiveDesc','/archive/alltime/'],
  'archive/charts':['archiveCharts','archiveChartsDesc','/archive/charts/'],
  'archive/timemachine':['timeMachineTitle','timeMachineDesc','/archive/timemachine/']
};
const PAGES = {
  athletes:['navAthletes','metaAthletesDescription','/athletes/'],
  results:['navResults','resultsDesc','/results/'],
  schedule:['navSchedule','scheduleDescription','/schedule/'],
  guide:['navGuide','guideIntro','/guide/'],
  submissions:['submissionTitle','submissionIntro','/submissions/'],
  fans:['forumTitle','forumIntro','/fans/'],
  forum:['forumTitle','forumIntro','/forum/'],
  privacy:['privacyTitle','privacyIntro','/privacy/'],
  terms:['termsTitle','termsIntro','/terms/'],
  security:['securityTitle','securityIntro','/security/'],
  admin:['navAdmin','metaAdminDescription','/admin/']
};
const COURSE_FACTS={
  hak:['introHak',10,'217.1'],
  izu:['introIzu',6,'45.1'],
  zen:['introZen',8,'106.8']
};

function withQuery(pathname, params, keys){
  const query = new URLSearchParams();
  for(const key of keys){
    const value = params.get(key);
    if(value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `${pathname}?${text}` : pathname;
}

export function describeRoute(head, params=new URLSearchParams(), extras={}){
  const name = params.get('name')?.trim() || '';
  let title = `EKIDEN ATLAS | ${t('site')}`;
  let description = t('metaDescription');
  let pathname = '/';
  let robots = 'index,follow';
  if(head==='athletes' && name){
    const displayName = canonicalAthleteName(name);
    title = `${displayName} | EKIDEN ATLAS`;
    description = t('metaAthleteDescription',{name:displayName});
    pathname = withQuery('/athletes/', params, ['name']);
  }else if(ARCHIVE[head]){
    const [titleKey, descriptionKey, path] = ARCHIVE[head];
    title = `${t(titleKey)} | EKIDEN ATLAS`;
    description = t(descriptionKey);
    pathname = path;
  }else if(PAGES[head] || /^forum\/[0-9a-f-]{36}$/i.test(head||'')){
    const thread=/^forum\//.test(head||'');
    const [titleKey, descriptionKey, path] = PAGES[head] || PAGES.forum;
    const threadTitle=extras.threadTitle?.trim();
    title = thread && threadTitle ? `${threadTitle} | EKIDEN ATLAS` : extras.meetTitle && head==='schedule' ? `${extras.meetTitle} | EKIDEN ATLAS` : `${t(titleKey)} | EKIDEN ATLAS`;
    description = t(descriptionKey);
    pathname = head==='schedule' ? withQuery(path, params, ['meet']) : path;
    if(head==='admin' || (params.has('admin') && (head==='forum'||head==='fans'||thread)) || (head==='fans'&&params.has('review'))) robots = 'noindex,nofollow';
  }else{
    const course=/^ekiden\/(hak|izu|zen)$/.exec(head||'');
    if(course){
      const [raceKey,legs,km]=COURSE_FACTS[course[1]];
      title=`${t('ecTitle',{race:t(raceKey)})} | EKIDEN ATLAS`;
      description=t('ecLead',{legs,km});
      pathname=`/ekiden/${course[1]}/`;
    }
  }
  return {title, description, pathname, robots, canonical:SITE_ORIGIN+pathname};
}

function meta(selector, create){
  let element = document.head.querySelector(selector);
  if(!element){
    element = create();
    document.head.appendChild(element);
  }
  return element;
}
function named(name, content){
  const element = meta(`meta[name="${name}"]`, ()=>{
    const node = document.createElement('meta');
    node.setAttribute('name', name);
    return node;
  });
  element.setAttribute('content', content);
}
function property(name, content){
  const element = meta(`meta[property="${name}"]`, ()=>{
    const node = document.createElement('meta');
    node.setAttribute('property', name);
    return node;
  });
  element.setAttribute('content', content);
}

export function applyRouteMeta(head, params, extras){
  const metaInfo = describeRoute(head, params, extras);
  if(typeof document==='undefined' || !document.head) return metaInfo;
  document.documentElement.lang = languageTag();
  document.title = metaInfo.title;
  named('description', metaInfo.description);
  named('robots', metaInfo.robots);
  property('og:title', metaInfo.title);
  property('og:description', metaInfo.description);
  property('og:url', metaInfo.canonical);
  property('og:locale', LOCALES[language()] || 'ja_JP');
  named('twitter:title', metaInfo.title);
  named('twitter:description', metaInfo.description);
  const canonical = meta('link[rel="canonical"]', ()=>{
    const node = document.createElement('link');
    node.rel = 'canonical';
    return node;
  });
  canonical.href = metaInfo.canonical;
  return metaInfo;
}
