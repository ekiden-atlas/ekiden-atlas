import os as _os
HERE=_os.path.dirname(_os.path.abspath(__file__))
CACHE_DIR=_os.environ.get('COURSE_CACHE','/tmp/ekiden-course-cache')
OUTDIR=_os.environ.get('COURSE_OUT','/tmp/ekiden-course-out')
_os.makedirs(CACHE_DIR,exist_ok=True);_os.makedirs(OUTDIR,exist_ok=True)
import math,os,io,urllib.request,json
from PIL import Image
TILEDIR=CACHE_DIR+'/demtiles'
os.makedirs(TILEDIR,exist_ok=True)
SETS=[('dem5a_png',15),('dem5b_png',15),('dem5c_png',15),('dem_png',14)]
_tc={}
def tile_xy(lat,lng,z):
    n=2**z
    x=(lng+180)/360*n
    y=(1-math.log(math.tan(math.radians(lat))+1/math.cos(math.radians(lat)))/math.pi)/2*n
    return x,y
def load_tile(setname,z,x,y):
    key=(setname,z,x,y)
    if key in _tc: return _tc[key]
    fn=f'{TILEDIR}/{setname}-{z}-{x}-{y}.png'
    if os.path.exists(fn):
        if os.path.getsize(fn)==0: _tc[key]=None;return None
        im=Image.open(fn).convert('RGB')
    else:
        u=f'https://cyberjapandata.gsi.go.jp/xyz/{setname}/{z}/{x}/{y}.png'
        try:
            data=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'ekiden-atlas-course-audit/1.0'}),timeout=30).read()
        except Exception as e:
            open(fn,'wb').close();_tc[key]=None;return None
        open(fn,'wb').write(data);im=Image.open(io.BytesIO(data)).convert('RGB')
    px=im.load()
    arr=[[None]*256 for _ in range(256)]
    for j in range(256):
        for i in range(256):
            r,g,b=px[i,j];v=(r<<16)+(g<<8)+b
            if v==8388608: arr[j][i]=None
            elif v<8388608: arr[j][i]=v*0.01
            else: arr[j][i]=(v-16777216)*0.01
    _tc[key]=arr;return arr
def pix(setname,z,lat,lng):
    x,y=tile_xy(lat,lng,z);tx,ty=int(x),int(y)
    t=load_tile(setname,z,tx,ty)
    return t,(x-tx)*256-0.5,(y-ty)*256-0.5,tx,ty
def sample(lat,lng):
    """bilinear sample; returns (elev, source) """
    for setname,z in SETS:
        x,y=tile_xy(lat,lng,z);fx=x*256-0.5;fy=y*256-0.5
        x0=math.floor(fx);y0=math.floor(fy);dx=fx-x0;dy=fy-y0
        vals=[];ok=True
        for (xx,yy,w) in [(x0,y0,(1-dx)*(1-dy)),(x0+1,y0,dx*(1-dy)),(x0,y0+1,(1-dx)*dy),(x0+1,y0+1,dx*dy)]:
            tx,px_=divmod(xx,256);ty,py_=divmod(yy,256)
            t=load_tile(setname,z,tx,ty)
            if t is None: ok=False;break
            v=t[py_][px_]
            if v is None: ok=False;break
            vals.append((v,w))
        if ok: return sum(v*w for v,w in vals),setname
    return None,None
if __name__=='__main__':
    print(sample(35.2172,139.0384),sample(35.6868,139.7640),sample(35.1892,139.0247),sample(35.4,139.5))
