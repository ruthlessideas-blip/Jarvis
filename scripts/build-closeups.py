"""Close-up photos of sleeves, the inside of the neck and the hem, made relightable like the full photos.
Usage: build-closeups.py <folder of 5000px originals> <u2net_cloth_seg.onnx> <output folder> [preview.png]
Sources and licenses: docs/photo-credits.md. Shares its image tools with build-photos.py.
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); exec(open(f'{here}/build-photos.py').read().split('plate = {}')[0])
ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else []; W, H = 1300, 1138; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); R = {}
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

# ---------- the rest of the wardrobe ----------
G = lambda x0, y0, s: (lambda pts: [(x0+x*s, y0+y*s) for x, y in pts])
def edge(I, A, r=4, lo=.3, hi=.4): return np.clip((guided(lum(I), A, r, 1.5e-4)-lo)/hi, 0, 1)
def patch(L, m, dx, dy=0, r=5):
    """Paint a badge out: smooth light from around it, plus the weave from (dx, dy) away."""
    b = gb(cv2.dilate(m.astype(np.uint8), np.ones((9, 9))).astype(np.float32), 3); f = fill(L, b < .02); g = L-gb(L, r); return L*(1-b)+(f+np.roll(g, (dy, dx), (0, 1)))*b

# Shirt collar, held flat, so the inside of the neck shows.
im, I, M, T = shot('person-holds-up-an-orange-dress-shirt', 1960, 320, 1560); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); q = G(1700, 250, 2.444)
A = tidy(edge(I, gb(((hs[..., 1] > .55) & ((hs[..., 0] < 42) | (hs[..., 0] > 340)) & (hs[..., 2] > .045)).astype(np.float32), 1), 3), 900)
top = [(245,62),(300,54),(350,68),(400,82),(500,78),(610,68)]; Z = np.zeros((H, W), np.uint8)
Z[poly((H, W), T(q([(205,95),(140,140),(133,185),(165,290),(200,380),(262,560),(282,570),(330,522),(418,455),(470,520),(545,587),(560,580),(600,480),(660,340),(727,200),(690,150),(640,85)]+top[::-1])), 0) > .5] = 170
Z[poly((H, W), T(q([(249,195),(330,207),(430,212),(520,210),(597,204),(570,300),(520,368),(440,435),(422,452),(400,435),(340,380),(285,310)])), 0) > .5] = 255; keep('near-collar', I, I[..., 2]*.85+lum(I)*.15, A, Z, 66, .62, .62)

# V neck and scoop neck: the crew neck above, with its front pulled down.
im = load('blue-t-shirt'); x0, y0, w = 2110, 480, 960; k = W/w; M = np.array([[k, 0, -x0*k], [0, k, -y0*k]], np.float32); I0 = np.clip(warp(cv2.remap(im, np.tile(np.arange(w0, dtype=np.float32), (h0, 1)), np.tile(my, (1, w0)), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), M, (W, H)), 0, 1); I0 = np.clip(I0+(I0-gb(I0, 2.2))*.5, 0, 1)
r0 = np.array(sorted(N(rim))); xs = np.arange(W, dtype=np.float32); lx, rx = r0[0, 0], r0[-1, 0]; ry = gb(np.interp(xs, r0[:, 0], r0[:, 1]).astype(np.float32)[None], 9)[0]; mid = (lx+rx)/2; u = np.clip(np.abs(xs-mid)/((rx-lx)/2), 0, 1); band = 122*k/1.51/1.4*1.51
yt = np.interp(xs, *np.array(sorted(N(tape))).T)
for name, vee in (('near-vee', True), ('near-scoop', False)):
    new = ry+(185*(1-u)**1.25 if vee else 150*(1-u**2)); new = gb(new[None].astype(np.float32), 2.5 if vee else 8)[0]; d = new-ry; d = np.where((xs < lx) | (xs > rx), 0, d); d = gb(d[None].astype(np.float32), 5)[0]; slope = gb(np.abs(np.gradient(gb(new[None], 12)[0]))[None].astype(np.float32), 25)[0]; f = np.clip(np.sqrt(1+slope**2), 1, 1.35 if vee else 1.0001)
    b0 = np.minimum(yt+22, ry-6)[None]; n1 = (ry+d)[None]; t = np.clip((yy-b0)/np.maximum(n1-b0, 1), 0, 1); my2 = np.where(yy <= b0, yy, np.where(yy < n1, b0+t*(ry[None]-b0), ry[None]+np.minimum(yy-n1, band*f[None])/f[None]+np.maximum(yy-n1-band*f[None], 0))); my2 = gb(my2.astype(np.float32), 1.5)
    I = np.clip(cv2.remap(I0, xx, my2, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), 0, 1); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); A = tidy(np.clip((guided(I[..., 0], gb(((hs[..., 0] > 190) & (hs[..., 0] < 250) & (hs[..., 1] > .22)).astype(np.float32), 1.6), 5, 2e-4)-.3)/.4, 0, 1))
    Z0 = np.zeros((H, W), np.uint8); inner = poly((H, W), curve(N([(278,300)]+rim+[(1118,300)])), 0) > .5; Z0[poly((H, W), curve(N([(170,400)]+out+[(1210,400)])), 0) > .5] = 170; Z0[inner] = 170; Z0[inner & (poly((H, W), N(tape)+N([(1085,1100),(300,1100)]), 0) > .5)] = 255; Z = cv2.remap(Z0, xx, my2, cv2.INTER_NEAREST)
    L = lum(I); flat = gb((Z != 170).astype(np.float32), 2); L = L*(1-flat*.75)+gb(L, 2.4)*flat*.75; keep(name, clean(I, A, (hs[..., 0] > 90) & (hs[..., 0] < 260) & (hs[..., 1] > .18)), L, A, Z, 58, .75, calm=2.6)

# Zip jacket collar. The person's neck is taken out and the inside of the collar and back is drawn in.
x0, y0, w = 1650, -170, 1640; k = W/w; im, I, M, T = shot('black-jacket-for-men', x0, y0, w); q = G(1700, 0, 1.889); c = P['bomber-front']
jx = G(1850, 0, 1.2217); hole = poly((H, W), T(jx([(112,3),(150,58),(195,103),(250,178),(300,244),(345,304),(400,374),(432,414),(470,431),(505,442),(560,446),(592,430),(604,412),(660,354),(720,290),(800,205),(850,168),(873,150),(864,118),(869,62),(862,38),(845,30)])), .9); g = np.clip(warp(np.clip(1-cloth_prob(im)[0], 0, 1).astype(np.float32), M, (W, H)), 0, 1)
A = np.clip((guided(lum(I), g, 5, 1.5e-4)-.25)/.5, 0, 1); A[yy < T([(0, 6)])[0][1]] = 0; X0, X1 = T([(1985, 0)])[0][0], T([(2908, 0)])[0][0]; tilt = np.clip((xx-X0)/(X1-X0), 0, 1); sag = lambda y, a: T([(0, y)])[0][1]+tilt*36+a*(1-np.abs(2*tilt-1)**2.2); t1, t2 = sag(4, 30), sag(150, 46); ins = np.where(yy > t1, hole, 0); wall = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); over = (xx > X0+4) & (xx < X1-3) & (yy < t1); A[over] = 0; gone = cv2.dilate((over | (hole > .02) | (yy < T([(0, 10)])[0][1])).astype(np.uint8), np.ones((13, 13))) > 0; I = np.where((over | (hole > .02) | (yy < T([(0, 10)])[0][1]))[..., None], fill(I, (A < .02) & ~gone & (g < .02) & (wall[..., 1] < .3)), I)
tone = np.percentile(lum(I)[A > .95], 58); weave = lum(I)[820:1100, 90:420]; weave = np.vstack([weave, weave[::-1]]); weave = np.tile(np.hstack([weave, weave[:, ::-1]]), (3, 2))[:H, :W]; weave = weave/np.maximum(gb(weave, 40), .02)
rib_ = 1+.13*np.tanh(1.6*np.sin(xx/7.2*6.283/1.35)); L2 = np.where(yy < t2, tone*1.0*rib_*(.75+.5*np.clip((yy-t1)/(t2-t1), 0, 1)), tone*np.clip(1.05-.55*(yy-t2)/(T([(0, 560)])[0][1]-t2), .4, 1.1)*np.clip(weave, .75, 1.35)); L2 = L2*(1-.55*np.exp(-((yy-t2)/5)**2)); near_ = cv2.distanceTransform((ins > .5).astype(np.uint8), cv2.DIST_L2, 5); L2 = L2*(1-.5*np.exp(-near_/26)*(yy > t1+30)); L = gb(lum(I)*(1-ins)+L2*ins, .6); A = np.maximum(A, ins)
kp = poly((H, W), T([(a*B, b*B) for a, b in c['keep']]), .8)*(1-(ins > .5)); A = A*(1-kp); Z = np.zeros((H, W), np.uint8); Z[poly((H, W), T([(a*B, b*B) for a, b in c['collar']]), 0) > .5] = 170; Z[ins > .5] = np.where(yy < t2, 170, 255)[ins > .5]; keep('near-stand', I, L, tidy(A, 400), Z, 58, .55, .75)

# Side of a cap. Two sewn badges are painted out.
im, I, M, T = shot('tan-cap', 2000, 0, 2350); q = G(1500, 0, 3.927); crown = [(229,298),(226,230),(231,160),(248,108),(283,62),(334,24),(386,4),(430,-3),(500,-3),(531,2),(574,14),(603,30),(629,58),(647,90),(664,125),(674,157),(684,183),(686,204),(644,203),(603,207),(569,217),(516,229),(400,262),(300,296)]; brim = [(235,296),(302,294),(250,335),(190,375),(150,392),(129,391),(180,345)]
C1, C2 = poly((H, W), T(q(crown)), 1), poly((H, W), T(q(brim)), 1); A = edge(I, np.clip(C1+C2, 0, 1), 6, .25, .5)*np.clip(gb(cv2.dilate(((C1+C2) > .5).astype(np.uint8), np.ones((9, 9))).astype(np.float32), 1.5), 0, 1); L = lum(I)
for box_, dx in (([(310,198),(368,198),(370,250),(312,250)], 210), ([(638,130),(690,130),(690,176),(638,176)], -170)): L = patch(L, (poly((H, W), T(q(box_)), 0) > .5) & (A > .9), dx)
Z = np.where(C2 > .5, 85, 0).astype(np.uint8); keep('near-cap', I, L, A, Z, 60, 1.0, .9)

# Lower corner of a backpack.
im, I, M, T = shot('backpack-in-black', 2150, 1560, 1900); q = G(1900, 1500, 2.444); v = lum(I); A = tidy(edge(I, gb((v < .5).astype(np.float32), 1), 3)*poly((H, W), T(q([(-900,-300),(826,-300),(826,560),(760,612),(700,632),(500,632),(-900,615)])), 2), 60000); Z = np.zeros((H, W), np.uint8); Z[poly((H, W), T(q([(-900,200),(600,200),(664,215),(658,545),(300,566),(-900,540)])), 0) > .5] = 85; keep('near-bag', I, v, A, Z, 60, .62, .8)

# Knit beanie.
im, I, M, T = shot('grey-beanie', 430, 14, 430); q = G(300, 0, .6667); hat = [(400,5),(300,30),(200,90),(130,180),(95,280),(90,350),(95,410),(75,480),(75,560),(80,610),(110,655),(130,640),(170,592),(230,567),(320,547),(430,545),(560,556),(650,586),(720,622),(770,662),(800,660),(830,600),(832,540),(806,480),(797,440),(792,330),(765,230),(700,130),(620,50),(540,6),(460,0)]
A = edge(I, poly((H, W), curve(T(q(hat))), 2), 9, .2, .6)*poly((H, W), curve(T(G(-3, -3, 1.005)(q(hat)))), 3); fold_ = [(60,470),(130,385),(210,352),(330,338),(450,350),(560,388),(640,425),(720,470),(860,520),(860,900),(60,900)]; Z = np.where(poly((H, W), T(q(fold_)), 0) > .5, 170, 0); I = np.clip(I+(I-gb(I, 3))*.6, 0, 1); keep('near-beanie', I, lum(I), A, Z, 60, 1.1, .85)

# Sweatpants, sitting, with the hoodie above left as it is.
im, I, M, T = shot('matching-hoodie-and-sweatpants', 1750, 3380, 1600); q = G(300, 3000, 3.333); A = tidy(net_mask(im, M)(I)*poly((H, W), T(q([(330,214),(400,214),(500,196),(600,176),(700,156),(780,150),(860,170),(1000,240),(1000,700),(330,700)])), 1.2)); A = np.maximum(A, poly((H, W), T(q([(330,232),(400,230),(500,212),(600,192),(700,172),(775,167),(840,197),(890,227),(1000,300),(1000,700),(725,700),(655,590),(605,485),(540,448),(430,428),(330,424)])), 2)); A *= 1-poly((H, W), T(q([(330,434),(420,438),(500,436),(560,452),(610,478),(640,520),(650,640),(330,640)])), 1.2); L = lum(I); s = np.maximum(L, .004); s = cv2.fastNlMeansDenoising(np.clip(s*230, 0, 255).astype(np.uint8), None, 9, 5, 15).astype(np.float32)/230; keep('near-pants', I, s, A, np.zeros((H, W)), 60, 1.25, .8)

# Shorts.
im, I, M, T = shot('teal-shorts', 1180, 2860, 1100); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); A = tidy(edge(I, gb(((hs[..., 0] > 150) & (hs[..., 0] < 205) & (hs[..., 1] > .45)).astype(np.float32), 1), 3)); keep('near-shorts', clean(I, A, (hs[..., 0] > 140) & (hs[..., 0] < 215) & (hs[..., 1] > .2)), I[..., 1]*.8+I[..., 0]*.2, A, np.zeros((H, W)), 60, 1.05)

# Leggings, turned upright.
im = load('grey-leggings'); a = np.deg2rad(-57); k = W/345; cx, cy = 512, 598; M = np.array([[k*np.cos(a), -k*np.sin(a), 0], [k*np.sin(a), k*np.cos(a), 0]], np.float32); M[:, 2] = np.array([W*.5, H*.5])-M[:, :2] @ [cx, cy]; I = np.clip(warp(im, M, (W, H)), 0, 1); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); A = tidy(edge(I, gb(((v > .085) & (hs[..., 1] < .36) & (v < .75) & (xx > 380) & (xx < 1130)).astype(np.float32), 2), 7, .25, .5), 30000); A[yy < 205] = 0; v = patch(v, (poly((H, W), [(1010,250),(1105,250),(1105,400),(1010,400)], 0) > .5) & (A > .9), 0, 170); mat = gb(((hs[..., 0] > 140) & (hs[..., 0] < 215) & (hs[..., 1] > .3) & (yy > 180)).astype(np.float32), 6); A = np.clip((gb(A, 5)-.42)/.16, 0, 1); purple = gb(((hs[..., 1] > .45) & (hs[..., 0] > 245) & (hs[..., 0] < 325) & (v > .06) & (yy < 235)).astype(np.float32), 2); fg = np.maximum(np.maximum(A, np.clip(purple*2-.4, 0, 1)), poly((H, W), [(528,150),(700,140),(1010,70),(1062,120),(1078,238),(800,236),(520,222)], 2)); wall_ = np.full((H, W, 3), (.83, .82, .81), np.float32)*(1.02-.10*(yy/H)-.10*np.abs(xx/W-.5))[..., None]; I = wall_*(1-.28*gb(np.roll(fg, 34, 1), 34)[..., None])*(1-fg[..., None])+I*fg[..., None]; knit = 1+.05*np.sin(xx/3.1*2)*np.sin(yy/4.3*2)+.03*gb(np.random.default_rng(4).standard_normal((H, W)).astype(np.float32), 1)*3; keep('near-leggings', I, gb(v, 1.5)*knit, A, np.zeros((H, W)), 60, .8, .9)

# Fringed hem, for dresses and skirts.
im, I, M, T = shot('white-dress-and-tattoo', 900, 1350, 2100); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); q = G(200, 900, 3.222); A = edge(I, gb(((v > .2) & (hs[..., 1] < .24+.2*((yy > 800) & (xx < 480)))).astype(np.float32), .8), 2)*poly((H, W), T(q([(100,-50),(560,-50),(700,300),(790,420),(835,560),(880,660),(860,760),(100,760)])), 1.5)
A[(poly((H, W), T(q([(590,60),(700,150),(780,290),(880,300),(850,440),(700,400),(600,330)])), 0) > .5) & (hs[..., 1] > .13)] = 0; n_, lab, st, _ = cv2.connectedComponentsWithStats((A > .4).astype(np.uint8)); A[np.isin(lab, [i for i in range(1, n_) if st[i, 4] < 4000])] = 0; keep('near-fringe', I, v, A, np.zeros((H, W)), 60, 1.3)

# Corner of a cotton tote: cloth from the dress photo, on the wall and table of the backpack photo.
_, I, M, _ = shot('backpack-in-black', 3970, 1945, 1030); cl = lum(load('white-dress-and-tattoo')[950:2450, 1330:2080]); cl = cv2.resize(cl, (1020, 2040), interpolation=cv2.INTER_CUBIC)[300:300+H]; cl = np.pad(cl, ((0, 0), (0, W-1020)), 'edge'); right = lambda y: 960+14*np.sin(y/330)-.03*(H-y); by = lambda x: 985-10*np.cos(x/300)
pts = [(-20, -20)]+[(right(y), y) for y in range(-20, 960, 30)]+[(948, 975), (925, by(925))]+[(x, by(x)) for x in range(900, -40, -30)]; A = poly((H, W), pts, 1.1); m = A > .5; dist = cv2.distanceTransform(np.pad(m, ((1, 0), (1, 0)), 'edge').astype(np.uint8), cv2.DIST_L2, 5)[1:, 1:]
S = cl/np.maximum(gb(cl, 160), .05); S = 1+(S-1)*1.5; S *= 1-.42*np.exp(-dist/9)-.12*np.exp(-dist/60); st_ = np.exp(-((dist-30)/2.4)**2); S *= 1-st_*(.28+.2*np.sign(np.sin((xx+yy)/5.5))); S *= 1+.06*np.exp(-((dist-20)/8)**2); S *= 1.04-.16*(yy/H)**2+.05*np.sin(xx/210+yy/500)
sh = gb(poly((H, W), [(x+34, y+22) for x, y in pts], 0), 30)*.42; fl = gb(poly((H, W), [(-20, 975), (960, 975), (1010, 1020), (-20, 1030)], 0), 10)*.5; I = I*(1-np.clip(np.maximum(sh, fl), 0, .7))[..., None]; R['near-tote'] = dict(photo=I, S=np.clip(S, .05, 2).astype(np.float32), A=A, Z=np.zeros((H, W), np.uint8))

# Ribbed band on its own, for cropped tops with no jeans below.
r = R['near-hem-rib']; bd = np.full((H, W, 3), (.80, .79, .78), np.float32)*(1.03-.12*(yy/H)[..., None]); sh = gb(np.roll(r['A'], (26, 10), (0, 1)), 20)*.4; R['near-band'] = dict(r, A=(lambda a: a*(cv2.dilate((a > .5).astype(np.uint8), np.ones((7, 7))) > 0)*(yy < 1000))(tidy(r['A'])), photo=bd*(1-sh)[..., None])

# ---------- whole garments, for the Front view ----------
# Tank top.
im, I, M, T = shot('fitness-workout', 1680, 2010, 1500); q = G(1650, 1960, 1.56); body_ = [(210,70),(235,62),(270,68),(330,85),(365,105),(400,130),(450,162),(490,184),(530,188),(560,150),(600,105),(640,82),(690,84),(750,84),(785,110),(805,160),(830,250),(850,340),(890,470),(905,560),(912,800),(915,1300),(90,1300),(95,800),(95,640),(105,520),(135,390),(165,260),(185,160)]
A = net_mask(im, M)(I); lim = poly((H, W), curve(T(q(body_))), 0); A = tidy(np.maximum(A*(cv2.dilate(lim, np.ones((13, 13))) > 0), gb(cv2.erode(lim, np.ones((25, 25))), 2))); keep('tank-front', I, lum(I), A, np.zeros((H, W)), 60, .9, .85)

# Cap from the front. The team logo is taken off, each side of the middle seam on its own.
im, I, M, T = shot('young-man-adjusts-his-baseball-cap', 1076, 1310, 1100); q = G(1076, 1310, 1.1); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV)
seam_ = [(130,712),(215,692),(300,660),(400,634),(470,629),(560,640),(700,675),(800,702),(850,720),(912,740)]; crown = [(500,284),(430,300),(340,342),(260,397),(205,447),(165,527),(150,600),(133,680)]+seam_+[(905,690),(890,620),(870,565),(850,500),(832,440),(790,382),(730,342),(640,312),(560,289)]; brim = seam_+[(890,835),(850,838),(790,802),(700,762),(600,712),(500,687),(400,682),(300,694),(220,728),(160,792),(120,848),(92,852),(105,815)]
C1, C2 = poly((H, W), T(q(crown)), 0), poly((H, W), T(q(brim)), 0); teal = ((hs[..., 0] > 150) & (hs[..., 0] < 225) & (hs[..., 1] > .28)).astype(np.float32); lim = cv2.dilate(np.maximum(C1, C2), np.ones((61, 61))); logo = poly((H, W), T(q([(350,355),(600,355),(600,590),(350,590)])), 0) > .5; A = tidy(edge(I, gb(np.maximum(np.maximum(teal*lim, logo), cv2.erode(C1, np.ones((7, 7)))*(xx > T(q([(780, 0)]))[0][0])*(I[..., 0] > I[..., 2]+.02)), 1), 3)*lim)
L = lum(I); white = cv2.dilate((logo & ((hs[..., 1] < .62) | (L > .42))).astype(np.uint8), np.ones((41, 41))) > 0; (sx0, sy0), (sx1, sy1) = T(q([(500, 287), (481, 630)])); side_ = xx < sx0+(yy-sy0)/(sy1-sy0)*(sx1-sx0); base = np.where(side_, fill(L, (A > .95) & ~white & side_), fill(L, (A > .95) & ~white & ~side_)); m_ = gb(white.astype(np.float32), 5); base = gb(base, 13); grain = L-gb(L, 5); L = L*(1-m_)+(base+np.clip(np.roll(grain, 330, 1), -.012, .012))*m_
dsm = np.abs(xx-(sx0+(yy-sy0)/(sy1-sy0)*(sx1-sx0))); L = L*(1-.16*np.exp(-(dsm/2.5)**2)*m_); keep('cap-front', clean(I, A, (hs[..., 0] > 140) & (hs[..., 0] < 230) & (hs[..., 1] > .15)), L, A, np.where(C2 > .5, 85, 0), 62, .6, .6)

# Backpack.
im, I, M, T = shot('backpack-in-black', 750, 0, 3800); q = G(750, 0, 3.8); v = lum(I); A = tidy(edge(I, gb((v < .5).astype(np.float32), 1), 3)*poly((H, W), T(q([(150,-20),(860,-20),(860,700),(800,775),(760,796),(500,800),(240,792),(150,700)])), 2), 60000)
keep('bag-front', I, v, A, np.where(poly((H, W), curve(T(q([(272,452),(724,452),(727,740),(715,757),(290,757),(272,740)]))), 0) > .5, 85, 0), 60, .46, .8)

# Socks on a line.
im, I, M, T = shot('white-socks-back', 940, 500, 2000); q = G(940, 500, 2); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); bx = poly((H, W), T(q([(170,177),(450,177),(450,790),(170,790)])), 0)+poly((H, W), T(q([(585,168),(835,168),(835,785),(585,785)])), 0); peg = gb(cv2.dilate(((I[..., 2]-I[..., 0] > .08) & (yy < T(q([(0, 262)]))[0][1])).astype(np.uint8), np.ones((5, 5))).astype(np.float32), 1); A = tidy(edge(I, gb(((v > .42)*bx).astype(np.float32), .8), 3)*(1-peg))
dark = gb(np.clip((.34-v)/.12, 0, 1)*(1-A), 1)[..., None]; I = I*(1-dark)+(np.array([.80, .77, .74], np.float32)*(1.04-.14*yy/H)[..., None]-.25*gb(np.roll(A, (14, 14), (0, 1)), 14)[..., None])*dark; toe = T(q([(0, 700)]))[0][1]; Z = np.where(yy > toe, 85, np.where(yy < T(q([(0, 226)]))[0][1], 170, 0)); keep('socks-front', clean(I, A, (hs[..., 1] > .3) & (yy > 400)), v, A, Z, 55, 1.7)

# Shorts. A print on the shirt above is taken off.
im, I, M, T = shot('teal-shorts', 1080, 2530, 1700); q = G(1080, 2530, 1.7); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); A = tidy(edge(I, gb(((hs[..., 0] > 150) & (hs[..., 0] < 205) & (hs[..., 1] > .45)).astype(np.float32), 1), 3)); pr = poly((H, W), T(q([(142,-10),(470,-10),(470,60),(445,165),(150,160)])), 0)+poly((H, W), T(q([(690,-10),(740,-10),(765,185),(735,185)])), 0) > .5; I = np.where(gb(pr.astype(np.float32), 2)[..., None] > .02, fill(I, ~pr & (v > .72) & (A < .02)), I); keep('shorts-front', clean(I, A, (hs[..., 0] > 140) & (hs[..., 0] < 215) & (hs[..., 1] > .2)), I[..., 1]*.8+I[..., 0]*.2, A, np.zeros((H, W)), 60, 1.05)

# Pleated skirt. The top above it is turned a quiet grey so it does not fight the design.
im, I, M, T = shot('leather-skirt', 255, 610, 640); q = G(255, 610, .64); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); sk_ = [(322,143),(400,145),(470,155),(560,168),(677,186),(682,215),(735,370),(760,460),(810,590),(845,732),(780,738),(700,757),(600,776),(540,768),(450,749),(350,739),(300,729),(247,700),(185,693),(180,657),(153,637),(165,570),(190,420),(215,330),(262,235),(290,190)]; hand = [(740,140),(735,372),(722,420),(728,592),(715,588),(700,510),(686,622),(672,618),(650,634),(638,620),(618,618),(612,562),(600,552),(594,520),(605,478),(640,400),(700,290),(700,180)]
lim = cv2.dilate(poly((H, W), T(q(sk_)), 0), np.ones((7, 7))); arm_ = cv2.dilate(poly((H, W), T(q(hand)), 0), np.ones((9, 9))) > 0; warm = (I[..., 2]-I[..., 0] > .10) & ((v > .2) | (hs[..., 1] > .6)); off = gb((warm | (arm_ & (v > .3))).astype(np.float32), 1); A = tidy(edge(I, np.clip(gb((v < .62).astype(np.float32), 1)+cv2.erode(lim, np.ones((21, 21))), 0, 1)*lim*(1-np.clip(off*1.6-.2, 0, 1)), 3), 1200)
red = gb((((hs[..., 0] > 340) | (hs[..., 0] < 12)) & (hs[..., 1] > .62) & (v > .1)).astype(np.float32), 1.2); red = np.clip(gb(cv2.morphologyEx(cv2.dilate((red > .4).astype(np.uint8), np.ones((9, 9))), cv2.MORPH_CLOSE, np.ones((45, 45))).astype(np.float32), 1.5)*(1-np.clip(gb(((hs[..., 0] > 13) & (hs[..., 0] < 45) & (hs[..., 1] > .1) & (hs[..., 1] < .6) & (v > .45)).astype(np.float32), 2)*1.6-.4, 0, 1)), 0, 1)[..., None]; top_ = poly((H, W), T(q([(255,-10),(850,-10),(840,185),(690,190),(560,172),(330,148),(300,230),(235,215)])), 1)[..., None]; grey = (np.clip(I[..., 2:3]*.86+.02, 0, 1))*np.array([1, 1, 1], np.float32); I = np.where(True, I*(1-red*top_)+grey*red*top_, I); band_ = [(315,135),(400,138),(470,148),(560,160),(685,180),(685,190),(560,183),(470,172),(440,160)]; keep('skirt-front', I, v, A, np.where(poly((H, W), T(q(band_)), 0) > .5, 170, 0), 66, .55, .75)

# Long dress.
im, I, M, T = shot('flowing-summer-green-dress', 2285, 930, 2170); q = G(2600, 930, 2.49); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); dr = [(236,-10),(240,22),(222,60),(206,100),(208,130),(230,145),(222,175),(205,235),(200,252),(150,258),(88,248),(95,300),(97,450),(68,555),(130,562),(165,625),(245,692),(262,772),(300,790),(340,785),(345,740),(395,760),(382,732),(500,702),(520,640),(551,500),(557,320),(541,225),(520,202),(480,188),(440,214),(420,216),(397,165),(392,140),(414,115),(412,75),(384,28),(382,-10),(378,-10),(378,30),(318,108),(268,50),(243,-10)]
lim = poly((H, W), T(q(dr)), 0); green = gb(((hs[..., 0] > 125) & (hs[..., 0] < 178) & (hs[..., 1] > .3)).astype(np.float32), 1); A = tidy(edge(I, np.clip(np.maximum(green, cv2.erode(lim, np.ones((15, 15))))*(cv2.dilate(lim, np.ones((9, 9))) > 0), 0, 1), 3), 1500); A *= 1-np.clip(skin(I)*1.6-.3, 0, 1); keep('dress-front', clean(I, A, (hs[..., 0] > 125) & (hs[..., 0] < 178) & (hs[..., 1] > .4)), I[..., 1]*.8+lum(I)*.2, A, np.zeros((H, W)), 60, .85, .85)

# V-neck, for jerseys.
im, I, M, T = shot('white-tshirt-template', 1510, 1175, 2000); q = G(1500, 1048, 1.951); body_ = [(378,112),(383,130),(392,165),(430,215),(500,265),(560,226),(600,167),(622,95),(640,90),(700,122),(780,168),(830,238),(856,330),(881,420),(908,490),(840,520),(732,533),(726,600),(722,660),(748,960),(248,960),(262,720),(275,600),(270,551),(130,529),(94,491),(135,410),(168,330),(208,220),(300,163)]
lim = poly((H, W), T(q(body_)), 0); g_ = net_mask(im, M)(I); A = np.maximum(np.minimum(g_, cv2.dilate(lim, np.ones((15, 15)))), gb(cv2.erode(lim, np.ones((17, 17))), 1.5)); A = tidy(A*(1-np.clip(skin(I)*1.6-.3, 0, 1))); Z = np.zeros((H, W), np.uint8); Z[poly((H, W), T(q([(212,190),(222,280),(252,400),(271,560),(60,560),(60,300)])), 0)+poly((H, W), T(q([(806,170),(790,290),(752,420),(731,545),(940,545),(940,300)])), 0) > .5] = 85
Z[poly((H, W), T(q([(350,80),(362,130),(374,178),(420,238),(500,296),(576,246),(620,178),(646,80)])), 0) > .5] = 170; keep('jersey-front', I, lum(I), A, Z, 55, 2.0)

# A short T-shirt that ends at the waist.
im, I, M, T = shot('a-person-in-a-plain-black-t-shirt-on-white-background', 850, 480, 3300); q = G(0, -3, 4.878); v = lum(I)
lim = poly((H, W), [(460,97),(516,90),(522,130),(548,158),(605,174),(662,184),(710,176),(752,150),(778,116),(778,74),(860,104),(930,138),(1002,150),(1032,205),(1062,290),(1086,385),(1104,414),(1098,432),(1078,437),(958,448),(962,520),(950,592),(928,592),(945,660),(941,694),(919,740),(929,792),(949,837),(984,895),(1002,965),(1000,1066),(880,1112),(760,1137),(560,1137),(440,1115),(320,1066),(326,965),(334,952),(359,918),(357,872),(378,826),(377,790),(389,766),(366,712),(382,650),(384,606),(366,590),(362,500),(356,464),(240,460),(216,452),(234,392),(250,290),(270,222),(303,170),(385,142),(440,122)], 0)
A = tidy(np.clip(np.clip((.5-v)/.28, 0, 1)*gb(np.where(yy > 1050, lim, cv2.dilate(lim, np.ones((13, 13)))), 1)*(1-np.clip(skin(I)*1.6-.2, 0, 1)*(v > .16)*(yy > 438))+cv2.erode(lim, np.ones((27, 27))), 0, 1)); Z = np.zeros((H, W), np.uint8); Z[poly((H, W), T(q([(344,170),(358,215),(364,270),(358,345),(270,345),(270,200)])), 0)+poly((H, W), T(q([(684,165),(671,215),(667,270),(672,340),(770,340),(770,200)])), 0) > .5] = 85; Z[poly((H, W), curve(T(q([(425,100),(436,150),(462,190),(490,206),(512,209),(536,206),(563,190),(592,150),(602,100)]))), 0) > .5] = 170; s = cv2.fastNlMeansDenoising(np.clip(v*400, 0, 255).astype(np.uint8), None, 7, 5, 15).astype(np.float32)/400; keep('croptee-front', I, s, A, Z, 60, .5, .8)

# Leggings, standing. The purple top is turned grey.
im, I, M, T = shot('ladies-leggings-legs', 970, 180, 2400); hs = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); v = lum(I); lg = [(1680,195),(1735,200),(1900,232),(2165,262),(2430,256),(2665,217),(2755,212),(2755,330),(2700,480),(2672,642),(2598,838),(2519,1034),(2450,1230),(2400,1426),(2374,1623),(2308,1819),(2225,2015),(2182,2175),(2170,2182),(2000,2136),(1972,2112),(1980,2000),(1990,1765),(1945,1950),(1922,2080),(1902,2150),(1868,2176),(1850,2166),(1800,2147),(1728,2166),(1714,2100),(1694,2000),(1674,1900),(1660,1800),(1649,1700),(1644,1600),(1649,1500),(1664,1426),(1684,1330),(1679,1200),(1659,1000),(1634,838),(1599,642),(1599,560),(1690,560)]
lim = poly((H, W), T(lg), 0); sk_ = np.clip(skin(I)*1.8-.2, 0, 1); lim[:262, 340:389] = 0; wide = cv2.dilate(lim, np.ones((21, 21)))*((yy > 262) & (yy < 620) & (xx < 500)); near_ = np.maximum(np.where((yy < 340) & (xx > 800) | (yy < 60), lim, cv2.dilate(lim, np.ones((7, 7)))), wide); A = tidy(np.clip(np.clip((.42-v)/.22, 0, 1)*gb(near_, .8)+cv2.erode(lim, np.ones((17, 17))), 0, 1)*(1-sk_)); A[:258, 335:389] = 0; pur = gb(cv2.dilate(((hs[..., 0] > 255) & (hs[..., 0] < 330) & (hs[..., 1] > .25) & (yy < 70)).astype(np.uint8), np.ones((9, 9))).astype(np.float32), 1.5)[..., None]; I = I*(1-pur)+np.clip(I.max(-1, keepdims=True)*1.3, 0, 1)*pur; s = gb(cv2.fastNlMeansDenoising(np.clip(v*600, 0, 255).astype(np.uint8), None, 14, 5, 21).astype(np.float32)/600, 1.2)
ln = np.array(T([(2266,369),(2217,468),(2217,745),(2187,903),(2128,1141),(2078,1418),(2058,1616),(1990,1800)])); dx = xx-gb(np.interp(np.arange(H), ln[:, 1], ln[:, 0]).astype(np.float32)[:, None], 14); on = np.clip((yy-ln[0, 1])/90, 0, 1)*np.clip((ln[-1, 1]-10-yy)/130, 0, 1); s = s*np.where(dx > 0, 1-.78*np.exp(-np.maximum(dx, 0)/26)*on, 1-.35*np.exp(np.minimum(dx, 0)/6)*on); keep('leggings-front', I, s, A, np.zeros((H, W)), 60, .55, .85)

# Whole tote, on the same wall. Cloth is real; the shape, handles and stitching are drawn.
_, I, M, _ = shot('backpack-in-black', 3960, 20, 1030); cl = lum(load('white-dress-and-tattoo')[950:2450, 1330:2080]); cl = cv2.resize(cl, (1020, 2040), interpolation=cv2.INTER_CUBIC)[300:300+H]; cl = np.pad(cl, ((0, 0), (0, W-1020)), 'reflect'); tex = 1+(cl/np.maximum(gb(cl, 120), .05)-1)*1.3
bag_ = [(262,352)]+[(262+x, 352+5*np.sin(x/776*3.14)) for x in range(20, 776, 20)]+[(1038,352),(1046,600),(1052,860),(1046,1062),(1030,1078)]+[(x, 1078+7*np.sin((x-270)/760*3.14)) for x in range(1010, 280, -20)]+[(268,1078),(252,1062),(248,860),(254,600)]; B_ = poly((H, W), bag_, 1.1); m = B_ > .5; dist = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5); S = tex*(1-.42*np.exp(-dist/8)-.10*np.exp(-dist/50)); hemd = np.abs(yy-396); S *= 1-m*(.2+.16*np.sign(np.sin(xx/5)))*np.exp(-(hemd/2.2)**2); S *= 1.03+.05*np.sin(xx/170+yy/420)-.10*np.exp(-((xx-440-yy*.05)/38)**2)*np.clip((yy-380)/200, 0, 1)*np.clip((1050-yy)/400, 0, 1)-.10*np.exp(-((xx-880+yy*.04)/34)**2)*np.clip((yy-380)/200, 0, 1)*np.clip((1050-yy)/400, 0, 1); A = B_.copy(); Z = np.zeros((H, W), np.uint8); sh_ = B_.copy()
def handle(dx, dy, dark):
    t = np.linspace(0, 3.1416, 90); px = 650-(200+dx)*np.cos(t); py = 352+dy-(300+dy)*np.maximum(np.sin(t), 0)**.62; h_ = np.zeros((H, W), np.float32); cv2.polylines(h_, [np.stack([px, py], 1).astype(np.int32).reshape(-1, 1, 2)], False, 1, 46, cv2.LINE_AA); d_ = cv2.distanceTransform((h_ > .5).astype(np.uint8), cv2.DIST_L2, 5); return h_, tex*dark*(1-.45*np.exp(-d_/4))*(1-.2*np.exp(-((d_-8)/1.6)**2))
hb, sb = handle(-14, 0, .72); hf, sf = handle(0, 0, 1.0); hb = hb*(yy < 356); hf = hf*(yy < 360)
S = np.where(hb > .5, np.where(m, S, sb), S); A = np.maximum(A, hb*(1-B_)); Z[(hb > .5) & ~m] = 170; S = np.where(hf > .5, np.where(m, S, sf), S); A = np.maximum(A, hf*(1-B_)); Z[(hf > .5) & ~m] = 170; sh_ = np.maximum(sh_, np.maximum(hb, hf))
for cx_ in (450, 850):
    pt = poly((H, W), [(cx_-24, 350), (cx_+24, 350), (cx_+24, 432), (cx_-24, 432)], .6); d_ = cv2.distanceTransform((pt > .5).astype(np.uint8), cv2.DIST_L2, 5); S = S*(1-.35*np.clip(gb(pt, 5)-pt*2, 0, 1)); S = S*(1-pt)+tex*(1-.4*np.exp(-d_/3))*(1-.28*np.exp(-((d_-8)/1.5)**2))*pt; Z[pt > .5] = 170
peg_ = np.hypot(xx-650, yy-34); I = I*(1-np.clip(gb(np.roll(sh_, (20, 16), (0, 1)), 16)*.5, 0, .6))[..., None]; pg = np.clip(20-peg_, 0, 1)[..., None]; I = I*(1-pg)+np.array([.32, .36, .40], np.float32)*(1.15-.02*peg_[..., None])*pg; A = A*(1-pg[..., 0]); R['tote-front'] = dict(photo=np.clip(I, 0, 1), S=np.clip(S, .05, 2).astype(np.float32), A=np.clip(A, 0, 1), Z=Z)

if ONLY: R = {n: r for n, r in R.items() if n in ONLY}
for n, r in R.items(): save(n, r['photo'], r['S'], r['A'], r['Z'], 74)
if len(sys.argv) > 4:
    def dye(r, *cs):
        h = lambda c: np.array([int(c[i:i+2], 16) for i in (5, 3, 1)], np.float32)/255; Z = r['Z'][..., None]; t = np.where(Z == 85, h(cs[1]), np.where(Z == 170, h(cs[2]), np.where(Z == 255, h(cs[3]), h(cs[0])))); s = r['S'][..., None]; a = r['A'][..., None]; return cv2.resize(np.clip((t*s*.97+np.maximum(s-1.1, 0)*.35+.018)*a+r['photo']*(1-a), 0, 1), None, fx=.36, fy=.36, interpolation=cv2.INTER_AREA)
    sets = (('#1c1c1e',)*4, ('#2f6f5a', '#d42a3c', '#f4ead7', '#1d5c7a'), ('#f3f0e8',)*4); cv2.imwrite(sys.argv[4], np.vstack([np.hstack([dye(r, *c) for r in R.values()]) for c in sets])*255)
