import {SUPABASE_PUBLISHABLE_KEY,SUPABASE_UMD_SRI,SUPABASE_URL} from './config.js';

// Same bytes as js/vendor/supabase.js, so one integrity hash covers every CDN copy.
const CDN_SOURCES = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js',
  'https://unpkg.com/@supabase/supabase-js@2.119.0/dist/umd/supabase.js'
];

function localSdkUrl(){
  const url = new URL('./vendor/supabase.js', import.meta.url);
  const version = new URL(import.meta.url).search;
  if(version) url.search = version;
  return url.href;
}

function injectScript(src, integrity){
  return new Promise((resolve, reject)=>{
    if(globalThis.supabase?.createClient){
      resolve(globalThis.supabase);
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.supabaseSdk = '1';
    if(integrity){
      script.integrity = integrity;
      script.crossOrigin = 'anonymous';
    }
    const fail = message=>{
      clearTimeout(timer);
      script.remove();
      reject(Object.assign(new Error(message), {code:'supabase-sdk'}));
    };
    const timer = setTimeout(()=>fail('SDK network timeout'), 6000);
    script.onload = ()=>{
      clearTimeout(timer);
      const lib = globalThis.supabase;
      if(lib?.createClient) resolve(lib);
      else fail('Supabase SDK missing createClient');
    };
    script.onerror = ()=>fail('SDK load failed');
    document.head.appendChild(script);
  });
}

export async function loadSupabaseSdk(){
  const sources = [localSdkUrl(), ...CDN_SOURCES];
  let lastError;
  for(const src of sources){
    try{
      const lib = await injectScript(src, src===sources[0] ? '' : SUPABASE_UMD_SRI);
      if(lib?.createClient) return lib;
    }catch(error){
      lastError = error;
    }
  }
  throw Object.assign(new Error('Supabase SDK unavailable'), {code:'supabase-sdk', cause:lastError});
}

export function createSupabase(){
  return loadSupabaseSdk().then(lib=>lib.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}
  }));
}
