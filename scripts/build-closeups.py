"""Close-up photos of sleeves, the inside of the neck and the hem, made relightable like the full photos.
Usage: build-closeups.py <folder of 5000px originals> <u2net_cloth_seg.onnx> <output folder> [preview.png]
Sources and licenses: docs/photo-credits.md. Shares its image tools with build-photos.py.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); exec(open(f'{here}/build-photos.py').read().split('plate = {}')[0])
W, H = 1300, 1138; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); R = {}
def shot(src, x0, y0, w):
    """Crop a frame `w` source pixels wide. Returns the picture, the network's cloth map, and source-to-frame points."""
    im = load(src); k = W/w; big = im
    if k < .6: big = cv2.GaussianBlur(im, (0, 0), .42/k)
    M = np.array([[k, 0, -x0*k], [0, k, -y0*k]], np.float32); T = lambda pts: [((x-x0)*k, (y-y0)*k) for x, y in pts]
    I = np.clip(warp(big, M, (W, H)), 0, 1); return im, I, M, T
def net_mask(im, M, lo=.25, hi=.5, r=5): g = np.clip(1-cloth_prob(im)[0], 0, 1).astype(np.float32); return lambda I: np.clip((guided(lum(I), np.clip(warp(g, M, (W, H)), 0, 1), r, 1.5e-4)-lo)/hi, 0, 1)
skin = lambda I: gb(((I[..., 2]-I[..., 0] > .13) & (cv2.cvtColor(I, cv2.COLOR_BGR2HSV)[..., 1] > .24)).astype(np.float32), 1.2)
def tidy(A, small=3000):
    n, lab, st, _ = cv2.connectedComponentsWithStats((A > .5).astype(np.uint8)); A = A.copy(); A[cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i, 4] < small]).astype(np.uint8), np.ones((5, 5))) > 0] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats((A < .5).astype(np.uint8)); A[np.isin(lab, [i for i in range(1, n) if st[i, 4] < small])] = 1; return A
def clean(I, A, odd):
    """Takes the last of the original dye off the edges."""
    near = cv2.dilate((A > .02).astype(np.uint8), np.ones((31, 31))) > 0; m = cv2.dilate((odd & near & (A < .98)).astype(np.uint8), np.ones((5, 5))) > 0; return np.where(m[..., None], fill(I, ~m & (A < .02)), I)
def keep(name, I, L, A, Z, ref=62, gamma=1.0, soft=1.0, calm=1.0):
    S, _ = shade_of(L, A, ref, gamma); S = fill(S, A > .95); S = np.clip(S, .02, 2).astype(np.float32); S = cv2.bilateralFilter(S, 7, .07*calm, 2.2)
    if soft < 1: l = np.log(np.maximum(S, .02)); b = gb(l, 30); S = np.exp(b*soft+(l-b))
    ph = np.where((A > .02)[..., None], fill(I, cv2.dilate((A > .02).astype(np.uint8), np.ones((5, 5))) == 0), I); R[name] = dict(photo=ph, S=np.clip(S, 0, 2), A=A, Z=Z.astype(np.uint8))

# Short sleeve, seen from the side.
sl = [(1400,300),(1700,250),(2010,300),(2170,440),(2330,680),(2440,940),(2540,1240),(2570,1480),(2550,1740),(2500,2160),(2470,2385),(1780,2322),(1560,2245),(1440,2195),(1420,2050),(1400,1500)]
im, I, M, T = shot('bright-red-t-shirt-shoulder', 950, 400, 2500); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); A = guided(I[..., 2], gb((((hs[..., 1] > .66) & ((hs[..., 0] > 335) | (hs[..., 0] < 8))) | ((hs[..., 1] > .5) & (hs[..., 0] > 31) & (hs[..., 0] < 66)) | ((poly((H, W), T(sl), 0) > .5) & (hs[..., 1] > .45))).astype(np.float32), .8), 3, 1e-4); A = tidy(np.clip((A-.3)/.4, 0, 1))
keep('near-tee-sleeve', clean(I, A, (hs[..., 1] > .6) & ((hs[..., 0] > 330) | (hs[..., 0] < 10) | (hs[..., 0] > 31))), I[..., 2]*.8+lum(I)*.2, A, np.where(poly((H, W), T(sl), 0) > .5, 85, 0), 60, 1.15)

# Inside a crew neck. The opening is stretched a little so a full label can be seen.
im = load('blue-t-shirt'); h0, w0 = im.shape[:2]; ys = np.arange(h0, dtype=np.float32); src = lambda y: np.interp(y, [0, 868, 978, h0+40], [0, 868, 938, h0]).astype(np.float32); my = gb(src(ys)[:, None], 9)
neck = cv2.remap(im, np.tile(np.arange(w0, dtype=np.float32), (h0, 1)), np.tile(my, (1, w0)), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
x0, y0, w = 2160, 500, 860; k = W/w; M = np.array([[k, 0, -x0*k], [0, k, -y0*k]], np.float32); I = np.clip(warp(neck, M, (W, H)), 0, 1); I = np.clip(I+(I-gb(I, 2.2))*.5, 0, 1); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV)
# Points are read off a 1.4x crop that starts at 2080, 330, then follow the stretch.
back = lambda y: np.interp(y, src(ys), ys); N = lambda pts: [((2080+x/1.4-x0)*k, (float(back(330+y/1.4))-y0)*k) for x, y in pts]
A = tidy(np.clip((guided(I[..., 0], gb(((hs[..., 0] > 190) & (hs[..., 0] < 250) & (hs[..., 1] > .22)).astype(np.float32), 1.6), 5, 2e-4)-.3)/.4, 0, 1))
rim = [(278,498),(300,590),(330,660),(385,730),(450,785),(540,830),(620,848),(700,850),(790,845),(870,815),(950,770),(1010,715),(1060,650),(1095,590),(1118,510)]
out = [(170,540),(200,620),(250,730),(330,830),(430,905),(540,948),(640,965),(740,965),(850,945),(960,895),(1060,825),(1140,730),(1190,630),(1210,560)]
tape = [(300,640),(345,690),(430,725),(560,750),(680,757),(800,750),(930,730),(1030,700),(1085,640)]
Z = np.zeros((H, W), np.uint8); curve = lambda p: round_off(p, 3); inner = poly((H, W), curve(N([(278,300)]+rim+[(1118,300)])), 0) > .5; Z[poly((H, W), curve(N([(170,400)]+out+[(1210,400)])), 0) > .5] = 170; Z[inner] = 170; Z[inner & (poly((H, W), N(tape)+N([(1085,1100),(300,1100)]), 0) > .5)] = 255
L = lum(I); flat = gb((Z != 170).astype(np.float32), 2); L = L*(1-flat*.75)+gb(L, 2.4)*flat*.75; keep('near-neck', clean(I, A, (hs[..., 0] > 90) & (hs[..., 0] < 260) & (hs[..., 1] > .18)), L, A, Z, 58, .75, calm=2.6)

# The hem, worn over jeans. A sewn patch on the original is taken off.
def hem(name, x0, y0, w, rib=False):
    im, I, M, T = shot('white-t-shirt-detail', x0, y0, w); Q = lambda pts: T([(1000+x/.45, 900+y/.45) for x, y in pts]); v = lum(I); sat = cv2.cvtColor(I, cv2.COLOR_BGR2HSV)[..., 1]
    A = tidy(np.clip((guided(v, gb(((v > .42) & (sat < .2)).astype(np.float32), 1.2), 4, 2e-4)-.3)/.4, 0, 1)); L = v.copy(); p = poly((H, W), Q([(690,195),(930,172),(955,345),(708,384)]), 0) > .5; f = fill(L, (A > .95) & ~p); grain = L-gb(L, 6); b = gb(p.astype(np.float32), 5); L = L*(1-b)+(f+np.roll(grain, (0, int(640*M[0, 0])), (0, 1))*.8)*b
    Z = np.zeros((H, W), np.uint8)
    if rib:
        low = np.array([np.where(A[:, x] > .5)[0].max() for x in range(W)], np.float32); low = gb(np.pad(low, 60, 'edge')[None], 25)[0, 60:-60]; up = low[None]-yy; band = 215; on = np.clip((band-up)/2, 0, 1)*(A > .02); smooth = fill(gb(L, 9), (A > .95) & (up > band+20) & (up < band+240)); base = smooth*(.96+.05*np.sin(np.clip(up/band, 0, 1)*3.14)); ph = xx/10.5*6.283+np.sin(xx/140)*1.2+np.sin(up/70)*.35
        r = np.tanh(np.sin(ph)*1.7); B = base*(1+.075*r-.03)*(1-.30*np.exp(-np.clip(up, 0, 99)/9)); gather = 1+.035*np.sin(xx/23+np.sin(xx/61)*2)*np.exp(-np.clip(up-band, 0, 999)/55)*(up > band); L = L*gather*(1-on)+B*on; L *= 1-.36*np.exp(-((up-band)/3.2)**2)-.10*np.exp(-np.abs(up-band-9)/9); Z[on > .5] = 170
    keep(name, I, L, A, Z, 60, 1.35)
hem('near-hem', 1500, 850, 2100); hem('near-hem-long', 1150, 1050, 1750); hem('near-hem-rib', 1150, 1050, 1750, True)

# Hoodie sleeve, down to the cuff.
im, I, M, T = shot('man-on-stool-in-hoodie-and-sweatpants', 1300, 1880, 2255); Q = lambda pts: T([(1300+x*2, 1900+y*2) for x, y in pts]); A = net_mask(im, M)(I)*(1-np.clip(skin(I)*1.6-.3, 0, 1))
arm = [(640,-30),(605,190),(590,300),(530,440),(535,540),(553,590),(562,625),(540,680),(545,800),(572,870),(570,918),(650,884),(700,905),(728,940),(738,990),(790,930),(815,850),(860,600),(860,300),(760,-30)]; cuff = [(-20,850),(38,872),(46,950),(84,1015),(40,1000),(-20,1008)]
A *= poly((H, W), Q([(-20,-30),(-20,803),(60,820),(160,870),(250,890),(330,885),(450,855),(545,828)]+[(572,870),(570,918),(650,884),(700,905),(728,940),(738,990),(790,930),(815,850),(860,600),(860,300),(780,-30)]), .8)+poly((H, W), Q(cuff), .8); A = tidy(np.clip(A, 0, 1))
Z = np.where(poly((H, W), Q(arm), 0)+poly((H, W), Q(cuff), 0) > .5, 85, 0); Z[poly((H, W), Q([(570,860),(605,795),(660,783),(740,800),(790,835),(830,830),(800,930),(745,1000),(735,960),(700,905),(650,884),(570,918)]), 0) > .5] = 170; keep('near-hood-sleeve', I, lum(I), A, Z, 55, 1.0, .8)

# Long sleeve and bomber sleeve, from the same photos as the full view.
B = 5000/1800; up5 = lambda pts: [(x*B, y*B) for x, y in pts]
im, I, M, T = shot('mens-tunic-in-grey', 1000, 620, 2100); A = tidy(net_mask(im, M)(I)*(1-np.clip(skin(I)*1.6-.3, 0, 1))); c = P['long-front']; Z = np.where(poly((H, W), [(-9, -900)]+T(up5(c['L']))+[(-9, 2400)], 0) > .5, 85, 0); L = lum(I); s = np.power(np.maximum(L, .004)/np.percentile(L[A > .95], 62), .45); s = cv2.fastNlMeansDenoising(np.clip(s*127, 0, 255).astype(np.uint8), None, 22, 5, 21).astype(np.float32)/127; keep('near-long-sleeve', I, s, A, Z, soft=.5)
im, I, M, T = shot('black-jacket-for-men', 620, 600, 2300); c = P['bomber-front']; A = tidy(net_mask(im, M)(I)*(1-np.clip(skin(I)*1.6-.3, 0, 1))); A = A*(1-poly((H, W), T(up5(c['keep'])), .8)) if 'keep' in c else A; Z = np.where(poly((H, W), [(-9, -900)]+T(up5(c['L']))+[(-9, 2400)], 0) > .5, 85, 0); keep('near-jacket-sleeve', I, lum(I), A, Z, c['ref'], c['gamma']*.7, .6)

for n, r in R.items(): save(n, r['photo'], r['S'], r['A'], r['Z'], 74)
if len(sys.argv) > 4:
    def dye(r, *cs):
        h = lambda c: np.array([int(c[i:i+2], 16) for i in (5, 3, 1)], np.float32)/255; Z = r['Z'][..., None]; t = np.where(Z == 85, h(cs[1]), np.where(Z == 170, h(cs[2]), np.where(Z == 255, h(cs[3]), h(cs[0])))); s = r['S'][..., None]; a = r['A'][..., None]; return cv2.resize(np.clip((t*s*.97+np.maximum(s-1.1, 0)*.35+.018)*a+r['photo']*(1-a), 0, 1), None, fx=.36, fy=.36, interpolation=cv2.INTER_AREA)
    sets = (('#1c1c1e',)*4, ('#2f6f5a', '#d42a3c', '#f4ead7', '#1d5c7a'), ('#f3f0e8',)*4); cv2.imwrite(sys.argv[4], np.vstack([np.hstack([dye(r, *c) for r in R.values()]) for c in sets])*255)
