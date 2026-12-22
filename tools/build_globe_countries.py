import json, sys, math
from shapely.geometry import LinearRing, Polygon
# Uso: python3 build_globe_countries.py countries.geojson countries110m.geojson [tolleranza_gradi]
# Richiede: pip install shapely
SRC10,SRC110=sys.argv[1],sys.argv[2]
TOL=float(sys.argv[3]) if len(sys.argv)>3 else 0.0015
Q=500  # unita per grado (0.002 gradi ~ 220 m)
NAME2CODE={"Dhekelia Sovereign Base Area":"DHE","Somaliland":"SOL","Kosovo":"XK","US Naval Base Guantanamo Bay":"GTM",
"Northern Cyprus":"NCY","Siachen Glacier":"SIC","Baykonur Cosmodrome":"BAY","Akrotiri Sovereign Base Area":"AKR",
"Indian Ocean Territories":"IOT","Coral Sea Islands":"CSI","Spratly Islands":"SPR","Clipperton Island":"CLI","Ashmore and Cartier Islands":"ASH"}
g10=json.load(open(SRC10))
g110=json.load(open(SRC110))
lab={}
for f in g110['features']:
    p=f['properties']; c=p['ISO_A2_EH']
    if c=='-99': continue
    lab[c]=(p['LABEL_X'],p['LABEL_Y'],p.get('NAME_IT'))
def simp(ring):
    pts=ring[:-1] if ring[0]==ring[-1] else ring
    if len(pts)<=6: return ring
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    diag=math.hypot(max(xs)-min(xs),max(ys)-min(ys))
    tol=min(TOL,diag*0.04)
    try:
        r=LinearRing(pts).simplify(tol,preserve_topology=True)
        c=list(r.coords)
        if len(c)>=4: return [list(p) for p in c]
    except Exception: pass
    return ring
def q(ring):
    out=[];last=None
    for x,y in ring:
        k=(round(x*Q),round(y*Q))
        if k!=last: out.append(k); last=k
    if out[0]!=out[-1]: out.append(out[0])
    return out
ALPHA="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
def vint(v):
    z=(v<<1) if v>=0 else ((-v<<1)-1)
    out=""
    while z>=32:
        out+=ALPHA[(z&31)|32]; z>>=5
    return out+ALPHA[z]
def enc(ring):
    out=[];px=py=0
    for x,y in ring:
        out.append(vint(x-px)); out.append(vint(y-py)); px,py=x,y
    return "".join(out)
feats=[];nv=0;nv0=0
for f in g10['features']:
    p=f['properties']; iso=p['ISO3166-1-Alpha-2']; name=p['name']
    if iso=='-99': code=NAME2CODE.get(name,'')
    elif iso=='CN-TW': code='TW'
    else: code=iso
    g=f['geometry']; polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    out=[];best=None
    for poly in polys:
        rings=[]
        for ring in poly:
            nv0+=len(ring)
            r=q(simp(ring))
            if len(r)<4: continue
            rings.append(r)
        if not rings: continue
        nv+=sum(len(r) for r in rings)
        a=Polygon([(x/Q,y/Q) for x,y in rings[0]]).area
        if best is None or a>best[0]:
            best=(a,Polygon([(x/Q,y/Q) for x,y in rings[0]]).centroid)
        out.append([enc(r) for r in rings])
    if not out: continue
    if code in lab: lx,ly,nit=lab[code]
    else: lx,ly,nit=round(best[1].x,3),round(best[1].y,3),None
    props={"c":code,"n":name,"x":lx,"y":ly}
    if nit: props["i"]=nit
    feats.append({"p":props,"g":out})
print('vertices',nv0,'->',nv,'features',len(feats))
js="window.ATLANTE_GLOBE_COUNTRIES="+json.dumps({"q":Q,"v":2,"f":feats},separators=(',',':'),ensure_ascii=False)+";\n"
open('assets/globe-countries.js','w').write(js)
import gzip
print('js bytes',len(js.encode()),'gzip',len(gzip.compress(js.encode())))
