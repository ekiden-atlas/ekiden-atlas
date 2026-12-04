// Cache keys for files fetched by URL (data JSON, the vendored SDK).
// scripts/build-site.mjs replaces __ASSET_VERSIONS__ with each file's own content hash,
// so one changed file does not invalidate the others. Unbuilt source falls back to the
// caller module's ?v= query, if any.
const VERSIONS=typeof __ASSET_VERSIONS__==='object'?__ASSET_VERSIONS__:{};
export function versionedUrl(url,sitePath,moduleUrl){
  const version=VERSIONS[sitePath];
  if(version)url.search=`v=${version}`;
  else{
    const search=new URL(moduleUrl).search;
    if(search)url.search=search;
  }
  return url;
}
