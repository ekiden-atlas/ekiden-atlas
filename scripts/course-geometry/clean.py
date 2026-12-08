import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import sys
sys.path.insert(0,HERE)
from common import *
def remove_loops(g,tol=8,maxspan=900):
    """remove out-and-back spurs: path leaves point i and returns along (almost) the same line"""
    out=[];i=0;n=len(g);cd=cum(g);removed=0
    while i<n:
        out.append(g[i])
        best=None
        j=i+2
        while j<n and cd[j]-cd[i]<=maxspan:
            if hav(g[i],g[j])<tol and cd[j]-cd[i]>2*tol:
                # require retrace: second half points lie within 10 m of first half polyline
                mid=(i+j)//2
                first=g[i:mid+1];fcd=cum(first)
                if len(first)>=2:
                    pts=g[mid+1:j+1]
                    near=sum(1 for p in pts if nearest_on_path(p,first,fcd)[0]<10)
                    if near>=0.8*len(pts): best=j
            j+=1
        if best:
            removed+=cd[best]-cd[i]; i=best
        else: i+=1
    return out,removed
