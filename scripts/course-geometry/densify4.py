import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import json,sys,os,time,re,urllib.request
sys.path.insert(0,HERE)
from common import *
from clean import remove_loops
REPO=os.path.abspath(HERE+'/../..')
BASE='https://router.project-osrm.org'
UA={'User-Agent':'ekiden-atlas-course-audit/1.0'}
S=json.load(open(HERE+'/stations.json'))
CID=sys.argv[1]
ONLY=set(sys.argv[2:])
OUT=os.environ.get('OUT',f'{OUTDIR}/dense4-{CID}.json')
res=json.load(open(OUT)) if os.path.exists(OUT) else {}
BADP=r'高速|首都高|自動車道|有料|ターンパイク|箱根新道|小田原厚木|西湘バイパス|IC$|ＩＣ|JCT|ランプ|ETC|PA$|SA$'
if CID=='hak': BADP+=r'|バイパス'
BAD=re.compile(BADP)
EXTRA=json.load(open(HERE+'/extra-anchors.json')) if os.path.exists(HERE+'/extra-anchors.json') else {}
CHUNK=float(os.environ.get('CHUNK',1200))
def get(u,tries=4):
    for i in range(tries):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60))
        except Exception as e:
            err=e;time.sleep(1.5)
    raise RuntimeError(err)
def prio(nm):
    if re.search(r'国道|第一京浜|日比谷通り|中央通り|永代通り|桜田通り',nm): return 3
    if re.search(r'県道|線|バイパス|通り|街道|湘南新道',nm): return 2
    return 1 if nm else 0
_nc={}
def snap(pt,hd=None,maxd=80):
    k=(round(pt[0],5),round(pt[1],5),None if hd is None else round(hd/20))
    if k in _nc: return _nc[k]
    u=f'{BASE}/nearest/v1/driving/{pt[1]},{pt[0]}?number=8'+(f'&bearings={int(hd)%360},70' if hd is not None else '')
    try: r=get(u)
    except Exception: _nc[k]=None;return None
    best=None
    for w in r.get('waypoints',[]):
        nm=w.get('name') or ''
        if w['distance']>maxd or BAD.search(nm): continue
        sc=prio(nm)*1000-w['distance']
        if best is None or sc>best[0]: best=(sc,[w['location'][1],w['location'][0]],nm)
    _nc[k]=best[1] if best else None
    return _nc[k]
def route_steps(a,ha,b,hb):
    brg=''
    u=f'{BASE}/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}?overview=full&geometries=geojson&steps=true&continue_straight=true{brg}&radiuses=40;40'
    r=get(u)['routes'][0]
    names=[(s.get('name') or '') for l in r['legs'] for s in l['steps']]
    badn=[n for n in names if BAD.search(n)]
    return [[c[1],c[0]] for c in r['geometry']['coordinates']],badn,r['distance']
def old_seg(old,cd,a,b):
    na=nearest_on_path(a,old,cd);nb=nearest_on_path(b,old,cd)
    if na[0]>100 or nb[0]>100: return [a,b]
    i,j=na[2]+1,nb[2]
    return [na[4]]+old[i:j+1]+[nb[4]]
EXPL=False
def chunk_route(a,ha,b,hb,old,ocd,depth=0):
    try: g,badn,dist=route_steps(a,ha,b,hb)
    except Exception: g,badn,dist=None,['ERR'],1e9
    chord=hav(a,b)
    oseg=plen(old_seg(old,ocd,a,b))
    if g and not badn and ((not EXPL and dist<=oseg*1.15+80 and dist>=oseg*0.8-80) or (EXPL and dist<=chord*1.4+100)): return g,[],0
    if depth>=5 or chord<110:
        if any(BAD.search(n) for n in badn): return [a,b],badn+['fallback-straight'],1
        return old_seg(old,ocd,a,b),badn+['fallback-old'],1
    na=nearest_on_path([(a[0]+b[0])/2,(a[1]+b[1])/2],old,ocd)
    ip=na[2];m0=old[ip]
    hd=bearing(old[ip],old[ip+1]) if ip+1<len(old) else None
    m=snap(m0,None,60)
    if m is None or hav(m,a)<100 or hav(m,b)<100: return old_seg(old,ocd,a,b),badn+['fallback-old'],1
    g1,b1,f1=chunk_route(a,ha,m,hd,old,ocd,depth+1);g2,b2,f2=chunk_route(m,hd,b,hb,old,ocd,depth+1)
    return g1+g2[1:],b1+b2,f1+f2
def do_leg(l):
    key=f"{CID}-{l['leg']}"
    s0=S[CID][l['from']]['pt'];e0=S[CID][l['to']]['pt']
    P=l['path'];cd=cum(P)
    global EXPL
    ex=EXTRA.get(key)
    EXPL=isinstance(ex,(list,dict)) and os.environ.get('EXPL','1')=='1'
    head=tail=None;headkm=tailkm=0
    if isinstance(ex,dict):
        head=ex.get('head');tail=ex.get('tail');headkm=ex.get('head_km',0);tailkm=ex.get('tail_km',0);ex=None
    s=snap(s0,None,150) or s0;e=snap(e0,None,150) or e0
    anchors=[]   # (pt,heading)
    if ex:
        anchors=[(tuple(p),None) for p in ex]
    else:
        ds=hav(P[0],s);de=hav(P[-1],e)
        cut0=0 if ds<80 else ds+(1500 if ds>300 else 500)
        cut1=0 if de<80 else de+(1500 if de>300 else 500)
        last=cut0
        for k,(p,c) in enumerate(zip(P,cd)):
            if c<cut0 or c>cd[-1]-cut1 or k+1>=len(P): continue
            if c<headkm*1000 or c>cd[-1]-tailkm*1000: continue
            if c-last>=CHUNK or (last==cut0 and c-cut0>=CHUNK*0.5):
                hd=bearing(P[k],P[k+1]);q=snap(p,None,45)
                if q and hav(q,p)<60: anchors.append((tuple(q),hd));last=c
    if head: anchors=[(tuple(p),None) for p in head]+anchors
    if tail: anchors=anchors+[(tuple(p),None) for p in tail]
    pts=[(s,None)]
    for p,h in anchors:
        if hav(p,pts[-1][0])>200: pts.append((list(p),h))
    if hav(pts[-1][0],e)<200 and len(pts)>1: pts.pop()
    pts.append((e,None))
    geom=[];allbad=[];fb=0
    for (a,ha),(b,hb) in zip(pts,pts[1:]):
        g,bn,f=chunk_route(a,ha,b,hb,P,cd)
        allbad+=bn;fb+=f
        geom+= g if not geom else g[1:]
    geom,_=remove_loops(geom)
    res[key]={'geom':geom,'km':plen(geom)/1000,'bad':sorted(set(allbad)),'fallbacks':fb,'official':l['km'],'old':l['routeKm'],'anchors':len(pts),'start':s,'end':e}
    json.dump(res,open(OUT,'w'))
    print(key,l['from'],'->',l['to'],'new',round(plen(geom)/1000,2),'official',l['km'],'err%',round((plen(geom)/1000/l['km']-1)*100,1),'old',l['routeKm'],'anchors',len(pts),'fallbacks',fb,'BAD',sorted(set(allbad)),flush=True)
d=json.load(open(f'{REPO}/data/ekiden-course-{CID}.json'))
for l in d['legs']:
    if ONLY and str(l['leg']) not in ONLY: continue
    do_leg(l)
