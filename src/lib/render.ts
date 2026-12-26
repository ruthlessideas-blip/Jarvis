// WebGL2 garment renderer. Artwork is composited in garment space, then bent over the same folds,
// lit by the same light and textured by the same weave as the cloth, so it reads as part of the garment.
import { FAMILIES, H, W, shapeOf, type Role } from './garments.ts';
import { PAD, applyLook, blur, dropBackground, hex, lum, stylize } from './art.ts';
import type { Design, Fabric, Layer, Side, Wash } from './types.ts';

export interface Ctx { art: (id: string) => HTMLCanvasElement | undefined; brandName: string; ink: string; ink2: string }
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const g2 = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!;

// ---------- layers ----------
export function textCanvas(l: Layer): HTMLCanvasElement {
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
  if (l.kind === 'text') {
    const k = `t|${l.text}|${l.font}|${l.color}|${l.arch}|${document.fonts?.check(`800 20px "${l.font}"`)}`; let c = sources.get(k);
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
  const key = [l.artId, l.text, l.font, l.color, l.arch, l.removeBg, l.look, l.tech, l.inks, l.border, w, cloth, ctx.ink, ctx.ink2, src.width].join('|');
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
function heightOf(d: Design, side: Side): Float32Array {
  const key = d.family + side; let out = heights.get(key); if (out) return out;
  const s = shapeOf(d.family, side), n = HW * HH, base = new Float32Array(n), all = cv(HW, HH), ag = g2(all); ag.scale(0.5, 0.5);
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
  heights.set(key, out); return out;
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
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uH,uC,uD,uS; uniform int uFab,uWash; uniform float uPhoto; uniform vec3 uTint;
const vec2 S=vec2(${W}.,${H}.);
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}
float weave(vec2 p){
 if(uFab==0) return (ns(vec2(p.x*1.1,p.y*.32))-.5)*.75+(h1(floor(p*1.4))-.5)*.35;
 if(uFab==1) return (fbm(p*.42)-.5)*1.0+(h1(floor(p*1.2))-.5)*.5;
 if(uFab==2) return sin(p.x*1.15)*.55+(ns(p*vec2(1.,.3))-.5)*.3;
 if(uFab==3) return sin((p.x+p.y)*1.25)*.5+(h1(floor(p))-.5)*.35;
 if(uFab==4){vec2 q=p/7.;q.x+=mod(floor(q.y),2.)*.5;return .3-1.7*smoothstep(.27,.17,length(fract(q)-.5));}
 if(uFab==5) return (sin(p.x*1.7)*sin(p.y*1.7))*.16;
 if(uFab==6) return (ns(p*.32)-.5)*.75+(ns(p*.95)-.5)*.35;
 float z=8.;float fx=abs(fract(p.x/z)-.5);float r=fract((p.y-fx*z*1.1)/(z*.8));return (1.-abs(fx-.25)*4.6)*(.5+.5*sin(3.1416*r))*1.5-.6;}
void main(){
 vec2 P=uv*S; vec4 h=texture(uH,uv); vec2 e=1./vec2(${HW}.,${HH}.);
 vec2 g=vec2(texture(uH,uv+vec2(e.x,0)).r-texture(uH,uv-vec2(e.x,0)).r,texture(uH,uv+vec2(0,e.y)).r-texture(uH,uv-vec2(0,e.y)).r);
 vec2 sg=vec2(texture(uH,uv+vec2(e.x,0)).g-texture(uH,uv-vec2(e.x,0)).g,texture(uH,uv+vec2(0,e.y)).g-texture(uH,uv-vec2(0,e.y)).g)*(1.-uPhoto);
 vec4 cl=texture(uC,uv);
 float w=weave(P);
 vec3 cloth=cl.a>0.?cl.rgb/cl.a:vec3(0);
 float L0=dot(cloth,vec3(.3,.59,.11));
 if(uPhoto>.5) cloth*=uTint;
 if(uWash==1) cloth=mix(cloth,vec3(L0>.5?.35:.82),.34*smoothstep(.45,.8,ns(vec2(P.x*.5,P.y*1.5))));
 if(uWash==2){float f=fbm(P*.012);cloth=mix(cloth,cloth*.72+.2,.32+.5*f)*(1.-.16*(1.-smoothstep(.0,.35,h.g*.2+f)));cloth=mix(cloth,cloth+.13,h.g*.9);}
 if(uWash==3){float f=fbm(P*.02+fbm(P*.035)*2.);cloth=mix(cloth,vec3(.87,.85,.82),smoothstep(.46,.68,f)*.72);}
 if(uWash==4) cloth=mix(cloth,vec3(.93,.9,.84),smoothstep(.3,.9,uv.y+.09*(fbm(P*.01)-.5))*.85);
 if(uWash==5) cloth=mix(cloth,L0>.5?cloth*.28:cloth*.3+.68,smoothstep(.44,.47,abs(fract(P.y/46.)-.5)));
 vec2 du=uv+g*vec2(.032,.029);
 vec4 d=texture(uD,du),s=texture(uS,du); vec2 px=vec2(1.15)/S;
 float a=d.a*step(.02,cl.a); vec3 ink=d.a>0.?d.rgb/d.a:vec3(0);
 vec2 rg=vec2(texture(uS,du+vec2(px.x,0)).r-texture(uS,du-vec2(px.x,0)).r,texture(uS,du+vec2(0,px.y)).r-texture(uS,du-vec2(0,px.y)).r);
 float hh=(s.r-.5)*2.; float soak=s.b*a; float amp=uFab==4?.36:uFab==7?.3:.13;
 vec3 c1=cloth*(1.+w*amp*(1.-uPhoto*.9));
 vec3 c2=ink*(1.+w*amp*(.12+1.05*s.b)*(1.-uPhoto*.5));
 vec3 col=mix(c1,c2,a);
 float up=(texture(uS,du-vec2(5.,6.)/S).r-s.r)*2.; col*=1.-.55*clamp(up,0.,1.);
 vec2 we=vec2(weave(P+vec2(.7,0))-w,weave(P+vec2(0,.7))-w)*mix(.16,.02,a*(1.-s.b));
 vec3 N=normalize(vec3(-(g*8.5*(1.-uPhoto))+sg*1.1*(1.-a*.6)-rg*2.3-we,1.));
 vec3 Li=normalize(vec3(-.45,-.62,.78)); float df=max(dot(N,Li),0.)/.78; float rim=max(dot(N,normalize(vec3(.8,.2,.5))),0.);
 float sh=.32+.62*df+.1*rim; sh*=1.-.42*h.g*(1.-a*.55)*(1.-uPhoto); sh*=mix(1.,.72+.28*smoothstep(.1,.75,h.r),1.-uPhoto);
 if(uPhoto>.5){float ps=clamp(h.g*2.,.35,1.5);sh=mix(1.,ps*(.4+.62*df),a);}
 vec3 V=vec3(0,0,1),Hf=normalize(Li+V); float sheen=uFab==5?.32:uFab==6?.4:.03; float gl=mix(sheen,s.g*.75,a*(1.-s.b*.8));
 float sp=pow(max(dot(N,Hf),0.),mix(14.,46.,gl))*gl; float dark=1.-dot(col,vec3(.33));
 col=col*sh+sp*(.35+.65*col)*1.0+vec3(.028)*dark*df;
 float mk=cl.a; if(uFab==4) mk*=1.;
 float shd=texture(uH,uv-vec2(.004,.016)).b*.4*(1.-mk)*smoothstep(0.,.03,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 o=vec4(col*mk,mk+shd);
}`;
const FAB: Fabric[] = ['jersey', 'fleece', 'rib', 'twill', 'mesh', 'nylon', 'leather', 'knit'], WASH: Wash[] = ['none', 'heather', 'pigment', 'acid', 'dip', 'stripe'];

let gl: WebGL2RenderingContext | null = null, prog: WebGLProgram, glc: HTMLCanvasElement; const tex: Record<string, WebGLTexture> = {};
export let glError = '';
function init() {
  if (gl) return true;
  glc = document.createElement('canvas'); gl = glc.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { glError = 'This browser has WebGL 2 turned off, so garments cannot be drawn. Try Chrome, Safari 15+ or Edge.'; return false; }
  glc.addEventListener('webglcontextlost', () => { gl = null; for (const k in tex) delete tex[k]; hKey = ''; });
  const sh = (t: number, s: string) => { const x = gl!.createShader(t)!; gl!.shaderSource(x, s); gl!.compileShader(x); if (!gl!.getShaderParameter(x, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(x) || 'shader'); return x; };
  prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  ['uH', 'uC', 'uD', 'uS'].forEach((n, i) => { tex[n] = gl!.createTexture()!; gl!.activeTexture(gl!.TEXTURE0 + i); gl!.bindTexture(gl!.TEXTURE_2D, tex[n]); for (const [k, v] of [[gl!.TEXTURE_MIN_FILTER, gl!.LINEAR], [gl!.TEXTURE_MAG_FILTER, gl!.LINEAR], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, k, v); gl!.uniform1i(gl!.getUniformLocation(prog, n), i); });
  return true;
}
function up(unit: number, c: HTMLCanvasElement, premult: boolean) { gl!.activeTexture(gl!.TEXTURE0 + unit); gl!.pixelStorei(gl!.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premult); gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, c); }

const shade = (h: string, k: number) => { const c = hex(h); return `rgb(${c.map((v) => Math.min(255, Math.max(0, v * k))).join(',')})`; };
function paintCloth(d: Design, side: Side, scale: number, ctx: Ctx): HTMLCanvasElement {
  const c = cv(W * scale, H * scale), g = g2(c); g.scale(scale, scale);
  const s = shapeOf(d.family, side), col: Record<Role, string> = { body: d.colors.body, sleeve: d.colors.sleeve, trim: d.colors.trim, inside: shade(d.colors.body, 0.55) };
  for (const p of s.panels) { g.fillStyle = col[p.role]; g.fill(p.path); }
  if (s.label && side === 'front') {
    const { x, y } = s.label, w = 46; g.fillStyle = lum(...hex(d.colors.body)) > 190 ? '#17171a' : '#f4f2ec'; g.fillRect(x - w / 2, y, w, 25);
    g.fillStyle = lum(...hex(d.colors.body)) > 190 ? '#fff' : '#111'; g.font = '700 9px Archivo, Arial'; g.textAlign = 'center'; g.fillText(ctx.brandName.slice(0, 14), x, y + 15, w - 6);
  }
  g.lineWidth = 1.6; g.setLineDash([6, 3.4]); const tone = lum(...hex(d.colors.body)) > 60 ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.26)'; g.strokeStyle = tone; for (const p of s.stitches) g.stroke(p); g.setLineDash([]);
  return c;
}
let hKey = '';
export function photoFit(c: HTMLCanvasElement) { const k = Math.min((W * 0.94) / c.width, (H * 0.94) / c.height), w = c.width * k, h = c.height * k; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }

export function render(target: HTMLCanvasElement, d: Design, side: Side, ctx: Ctx, o: { scale?: number; fast?: boolean; bg?: string } = {}): boolean {
  if (!init() || !gl) return false;
  const scale = o.scale ?? 1.4, photo = d.photoId && side === 'front' ? ctx.art(d.photoId) : undefined, w = Math.round(W * scale), h = Math.round(H * scale);
  let cloth: HTMLCanvasElement;
  if (photo) { cloth = cv(w, h); const g = g2(cloth), f = photoFit(photo); g.drawImage(photo, f.x * scale, f.y * scale, f.w * scale, f.h * scale); } else cloth = paintCloth(d, side, scale, ctx);
  const dec = cv(w, h), sur = cv(w, h), dg = g2(dec), sg = g2(sur); sg.fillStyle = 'rgb(128,0,255)'; sg.fillRect(0, 0, w, h);
  const s = shapeOf(d.family, side);
  for (const l of d.layers) {
    if (l.side !== side || l.hidden) continue;
    const st = styleLayer(l, d, ctx, scale, !!o.fast); if (!st) continue;
    const k = (l.w * scale) / (st.w - PAD * 2);
    for (const g of [dg, sg]) {
      g.save(); g.scale(scale, scale);
      if (!photo && l.zone !== 'all') { const clip = new Path2D(); for (const p of s.panels) if (p.zone === l.zone) clip.addPath(p.path); g.clip(clip); }
      g.translate(l.x, l.y); g.rotate((l.rot * Math.PI) / 180); g.scale(k / scale, k / scale);
      g.imageSmoothingQuality = 'high'; g.drawImage(g === dg ? st.color : st.surface, -st.w / 2, -st.h / 2); g.restore();
    }
  }
  // Cords, zips and buttons sit on top of the artwork, as they do on a real garment.
  if (!photo) for (const g of [dg, sg]) {
    g.save(); g.scale(scale, scale); g.lineWidth = 1;
    for (const p of s.hardware) { g.fillStyle = g === sg ? 'rgb(178,60,0)' : p.fill === 'trim' ? d.colors.trim : p.fill === 'snap' ? d.colors.sleeve : p.fill; g.fill(p.path); if (g === dg) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.stroke(p.path); } }
    g.restore();
  }
  if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
  gl.viewport(0, 0, w, h);
  const hk = photo ? 'p' + d.photoId : d.family + side;
  if (hk !== hKey) { gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, HW, HH, 0, gl.RGBA, gl.FLOAT, photo ? heightOfPhoto(cloth) : heightOf(d, side)); hKey = hk; }
  up(1, cloth, true); up(2, dec, true); up(3, sur, false);
  const u = (n: string) => gl!.getUniformLocation(prog, n);
  gl.uniform1i(u('uFab'), FAB.indexOf(d.fabric)); gl.uniform1i(u('uWash'), photo ? 0 : WASH.indexOf(d.wash)); gl.uniform1f(u('uPhoto'), photo ? 1 : 0);
  const t = hex(d.colors.body); gl.uniform3f(u('uTint'), t[0] / 255, t[1] / 255, t[2] / 255);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
  const tg = target.getContext('2d')!; tg.clearRect(0, 0, w, h); if (o.bg) { tg.fillStyle = o.bg; tg.fillRect(0, 0, w, h); } tg.drawImage(glc, 0, 0);
  return true;
}

export function thumb(d: Design, ctx: Ctx, side: Side = d.layers.some((l) => l.side === 'front' && !l.hidden) || !d.layers.length ? 'front' : 'back'): string {
  const c = cv(1, 1); if (!render(c, d, side, ctx, { scale: 0.7 })) return '';
  const t = cv(400, 440); g2(t).imageSmoothingQuality = 'high'; g2(t).drawImage(c, 0, 0, 400, 440); return t.toDataURL('image/webp', 0.85);
}
/** Print file: the artwork alone, transparent, at real size. */
export function printFile(l: Layer, d: Design, ctx: Ctx): { canvas: HTMLCanvasElement; dpi: number } | undefined {
  const src = sourceOf(l, ctx); if (!src) return; const inches = l.w / shapeOf(d.family, l.side).perInch, dpi = l.kind === 'text' ? 300 : Math.min(300, Math.round(src.width / inches));
  const w = Math.min(5400, Math.round(inches * 300)), c = cv(w, (w * src.height) / src.width), g = g2(c); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  if (l.look !== 'original') { const im = g.getImageData(0, 0, c.width, c.height); applyLook(im, l.look, ctx.ink, ctx.ink2); g.putImageData(im, 0, 0); }
  return { canvas: c, dpi };
}
export const defaultFabric = (f: Design['family']) => FAMILIES[f].fabric;
