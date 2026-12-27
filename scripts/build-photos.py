"""Turns stock photos of people in plain clothes into relightable garments for src/photos/.

For each photo: line it up with the others, cut cloth from skin and background, and divide out the original color
so only light and shadow remain. The app then dyes that light and shadow any color and sets artwork into it.
Usage: build-photos.py <folder of 2700px originals> <u2net_cloth_seg.onnx> <output folder>
Sources and licenses: docs/photo-credits.md. Needs numpy, opencv-python-headless, onnxruntime.
"""
import os, sys, json, numpy as np, cv2, onnxruntime as ort
SRC, MODEL, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
BASE = 1800  # landmark coordinates are written against an 1800 px wide copy
so = ort.SessionOptions(); so.intra_op_num_threads = 4
net = None
S1 = dict(w=1300, h=1138, top=138)

P = {
 'tee-front': dict(src='simple-beige-mens-shirt', a=(905, 200), k=1.0, L=[(440,215),(480,300),(490,420),(495,540),(510,690),(515,1201)], R=[(1345,190),(1310,270),(1300,400),(1310,520),(1320,560),(1315,720),(1300,1201)], gamma=1.0, ref=60, neck=30, hem=735),
 'long-front': dict(src='mens-tunic-in-grey', a=(903, 90), k=1.54, L=[(572,185),(600,230),(640,290),(655,400),(660,500),(665,640),(690,772),(700,1000)], R=[(1232,165),(1200,210),(1150,290),(1115,380),(1110,480),(1130,600),(1150,720),(1160,780),(1165,1000)], gamma=.55, ref=62, neck=34, soft=.62),
 'bomber-front': dict(src='black-jacket-for-men', a=(898, 190), k=1.0, L=[(400,190),(470,330),(500,400),(515,500),(520,620),(515,760),(520,900),(495,1000),(500,1200)], R=[(1380,190),(1310,320),(1295,450),(1275,560),(1270,700),(1255,800),(1260,960),(1270,1100),(1290,1200)], gamma=.5, ref=58, soft=.7, collar=[(700,0),(755,0),(780,50),(820,110),(870,175),(890,190),(905,190),(930,170),(1000,90),(1030,30),(1040,0),(1080,0),(1075,60),(1050,120),(980,185),(890,200),(810,180),(740,130),(712,80)], keep=[(877,200),(928,200),(925,260),(918,400),(925,800),(918,1201),(884,1201),(892,800),(884,400),(880,260)]),
 'wind-front': dict(src='lightweight-mens-jacket', a=(945, 118), k=1.37, L=[(590,120),(625,220),(650,330),(645,470),(640,600),(620,800),(620,1000)], R=[(1325,130),(1290,240),(1235,330),(1215,430),(1210,560),(1215,800),(1220,1000)], gamma=.8, ref=60, soft=.8, inner=[(850,60),(860,130),(872,200),(872,300),(850,420),(830,560),(812,700),(795,830),(770,960),(1050,960),(1040,800),(1030,650),(1018,500),(1010,380),(1020,280),(1050,190),(1070,120),(1060,40),(960,20)], two=True),
 'tee-back': dict(src='menswear-beige-t-shirt', a=(905, 150), k=1.07, back=1, L=[(462,290),(480,430),(500,520),(530,640),(545,760),(545,1201)], R=[(1335,260),(1310,370),(1300,480),(1290,560),(1240,650),(1235,740),(1250,1201)], gamma=1.0, ref=60, neck=26, hem=775),
 'long-back': dict(src='dark-grey-mens-shirt-back', a=(880, 192), k=1.54, back=1, L=[(545,330),(575,420),(590,550),(620,660),(632,800),(635,1000)], R=[(1200,325),(1150,420),(1110,540),(1100,600),(1115,700),(1135,800),(1140,1000)], gamma=.55, ref=62, neck=26, soft=.62),
}
box = lambda a, r: cv2.blur(a, (2*r+1, 2*r+1), borderType=cv2.BORDER_REPLICATE)
gb = lambda a, s: cv2.GaussianBlur(a, (0, 0), s, borderType=cv2.BORDER_REPLICATE)
def guided(I, p, r, eps):
    mi, mp = box(I, r), box(p, r); a = (box(I*p, r)-mi*mp)/(box(I*I, r)-mi*mi+eps); b = mp-a*mi; return np.clip(box(a, r)*I+box(b, r), 0, 1)
def cloth_prob(im):
    global net
    net = net or ort.InferenceSession(MODEL, so); x = cv2.resize(im, (768, 768), interpolation=cv2.INTER_AREA)[..., ::-1].astype(np.float32)
    o = net.run(None, {net.get_inputs()[0].name: ((x-.5)/.5).transpose(2, 0, 1)[None]})[0][0]; o = o-o.max(0); p = np.exp(o); p /= p.sum(0)
    return [cv2.resize(q, (im.shape[1], im.shape[0]), interpolation=cv2.INTER_CUBIC) for q in p]
def fill(a, known):
    """Push-pull: carry values from the known area smoothly into the unknown one, coarse to fine."""
    a = (a if a.ndim == 3 else a[..., None]).astype(np.float32); w = known.astype(np.float32); d3 = lambda x: x if x.ndim == 3 else x[..., None]; lv = [(a*w[..., None], w)]
    while min(lv[-1][1].shape) > 4: lv.append((d3(cv2.pyrDown(lv[-1][0])), cv2.pyrDown(lv[-1][1])))
    est = d3(lv[-1][0])/np.maximum(lv[-1][1], 1e-4)[..., None]
    for n, m in reversed(lv[:-1]):
        est = d3(cv2.resize(est, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_LINEAR)); t = np.clip(m*4, 0, 1)[..., None]; est = est*(1-t)+n/np.maximum(m, 1e-4)[..., None]*t
    return est if est.shape[2] > 1 else est[..., 0]
def poly(shape, pts, soft=1.2):
    m = np.zeros(shape, np.float32); cv2.fillPoly(m, [np.round(np.array(pts)*8).astype(np.int32)], 1.0, cv2.LINE_AA, 3); return gb(m, soft) if soft else m
def round_off(p, n=3):
    for _ in range(n): p = [q for a, b in zip(p, p[1:]+p[:1]) for q in ((a[0]*.75+b[0]*.25, a[1]*.75+b[1]*.25), (a[0]*.25+b[0]*.75, a[1]*.25+b[1]*.75))]
    return p
def load(name): return cv2.imread(f'{SRC}/{name}.jpg').astype(np.float32)/255
def warp(img, M, size, flags=cv2.INTER_AREA): return cv2.warpAffine(img, M, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
lum = lambda a: a[..., 0]*.114+a[..., 1]*.587+a[..., 2]*.299
def shade_of(L, mask, ref, gamma, light=1.0):
    r = np.percentile(L[mask > .95], ref); S = np.power(np.maximum(L, .004)/r, gamma); return np.clip(S*light, 0, 2), r
def smooth_noise(S, heather=False, soft=1.0):
    """Drop yarn speckle, keep folds, then pull the deepest shadows and highlights in so light dyes don't burn out."""
    S = np.clip(S, .02, 2).astype(np.float32)
    if heather: S = cv2.fastNlMeansDenoising(np.clip(S*127, 0, 255).astype(np.uint8), None, 34, 5, 21).astype(np.float32)/127; S = cv2.bilateralFilter(gb(S, .9), 9, .12, 4)
    else: S = cv2.bilateralFilter(S, 9, .16, 3.2)
    if soft < 1: l = np.log(np.maximum(S, .02)); b = gb(l, 14); S = np.exp(b*soft+(l-b)*min(1, soft+.12))
    return S
def save(name, photo, S, A, Z, q=80):
    """photo holds everything except the cloth. -shade is light and shadow. -mask: G coverage, B part (0 body, 85 sleeve, 170 trim, 255 bottoms)."""
    cv2.imwrite(f'{OUT}/{name}.webp', np.clip(photo*255, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    cv2.imwrite(f'{OUT}/{name}-shade.webp', np.clip(S*127.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
    m = np.zeros(A.shape+(3,), np.uint8); m[..., 1] = np.clip(np.round(A*15)*17, 0, 255); m[..., 0] = Z; m[..., 2] = 0
    cv2.imwrite(f'{OUT}/{name}-mask.webp', m, [cv2.IMWRITE_WEBP_QUALITY, 101])

plate = {}
def studio(name):
    c = P[name]; W, H = S1['w'], S1['h']; top = 150 if c.get('back') else S1['top']; im = load(c['src']); f = im.shape[1]/BASE; k = c['k']/f; a = c['a']
    M = np.array([[k, 0, W/2-a[0]*f*k], [0, k, top-a[1]*f*k]], np.float32)
    pr = cloth_prob(im); G = np.clip(pr[1]+pr[3]+(pr[2] if c.get('two') else 0), 0, 1).astype(np.float32)
    I = warp(im, M, (W, H)); g = np.clip(warp(G, M, (W, H)), 0, 1); T = lambda pts: [((x*f)*k+M[0, 2], (y*f)*k+M[1, 2]) for x, y in pts]
    # The studio wall is a smooth gradient: fit it, then shift every photo onto one shared wall.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); X = np.stack([np.ones_like(xx), xx/W, yy/H, (xx/W)**2, (yy/H)**2, xx*yy/W/H], -1)
    hsv = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); wall = (hsv[..., 0] > 165) & (hsv[..., 0] < 215) & (hsv[..., 1] > .04) & (hsv[..., 1] < .45) & (hsv[..., 2] > .5) & (g < .02); wall = cv2.erode(wall.astype(np.uint8), np.ones((9, 9))) > 0
    co = np.linalg.lstsq(X[wall][::23], I[wall][::23], rcond=None)[0]; bg = (X @ co).astype(np.float32); plate.setdefault('bg', bg)
    diff = np.abs(I-bg).max(-1); isbg = gb((diff < .075).astype(np.float32), 1.5)
    # Cloth edge: the network finds the garment, the photo's own edges sharpen it.
    a0 = guided(lum(I), g, 6, 2e-4); A = np.clip((a0-.25)/.5, 0, 1); A[(isbg > .9)] = 0
    if c.get('two'): A *= 1-poly((H, W), T(c['inner']), 1.0)
    keep = poly((H, W), T(c['keep']), .8) if 'keep' in c else np.zeros((H, W), np.float32)
    if c.get('two'):
        v, s = hsv[..., 2], hsv[..., 1]; white = gb(((v > .62) & (s < .28) & (g > .3)).astype(np.float32), 1.0); keep = np.clip(cv2.dilate(white, np.ones((5, 5)))*1.4, 0, 1)
    sl = poly((H, W), [(-9, -9)]+T([(c['L'][0][0], -400)])+T(c['L'])+[(-9, H+400)], 1.0)+poly((H, W), [(W+9, -9)]+T([(c['R'][0][0], -400)])+T(c['R'])+[(W+9, H+400)], 1.0)
    Z = np.where(sl > .5, 85, 0).astype(np.uint8); solid = A > .95; L = lum(I)
    if 'hem' in c: Z[yy > T([(0, c['hem'])])[0][1]] = 0
    if c.get('two'):  # two-tone shell: flatten each color on its own, lower half becomes the panel color
        blue = gb(((I[..., 0]-I[..., 2]) > .22).astype(np.float32), 2) > .5; blue = cv2.morphologyEx(blue.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((25, 25))) > 0; lineY = T([(0, 560)])[0][1]
        up = blue | (yy < lineY-40); S = np.zeros((H, W), np.float32)
        for m, gm in ((up, .9), (~up, .5)): s2, _ = shade_of(L, (solid & m & (keep < .1)).astype(np.float32), 60, gm); S[m] = s2[m]
        Z[:] = np.where(up, 0, 85)
    else: S, _ = shade_of(L, A*(1-keep), c['ref'], c['gamma'])
    skin = (g < .3) & (isbg < .3) & (yy < top+60); 
    if 'neck' in c: d = cv2.distanceTransform((~skin).astype(np.uint8), cv2.DIST_L2, 5); off = np.abs(xx-W/2-(20 if c.get('back') else 0)); near = (d < c['neck']*(np.sqrt(np.clip((215-off)/90, 0, 1)) if c.get('back') else 1)) & (off < 215); Z[near & (A > .1)] = 170
    if 'collar' in c: Z[poly((H, W), T(c['collar']), 0) > .5] = 170
    S = fill(S, solid & (keep < .1)); S = smooth_noise(S, 'long' in name, c.get('soft', 1))
    ph = I*(plate['bg']/np.maximum(bg, .05)); A = A*(1-keep); ph = np.where((A > .02)[..., None], fill(ph, cv2.dilate((A > .02).astype(np.uint8), np.ones((5, 5))) == 0), ph)
    # Exposure differs a little from shot to shot. Bring skin to one shared level so two photos can meet at a neckline.
    J = I*(plate['bg']/np.maximum(bg, .05)); hs2 = cv2.cvtColor(J, cv2.COLOR_BGR2HSV); sk = (A < .02) & (isbg < .3) & (J[..., 2]-J[..., 0] > .12) & (hs2[..., 1] > .2)
    side = 'back' if c.get('back') else 'front'; med = np.median(J[sk & (yy < top+10)], 0); goal = plate.setdefault('skin'+side, med); gain = np.clip(goal/med, .75, 1.35); m = np.clip(gb(cv2.dilate(sk.astype(np.uint8), np.ones((7, 7))).astype(np.float32), 5), 0, 1)[..., None]*(1-isbg[..., None]); lift = 1+(gain-1)*m; ph = ph*lift; J = J*lift
    return dict(photo=ph, S=S, A=A, Z=Z, I=J, skin=skin, T=T, keep=keep, top=top)

def hooded(long, zip_from=None):
    """The studio long sleeve, given a real fleece hood photographed on another model."""
    H, W = long['A'].shape; im = load('man-in-tan-hoodie-looks-up-at-camera'); f = im.shape[1]/1500; k = .63/f; cx, cy = 785*f, 1072*f
    M = np.array([[k, 0, W/2-cx*k], [0, k, long['top']+66-cy*k]], np.float32); I = warp(im, M, (W, H)); T = lambda pts: [((x*f)*k+M[0, 2], (y*f)*k+M[1, 2]) for x, y in pts]
    outer = [(560,430),(470,490),(400,560),(345,650),(308,715),(305,765),(330,835),(395,925),(510,1005),(640,1052),(740,1074),(800,1078),(900,1066),(1010,1028),(1120,948),(1205,835),(1232,745),(1216,665),(1185,565),(1140,470),(1100,400),(560,380)]
    inner = [(560,430),(480,520),(410,610),(376,680),(372,740),(392,805),(440,885),(520,945),(620,985),(700,1008),(785,1040),(870,1022),(935,985),(1010,935),(1085,868),(1150,785),(1188,700),(1192,640),(1160,540),(1110,440),(1050,380),(600,380)]
    O, N = poly((H, W), T(outer)), poly((H, W), T(inner)); L = lum(I); skinish = (I[..., 2]-I[..., 0] > .16) | (L < .12); pearl = poly((H, W), T([(580,760),(620,760),(660,880),(760,970),(740,1010),(640,960),(580,860)]), 0) > .5
    chin = poly((H, W), T([(700,900),(950,900),(945,1000),(900,1050),(790,1050),(740,985)]), 0) > .5; holes = np.zeros((H, W), bool)
    for x, y in T([(640, 1018), (982, 992)]): cv2.circle(h := holes.astype(np.uint8), (int(x), int(y)), 13, 1, -1); holes |= h > 0
    ok = ~(cv2.dilate((skinish | pearl | chin | holes).astype(np.uint8), np.ones((9, 9))) > 0); lip = (O > .5) & (N < .5); S = long['S'].copy(); r = np.percentile(L[lip & ok], 62)
    Sl = fill(L/r, lip & ok & (O > .97)); Si = fill(L/r, (N > .97) & ok); Si = np.minimum(Si, .62)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); below = np.clip(gb(O, 16)*1.3, 0, 1)*(1-O); S = S*(1-.42*below)
    edge = np.clip(1-np.abs(gb(N, 1)-.5)*3, 0, 1); S = S*(1-O)+Sl*O; S = S*(1-N)+Si*N*(.82+.18*np.clip((yy-20)/200, 0, 1)); S *= 1-.30*edge
    # Neck in front of the lining, tucked behind the front lip, with the shadow it throws.
    nk = gb(((long['skin']) & (yy < long['top']+2)).astype(np.float32), 1.4); S = np.where(N > .5, S*(1-.4*np.clip(gb(nk, 14), 0, 1)), S); photo = long['photo'].copy(); A = np.maximum(long['A'], O); A = A*(1-nk*N)
    photo = photo*(1-nk[..., None])+long['I']*nk[..., None]; Z = long['Z'].copy(); Z[(Z == 170)] = 0; Z[O > .5] = 0
    c = W/2; u = lambda x, y: (c+x, long['top']+y); 
    # Front pocket, sewn with a double edge and a shadowed hand opening.
    pk = [u(-205, 705), u(205, 705), u(300, 890), u(300, 1100), u(-300, 1100), u(-300, 890)]; wob = lambda p: [(x+4*np.sin(y/60), y+3*np.sin(x/70)) for x, y in p]; dens = []
    for i in range(6):
        a, b = np.array(pk[i]), np.array(pk[(i+1) % 6]); dens += [tuple(a+(b-a)*t) for t in np.linspace(0, 1, 24, endpoint=False)]
    pkm = poly((H, W), wob(dens), 0); ring = np.clip(gb(cv2.morphologyEx(pkm, cv2.MORPH_GRADIENT, np.ones((3, 3))), 1.1)*1.5, 0, 1); lift = np.clip(gb(pkm, 7)-pkm*2, 0, 1); body = (Z == 0).astype(np.float32)
    S = S*(1-.42*ring*body)*(1-.30*lift*body); inn = cv2.erode(pkm, np.ones((19, 19))); st = np.clip(gb(cv2.morphologyEx(inn, cv2.MORPH_GRADIENT, np.ones((3, 3))), .9), 0, 1); S = S*(1-.13*st*body); S = S*(1+.06*np.clip(gb(np.roll(pkm, 5, 0), 3)-pkm, 0, 1)*body)
    if zip_from is None:  # drawcords
        for side, x0, y0, ln in ((-1, -82, 42, 285), (1, 88, 36, 262)):
            t = np.linspace(0, 1, 60); xs = c+x0+side*(10*np.sin(t*2.6)+4*t); ys = long['top']+y0+t*ln; cord = np.zeros((H, W), np.float32); cv2.polylines(cord, [np.stack([xs, ys], 1).astype(np.float32).reshape(-1, 1, 2).astype(np.int32)], False, 1, 11, cv2.LINE_AA); sh = np.zeros_like(cord); cv2.polylines(sh, [np.stack([xs+7, ys+7], 1).astype(np.int32).reshape(-1, 1, 2)], False, 1, 14, cv2.LINE_AA)
            S *= 1-.45*gb(sh, 4)*(1-cord); core = gb(cord, 2.4); braid = .07*np.sin((yy*.9+xx*side*.9)); S = S*(1-cord)+cord*np.clip(.5+.62*core+braid-.12*np.clip((xx-np.interp(yy, ys, xs))/6, -1, 1), 0, 1.3); Z[cord > .5] = 170
            ex, ey = int(xs[0]), int(ys[0]); cv2.circle(ey0 := np.zeros((H, W), np.float32), (ex, ey), 11, 1, 3, cv2.LINE_AA); S *= 1-.5*gb(ey0, .8)
    else:
        z = zip_from; Kz = gb(((np.abs(xx-c) < 26) & (yy > long['top']+58)).astype(np.float32), 1.0); zz = np.clip(z['keep'], 0, 1)*Kz; photo = photo*(1-zz[..., None])+z['I']*zz[..., None]; A = A*(1-zz); S = S*(1-.34*np.clip(gb(zz, 9)*1.6, 0, 1)*(1-zz))
    return dict(photo=photo, S=np.clip(S, 0, 2), A=np.clip(A, 0, 1), Z=Z)

def lifestyle(name, src, crop, size, polys, hue=None, gamma=1.0, ref=62):
    im = load(src); f = im.shape[1]/(1500 if im.shape[0] > im.shape[1] else BASE); x0, y0, x1, y1 = crop; k = size/((x1-x0)*f); W, H = size, round(size*(y1-y0)/(x1-x0)); M = np.array([[k, 0, -x0*f*k], [0, k, -y0*f*k]], np.float32)
    pr = cloth_prob(im); G = np.clip(1-pr[0], 0, 1).astype(np.float32); I = warp(im, M, (W, H)); g = np.clip(warp(G, M, (W, H)), 0, 1); T = lambda pts: [((x-x0)*f*k, (y-y0)*f*k) for x, y in pts]; pm = {n: poly((H, W), round_off(T(v)) if n == 'trim' else T(v), .8) for n, v in polys.items()}
    if 'add' in pm: g = np.maximum(g, pm['add'])
    if 'cut' in pm: g *= 1-pm['cut']
    if 'only' in pm: g *= pm['only']
    if hue: g *= np.maximum(hue(I), gb(cv2.erode(pm['only'], np.ones((61, 61))), 3))
    A = np.clip((guided(lum(I), g, 5, 1.5e-4)-.25)/.5, 0, 1); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); sk = gb(((I[..., 2]-I[..., 0] > .17) & (hs[..., 1] > .3)).astype(np.float32), 1.2); A *= 1-np.clip(sk*1.5-.3, 0, 1)
    if 'only' in pm: A *= pm['only']
    n, lab, st, _ = cv2.connectedComponentsWithStats((A > .5).astype(np.uint8)); small = np.isin(lab, [i for i in range(1, n) if st[i, 4] < 2500]); A[cv2.dilate(small.astype(np.uint8), np.ones((5, 5))) > 0] = 0
    holes = (A < .5).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(holes); A[np.isin(lab, [i for i in range(1, n) if st[i, 4] < 1800])] = 1
    Z = np.zeros((H, W), np.uint8)
    for n, v in (('sleeve', 85), ('trim', 170), ('bottoms', 255)):
        for q in [m for m in pm if m.startswith(n)]: Z[pm[q] > .5] = v
    S, _ = shade_of(lum(I), A, ref, gamma); S = smooth_noise(fill(S, A > .95)); ph = np.where((A > .02)[..., None], fill(I, cv2.dilate((A > .02).astype(np.uint8), np.ones((5, 5))) == 0), I); return dict(photo=ph, S=S, A=A, Z=Z)

def hood_back(long):
    """The long sleeve from behind, with a real hood lying on the back. The print on that hood is taken off."""
    H, W = long['A'].shape; im = load('kids-hoodie-back'); f = im.shape[1]/5000; u = .92; k = u/(2.9*f); tx, ty = W/2+20-485*u, 168-358*u; M = np.array([[k, 0, tx-1200*f*k], [0, k, ty]], np.float32); big = cv2.GaussianBlur(im, (0, 0), .4/k) if k < .7 else im; I = warp(big, M, (W, H)); T = lambda p: [(x*u+tx, y*u+ty) for x, y in p]
    O = poly((H, W), round_off(T([(300,217),(330,206),(372,236),(400,300),(560,290),(566,262),(594,202),(622,184),(680,200),(733,248),(738,330),(713,450),(640,570),(560,660),(513,702),(480,668),(400,588),(320,500),(272,420),(248,330),(252,270)]), 2))
    N = poly((H, W), round_off(T([(322,212),(348,204),(372,236),(420,255),(545,250),(596,200),(561,275),(572,300),(556,338),(520,352),(480,356),(425,350),(388,332),(356,292),(346,250)]), 2)); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); blue = (hs[..., 0] > 190) & (hs[..., 0] < 225) & (hs[..., 1] > .6); L = lum(I); lip = (O > .5) & (N < .5); ok = lip & (cv2.erode(blue.astype(np.uint8), np.ones((9, 9))) > 0); r = np.percentile(L[ok], 55); Sl = gb(fill(L/r, ok), 1.2)
    seam = T([(476,362),(480,470),(484,580),(513,700)]); sm = np.zeros((H, W), np.float32); cv2.polylines(sm, [np.array(seam, np.float32).astype(np.int32).reshape(-1, 1, 2)], False, 1, 3, cv2.LINE_AA); Sl = Sl*(1-.3*gb(sm, 1.6)*1.6); yy = np.mgrid[0:H, 0:W][0].astype(np.float32); edge = np.clip(1-np.abs(gb(N, 1)-.5)*3, 0, 1); rim = cv2.distanceTransform((O > .5).astype(np.uint8), cv2.DIST_L2, 5); Sl = Sl*(1-.28*np.exp(-rim/7))
    nk = gb((long['skin'] & (yy < 175)).astype(np.float32), 1.4); S = long['S']*(1-.5*np.clip(gb(O, 15)*1.3, 0, 1)*(1-O)); S = S*(1-O)+Sl*O; S = S*(1-N)+.42*N; S = S*(1-.3*edge); vis = N*nk; A = np.maximum(long['A'], O)*(1-vis); ph = long['photo']*(1-nk[..., None])+long['I']*nk[..., None]; Z = long['Z'].copy(); Z[Z == 170] = 0; Z[np.maximum(O, N) > .5] = 255
    return dict(photo=ph, S=np.clip(S, 0, 2), A=np.clip(A, 0, 1), Z=Z)

def polo(tee):
    """The T-shirt, given a real shirt collar. The button placket is drawn."""
    H, W = tee['A'].shape; im = load('person-holds-up-an-orange-dress-shirt'); f = im.shape[1]/5000; u = .70; k = u/(2.444*f); tx, ty = W/2-422*u, tee['top']+26-452*u; M = np.array([[k, 0, tx-1700*f*k], [0, k, ty-250*f*k]], np.float32); big = cv2.GaussianBlur(im, (0, 0), .4/k) if k < .7 else im; I = warp(big, M, (W, H)); T = lambda p: [(x*u+tx, y*u+ty) for x, y in p]
    O = poly((H, W), T([(205,95),(140,140),(133,185),(165,290),(200,380),(262,560),(282,570),(330,522),(418,455),(470,520),(545,587),(560,580),(600,480),(660,340),(727,200),(690,150),(640,85),(245,62)]), 1); N = poly((H, W), T([(225,40),(249,195),(285,310),(340,380),(400,435),(422,452),(440,435),(520,368),(570,300),(597,204),(625,40)]), 1); C = O*(1-N); L = I[..., 2]*.85+lum(I)*.15; r = np.percentile(L[C > .95], 60); Sc = np.clip(np.power(fill(np.maximum(L, .004)/r, C > .95), .6), .3, 1.5)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); S = tee['S'].copy(); A = tee['A'].copy(); Z = tee['Z'].copy(); Z[Z == 170] = 0; nk = gb((tee['skin'] & (yy < tee['top']+6)).astype(np.float32), 1.4); S = np.where(N > .5, S*.5, S); c = W/2; y0, y1 = tee['top']+24, tee['top']+262; bx = poly((H, W), [(c-21, y0-20), (c+21, y0-20), (c+21, y1), (c-21, y1)], .6); ring = np.clip(gb(cv2.morphologyEx(bx, cv2.MORPH_GRADIENT, np.ones((3, 3))), .9)*1.4, 0, 1); S = S*(1-.3*ring)*(1-.22*np.clip(gb(bx, 6)-bx*2, 0, 1)); i2 = cv2.erode(bx, np.ones((11, 11))); S = S*(1-.13*np.clip(gb(cv2.morphologyEx(i2, cv2.MORPH_GRADIENT, np.ones((3, 3))), .8), 0, 1)); Z[bx > .5] = 0
    for y in (y0+78, y0+172):
        d = np.hypot(xx-c, yy-y); b = np.clip(9.5-d, 0, 1); S = S*(1-.45*np.exp(-np.maximum(np.hypot(xx-c-2, yy-y-3)-8, 0)/3)*(1-b)); btn = .95+.16*np.clip((y-yy)/9, -1, 1)-.18*np.exp(-((d-6.5)/1.3)**2)
        for hx, hy in ((-2, -2), (2, -2), (-2, 2), (2, 2)): btn -= .5*np.exp(-(((xx-c-hx)**2+(yy-y-hy)**2)/1.1))
        S = S*(1-b)+btn*b; Z[b > .5] = 170
    S = S*(1-.5*np.clip(gb(np.roll(C, (7, 0), (0, 1)), 7)*1.3, 0, 1)*(1-C)*(1-N)); S = S*(1-C)+Sc*C; e = np.clip(gb(cv2.morphologyEx((C > .5).astype(np.float32), cv2.MORPH_GRADIENT, np.ones((3, 3))), 1), 0, 1); S = S*(1-.3*e); A = np.maximum(A*(1-nk*N), C); ph = tee['photo']*(1-nk[..., None])+tee['I']*nk[..., None]; Z[C > .5] = 170
    return dict(photo=ph, S=np.clip(S, 0, 2), A=np.clip(A, 0, 1), Z=Z)

R = {n: studio(n) for n in sorted(P, key=lambda n: not n.startswith('long'))}
R['hood-back'] = hood_back(R['long-back']); R['polo-front'] = polo(R['tee-front'])
R['hoodie-front'] = hooded(R['long-front']); R['zip-front'] = hooded(R['long-front'], R['bomber-front'])
R['street-hoodie'] = lifestyle('street', 'man-in-tan-hoodie-looks-up-at-camera', (0, 800, 1500, 2250), 1120, dict(
    cut=[(430,1880),(600,1850),(720,2020),(760,2250),(500,2250)], only=[(0,800),(1500,800),(1500,1300),(1420,1560),(1290,1700),(1262,1800),(1240,1960),(1180,2110),(1125,2100),(1060,2050),(1000,2010),(925,1990),(930,1900),(960,1700),(900,1690),(840,1745),(740,1755),(640,1735),(555,1705),(600,1800),(612,1890),(560,1950),(440,2040),(330,1920),(230,1760),(190,1620),(60,1540),(0,1300)],
    sleeveL=[(0,900),(80,1010),(160,1120),(300,1270),(390,1430),(430,1580),(455,1680),(620,1700),(640,2250),(0,2250)], sleeveR=[(1500,900),(1440,1080),(1310,1260),(1220,1410),(1110,1500),(1010,1560),(960,1700),(900,2250),(1500,2250)]),
    hue=lambda I: gb(((I[..., 2]-I[..., 0] > .018) & (lum(I) < .86)).astype(np.float32), 2.5)**.6)
R['set-hoodie'] = lifestyle('set', 'matching-hoodie-and-sweatpants', (0, 60, 1500, 2250), 1000, dict(
    add=[(210,1560),(60,1690),(0,1760),(0,2250),(280,2250),(400,2110),(500,2040),(640,2005),(740,1990),(880,2000),(1000,2035),(1080,2125),(1185,2250),(1500,2250),(1500,1790),(1400,1660),(1280,1585),(1100,1500),(500,1500)], cut=[(290,2270),(400,2118),(500,2046),(640,2010),(740,1994),(880,2005),(1000,2042),(1078,2130),(1180,2270)],
    bottoms=[(100,1610),(180,1590),(330,1580),(480,1620),(600,1655),(760,1665),(900,1650),(1100,1600),(1290,1555),(1500,1560),(1500,2250),(0,2250),(0,1600)],
    sleeveL=[(40,560),(110,560),(210,640),(290,780),(290,860),(330,800),(420,660),(625,740),(620,800),(575,900),(575,1000),(530,1130),(500,1230),(440,1330),(330,1480),(200,1500),(30,1300)], sleeveR=[(1420,560),(1370,580),(1250,640),(1180,790),(1130,740),(1010,590),(830,680),(900,820),(900,980),(930,1080),(1000,1220),(1060,1340),(1200,1450),(1450,1400),(1480,900)]), gamma=1.1)
R['studio-tee'] = lifestyle('studio', 'torso-of-a-person-standing-in-white-shirt-and-blue-jeans', (380, 0, 1480, 1103), 1100, dict(
    only=[(560,100),(1240,100),(1330,420),(1180,470),(1175,715),(1060,790),(1000,805),(860,805),(770,790),(675,715),(660,440),(480,400)], sleeveL=[(560,100),(608,150),(625,190),(640,300),(650,440),(480,440)], sleeveR=[(1230,100),(1215,180),(1195,300),(1185,370),(1165,460),(1340,460)], trim=[(775,100),(800,140),(850,180),(915,190),(990,175),(1030,130),(1045,105),(1070,112),(1040,150),(1000,185),(920,206),(840,194),(785,150),(760,112)]), gamma=1.25)
for n, r in R.items(): save(n, r['photo'], r['S'], r['A'], r['Z'])
def dye(r, body, sleeve, trim):
    h = lambda c: np.array([int(c[i:i+2], 16) for i in (5, 3, 1)], np.float32)/255; Z = r['Z'][..., None]; t = np.where(Z == 85, h(sleeve), np.where(Z == 170, h(trim), h(body))); S = r['S'][..., None]; c = t*S*.97+np.maximum(S-1.1, 0)*.35+.018; A = r['A'][..., None]; return r['photo']*(1-A)+np.clip(c, 0, 1)*A
if len(sys.argv) > 4:
    tiles = []
    for n, r in R.items():
        for c in (('#1f4a38', '#1f4a38', '#f4ead7'), ('#f3f0e8', '#d42a3c', '#1d5c7a')): t = dye(r, *c); k = 420/t.shape[0]; t = cv2.resize(t, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); p = np.ones((420, 480, 3), np.float32); w = min(480, t.shape[1]); p[:, :w] = t[:, :w]; tiles.append(p)
    rows = [np.hstack((tiles[i:i+4]+[np.ones_like(tiles[0])]*4)[:4]) for i in range(0, len(tiles), 4)]; cv2.imwrite(sys.argv[4], np.clip(np.vstack(rows)*255, 0, 255).astype(np.uint8))
