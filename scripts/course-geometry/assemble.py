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
def smooth_profile(P,km_official):
    cd=cum(P);L=cd[-1]
    n=int(L//25)+1
    ss=[min(i*25.0,L) for i in range(n)]
    if ss[-1]<L: ss.append(L)
    pts=[point_at(P,cd,s) for s in ss]
    raw=[]
    srcs=set()
    for p in pts:
        e,src=sample(p[0],p[1]);raw.append(e);srcs.add(src)
    # fill None by neighbour interpolation
    arr=np.array([np.nan if v is None else v for v in raw],float)
    if np.isnan(arr).any():
        idx=np.arange(len(arr));ok=~np.isnan(arr);arr=np.interp(idx,idx[ok],arr[ok])
    # median(5) then mean(5)
    pad=np.pad(arr,2,mode='edge');med=np.array([np.median(pad[i:i+5]) for i in range(len(arr))])
    pad=np.pad(med,2,mode='edge');sm=np.array([pad[i:i+5].mean() for i in range(len(arr))])
    sm[0]=arr[:3].mean();sm[-1]=arr[-3:].mean()
    keep=set(range(0,len(ss),4))|{0,len(ss)-1,int(sm.argmax()),int(sm.argmin())}
    k=sorted(keep)
    scale=km_official/(L/1000)
    prof=[[round(ss[i]/1000*scale,3),round(float(sm[i]),1),round(pts[i][0],5),round(pts[i][1],5)] for i in k]
    prof[-1][0]=km_official
    return prof,srcs,raw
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
    rows=[]
    for l in d['legs']:
        key=f"{cid}-{l['leg']}"
        o={'leg':l['leg'],'oldRouteKm':l['routeKm'],'oldGain':l['gain'],'oldLoss':l['loss'],'oldMaxE':l['maxE'],'oldApprox':l['approximate'],'official':l['km']}
        if key not in dense: rows.append(o);continue
        g=dense[key]['geom']
        path=dp(g,3.0)
        path=[[round(p[0],5),round(p[1],5)] for p in path]
        path[0]=[round(S[cid][l['from']]['pt'][0],5),round(S[cid][l['from']]['pt'][1],5)]
        path[-1]=[round(S[cid][l['to']]['pt'][0],5),round(S[cid][l['to']]['pt'][1],5)]
        cd=cum(path);rk=round(cd[-1]/1000,2)
        prof,srcs,raw=smooth_profile(path,l['km'])
        gain,loss,mx=relief(prof)
        sv,notes=make_sv(l,path,cd,None,l['from'],l['to'])
        l['routeKm']=rk;l['approximate']=abs(rk/l['km']-1)>APPROX_TH
        l['path']=path;l['profile']=prof;l['gain']=gain;l['loss']=loss;l['maxE']=mx;l['streetview']=sv
        o.update({'newRouteKm':rk,'newGain':gain,'newLoss':loss,'newMaxE':mx,'newApprox':l['approximate'],'dem':sorted(srcs),'sv':len(sv),'notes':notes,'bad':dense[key].get('bad'),'pts':len(path),'minE':round(min(p[1] for p in prof),1)})
        rows.append(o)
        print(key,'old',o['oldRouteKm'],'new',rk,'official',l['km'],'err%',round((rk/l['km']-1)*100,1),'gain/loss/max',gain,loss,mx,'dem',o['dem'],'sv',len(sv),notes,flush=True)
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
if __name__=='__main__':
    cid=sys.argv[1]
    d,rows=build(cid)
    finish(cid,d,None)
    json.dump(d,open(f'{OUTDIR}/out-{cid}.json','w'),ensure_ascii=False,separators=(',',':'))
    json.dump(rows,open(f'{OUTDIR}/rows-{cid}.json','w'),ensure_ascii=False)
