import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import json,urllib.request,urllib.parse,os,time
CACHE=CACHE_DIR+'/gsi-cache.json'
cache=json.load(open(CACHE)) if os.path.exists(CACHE) else {}
def addr(q):
    if q in cache: return cache[q]
    u='https://msearch.gsi.go.jp/address-search/AddressSearch?q='+urllib.parse.quote(q)
    r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ekiden-atlas-course-audit/1.0'}),timeout=30))
    out=[{'lat':f['geometry']['coordinates'][1],'lng':f['geometry']['coordinates'][0],'title':f['properties']['title']} for f in r]
    cache[q]=out; json.dump(cache,open(CACHE,'w'),ensure_ascii=False); time.sleep(0.3); return out
if __name__=='__main__':
    import sys
    for x in addr(sys.argv[1])[:5]: print(x)
