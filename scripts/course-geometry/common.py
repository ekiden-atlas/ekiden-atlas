import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import json,math
R=6371008.8
def hav(a,b):
    p1,p2=math.radians(a[0]),math.radians(b[0]);dl=math.radians(b[1]-a[1]);dp=p2-p1
    h=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 2*R*math.asin(math.sqrt(h))
def plen(p): return sum(hav(p[i],p[i+1]) for i in range(len(p)-1))
def cum(p):
    c=[0.0]
    for i in range(len(p)-1): c.append(c[-1]+hav(p[i],p[i+1]))
    return c
def proj_xy(p,lat0):
    k=math.cos(math.radians(lat0))
    return ((p[1])*111320*k,(p[0])*110574)
def nearest_on_path(pt,path,cumd=None):
    """return (dist_m, along_m, idx, t, point)"""
    cumd=cumd or cum(path)
    best=None
    lat0=pt[0]
    px,py=proj_xy(pt,lat0)
    for i in range(len(path)-1):
        ax,ay=proj_xy(path[i],lat0);bx,by=proj_xy(path[i+1],lat0)
        dx,dy=bx-ax,by-ay;L2=dx*dx+dy*dy
        t=0 if L2==0 else max(0,min(1,((px-ax)*dx+(py-ay)*dy)/L2))
        qx,qy=ax+t*dx,ay+t*dy
        d=math.hypot(px-qx,py-qy)
        if best is None or d<best[0]:
            seg=cumd[i+1]-cumd[i]
            best=(d,cumd[i]+t*seg,i,t,[path[i][0]+t*(path[i+1][0]-path[i][0]),path[i][1]+t*(path[i+1][1]-path[i][1])])
    return best
def point_at(path,cumd,s):
    if s<=0:return list(path[0])
    if s>=cumd[-1]:return list(path[-1])
    import bisect
    i=bisect.bisect_right(cumd,s)-1
    seg=cumd[i+1]-cumd[i];t=(s-cumd[i])/seg if seg else 0
    return [path[i][0]+t*(path[i+1][0]-path[i][0]),path[i][1]+t*(path[i+1][1]-path[i][1])]
def bearing(a,b):
    p1,p2=math.radians(a[0]),math.radians(b[0]);dl=math.radians(b[1]-a[1])
    y=math.sin(dl)*math.cos(p2);x=math.cos(p1)*math.sin(p2)-math.sin(p1)*math.cos(p2)*math.cos(dl)
    return (math.degrees(math.atan2(y,x))+360)%360
def dp(path,tol):
    """Douglas-Peucker in metres"""
    if len(path)<3:return path
    lat0=path[0][0];xy=[proj_xy(p,lat0) for p in path]
    keep=[False]*len(path);keep[0]=keep[-1]=True
    stack=[(0,len(path)-1)]
    while stack:
        a,b=stack.pop()
        ax,ay=xy[a];bx,by=xy[b];dx,dy=bx-ax,by-ay;L=math.hypot(dx,dy)
        md=-1;mi=-1
        for i in range(a+1,b):
            px,py=xy[i]
            d=math.hypot(px-ax,py-ay) if L==0 else abs(dy*(px-ax)-dx*(py-ay))/L
            if d>md:md=d;mi=i
        if md>tol:
            keep[mi]=True;stack+= [(a,mi),(mi,b)]
    return [p for p,k in zip(path,keep) if k]
