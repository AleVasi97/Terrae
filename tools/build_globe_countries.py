import json, sys, math
from shapely.geometry import LinearRing, Polygon, Point
import os
# Uso: python3 build_globe_countries.py countries.geojson countries110m.geojson [tolleranza_gradi]
# Richiede: pip install shapely
SRC10,SRC110=sys.argv[1],sys.argv[2]
TOL=float(sys.argv[3]) if len(sys.argv)>3 else 0.0015
Q=500  # unita per grado (0.002 gradi ~ 220 m)
NAME2CODE={"Dhekelia Sovereign Base Area":"DHE","Somaliland":"SOL","Kosovo":"XK","US Naval Base Guantanamo Bay":"GTM",
"Northern Cyprus":"NCY","Siachen Glacier":"SIC","Baykonur Cosmodrome":"BAY","Akrotiri Sovereign Base Area":"AKR",
"Indian Ocean Territories":"IOT","Coral Sea Islands":"CSI","Spratly Islands":"SPR","Clipperton Island":"CLI","Ashmore and Cartier Islands":"ASH"}
HERE=os.path.dirname(os.path.abspath(__file__))
ISL={}      # codice -> [(nome,lat,lng,grande)]
for line in open(os.path.join(HERE,'islands.txt'),encoding='utf-8'):
    line=line.strip()
    if not line or line.startswith('#'): continue
    n,c,la,lo=line.split('|'); big=n.startswith('*'); ISL.setdefault(c,[]).append((n.lstrip('*'),float(la),float(lo),big))
GRP={}      # codice -> [(nome,s,w,n,e)]
for line in open(os.path.join(HERE,'island_groups.txt'),encoding='utf-8'):
    line=line.strip()
    if not line or line.startswith('#'): continue
    n,c,s_,w_,n_,e_=line.split('|'); GRP.setdefault(c,[]).append((n,float(s_),float(w_),float(n_),float(e_)))
MAXD=0.05          # distanza massima (gradi) tra il punto dell'elenco e il poligono
MAXAREA_NEAR=0.1   # se il punto non cade dentro, il poligono deve essere piccolo (gradi^2)
REPORT={'unmatched':[],'too_big':[],'collision':[],'nearest':[],'groups':0,'named':0}
def name_polygons(code,shapes):
    """Restituisce {indice_poligono: nome isola}. Ogni poligono e' assegnato all'isola dell'elenco piu' vicina
    (distanza 0 = il punto cade dentro); a parita' vince la prima dell'elenco. Poi gli arcipelaghi."""
    res={}
    polys=[sh if sh.is_valid else sh.buffer(0) for sh in shapes]
    cands=[]
    for ei,(nm,la,lo,big) in enumerate(ISL.get(code,[])):
        pt=Point(lo,la); found=False
        for i,sh in enumerate(polys):
            if sh.is_empty: continue
            d=0.0 if sh.contains(pt) else sh.distance(pt)
            if d>MAXD or (d>0 and sh.area>MAXAREA_NEAR): continue
            found=True; cands.append((d,ei,i,nm,big,sh.area))
        if not found: REPORT['unmatched'].append((nm,code))
    cands.sort(key=lambda c:(c[0],c[1]))
    used_e=set()
    for d,ei,i,nm,big,area in cands:
        if ei in used_e or i in res: continue
        if area>6 and not big: REPORT['too_big'].append((nm,code,round(area,1))); used_e.add(ei); continue
        res[i]=nm; used_e.add(ei); REPORT['named']+=1
        if d>0: REPORT['nearest'].append((nm,code,round(d,3),round(area,3)))
    for ei,(nm,la,lo,big) in enumerate(ISL.get(code,[])):
        if ei not in used_e and not any(c[1]==ei for c in cands): pass
        elif ei not in used_e: REPORT['collision'].append((nm,code))
    for i,sh in enumerate(polys):
        if i in res or sh.is_empty or sh.area>=1: continue
        c=sh.centroid
        for (gn,s_,w_,n_,e_) in GRP.get(code,[]):
            if s_<=c.y<=n_ and w_<=c.x<=e_: res[i]=gn; REPORT['groups']+=1; break
    return res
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
    out=[];best=None;shapes=[]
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
        out.append([enc(r) for r in rings]); shapes.append(Polygon([(x/Q,y/Q) for x,y in rings[0]]))
    if not out: continue
    if code in lab: lx,ly,nit=lab[code]
    else: lx,ly,nit=round(best[1].x,3),round(best[1].y,3),None
    props={"c":code,"n":name,"x":lx,"y":ly}
    if nit: props["i"]=nit
    isl=name_polygons(code,shapes) if code else {}
    feat={"p":props,"g":out}
    if isl: feat["s"]={str(k):v for k,v in isl.items()}
    feats.append(feat)
print('vertices',nv0,'->',nv,'features',len(feats))
js="window.ATLANTE_GLOBE_COUNTRIES="+json.dumps({"q":Q,"v":2,"f":feats},separators=(',',':'),ensure_ascii=False)+";\n"
open('assets/globe-countries.js','w').write(js)
import gzip
for k in ('unmatched','too_big','collision','nearest'): print(k,len(REPORT[k]),REPORT[k])
print('isole con nome',REPORT['named'],'isolette in arcipelaghi',REPORT['groups'])
print('js bytes',len(js.encode()),'gzip',len(gzip.compress(js.encode())))