# Genera assets/globe-countries.js (confini 10m semplificati + nomi delle isole).
# Uso (dalla cartella del progetto):
#   python3 tools/build_globe_countries.py countries.geojson countries110m.geojson [tolleranza_gradi] [ne_10m_geography_regions_polys.geojson]
# Richiede: pip install shapely
# Dati dei nomi (modificabili a mano): tools/islands.txt, tools/atolli_centri.txt, tools/island_groups.txt
# Scrive anche tools/isole_senza_nome.csv (poligoni ancora senza nome).
import json, sys, math, os, csv, gzip
from shapely.geometry import LinearRing, Polygon, Point
from shapely.strtree import STRtree
SRC10,SRC110=sys.argv[1],sys.argv[2]
TOL=float(sys.argv[3]) if len(sys.argv)>3 else 0.0015
SRCNE=sys.argv[4] if len(sys.argv)>4 else None
Q=500  # unita per grado (0.002 gradi ~ 220 m)
HERE=os.path.dirname(os.path.abspath(__file__))
NAME2CODE={"Dhekelia Sovereign Base Area":"DHE","Somaliland":"SOL","Kosovo":"XK","US Naval Base Guantanamo Bay":"GTM",
"Northern Cyprus":"NCY","Siachen Glacier":"SIC","Baykonur Cosmodrome":"BAY","Akrotiri Sovereign Base Area":"AKR",
"Indian Ocean Territories":"IOT","Coral Sea Islands":"CSI","Spratly Islands":"SPR","Clipperton Island":"CLI","Ashmore and Cartier Islands":"ASH"}
MAXD=0.05          # distanza massima (gradi) punto-elenco -> poligono se il punto non cade dentro
MAXAREA_NEAR=0.1   # in quel caso il poligono deve essere piccolo (gradi^2)
NE_BLACKLIST={'polinesia','melanesia','micronesia','arcipelago malese','grandi isole della sonda','indie occidentali','giappone','filippine',
 'isole britanniche','nuova zelanda','kiribati','figi','tonga','tuvalu','vanuatu','palau','seychelles','maldive','bahamas','capo verde',
 'arcipelago delle comore','tokelau','wallis','nuova caledonia','isole marshall','guam','isole vergini','falkland is.','yap is.','isole cook meridionali',
 'grandi antille','piccole antille','isole mascarene','isole caroline','isole marianne','isole samoa','isole salomone','isola christmas','fær øer'}

def read_table(fn):
    rows=[]
    path=os.path.join(HERE,fn)
    if not os.path.exists(path): return rows
    for line in open(path,encoding='utf-8'):
        line=line.strip()
        if line and not line.startswith('#'): rows.append(line.split('|'))
    return rows
ISL={}      # codice -> [(nome,lat,lng,grande)]
for n,c,la,lo in read_table('islands.txt'):
    ISL.setdefault(c,[]).append((n.lstrip('*'),float(la),float(lo),n.startswith('*')))
CEN={}      # codice -> [(nome,lat,lng,maxdeg)]
for r in read_table('atolli_centri.txt'):
    CEN.setdefault(r[1],[]).append((r[0],float(r[2]),float(r[3]),float(r[4]) if len(r)>4 else 0.6))
GRP={}      # codice -> [(nome,s,w,n,e)]
for n,c,s_,w_,n_,e_ in read_table('island_groups.txt'):
    GRP.setdefault(c,[]).append((n,float(s_),float(w_),float(n_),float(e_)))
REPORT={'unmatched':[],'too_big':[],'nearest':[],'named_list':0,'named_ne':0,'named_centers':0,'named_groups':0,'named_ne_groups':0,'ne_rejected':0}

g10=json.load(open(SRC10)); g110=json.load(open(SRC110))
lab={}
for f in g110['features']:
    p=f['properties']; c=p['ISO_A2_EH']
    if c=='-99': continue
    lab[c]=(p['LABEL_X'],p['LABEL_Y'],p.get('NAME_IT'))
def simp(ring,tolcap=None):
    pts=ring[:-1] if ring[0]==ring[-1] else ring
    if len(pts)<=6: return ring
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    diag=math.hypot(max(xs)-min(xs),max(ys)-min(ys))
    tol=min(tolcap if tolcap is not None else TOL,diag*0.04)
    try:
        r=LinearRing(pts).simplify(tol,preserve_topology=True)
        c=list(r.coords)
        if len(c)>=4: return [list(p) for p in c]
    except Exception: pass
    return ring
def q(ring,Qr=Q):
    out=[];last=None
    for x,y in ring:
        k=(round(x*Qr),round(y*Qr))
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
def fix(sh): return sh if sh.is_valid else sh.buffer(0)

# ---------- 1) geometrie ----------
feats=[];meta=[];nv=0;nv0=0
for f in g10['features']:
    p=f['properties']; iso=p['ISO3166-1-Alpha-2']; name=p['name']
    if iso=='-99': code=NAME2CODE.get(name,'')
    elif iso=='CN-TW': code='TW'
    else: code=iso
    g=f['geometry']; polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    out=[];best=None;shapes=[]
    # superficie totale approssimata (km2): gli Stati minuscoli e i buchi dei loro enclave usano una griglia 10 volte piu fine
    tot_km2=0
    for poly in polys:
        try:
            pg=Polygon(poly[0]); tot_km2+=pg.area*111*111*math.cos(math.radians(pg.centroid.y))
        except Exception: pass
    for poly in polys:
        rings=[];kinds=[]
        for ri,ring in enumerate(poly):
            nv0+=len(ring)
            xs=[pt[0] for pt in ring]; ys=[pt[1] for pt in ring]
            diag=math.hypot(max(xs)-min(xs),max(ys)-min(ys))
            fine=1
            if diag<0.5 and (ri>0 or tot_km2<400): fine=10
            r=q(simp(ring,0.0003 if fine>1 else None),Q*fine)
            if len(r)<4: continue
            if ri>0:
                a2=abs(sum(r[k][0]*r[k+1][1]-r[k+1][0]*r[k][1] for k in range(len(r)-1)))/2
                if a2<30: continue
            rings.append(r); kinds.append(fine)
        if not rings: continue
        nv+=sum(len(r) for r in rings)
        sh=Polygon([(x/(Q*kinds[0]),y/(Q*kinds[0])) for x,y in rings[0]])
        if best is None or sh.area>best[0]: best=(sh.area,sh.centroid)
        out.append([enc(r) if kd==1 else [kd,enc(r)] for r,kd in zip(rings,kinds)]); shapes.append(fix(sh))
    if not out: continue
    if code in lab: lx,ly,nit=lab[code]
    else: lx,ly,nit=round(best[1].x,3),round(best[1].y,3),None
    props={"c":code,"n":name,"x":lx,"y":ly}
    if nit: props["i"]=nit
    feats.append({"p":props,"g":out}); meta.append((code,name,shapes,{}))   # {} = nomi assegnati {indice: nome}

# ---------- 2) nomi delle isole ----------
def assign_list(code,shapes,res):
    cands=[]
    for ei,(nm,la,lo,big) in enumerate(ISL.get(code,[])):
        pt=Point(lo,la); found=False
        for i,sh in enumerate(shapes):
            if sh.is_empty: continue
            d=0.0 if sh.contains(pt) else sh.distance(pt)
            if d>MAXD or (d>0 and sh.area>MAXAREA_NEAR): continue
            found=True; cands.append((d,ei,i,nm,big,sh.area))
        if not found: REPORT['unmatched'].append((nm,code))
    cands.sort(key=lambda c:(c[0],c[1]))
    used=set()
    for d,ei,i,nm,big,area in cands:
        if ei in used or i in res: continue
        used.add(ei)
        if area>6 and not big: REPORT['too_big'].append((nm,code,round(area,1))); continue
        res[i]=nm; REPORT['named_list']+=1
        if d>0: REPORT['nearest'].append((nm,code,round(d,3),round(area,3)))
def clean_ne(name):
    name=(name or '').strip()
    if name[:1].islower(): name=name[0].upper()+name[1:]
    return name
# 2b) Natural Earth: isole singole (punti etichetta) e arcipelaghi (poligoni)
ne_isl=[];ne_grp=[]
if SRCNE:
    ne=json.load(open(SRCNE))
    for f in ne['features']:
        p=f['properties']; cl=p['FEATURECLA']
        if cl not in ('Island','Island group'): continue
        nm=clean_ne(p.get('NAME_IT') or p.get('NAME'))
        if not nm: continue
        sh=fix(Polygon(f['geometry']['coordinates'][0],f['geometry']['coordinates'][1:])) if f['geometry']['type']=='Polygon' else None
        if sh is None:
            from shapely.geometry import shape
            sh=fix(shape(f['geometry']))
        if cl=='Island': ne_isl.append((nm,sh.representative_point(),sh.area))
        elif nm.lower() not in NE_BLACKLIST and p['NAME'].lower() not in NE_BLACKLIST: ne_grp.append((nm,sh))
def assign_ne_islands():
    allp=[];owner=[]
    for fi,(code,name,shapes,res) in enumerate(meta):
        for i,sh in enumerate(shapes):
            if not sh.is_empty: allp.append(sh); owner.append((fi,i))
    tree=STRtree(allp)
    for nm,pt,nearea in ne_isl:
        best=None
        for k in tree.query(pt.buffer(MAXD)):
            sh=allp[k]; d=0.0 if sh.contains(pt) else sh.distance(pt)
            if d>MAXD or (d>0 and sh.area>MAXAREA_NEAR): continue
            if nearea>0.002 and not (0.15<=sh.area/nearea<=6): continue
            if best is None or d<best[0] or (d==best[0] and sh.area<allp[best[1]].area): best=(d,k)
        if best is None: REPORT['ne_rejected']+=1; continue
        fi,i=owner[best[1]]; res=meta[fi][3]
        if i in res: continue
        res[i]=nm; REPORT['named_ne']+=1
def assign_centers(code,shapes,res):
    for i,sh in enumerate(shapes):
        if i in res or sh.is_empty or sh.area>2: continue
        c=sh.representative_point(); best=None
        for nm,la,lo,md in CEN.get(code,[]):
            d=math.hypot(c.x-lo,c.y-la)
            if d<=md and (best is None or d<best[0]): best=(d,nm)
        if best: res[i]=best[1]; REPORT['named_centers']+=1
def assign_groups(code,shapes,res):
    for i,sh in enumerate(shapes):
        if i in res or sh.is_empty or sh.area>=1: continue
        c=sh.representative_point()
        for (gn,s_,w_,n_,e_) in GRP.get(code,[]):
            if s_<=c.y<=n_ and w_<=c.x<=e_: res[i]=gn; REPORT['named_groups']+=1; break
def assign_ne_groups(shapes,res):
    for i,sh in enumerate(shapes):
        if i in res or sh.is_empty or sh.area>=1: continue
        c=sh.representative_point(); best=None
        for nm,gsh in ne_grp:
            if gsh.contains(c) and (best is None or gsh.area<best[0]): best=(gsh.area,nm)
        if best: res[i]=best[1]; REPORT['named_ne_groups']+=1
for code,name,shapes,res in meta:
    if code: assign_list(code,shapes,res)
assign_ne_islands()
for code,name,shapes,res in meta:
    if code: assign_centers(code,shapes,res)
    if code: assign_groups(code,shapes,res)
    assign_ne_groups(shapes,res)
UNNAMED=[]
for feat,(code,name,shapes,res) in zip(feats,meta):
    if res: feat["s"]={str(k):v for k,v in res.items()}
    for i,sh in enumerate(shapes):
        if i not in res and not sh.is_empty:
            c=sh.representative_point(); UNNAMED.append((code,name,round(c.y,3),round(c.x,3),round(sh.area*111*111*math.cos(math.radians(c.y)),1)))
with open(os.path.join(HERE,'isole_senza_nome.csv'),'w',newline='',encoding='utf-8') as fh:
    w=csv.writer(fh); w.writerow(['codice','paese','lat','lng','area_km2']); w.writerows(sorted(UNNAMED,key=lambda r:(r[0],-r[4])))

print('vertices',nv0,'->',nv,'features',len(feats))
for k in ('unmatched','too_big','nearest'): print(k,len(REPORT[k]),REPORT[k] if k!='nearest' else '')
print({k:v for k,v in REPORT.items() if isinstance(v,int)},'senza nome:',len(UNNAMED))
js="window.ATLANTE_GLOBE_COUNTRIES="+json.dumps({"q":Q,"v":2,"f":feats},separators=(',',':'),ensure_ascii=False)+";\n"
open('assets/globe-countries.js','w').write(js)
print('js bytes',len(js.encode()),'gzip',len(gzip.compress(js.encode())))