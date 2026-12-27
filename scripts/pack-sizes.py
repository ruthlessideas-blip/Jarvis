# Turns the downloaded size guides into src/data/sizes.json. Run from the repo root after fetch-sizes.mjs.
import html,json,glob,re,os
from fractions import Fraction
S='sizes-raw/'
fam={x['id']:x for x in json.load(open('src/data/catalog.json'))['products']}
def num(v):
    v=str(v or '').replace('″','').replace('"','').strip()
    try:
        return round(float(sum(Fraction(p) for p in v.split())),2)
    except Exception: return None
out={};bad=0
for f in glob.glob(S+'*.json'):
    i=int(os.path.basename(f)[:-5]); 
    try: r=json.load(open(f))['result']
    except Exception: continue
    if not isinstance(r,dict): continue
    t=[x for x in r.get('size_tables',[]) if x['type']=='product_measure' and x['unit'].startswith('inch')]
    if not t: continue
    m={x['type_label'].strip().lower():{v['size']:num(v.get('value') or v.get('min_value')) for v in x['measurements' if 0 else 'values']} for x in t[0]['measurements']}
    if 'a' in m:
        d=html.unescape(re.sub('<[^>]+>',' ',(t[0].get('image_description') or '')));d=re.sub(r'\s+',' ',d.replace('\xa0',' '))
        lab={a.lower():b.strip(' -:').lower() for a,b in re.findall(r'\b([A-F])\s*[-:]?\s+(.+?)(?=\s+[A-F]\b|$)',d)}
        m={lab.get(k,k):v for k,v in m.items()}
    L=next((m[k] for k in m if k in('length','bag height','height','body length','full body length','body length (from hps)')),None)
    W=next((m[k] for k in m if k in('width','bag width','chest width','1/2 chest width','chest width (laid flat)','half chest width','half chest','chest','body width')),None)
    SL=next((m[k] for k in m if k in('sleeve length','sleeve')),None)
    if not W or not L: bad+=1; continue
    rows=[]
    for s in fam[i]['sizes']:
        w,l=W.get(s),L.get(s)
        if w and l: rows.append([s,l,w]+([SL[s]] if SL and SL.get(s) else []))
    mid=[r[2] for r in rows]
    if not rows: continue
    # Only flat widths are usable. A full chest measurement would be about twice as big.
    if fam[i]['family'] in('tote','bag'): pass
    elif max(mid)>42 or min(mid)<6: bad+=1; continue
    out[i]=rows
json.dump(out,open('src/data/sizes.json','w'),separators=(',',':'))
print(len(out),'with sizes',bad,'without',len(glob.glob(S+'*.json')))
