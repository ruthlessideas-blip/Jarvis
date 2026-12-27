// WebGL2 garment renderer. Artwork is composited in garment space, then bent over the same folds,
// lit by the same light and textured by the same weave as the cloth, so it reads as part of the garment.
import { FAMILIES, fitOf, H, W, placed, shapeOf, type Part, type Role, type Shape } from './garments.ts';
import { cuts, inNear, loaded, placeNear, placeOn, shotOf, toPath, type Place, type Scene, type Shot, type ZoneKey } from './people.ts';
import { align, armsOf, facing, isOnePiece, joinsBelow, regionOf, seamLine, type Fit } from './stitch.ts';
import { PAD, applyLook, blur, dropBackground, hex, lum, stylize } from './art.ts';
import { ppi } from './blanks.ts';
import { artOf, tagCanvas, tagKey } from './kit.ts';
import { lockup, wearOff } from './type.ts';
import type { Colors, Design, Fabric, Family, Layer, Piece, Side, Wash, View } from './types.ts';

export interface Ctx { art: (id: string) => HTMLCanvasElement | undefined; brandName: string; ink: string; ink2: string }
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const g2 = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

// ---------- layers ----------
export function textCanvas(l: Layer): HTMLCanvasElement {
  if (l.lockup) return trim(lockup(l));
  const size = 200, font = `800 ${size}px "${l.font || 'Archivo'}", Arial, sans-serif`, t = l.text || ' ';
  const m = g2(cv(1, 1)); m.font = font;
  const lines = t.split('\n'), tw = Math.max(20, ...lines.map((s) => m.measureText(s).width)), arch = l.arch || 0;
  if (!arch) {
    const c = cv(tw + 30, lines.length * size * 1.0 + 50), g = g2(c);
    g.font = font; g.fillStyle = l.color || '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    lines.forEach((s, i) => g.fillText(s, c.width / 2, size * 0.86 + 15 + i * size)); return trim(c);
  }
  const s = lines.join(' '), full = m.measureText(s).width, ang = (Math.abs(arch) / 100) * Math.PI * 1.1, r = full / ang, up = arch > 0;
  const c = cv(2 * r + size * 3, 2 * r + size * 3), g = g2(c); g.font = font; g.fillStyle = l.color || '#fff'; g.textAlign = 'center';
  let a = -ang / 2; const cx = c.width / 2, cy = c.height / 2;
  for (const ch of s) { const w = m.measureText(ch).width, mid = a + w / r / 2; g.save(); g.translate(cx, cy); g.rotate(up ? mid : -mid); g.translate(0, up ? -r : r + size * 0.7); g.fillText(ch, 0, 0); g.restore(); a += w / r; }
  return trim(c);
}
export function trim(c: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = c, d = g2(c).getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return c;
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); const o = cv(Math.min(w, x1 + 4) - x0, Math.min(h, y1 + 4) - y0); g2(o).drawImage(c, -x0, -y0); return o;
}
const sources = new Map<string, HTMLCanvasElement>();
export function sourceOf(l: Layer, ctx: Ctx): HTMLCanvasElement | undefined {
  if (l.tag) { const k = `g|${tagKey(l.tag)}|${document.fonts?.check(`800 20px "${l.tag.font}"`)}`; let c = sources.get(k); if (!c) { c = tagCanvas(l.tag, ctx.art); if (c) remember(sources, k, c, 60); } return c; }
  const c = cleanOf(l, ctx); if (!c || !l.wear) return c; const k = `w|${l.wear}|${l.kind === 'text' ? [l.text, l.font, l.color, l.arch, l.lockup, c.width].join() : l.artId + String(l.removeBg)}`; let w = sources.get(k); if (!w) { w = wearOff(c, l.wear); remember(sources, k, w, 60); } return w;
}
function cleanOf(l: Layer, ctx: Ctx): HTMLCanvasElement | undefined {
  if (l.kind === 'text') {
    const k = `t|${l.text}|${l.font}|${l.color}|${l.arch}|${l.lockup || ''}|${document.fonts?.check(`800 20px "${l.font}"`)}`; let c = sources.get(k);
    if (!c) { c = textCanvas(l); remember(sources, k, c, 60); } return c;
  }
  const a = l.artId ? ctx.art(l.artId) : undefined; if (!a || !l.removeBg) return a;
  const k = 'b|' + l.artId; let c = sources.get(k);
  if (!c) { c = cv(a.width, a.height); const g = g2(c); g.drawImage(a, 0, 0); g.putImageData(dropBackground(g.getImageData(0, 0, c.width, c.height)), 0, 0); c = trim(c); remember(sources, k, c, 60); }
  return c;
}
function remember<T>(m: Map<string, T>, k: string, v: T, max: number) { if (m.size >= max) m.delete(m.keys().next().value!); m.set(k, v); }

interface Styled { color: HTMLCanvasElement; surface: HTMLCanvasElement; w: number; h: number }
const styled = new Map<string, Styled>(), last = new Map<string, Styled>();
/** `fast` reuses the previous result while a handle is being dragged. */
function styleLayer(l: Layer, d: Design, ctx: Ctx, scale: number, fast: boolean): Styled | undefined {
  const src = sourceOf(l, ctx); if (!src) return;
  const w = Math.round(Math.min(1500, Math.max(24, l.w * scale))), h = Math.max(8, Math.round((w * src.height) / src.width));
  const cloth = l.zone === 'sleeves' ? d.colors.sleeve : d.colors.body;
  const key = [l.artId, l.text, l.font, l.color, l.arch, l.lockup, l.wear, l.tag && tagKey(l.tag), l.removeBg, l.look, l.tech, l.inks, l.border, w, cloth, ctx.ink, ctx.ink2, src.width].join('|');
  const hit = styled.get(key); if (hit) return hit;
  const prev = last.get(l.id + scale); if (fast && prev) return prev;
  const c = cv(w + PAD * 2, h + PAD * 2), g = g2(c); g.imageSmoothingQuality = 'high';
  let from: HTMLCanvasElement = src; // step down in halves so fine detail survives
  while (from.width > w * 2.2) { const n = cv(from.width / 2, from.height / 2); g2(n).drawImage(from, 0, 0, n.width, n.height); from = n; }
  g.drawImage(from, PAD, PAD, w, h);
  const img = g.getImageData(0, 0, c.width, c.height); applyLook(img, l.look, ctx.ink, ctx.ink2);
  const r = stylize(img, { tech: l.tech, inks: l.inks, border: l.border, cloth });
  const s = cv(c.width, c.height); g.putImageData(r.color, 0, 0); g2(s).putImageData(r.surface, 0, 0);
  const out = { color: c, surface: s, w: c.width, h: c.height }; remember(styled, key, out, 40); last.set(l.id + scale, out); return out;
}
export const aspectOf = (l: Layer, ctx: Ctx) => { const s = sourceOf(l, ctx); return s ? s.height / s.width : 1; };

// ---------- height field ----------
const HW = W / 2, HH = H / 2;
const heights = new Map<string, Float32Array>();
function alphaOf(c: HTMLCanvasElement, div = 255) { const d = g2(c).getImageData(0, 0, c.width, c.height).data, o = new Float32Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / div; return o; }
function heightOf(s: Shape, key: string): Float32Array {
  let out = heights.get(key); if (out) return out;
  const n = HW * HH, base = new Float32Array(n), all = cv(HW, HH), ag = g2(all); ag.scale(0.5, 0.5);
  for (const p of s.panels) {
    ag.fill(p.path); const c = cv(HW, HH), g = g2(c); g.scale(0.5, 0.5); g.fill(p.path); const m = alphaOf(c), b = blur(m, HW, HH, p.role === 'trim' ? 5 : 24);
    for (let i = 0; i < n; i++) if (m[i] > 0.4) base[i] = p.role === 'inside' ? 0.1 : (p.role === 'trim' ? 0.72 : 0.6) + 0.55 * Math.sqrt(Math.max(0, (b[i] - 0.4) / 0.6));
  }
  const fold = new Float32Array(n);
  for (const f of s.folds) { const c = cv(HW, HH), g = g2(c); g.scale(0.5, 0.5); g.lineWidth = f.w; g.lineCap = 'round'; g.stroke(f.path); const m = alphaOf(c); for (let i = 0; i < n; i++) if (m[i]) fold[i] += m[i] * f.v; }
  const soft = blur(fold, HW, HH, 9), fine = blur(fold, HW, HH, 4), sc = cv(HW, HH), sg = g2(sc); sg.scale(0.5, 0.5); sg.lineWidth = 5; for (const p of s.seams) sg.stroke(p);
  const seam = blur(alphaOf(sc), HW, HH, 1), mask = alphaOf(all), sh = blur(mask, HW, HH, 13), b2 = blur(base, HW, HH, 2);
  out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { out[i * 4] = b2[i] * 0.85 + soft[i] * 0.62 + fine[i] * 0.16; out[i * 4 + 1] = seam[i]; out[i * 4 + 2] = sh[i]; out[i * 4 + 3] = mask[i]; }
  remember(heights, key, out, 40); return out;
}
/** Folds for an uploaded garment photo are read from its own light and shade. */
function heightOfPhoto(c: HTMLCanvasElement): Float32Array {
  const t = cv(HW, HH), g = g2(t); g.drawImage(c, 0, 0, HW, HH); const d = g.getImageData(0, 0, HW, HH).data, n = HW * HH, L = new Float32Array(n), m = new Float32Array(n);
  let sum = 0, cnt = 1; for (let i = 0; i < n; i++) { m[i] = d[i * 4 + 3] / 255; L[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255; if (m[i] > 0.5) { sum += L[i]; cnt++; } }
  const avg = sum / cnt; for (let i = 0; i < n; i++) if (m[i] < 0.5) L[i] = avg;
  const a = blur(L, HW, HH, 4), wide = blur(L, HW, HH, 60), sh = blur(m, HW, HH, 13), o = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { o[i * 4] = 0.5 + ((a[i] - wide[i]) / Math.max(0.15, avg)) * 0.7; o[i * 4 + 1] = Math.min(1, Math.max(0, (a[i] / Math.max(0.08, wide[i])) * 0.5)); o[i * 4 + 2] = sh[i]; o[i * 4 + 3] = m[i]; }
  return o;
}

// ---------- shader ----------
const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}`;
// Shared by the pattern view and the people view.
const COMMON = `uniform int uSeam; uniform vec3 uThread; int Fab,Wsh;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float weave(vec2 p){
 if(Fab==0) return (ns(vec2(p.x*1.1,p.y*.32))-.5)*.75+(h1(floor(p*1.4))-.5)*.35;
 if(Fab==1) return (fbm(p*.42)-.5)*1.0+(h1(floor(p*1.2))-.5)*.5;
 if(Fab==2) return sin(p.x*1.15)*.55+(ns(p*vec2(1.,.3))-.5)*.3;
 if(Fab==3) return sin((p.x+p.y)*1.25)*.5+(h1(floor(p))-.5)*.35;
 if(Fab==4){vec2 q=p/7.;q.x+=mod(floor(q.y),2.)*.5;return .3-1.7*smoothstep(.27,.17,length(fract(q)-.5));}
 if(Fab==5) return (sin(p.x*1.7)*sin(p.y*1.7))*.16;
 if(Fab==6) return (ns(p*.32)-.5)*.75+(ns(p*.95)-.5)*.35;
 float z=8.;float fx=abs(fract(p.x/z)-.5);float r=fract((p.y-fx*z*1.1)/(z*.8));return (1.-abs(fx-.25)*4.6)*(.5+.5*sin(3.1416*r))*1.5-.6;}
vec3 washed(vec3 cloth,vec2 P,float hg,float vy,float L0){
 if(Wsh==1) cloth=mix(cloth,vec3(L0>.5?.35:.82),.34*smoothstep(.45,.8,ns(vec2(P.x*.5,P.y*1.5))));
 if(Wsh==2){float f=fbm(P*.012);cloth=mix(cloth,cloth*.72+.2,.32+.5*f)*(1.-.16*(1.-smoothstep(.0,.35,hg*.2+f)));cloth=mix(cloth,cloth+.13,hg*.9);}
 if(Wsh==3){float f=fbm(P*.02+fbm(P*.035)*2.);cloth=mix(cloth,vec3(.87,.85,.82),smoothstep(.46,.68,f)*.72);}
 if(Wsh==4) cloth=mix(cloth,vec3(.93,.9,.84),smoothstep(.3,.9,vy+.09*(fbm(P*.01)-.5))*.85);
 if(Wsh==5) cloth=mix(cloth,L0>.5?cloth*.28:cloth*.3+.68,smoothstep(.44,.47,abs(fract(P.y/46.)-.5)));
 return cloth;}
void pick(sampler2D f,vec2 uv){ivec4 t=ivec4(texelFetch(f,ivec2(uv*vec2(textureSize(f,0))),0)*255.+.5);Fab=t.r/20;Wsh=t.g/20;}
// e is 1 on the join and fades to 0 beside it. Each finish is what a sewing room would call it.
vec3 sewn(vec3 c,float e,vec2 dir,vec2 P){
 if(e<.04) return c; float t=abs(dir.y)>abs(dir.x)?P.x:P.y,d=1.-e; vec3 th=uThread*(.8+.3*ns(P*1.3));
 if(uSeam==1){c*=1.-.3*smoothstep(.3,.95,e);float z=abs(fract(t/9.)-.5)*2.;c=mix(c,th,smoothstep(.2,.08,abs(d-z*.62)));}
 else if(uSeam==2){float s=smoothstep(-.1,.45,sin(t*1.25+d*2.6));c=mix(c,th*(.62+.4*s),smoothstep(.36,.46,e));}
 else if(uSeam==3){float f=e+(ns(P*vec2(.9,.9))-.5)*.75;c=mix(c,mix(c,vec3(.93,.92,.88),.75)*(.75+.5*ns(P*1.7)),smoothstep(.62,.8,f));c*=1.-.45*smoothstep(.9,1.,e);}
 else if(uSeam==4){float k=smoothstep(.4,.48,e);c=mix(c,uThread*(1.+(ns(P)-.5)*.12),k);c*=1.-.35*k*smoothstep(.1,.02,abs(d-.42))*step(.4,fract(t/7.));}
 c*=1.-(uSeam==0?.5:.22)*smoothstep(.82,1.,e); return c*(1.-.16*smoothstep(.0,.35,e)*(1.-smoothstep(.35,.6,e)));}
`;
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uH,uC,uD,uS,uF; uniform float uPhoto; uniform vec3 uTint;
${COMMON}
const vec2 S=vec2(${W}.,${H}.);
void main(){
 pick(uF,uv); vec2 P=uv*S; vec4 h=texture(uH,uv); vec2 e=1./vec2(${HW}.,${HH}.);
 vec2 g=vec2(texture(uH,uv+vec2(e.x,0)).r-texture(uH,uv-vec2(e.x,0)).r,texture(uH,uv+vec2(0,e.y)).r-texture(uH,uv-vec2(0,e.y)).r);
 vec2 sg=vec2(texture(uH,uv+vec2(e.x,0)).g-texture(uH,uv-vec2(e.x,0)).g,texture(uH,uv+vec2(0,e.y)).g-texture(uH,uv-vec2(0,e.y)).g)*(1.-uPhoto);
 vec4 cl=texture(uC,uv);
 float w=weave(P);
 vec3 cloth=cl.a>0.?cl.rgb/cl.a:vec3(0);
 float L0=dot(cloth,vec3(.3,.59,.11));
 if(uPhoto>.5) cloth*=uTint;
 cloth=washed(cloth,P,h.g,uv.y,L0);
 vec2 du=uv+g*vec2(.032,.029);
 vec4 d=texture(uD,du),s=texture(uS,du); vec2 px=vec2(1.15)/S;
 float a=d.a*step(.02,cl.a); vec3 ink=d.a>0.?d.rgb/d.a:vec3(0);
 vec2 rg=vec2(texture(uS,du+vec2(px.x,0)).r-texture(uS,du-vec2(px.x,0)).r,texture(uS,du+vec2(0,px.y)).r-texture(uS,du-vec2(0,px.y)).r);
 float hh=(s.r-.5)*2.; float soak=s.b*a; float amp=Fab==4?.36:Fab==7?.3:.13;
 vec3 c1=cloth*(1.+w*amp*(1.-uPhoto*.9));
 vec3 c2=ink*(1.+w*amp*(.12+1.05*s.b)*(1.-uPhoto*.5));
 vec3 col=mix(c1,c2,a);
 float se=texture(uF,uv).b; vec2 sd=vec2(texture(uF,uv+vec2(e.x*2.,0)).b-texture(uF,uv-vec2(e.x*2.,0)).b,texture(uF,uv+vec2(0,e.y*2.)).b-texture(uF,uv-vec2(0,e.y*2.)).b); col=sewn(col,se,sd,P);
 float up=(texture(uS,du-vec2(5.,6.)/S).r-s.r)*2.; col*=1.-.55*clamp(up,0.,1.);
 vec2 we=vec2(weave(P+vec2(.7,0))-w,weave(P+vec2(0,.7))-w)*mix(.16,.02,a*(1.-s.b));
 vec3 N=normalize(vec3(-(g*8.5*(1.-uPhoto))+sg*1.1*(1.-a*.6)-rg*2.3-we,1.));
 vec3 Li=normalize(vec3(-.45,-.62,.78)); float df=max(dot(N,Li),0.)/.78; float rim=max(dot(N,normalize(vec3(.8,.2,.5))),0.);
 float sh=.32+.62*df+.1*rim; sh*=1.-.42*h.g*(1.-a*.55)*(1.-uPhoto); sh*=mix(1.,.72+.28*smoothstep(.1,.75,h.r),1.-uPhoto);
 if(uPhoto>.5){float ps=clamp(h.g*2.,.35,1.5);sh=mix(1.,ps*(.4+.62*df),a);}
 vec3 V=vec3(0,0,1),Hf=normalize(Li+V); float sheen=Fab==5?.32:Fab==6?.4:.03; float gl=mix(sheen,s.g*.75,a*(1.-s.b*.8));
 float sp=pow(max(dot(N,Hf),0.),mix(14.,46.,gl))*gl; float dark=1.-dot(col,vec3(.33));
 col=col*sh+sp*(.35+.65*col)*1.0+vec3(.028)*dark*df;
 float mk=cl.a; if(Fab==4) mk*=1.;
 float shd=texture(uH,uv-vec2(.004,.016)).b*.4*(1.-mk)*smoothstep(0.,.03,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 o=vec4(col*mk,mk+shd);
}`;
// People: the cloth's own light and shadow comes from the photograph; everything else is dyed, printed and sewn on top.
const PS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uC,uD,uS,uF,uB,uM; uniform vec2 uSize; uniform float uU;
${COMMON}
void main(){
 pick(uF,uv); vec2 px=1./uSize, P=uv*uSize/uU, q=px*uU; vec3 ph=texture(uB,uv).rgb; vec4 cl=texture(uC,uv);
 if(cl.a<.01){o=vec4(ph,1);return;}
 float m=texture(uM,uv).r*2.; vec2 r=q*2.2;
 vec2 g=vec2(texture(uM,uv+vec2(r.x,0)).r-texture(uM,uv-vec2(r.x,0)).r,texture(uM,uv+vec2(0,r.y)).r-texture(uM,uv-vec2(0,r.y)).r);
 vec3 cloth=cl.rgb/cl.a; float w=weave(P*1.15),L0=dot(cloth,vec3(.3,.59,.11));
 cloth=washed(cloth,P,0.,uv.y,L0);
 vec2 du=uv+clamp(g,-.35,.35)*q*13.; vec4 d=texture(uD,du),s=texture(uS,du); float a=d.a; vec3 ink=a>0.?d.rgb/a:vec3(0);
 float amp=Fab==4?.3:Fab==7?.26:Fab==1?.075:.06, soak=s.b, hh=(s.r-.5)*2.;
 vec3 col=mix(cloth*(1.+w*amp),ink*(1.+w*amp*(.12+1.05*soak)),a);
 vec2 rg=vec2(texture(uS,du+vec2(q.x,0)).r-texture(uS,du-vec2(q.x,0)).r,texture(uS,du+vec2(0,q.y)).r-texture(uS,du-vec2(0,q.y)).r);
 float up=(texture(uS,du-vec2(4.,5.)*q).r-s.r)*2.; col*=1.-.5*clamp(up,0.,1.);
 float se=texture(uF,uv).b; vec2 z=q*3.; vec2 sd=vec2(texture(uF,uv+vec2(z.x,0)).b-texture(uF,uv-vec2(z.x,0)).b,texture(uF,uv+vec2(0,z.y)).b-texture(uF,uv-vec2(0,z.y)).b);
 col=sewn(col,se,sd,P);
 vec3 N=normalize(vec3(-rg*2.3,1.)),Li=normalize(vec3(-.45,-.62,.78)); float df=max(dot(N,Li),0.)/Li.z;
 m=mix(m,pow(max(m,.001),.62),clamp(L0*1.25-.25,0.,1.)*step(m,1.)); // light cloth bounces light into its own shadows
 float shiny=Fab==5?.5:Fab==6?.42:Fab==4?.12:.05; float S=Fab==6?pow(m,1.25):Fab==5?pow(m,1.1):m; S=mix(S,min(S,1.12),.55); S=mix(S,S*.82+.16,a*(1.-soak)*.6);
 vec3 lit=col*S*(.25+.75*df); float dark=1.-dot(col,vec3(.33));
 lit+=vec3(.021,.022,.025)*dark*(.35+S)+max(m-1.02,0.)*shiny*(1.-a*.7)*vec3(.9,.95,1.);
 float sp=pow(max(dot(N,normalize(Li+vec3(0,0,1))),0.),40.)*s.g*.55*a; lit+=sp*(.35+.65*col)*S;
 lit=mix(lit,1.-(1.-.86)*exp(-(lit-.86)/.14),step(.86,lit));
 o=vec4(mix(ph,lit,cl.a),1);
}`;
const FAB: Fabric[] = ['jersey', 'fleece', 'rib', 'twill', 'mesh', 'nylon', 'leather', 'knit'], WASH: Wash[] = ['none', 'heather', 'pigment', 'acid', 'dip', 'stripe'];


interface Prog { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }
const UNITS = ['uH', 'uC', 'uD', 'uS', 'uF', 'uB', 'uM'], progs: Record<string, Prog> = {}, onUnit: unknown[] = [];
let gl: WebGL2RenderingContext | null = null, glc: HTMLCanvasElement; const tex: Record<string, WebGLTexture> = {};
export let glError = '';
function init() {
  if (gl) return true;
  glc = document.createElement('canvas'); gl = glc.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { glError = 'This browser has WebGL 2 turned off, so garments cannot be drawn. Try Chrome, Safari 15+ or Edge.'; return false; }
  glc.addEventListener('webglcontextlost', () => { gl = null; for (const k in tex) delete tex[k]; onUnit.length = 0; });
  const sh = (t: number, s: string) => { const x = gl!.createShader(t)!; gl!.shaderSource(x, s); gl!.compileShader(x); if (!gl!.getShaderParameter(x, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(x) || 'shader'); return x; };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  for (const [n, src] of [['flat', FS], ['person', PS]]) { const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); gl.useProgram(p); UNITS.forEach((k, i) => gl!.uniform1i(gl!.getUniformLocation(p, k), i)); progs[n] = { p, u: (k) => gl!.getUniformLocation(p, k) }; }
  UNITS.forEach((n, i) => { tex[n] = gl!.createTexture()!; gl!.activeTexture(gl!.TEXTURE0 + i); gl!.bindTexture(gl!.TEXTURE_2D, tex[n]); for (const [k, v] of [[gl!.TEXTURE_MIN_FILTER, gl!.LINEAR], [gl!.TEXTURE_MAG_FILTER, gl!.LINEAR], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, k, v); });
  return true;
}
/** `keep` marks inputs that only change with the garment, so dragging artwork does not send them again. */
function up(unit: number, c: HTMLCanvasElement, premult: boolean, keep = false) { if (keep && onUnit[unit] === c) return; onUnit[unit] = keep ? c : null; gl!.activeTexture(gl!.TEXTURE0 + unit); gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premult); gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, c); }
function upData(unit: number, a: Float32Array | Uint8Array, w: number, h: number) { if (onUnit[unit] === a) return; onUnit[unit] = a; gl!.activeTexture(gl!.TEXTURE0 + unit); gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); const f = a instanceof Float32Array; gl!.texImage2D(gl!.TEXTURE_2D, 0, f ? gl!.RGBA16F : gl!.RGBA, w, h, 0, gl!.RGBA, f ? gl!.FLOAT : gl!.UNSIGNED_BYTE, a); }

const shade = (h: string, k: number) => { const c = hex(h); return `rgb(${c.map((v) => Math.min(255, Math.max(0, v * k))).join(',')})`; };
interface Cloth { family: Family; colors: Colors; fabric: Fabric; wash: Wash }
interface Entry { c: Cloth; i: number; shape: Shape; key: string; part: Part; under?: boolean; clips: { path: Path2D; not?: boolean }[] }
const BIG = 'M-9000 -9000H9000V9000H-9000Z', path = (d: string) => new Path2D(d);
const outside = (p: Path2D) => { const q = path(BIG); q.addPath(p); return q; };
function clipTo(g: CanvasRenderingContext2D, e: Entry) { for (const c of e.clips) c.not ? g.clip(outside(c.path), 'evenodd') : g.clip(c.path); }

/** Garment space to the pattern view. Only one-piece joins (a top sewn to a bottom) need to shrink to fit. */
export function viewOf(d: Design, side: Side): { k: number; x: number; y: number } {
  const b = fitOf(d.family, side); if (d.photoId || !isOnePiece(d, b, (f) => fitOf(f, side))) return { k: 1, x: 0, y: 0 };
  const p = d.pieces!.find((q) => joinsBelow(q, b, fitOf(q.family, side)))!, a = fitOf(p.family, side), m = align(facing(p, side), b, a), top = b.y0 - (b.hood ? 180 : 40), bot = a.hy * m[1] + m[3] + 40, k = Math.min(1, 1040 / (bot - top));
  return { k, x: 500 - 500 * k, y: 30 - top * k };
}
/** The garments that make up a design, bottom to top, each with the area it may fill. */
function stackOf(d: Design, side: Side): Entry[] {
  const base: Cloth = d; if (!d.pieces?.length) return [{ c: base, i: 0, shape: shapeOf(d.family, side), key: d.family + side, part: 'all', clips: [] }];
  const v = viewOf(d, side), b = fitOf(d.family, side), out: Entry[] = [];
  const mk = (c: Cloth, i: number, m: [number, number, number, number], part: Part, clips: Entry['clips'] = [], under = false): Entry => { const t: typeof m = [m[0] * v.k, m[1] * v.k, m[2] * v.k + v.x, m[3] * v.k + v.y]; return { c, i, part, clips, under, shape: placed(c.family, side, t, part), key: `${c.family}${side}${part}${t.map((n) => n.toFixed(2))}` }; };
  const scr = (ps: [number, number][][]) => { const o = new Path2D(); for (const p of ps) { p.forEach(([x, y], i) => (i ? o.lineTo(x * v.k + v.x, y * v.k + v.y) : o.moveTo(x * v.k + v.x, y * v.k + v.y))); o.closePath(); } return o; };
  const half = { L: path('M-9000 -9000H500V9000H-9000Z'), R: path('M500 -9000H9000V9000H500Z') }, one: [number, number, number, number] = [1, 1, 0, 0];
  out.push(mk(base, 0, one, 'arms'), mk(base, 0, one, 'torso'));
  d.pieces.forEach((p0, n) => {
    const p = facing(p0, side), i = n + 1, a = fitOf(p.family, side), m = align(p, b, a);
    if (p.kind === 'under') { out.unshift(mk(p, i, m, 'arms', [], true), mk(p, i, m, 'torso', [], true)); if (a.hood) out.push(mk(p, i, m, 'hood')); return; }
    if (p.kind === 'hood') { if (a.hood) out.push(mk(p, i, m, 'hood')); return; }
    const arms = b.arms || a.arms ? armsOf(p, b, side) : { L: false, R: false };
    for (const s of ['L', 'R'] as const) if (arms[s]) { for (const e of out) if (e.part === 'arms' && !e.under) e.clips.push({ path: half[s], not: true }); out.splice(out.findIndex((e) => e.part === 'torso' && !e.under), 0, mk(p, i, m, 'arms', [{ path: half[s] }])); }
    const reg = regionOf(p, b); if (!reg.length) return; const r = scr(reg);
    for (const e of out) if (e.part === 'torso' && !e.under) e.clips.push({ path: r, not: true });
    out.push(mk(p, i, m, 'torso', [{ path: r }]));
  });
  return out;
}

function paintEntry(g: CanvasRenderingContext2D, e: Entry, label: string) {
  const { colors: k, family } = e.c, s = e.shape, col: Record<Role, string> = { body: k.body, sleeve: k.sleeve, trim: k.trim, inside: shade(k.body, 0.55) }; void family;
  g.save(); clipTo(g, e); for (const p of s.panels) { g.fillStyle = col[p.role]; g.fill(p.path); }
  const light = lum(...hex(k.body)) > 190;
  if (s.label && label) { const { x, y } = s.label, w = 46; g.fillStyle = light ? '#17171a' : '#f4f2ec'; g.fillRect(x - w / 2, y, w, 25); g.fillStyle = light ? '#fff' : '#111'; g.font = '700 9px Archivo, Arial'; g.textAlign = 'center'; g.fillText(label.slice(0, 14), x, y + 15, w - 6); }
  if (e.part !== 'all') { const u = new Path2D(); for (const p of s.panels) u.addPath(p.path); g.clip(u); }
  g.lineWidth = 1.6; g.setLineDash([6, 3.4]); g.strokeStyle = lum(...hex(k.body)) > 60 ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.26)'; for (const p of s.stitches) g.stroke(p); g.restore();
}
/** Marks where two different pieces meet. `idx` holds piece number + 1, or 0 for no cloth. */
function joins(idx: Uint8Array, w: number, h: number, r: number, cl: Cloth[], quiet: number[]): Uint8Array {
  const n = w * h, o = new Uint8Array(n * 4), e = new Float32Array(n), used = cl.map((_, i) => i).filter((i) => !quiet.includes(i));
  if (cl.length > 1) { const near = used.map((k) => { const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = idx[i] === k + 1 ? 1 : 0; return blur(m, w, h, r); }); for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length; b++) for (let i = 0; i < n; i++) { const v = Math.min(near[a][i], near[b][i]) * 2; if (v > e[i]) e[i] = v; } }
  for (let i = 0; i < n; i++) { const c = cl[Math.max(0, idx[i] - 1)] || cl[0]; o[i * 4] = FAB.indexOf(c.fabric) * 20; o[i * 4 + 1] = Math.max(0, WASH.indexOf(c.wash)) * 20; o[i * 4 + 2] = Math.min(255, e[i] * 255); o[i * 4 + 3] = 255; }
  return o;
}
const idxOf = (c: HTMLCanvasElement) => { const d = g2(c).getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] > 110 ? Math.round(d[i * 4] / 40) : 0; return o; };
type Zones = Record<'body' | 'sleeves' | 'hood', HTMLCanvasElement>;
interface Comp { w: number; h: number; cloth: HTMLCanvasElement; f: Uint8Array; fw: number; fh: number; zones?: Zones; height?: Float32Array; photo?: HTMLCanvasElement; shade?: HTMLCanvasElement; stack?: Entry[]; neck?: HTMLCanvasElement }
const comps = new Map<string, Comp>();
const compKey = (d: Design, side: Side, scale: number, extra: string) => JSON.stringify([d.family, d.colors, d.fabric, d.wash, d.pieces, side, scale, extra]);
const clothes = (d: Design): Cloth[] => [d, ...(d.pieces || [])];

function flatComp(d: Design, side: Side, scale: number, ctx: Ctx): Comp {
  const name = d.layers.some((l) => l.tag?.at === 'neck' && !l.hidden) ? '' : ctx.brandName, key = compKey(d, side, scale, name), hit = comps.get(key); if (hit) return hit;
  const stack = stackOf(d, side), w = Math.round(W * scale), h = Math.round(H * scale), cloth = cv(w, h), g = g2(cloth), ix = cv(HW, HH), ig = g2(ix); g.scale(scale, scale); ig.scale(0.5, 0.5);
  for (const e of stack) { paintEntry(g, e, side === 'front' && stack.length === 1 ? name : ''); ig.save(); clipTo(ig, e); ig.fillStyle = `rgb(${(e.i + 1) * 40},0,0)`; for (const p of e.shape.panels) ig.fill(p.path); ig.restore(); }
  const comp: Comp = { w, h, cloth, stack, fw: HW, fh: HH, f: joins(idxOf(ix), HW, HH, 6, clothes(d), (d.pieces || []).flatMap((p, i) => (p.kind === 'under' ? [i + 1] : []))) };
  if (stack.length === 1) comp.height = heightOf(stack[0].shape, stack[0].key);
  else {
    const n = HW * HH, o = new Float32Array(n * 4), mask = new Float32Array(n);
    for (const e of stack) { const c = cv(HW, HH), q = g2(c); q.scale(0.5, 0.5); clipTo(q, e); for (const p of e.shape.panels) q.fill(p.path); const a = alphaOf(c), hh = heightOf(e.shape, e.key); for (let i = 0; i < n; i++) if (a[i] > 0) { const t = a[i]; o[i * 4] += (hh[i * 4] - o[i * 4]) * t; o[i * 4 + 1] += (hh[i * 4 + 1] - o[i * 4 + 1]) * t; mask[i] = Math.max(mask[i], t); } }
    const sh = blur(mask, HW, HH, 13); for (let i = 0; i < n; i++) { o[i * 4 + 2] = sh[i]; o[i * 4 + 3] = mask[i]; } comp.height = o;
    const z = (k: string) => { const c = cv(w, h), q = g2(c); q.scale(scale, scale); for (const e of stack) { q.save(); clipTo(q, e); for (const p of e.shape.panels) { q.globalCompositeOperation = p.zone === k ? 'source-over' : 'destination-out'; q.fill(p.path); } q.restore(); } return c; };
    comp.zones = { body: z('body'), sleeves: z('sleeves'), hood: z('hood') };
  }
  remember(comps, key, comp, 6); return comp;
}


const fadeOf = (p: Piece, f: Fit, m: Place) => { const s = seamLine(p, f); return s && { x: (s.x - m.gx) * m.s + m.x, y: (s.y - m.gy) * m.s + m.y, n: s.n }; };
/** Cuts the aligned photos along the same lines as the pattern and dyes the cloth. */
function personComp(d: Design, side: Side, shot: Shot, k: number): Comp | null {
  const all = [shot.scene, ...shot.pieces].map((s) => loaded(s)); if (all.some((l) => !l)) return null;
  const key = compKey(d, side, k, 'p' + shot.scene.id), hit = comps.get(key); if (hit) return hit;
  const sc = shot.scene, w = Math.round(sc.w * k), h = Math.round(sc.h * k), mk = () => { const c = cv(w, h), g = g2(c); g.scale(k, k); g.imageSmoothingQuality = 'high'; return [c, g] as const; };
  const [photo, pg] = mk(), [sh, sg] = mk(), [cloth, cg] = mk(), [ix, ig] = mk(), [body, bg] = mk(), [arms, ag] = mk();
  const dye = (z: HTMLCanvasElement, color: string) => { const t = cv(z.width, z.height), g = t.getContext('2d')!; g.drawImage(z, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, t.width, t.height); return t; };
  /** `trunk` treats leftover sleeve cloth as body, for when the arms come from another piece. */
  const put = (i: number, c: Cloth, clips: Path2D[], trunk: boolean, fade?: { x: number; y: number; n: number[] }) => {
    const l = all[i]!, pants = c.family === 'pants', col: Record<ZoneKey, string> = pants ? { body: '#dedcd6', sleeve: '#dedcd6', trim: '#dedcd6', bottoms: c.colors.body } : { body: c.colors.body, sleeve: trunk ? c.colors.body : c.colors.sleeve, trim: c.colors.trim, bottoms: c.colors.body };
    const run = (g: CanvasRenderingContext2D, f: () => void) => { g.save(); for (const p of clips) g.clip(p); f(); g.restore(); }, box = [0, 0, sc.w, sc.h] as const, zs: ZoneKey[] = ['body', 'sleeve', 'trim', 'bottoms'];
    // Skin blends softly across a cut; only the cloth has a hard edge.
    if (fade) { const t = cv(sc.w, sc.h), g = g2(t), r = 75, m = g.createLinearGradient(fade.x - fade.n[0] * r, fade.y - fade.n[1] * r, fade.x + fade.n[0] * r, fade.y + fade.n[1] * r); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); g.drawImage(l.photo, ...box); g.globalCompositeOperation = 'destination-in'; g.fillStyle = m; g.fillRect(...box); pg.save(); pg.clip(clips[0]); pg.drawImage(t, 0, 0); pg.restore(); }
    else run(pg, () => pg.drawImage(l.photo, ...box));
    run(sg, () => sg.drawImage(l.shade, ...box));
    run(cg, () => { cg.clearRect(...box); for (const z of zs) cg.drawImage(dye(l.zones[z], col[z]), ...box); });
    run(ig, () => { ig.clearRect(...box); for (const z of zs) ig.drawImage(dye(l.zones[z], `rgb(${(i + 1) * 40},0,0)`), ...box); });
    run(bg, () => { bg.clearRect(...box); if (pants) bg.drawImage(l.zones.bottoms, ...box); else { bg.drawImage(l.zones.body, ...box); if (c.family === 'beanie') bg.drawImage(l.zones.trim, ...box); if (trunk) bg.drawImage(l.zones.sleeve, ...box); } });
    run(ag, () => { ag.clearRect(...box); if (!pants && !trunk) ag.drawImage(l.zones.sleeve, ...box); });
  };
  if (shot.near) { // one photo, with each part dyed as the garment it comes from
    const l = all[0]!, { view, body: b, sleeve: a } = shot.near, cl = clothes(d), box = [0, 0, sc.w, sc.h] as const, arm = view === 'sleeveL' || view === 'sleeveR', from: [ZoneKey, number, string][] = [['body', b, cl[b].colors.body], ['sleeve', a, cl[a].colors.sleeve], ['trim', arm ? a : b, cl[arm ? a : b].colors.trim], ['bottoms', b, cl[b].colors.body]];
    pg.drawImage(l.photo, ...box); sg.drawImage(l.shade, ...box); const lay = (z: ZoneKey, i: number, color: string) => { cg.drawImage(dye(l.zones[z], color), ...box); ig.drawImage(dye(l.zones[z], `rgb(${(i + 1) * 40},0,0)`), ...box); };
    for (const [z, i, color] of from) lay(z, i, color);
    // Joined garments meet along the same line as in the full view.
    if (!arm) (d.pieces || []).forEach((p, n) => { const reg = regionOf(p, fitOf(d.family, side)); if (!reg.length) return; const c = toPath(reg.map((q) => q.map(([x, y]): [number, number] => [x, y < fitOf(d.family, side).neck ? y - 400 : y])), placeNear(shot, d)); for (const g of [cg, ig]) { g.save(); g.clip(c); g.clearRect(...box); } for (const [z, color] of [['body', p.colors.body], ['trim', p.colors.trim], ['bottoms', p.colors.body]] as [ZoneKey, string][]) lay(z, n + 1, color); cg.restore(); ig.restore(); });
    bg.drawImage(l.zones.body, ...box); if (view === 'hem') bg.drawImage(l.zones.trim, ...box); ag.drawImage(l.zones.sleeve, ...box); if (arm) ag.drawImage(l.zones.trim, ...box); const [neck, ng] = mk(); ng.drawImage(l.zones.bottoms, ...box);
    const fw = Math.round(w / 2), fh = Math.round(h / 2), half = cv(fw, fh), hg = g2(half); hg.imageSmoothingEnabled = false; hg.drawImage(ix, 0, 0, fw, fh);
    const comp: Comp = { w, h, cloth, photo, shade: sh, fw, fh, neck, zones: { body, sleeves: arms, hood: body }, f: joins(idxOf(half), fw, fh, Math.max(2, Math.round((arm ? 9 : 16) * k)), cl, []) }; remember(comps, key, comp, 6); return comp;
  }
  const ps = d.pieces || [], fit = fitOf(d.family, side), cut = cuts(side), at = placeOn(sc, d, side), faced = ps.map((p) => facing(p, side)), owned = faced.map((p) => (['hood', 'under'].includes(p.kind) ? { L: false, R: false } : armsOf(p, fit, side)));
  put(0, d, [], owned.some((o) => o.L || o.R));
  faced.forEach((p, n) => {
    const i = n + 1;
    if (p.kind === 'hood' || p.kind === 'under') { if (p.kind === 'under') { put(i, p, [cut.L, cut.underL], false); put(i, p, [cut.R, cut.underR], false); } if (cut.hood && fitOf(p.family).hood) put(i, p, [cut.hood], false); return; }
    const reg = regionOf(p, fit); if (reg.length) put(i, p, [cut.torso, toPath(reg, at)], !owned[n].L || !owned[n].R, fadeOf(p, fit, at));
    if (owned[n].L) put(i, p, [cut.L], false); if (owned[n].R) put(i, p, [cut.R], false);
  });
  const fw = Math.round(w / 2), fh = Math.round(h / 2), half = cv(fw, fh), hg = g2(half); hg.imageSmoothingEnabled = false; hg.drawImage(ix, 0, 0, fw, fh);
  const comp: Comp = { w, h, cloth, photo, shade: sh, fw, fh, zones: { body, sleeves: arms, hood: body }, f: joins(idxOf(half), fw, fh, Math.max(2, Math.round(9 * k)), clothes(d), ps.flatMap((p, i) => (p.kind === 'under' ? [i + 1] : []))) };
  remember(comps, key, comp, 6); return comp;
}
export function photoFit(c: HTMLCanvasElement) { const k = Math.min((W * 0.94) / c.width, (H * 0.94) / c.height), w = c.width * k, h = c.height * k; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }

export interface Frame { w: number; h: number; person: boolean; near?: boolean; noArms?: boolean; top?: number; note?: string; place: (l?: Pick<Layer, 'zone' | 'x'>) => Place }
/** The size of the picture and where artwork lands in it. */
export function frameOf(d: Design, side: Side, view: View = side): Frame {
  const s = shotOf(d, side, view); if (s?.near) { const p = placeNear(s, d); return { w: s.scene.w, h: s.scene.h, person: true, near: true, note: s.note, place: () => p }; } if (s) return { w: s.scene.w, h: s.scene.h, person: true, noArms: s.scene.noArms, top: fitOf(d.family).kind === 'lower' || side === 'back' ? s.scene.top : undefined, note: s.note, place: (l) => placeOn(s.scene, d, side, l) };
  const v = viewOf(d, side); return { w: W, h: H, person: false, place: () => ({ x: v.x, y: v.y, s: v.k, rot: 0, gx: 0, gy: 0 }) };
}
const FIN = ['clean', 'flatlock', 'overlock', 'raw', 'tape'];

/** The part of the inside of the neck that can be seen through the opening. */
function neckMask(comp: Comp, d: Design, side: Side, scale: number) {
  if (comp.neck) return comp.neck; const c = cv(comp.w, comp.h), g = g2(c), v = viewOf(d, side); g.scale(scale, scale); g.translate(v.x, v.y); g.scale(v.k, v.k); let on = false;
  for (const p of shapeOf(d.family, side).panels) { if (p.zone === 'neck') { on = true; g.fill(p.path); } else if (on) { g.globalCompositeOperation = 'destination-out'; g.fill(p.path); g.globalCompositeOperation = 'source-over'; } } return (comp.neck = c);
}
/** Returns false when nothing could be drawn, including while a photo is still opening. */
export function render(target: HTMLCanvasElement, d: Design, side: Side, ctx: Ctx, o: { scale?: number; fast?: boolean; bg?: string; view?: View } = {}): boolean {
  if (!init() || !gl) return false;
  const scale = o.scale ?? 1.4, photo = d.photoId && side === 'front' ? ctx.art(d.photoId) : undefined, shot: Shot | null = photo ? null : shotOf(d, side, o.view), sc: Scene | undefined = shot?.scene;
  let comp: Comp | null, k = scale; // k: output pixels per frame unit
  if (sc) { k = Math.min(1.7, Math.max(0.35, scale / 1.4)); comp = personComp(d, side, shot!, k); if (!comp) return false; }
  else if (photo) { const w = Math.round(W * scale), h = Math.round(H * scale), cloth = cv(w, h), g = g2(cloth), f = photoFit(photo); g.drawImage(photo, f.x * scale, f.y * scale, f.w * scale, f.h * scale); comp = { w, h, cloth, fw: 2, fh: 2, f: joins(new Uint8Array(4), 2, 2, 1, [{ ...d, wash: 'none' }], []), height: heightOfPhoto(cloth) }; }
  else comp = flatComp(d, side, scale, ctx);
  const { w, h } = comp, frame = photo ? null : frameOf(d, side, o.view), dec = cv(w, h), sur = cv(w, h), dg = g2(dec), sg = g2(sur); sg.fillStyle = 'rgb(128,0,255)'; sg.fillRect(0, 0, w, h);
  const s = shapeOf(d.family, side), tmp = comp.zones || d.layers.some((l) => l.zone === 'neck') ? cv(w, h) : null, tg0 = tmp && g2(tmp);
  for (const l of d.layers) {
    if (l.side !== side || l.hidden || (shot?.near ? !inNear(shot.near.view, l, d.family) : l.zone === 'neck' && (sc || photo))) continue;
    const pl: Place = frame ? frame.place(l) : { x: 0, y: 0, s: 1, rot: 0, gx: 0, gy: 0 }, st = styleLayer(l, d, ctx, k * pl.s, !!o.fast); if (!st) continue;
    const z = (l.w * k * pl.s) / (st.w - PAD * 2);
    const place = (g: CanvasRenderingContext2D) => { g.scale(k, k); g.translate(pl.x, pl.y); g.rotate((pl.rot * Math.PI) / 180); g.scale(pl.s, pl.s); g.translate((l.x - pl.gx) * (pl.kx ?? 1), l.y - pl.gy); g.rotate((l.rot * Math.PI) / 180); g.scale(z / (k * pl.s), z / (k * pl.s)); g.imageSmoothingQuality = 'high'; };
    for (const g of [dg, sg]) {
      const im = g === dg ? st.color : st.surface; g.save();
      if (tmp && tg0 && (comp.zones || l.zone === 'neck')) { // cut to the cloth mask, then lay down
        tg0.save(); tg0.clearRect(0, 0, w, h); place(tg0); tg0.drawImage(im, -st.w / 2, -st.h / 2); tg0.restore(); tg0.save(); tg0.globalCompositeOperation = 'destination-in'; tg0.drawImage(l.zone === 'all' || (l.zone === 'sleeves' && sc?.id === 'wind-front') ? comp.cloth : l.zone === 'neck' ? neckMask(comp, d, side, scale) : comp.zones![l.zone], 0, 0, w, h); tg0.restore(); g.drawImage(tmp, 0, 0);
      } else {
        if (!photo && l.zone !== 'all') { g.save(); const clip = new Path2D(); for (const p of s.panels) if (p.zone === l.zone) clip.addPath(p.path); g.restore(); g.scale(k, k); g.clip(clip); g.scale(1 / k, 1 / k); }
        place(g); g.drawImage(im, -st.w / 2, -st.h / 2);
      }
      g.restore();
    }
  }
  // Cords, zips and buttons sit on top of the artwork, as they do on a real garment.
  if (comp.stack) for (const g of [dg, sg]) for (const e of comp.stack) {
    if (e.part === 'arms') continue; g.save(); g.scale(k, k); g.lineWidth = 1; clipTo(g, e); if (e.under) { g.restore(); continue; }
    for (const p of e.shape.hardware) { g.fillStyle = g === sg ? 'rgb(178,60,0)' : p.fill === 'trim' ? e.c.colors.trim : p.fill === 'snap' ? e.c.colors.sleeve : p.fill; g.fill(p.path); if (g === dg) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke(p.path); } }
    g.restore();
  }
  if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
  gl.viewport(0, 0, w, h); const { p: prog, u } = progs[sc ? 'person' : 'flat']; gl.useProgram(prog);
  up(1, comp.cloth, true, !photo); up(2, dec, true); up(3, sur, false); upData(4, comp.f, comp.fw, comp.fh);
  if (sc) { up(5, comp.photo!, false, true); up(6, comp.shade!, false, true); gl.uniform2f(u('uSize'), w, h); gl.uniform1f(u('uU'), (k * sc.ppi) / shapeOf(d.family, side).perInch); }
  else { upData(0, comp.height!, HW, HH); gl.uniform1f(u('uPhoto'), photo ? 1 : 0); const t = hex(d.colors.body); gl.uniform3f(u('uTint'), t[0] / 255, t[1] / 255, t[2] / 255); }
  gl.uniform1i(u('uSeam'), Math.max(0, FIN.indexOf(d.seam?.finish || 'flatlock'))); const th = hex(d.seam?.thread || '#f4f1ea'); gl.uniform3f(u('uThread'), th[0] / 255, th[1] / 255, th[2] / 255);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
  const tg = target.getContext('2d')!; tg.clearRect(0, 0, w, h); if (o.bg) { tg.fillStyle = o.bg; tg.fillRect(0, 0, w, h); } tg.drawImage(glc, 0, 0);
  return true;
}

/** The side that shows the art. */
export const mainSide = (d: Design): Side => { const a = artOf(d); return a.some((l) => l.side === 'front') || !a.length ? 'front' : 'back'; };
export function thumb(d: Design, ctx: Ctx, side: Side = mainSide(d), scale = 0.7): string {
  const c = cv(1, 1); if (!render(c, d, side, ctx, { scale })) return '';
  const t = cv(400, 440), g = g2(t); g.imageSmoothingQuality = 'high';
  if (frameOf(d, side).person) { const k = Math.max(400 / c.width, 440 / c.height); g.drawImage(c, (400 - c.width * k) / 2, d.family === 'pants' ? 440 - c.height * k : 0, c.width * k, c.height * k); } else g.drawImage(c, 0, 0, 400, 440); // people fill the card
  return t.toDataURL('image/webp', 0.85);
}
/** Print file: the artwork alone, transparent, at real size. */
/** iPhones and iPads return a blank picture above 16.7 million pixels, so files there stay just under. */
export const maxArea = () => (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 16.7e6 : Infinity);
export function printFile(l: Layer, d: Design, ctx: Ctx): { canvas: HTMLCanvasElement; dpi: number } | undefined {
  const src = sourceOf(l, ctx); if (!src) return; const inches = l.w / ppi(d, l.side), dpi = l.kind === 'text' || l.tag ? 300 : Math.min(300, Math.round(src.width / inches));
  const w = Math.min(5400, Math.round(inches * 300), Math.floor(Math.sqrt((maxArea() * src.width) / src.height))), c = cv(w, (w * src.height) / src.width), g = g2(c); c.dataset.dpi = String(w / inches); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  if (l.look !== 'original') { const im = g.getImageData(0, 0, c.width, c.height); applyLook(im, l.look, ctx.ink, ctx.ink2); g.putImageData(im, 0, 0); }
  return { canvas: c, dpi };
}
export const defaultFabric = (f: Design['family']) => FAMILIES[f].fabric;
