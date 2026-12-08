import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import json,sys,urllib.request,urllib.parse
sys.path.insert(0,HERE)
from common import *
def resample(P,step):
    cd=cum(P);out=[];s=0
    while s<cd[-1]: out.append(point_at(P,cd,s));s+=step
    out.append(P[-1]);return out
def names(P,step=100,chunk=10):
    pts=resample(P,step);res=[];km=0
    for i in range(0,len(pts)-1,chunk-1):
        c=pts[i:i+chunk]
        if len(c)<2:break
        coords=';'.join(f'{lng:.6f},{lat:.6f}' for lat,lng in c)
        rad=';'.join(['15']*len(c))
        u=f'https://router.project-osrm.org/match/v1/driving/{coords}?steps=true&overview=false&radiuses={rad}&gaps=ignore'
        try:
            r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ekiden-atlas-course-audit/1.0'}),timeout=60))
        except Exception as e:
            print("ERR",e,file=sys.stderr);res.append(("ERR",0));continue
        for m in r.get('matchings',[]):
            for leg in m['legs']:
                for s in leg['steps']:
                    res.append(((s.get('ref') or '')+' '+(s.get('name') or ''),s['distance']))
    # merge
    out=[]
    for n,d in res:
        if out and out[-1][0]==n: out[-1][1]+=d
        else: out.append([n,d])
    return out
if __name__=='__main__':
    D=json.load(open(sys.argv[1]));k=sys.argv[2]
    km=0
    for n,d in names(D[k]['geom']):
        print(f'{km/1000:6.2f} {n:30s} {d/1000:.2f}');km+=d
