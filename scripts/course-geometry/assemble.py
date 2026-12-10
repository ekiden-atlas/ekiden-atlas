import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import json,sys,os,math
sys.path.insert(0,HERE)
from common import *
from dem import sample
import numpy as np
REPO=os.path.abspath(HERE+'/../..')
S=json.load(open(HERE+'/stations.json'))
SRC=os.environ.get('SRC','dense2')
APPROX_TH=0.03
RELAY_M=100.0 # metres of course either side of a relay used to fix its elevation
def _fill(raw):
    arr=np.array([np.nan if v is None else v for v in raw],float)
    if np.isnan(arr).any():
        idx=np.arange(len(arr));ok=~np.isnan(arr)
        if not ok.any(): raise RuntimeError('DEM sample failed')
        arr=np.interp(idx,idx[ok],arr[ok])
    return arr
def _filter(arr):
    # 5-sample median, then 5-sample mean. Edge padding is only for a true course end;
    # relay windows pass samples from both legs so the station is filtered from both sides.
    pad=np.pad(arr,2,mode='edge');med=np.array([np.median(pad[i:i+5]) for i in range(len(arr))])
    pad=np.pad(med,2,mode='edge');return np.array([pad[i:i+5].mean() for i in range(len(arr))])
def smooth_profile(P,km_official):
    cd=cum(P);L=cd[-1]
    n=int(L//25)+1
    ss=[min(i*25.0,L) for i in range(n)]
    if ss[-1]<L: ss.append(L)
    pts=[point_at(P,cd,s) for s in ss]
    raw=[];srcs=set()
    for p in pts:
        e,src=sample(p[0],p[1]);raw.append(e);srcs.add(src)
    arr=_fill(raw)
    sm=_filter(arr).copy()
    # One-sided means only at a leg smoothed on its own. Relay ends are replaced later.
    sm[0]=arr[:3].mean();sm[-1]=arr[-3:].mean()
    keep=set(range(0,len(ss),4))|{0,len(ss)-1,int(sm.argmax()),int(sm.argmin())}
    k=sorted(keep)
    scale=km_official/(L/1000)
    prof=[[round(ss[i]/1000*scale,3),round(float(sm[i]),1),round(pts[i][0],5),round(pts[i][1],5)] for i in k]
    prof[-1][0]=km_official
    return prof,srcs,raw
def station_window(path_in,path_out,half=4):
    """Sample every 25 m for `half` steps each side of the shared station and filter.
    Offsets are metres along the continuous course, negative on the way in."""
    cb=cum(path_in);Lb=cb[-1];ca=cum(path_out);La=ca[-1]
    offs=[];raw=[]
    for k in range(half,0,-1):
        s=Lb-25.0*k
        if s<0: continue
        e,_=sample(*point_at(path_in,cb,s));offs.append(-25.0*k);raw.append(e)
    e,_=sample(*path_in[-1]);offs.append(0.0);raw.append(e)
    for k in range(1,half+1):
        s=25.0*k
        if s>La: continue
        e,_=sample(*point_at(path_out,ca,s));offs.append(s);raw.append(e)
    sm=_filter(_fill(raw))
    return offs,sm,float(sm[offs.index(0.0)])
def same_station(a,b):
    return abs(a[0]-b[0])<1e-4 and abs(a[1]-b[1])<1e-4
def relay_plan(paths,names=None):
    """One elevation per physical relay. Consecutive legs that meet there share it,
    including Hakone 5区/6区 at 芦ノ湖. A station the return crosses again (same
    coordinates) reuses that elevation."""
    pairs=[None]*(len(paths)-1);buckets={}
    for i in range(len(paths)-1):
        a,b=paths[i][-1],paths[i+1][0]
        handoff=names is None or names[i][1]==names[i+1][0]
        if not (handoff and same_station(a,b)): continue
        offs,sm,center=station_window(paths[i],paths[i+1])
        key=(round(a[0],5),round(a[1],5))
        pairs[i]=(key,offs,sm,center)
        buckets.setdefault(key,[]).append(center)
    canon={k:float(sum(v)/len(v)) for k,v in buckets.items()}
    return pairs,canon
def paint_relays(profs,paths,kms,pairs,canon):
    """Put the relay elevation on both legs. Points within RELAY_M blend toward the
    continuous-course window (weight 0 at 100 m) so the join does not kink."""
    lengths=[cum(p)[-1] for p in paths]
    for i,item in enumerate(pairs):
        if item is None: continue
        key,offs,sm,center=item
        delta=canon[key]-center
        ev=round(float(canon[key]),1)
        for side,leg_i in (('end',i),('start',i+1)):
            prof=profs[leg_i];L=lengths[leg_i];official=kms[leg_i]
            for p in prof:
                dist=(p[0]/official*L-L) if side=='end' else (p[0]/official*L)
                if abs(dist)>RELAY_M+1e-3: continue
                if side=='end' and dist>1e-6: continue
                if side=='start' and dist<-1e-6: continue
                if abs(dist)<1e-3:
                    p[1]=ev;continue
                target=float(np.interp(dist,offs,sm))+delta
                w=max(0.0,1.0-abs(dist)/RELAY_M)
                p[1]=round(w*target+(1.0-w)*p[1],1)
            (prof[-1] if side=='end' else prof[0])[1]=ev
def elevation_profiles(paths,kms,names=None):
    built=[smooth_profile(p,km) for p,km in zip(paths,kms)]
    profs=[b[0] for b in built];srcs=[b[1] for b in built]
    pairs,canon=relay_plan(paths,names)
    paint_relays(profs,paths,kms,pairs,canon)
    return profs,srcs
def relief(prof):
    gain=loss=0;mx=-1e9
    for i,p in enumerate(prof):
        mx=max(mx,p[1])
        if i:
            d=p[1]-prof[i-1][1]
            if d>0:gain+=d
            else:loss-=d
    return round(gain),round(loss),round(mx)
def make_sv(l,path,cd,sts,sname,ename):
    old=l['streetview'];new=[];notes=[]
    L=cd[-1]
    cand=[]
    for k,p in enumerate(old):
        if k==0: cand.append((0.0,p,0));continue
        if k==len(old)-1: cand.append((L,p,0));continue
        nd,al,i,t,pt=nearest_on_path((p['lat'],p['lng']),path,cd)
        cand.append((al,p,nd))
    out=[]
    for al,p,nd in cand:
        out.append((al,p,nd))
    out.sort(key=lambda x:x[0])
    # enforce spacing >=320 m
    sel=[]
    for al,p,nd in out:
        if sel and al-sel[-1][0]<320:
            # drop the middle one (keep first and last endpoints)
            if al==L: sel.pop()
            else: notes.append(f"dropped SV '{p['label']['ja']}' (spacing)"); continue
        sel.append((al,p,nd))
    res=[]
    for al,p,nd in sel:
        if nd>60 and 0<al<L: notes.append(f"SV '{p['label']['ja']}' was {nd:.0f} m from new route; moved onto route")
        pt=point_at(path,cd,al)
        a=point_at(path,cd,min(L,al+30));b=point_at(path,cd,max(0,al-30)) if al+30>L else pt
        hd=bearing(pt,a) if al+30<=L else bearing(point_at(path,cd,max(0,al-30)),pt)
        res.append({'lat':round(pt[0],6),'lng':round(pt[1],6),'heading':int(round(hd))%360,'label':p['label']})
    return res,notes
def build(cid):
    d=json.load(open(f'{REPO}/data/ekiden-course-{cid}.json'))
    dense=json.load(open(f'{OUTDIR}/{SRC}-{cid}.json'))
    prepared=[]
    for l in d['legs']:
        key=f"{cid}-{l['leg']}"
        o={'leg':l['leg'],'oldRouteKm':l['routeKm'],'oldGain':l['gain'],'oldLoss':l['loss'],'oldMaxE':l['maxE'],'oldApprox':l['approximate'],'official':l['km']}
        if key not in dense:
            prepared.append({'leg':l,'o':o,'key':key,'path':l['path'],'cd':None,'info':None,'skip':True});continue
        g=dense[key]['geom']
        path=dp(g,3.0)
        path=[[round(p[0],5),round(p[1],5)] for p in path]
        path[0]=[round(S[cid][l['from']]['pt'][0],5),round(S[cid][l['from']]['pt'][1],5)]
        path[-1]=[round(S[cid][l['to']]['pt'][0],5),round(S[cid][l['to']]['pt'][1],5)]
        prepared.append({'leg':l,'o':o,'key':key,'path':path,'cd':cum(path),'info':dense[key],'skip':False})
    paths=[p['path'] for p in prepared]
    kms=[p['leg']['km'] for p in prepared]
    names=[(p['leg']['from'],p['leg']['to']) for p in prepared]
    profs,srcss=elevation_profiles(paths,kms,names)
    rows=[]
    for p,prof,srcs in zip(prepared,profs,srcss):
        l,o=p['leg'],p['o']
        if p['skip']: rows.append(o);continue
        path,cd,info=p['path'],p['cd'],p['info']
        rk=round(cd[-1]/1000,2)
        gain,loss,mx=relief(prof)
        sv,notes=make_sv(l,path,cd,None,l['from'],l['to'])
        l['routeKm']=rk;l['approximate']=abs(rk/l['km']-1)>APPROX_TH
        l['path']=path;l['profile']=prof;l['gain']=gain;l['loss']=loss;l['maxE']=mx;l['streetview']=sv
        o.update({'newRouteKm':rk,'newGain':gain,'newLoss':loss,'newMaxE':mx,'newApprox':l['approximate'],'dem':sorted(srcs),'sv':len(sv),'notes':notes,'bad':info.get('bad'),'pts':len(path),'minE':round(min(pt[1] for pt in prof),1)})
        rows.append(o)
        print(p['key'],'old',o['oldRouteKm'],'new',rk,'official',l['km'],'err%',round((rk/l['km']-1)*100,1),'gain/loss/max',gain,loss,mx,'dem',sorted(srcs),'sv',len(sv),notes,flush=True)
    return d,rows
CAV1={'zh':'路线为按道路拟合的近似线，非官方GPS轨迹；中继所位置依官方公布的所在地／地点定位，并贴合到比赛用道路上。','ja':'ルートは道路に沿って当てはめた近似線で、公式のGPS軌跡ではない。中継所の位置は、公式発表の所在地・地点をもとに、コースとなる道路上へ合わせている。','zh-Hant':'路線為按道路擬合的近似線，非官方GPS軌跡；中繼所位置依官方公布的所在地／地點定位，並貼合到比賽用道路上。'}
CAV2={'zh':'海拔取自国土地理院数字高程模型（5m网格，缺失处用10m网格），为地表高度，桥梁与隧道处可能与实际路面不同。累计上升、下降仅供参考。','ja':'標高は国土地理院の数値標高モデル（5mメッシュ。無い場所は10mメッシュ）による地表面の高さで、橋やトンネルでは実際の路面と差が出ることがある。累積の上り・下りは目安。','zh-Hant':'海拔取自國土地理院數值高程模型（5m網格，缺漏處用10m網格），為地表高度，橋樑與隧道處可能與實際路面不同。累計上升、下降僅供參考。'}
def finish(cid,d,dense):
    src=d['sources']
    src['route']='OpenStreetMap road geometry via the public OSRM router, chained through anchor points on the course roads named in the organizers\' route notices (e.g. 国道15号/1号/134号, 県道戸塚茅ヶ崎, 国道23号); expressway-using results rejected and re-split; Douglas-Peucker 3 m. Stations are the official 所在地 addresses (GSI address search) snapped to the course road.'
    src['elevation']='国土地理院 標高タイル DEM5A (cyberjapandata.gsi.go.jp/xyz/dem5a_png z15; DEM10B dem_png z14 where 5A is missing), sampled every 25 m with 5-sample median + mean smoothing, charted every ~100 m; terrain height (bridges and tunnels are not modelled)'
    src['stations']='data field "stations" lists each relay point with its source'
    src['audit']='scripts/course-geometry/README.md'
    src['fetched']='2026-12-08'
    d['caveats'][0]=CAV1
    if len(d['caveats'])>1 and ('海拔' in d['caveats'][1]['zh']): d['caveats'][1]=CAV2
    else: d['caveats'].insert(1,CAV2)
    sts=[];seen=set()
    for l in d['legs']:
        for nm,pt in ((l['from'],l['path'][0]),(l['to'],l['path'][-1])):
            if nm in seen: continue
            seen.add(nm);sts.append({'name':nm,'lat':pt[0],'lng':pt[1],'source':S[cid][nm]['src']})
    d['stations']=sts
def refresh_profiles(cid):
    """Recompute profile / gain / loss / maxE from the paths already in the course file.
    Paths, stations, distances, sources and caveats are left untouched."""
    fn=f'{REPO}/data/ekiden-course-{cid}.json'
    d=json.load(open(fn))
    paths=[l['path'] for l in d['legs']]
    kms=[l['km'] for l in d['legs']]
    names=[(l['from'],l['to']) for l in d['legs']]
    profs,srcs=elevation_profiles(paths,kms,names)
    for l,prof,path in zip(d['legs'],profs,paths):
        if len(prof)!=len(l['profile']):
            raise RuntimeError(f'{cid} leg {l["leg"]} profile length {len(l["profile"])} -> {len(prof)}')
        L=cum(path)[-1]
        for old,new in zip(l['profile'],prof):
            if old[0]!=new[0] or old[2]!=new[2] or old[3]!=new[3]:
                raise RuntimeError(f'{cid} leg {l["leg"]} moved a profile sample {old} -> {new}')
            along=old[0]/l['km']*L
            # Interior samples are the previous per-leg smooth. Only the relay window may move.
            if along>RELAY_M+1 and L-along>RELAY_M+1 and old[1]!=new[1]:
                raise RuntimeError(f'{cid} leg {l["leg"]} interior elevation changed at {old[0]} km: {old[1]} -> {new[1]}')
        gain,loss,mx=relief(prof)
        l['profile']=prof;l['gain']=gain;l['loss']=loss;l['maxE']=mx
    json.dump(d,open(fn,'w'),ensure_ascii=False,separators=(',',':'))
    return d
if __name__=='__main__':
    if len(sys.argv)>1 and sys.argv[1]=='--profiles-only':
        for cid in sys.argv[2:]:
            refresh_profiles(cid)
            print('refreshed',cid,flush=True)
    else:
        cid=sys.argv[1]
        d,rows=build(cid)
        finish(cid,d,None)
        json.dump(d,open(f'{OUTDIR}/out-{cid}.json','w'),ensure_ascii=False,separators=(',',':'))
        json.dump(rows,open(f'{OUTDIR}/rows-{cid}.json','w'),ensure_ascii=False)
