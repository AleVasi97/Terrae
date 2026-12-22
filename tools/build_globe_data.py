# Uso: python3 tools/build_globe_data.py earth-blue-marble.jpg earth-topology.png
# Genera assets/globe-data.js (texture WebP + bandiere speciali da assets/flags come data URI).
import sys, io, os, json, base64
from PIL import Image
def b64(b, mime): return f"data:{mime};base64," + base64.b64encode(b).decode()
def webp(path, mode, q):
    buf = io.BytesIO(); Image.open(path).convert(mode).save(buf, 'WEBP', quality=q, method=6); return b64(buf.getvalue(), 'image/webp')
earth = webp(sys.argv[1], 'RGB', 78)
bump = webp(sys.argv[2], 'L', 75)
flags = {fn[:-4]: b64(open('assets/flags/' + fn, 'rb').read(), 'image/png') for fn in sorted(os.listdir('assets/flags')) if fn in ('xk.png','kos.png','abk.png','ost.png','sol.png','trn.png','ncy.png')}
open('assets/globe-data.js', 'w').write("window.ATLANTE_GLOBE_DATA=%s;\n" % json.dumps({"earth": earth, "bump": bump, "flags": flags}, separators=(',', ':')))
