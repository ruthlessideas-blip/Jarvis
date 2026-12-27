// Turns a described idea into artwork: a vector drawing by Claude, or a picture from the private server.
import { api } from './server.ts';
export type Ask = (input: string, opts?: Record<string, unknown>) => Promise<{ text: string; truncated: boolean }>;
export const getAsk = async (): Promise<Ask | null> => { const use = (window as any).claude?.use; if (!use) return null; try { return (await use('sample')) || null; } catch { return null; } };
export const STYLES: [string, string][] = [['Bold sticker', 'thick outlines, flat color, a chunky sticker feel'], ['Vintage tee', 'a 1970s souvenir shirt, warm faded colors, simple shading in flat shapes'], ['Line art', 'one-color line drawing with confident, varied line weight'], ['Tattoo flash', 'traditional tattoo flash, bold black outlines, limited red, green and gold'], ['Retro cartoon', '1930s rubber hose cartoon character design'], ['Geometric', 'built from clean circles, arcs and straight cuts, few colors'], ['Streetwear', 'high-contrast graphic, dramatic crop, two or three colors']];
export function promptFor(o: { idea: string; style: string; colors: string[]; cloth: string; before?: string }): string {
  return `You are a senior apparel illustrator. Draw one print-ready T-shirt graphic as SVG.

${o.before ? `Here is the current drawing. Change it as asked and keep everything else.\n<drawing>\n${o.before}\n</drawing>\n\nThe change: ${o.idea}` : `The idea, in the customer's words: ${o.idea}\nStyle: ${o.style}`}

Rules:
- Answer with one complete <svg> element and nothing else. Use viewBox="0 0 1200 1200" and fill most of it.
- The background stays transparent. No backdrop, frame or shirt.
- It prints on cloth colored ${o.cloth}. Every part must stand out from that color.
- Brand colors to favor: ${o.colors.join(', ')}. Use at most 8 colors.
- Build real forms: a clear silhouette first, then overlapping shapes, then highlights and shadows as flat shapes. Check that the parts connect and the proportions are believable.
- Use only path, circle, ellipse, rect, polygon, polyline, line, g, defs, clipPath, mask, use and gradients. No text, image, foreignObject, script, style, filter or outside links.
- No line thinner than 6 units. No words or letters.
- Make it original. Do not copy a real logo, a known character or a real person.`;
}
const OK = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line', 'defs', 'clippath', 'mask', 'use', 'lineargradient', 'radialgradient', 'stop', 'symbol', 'title', 'desc', 'pattern']);
/** Keeps only plain drawing shapes, so an answer can never run code or load anything. */
export function cleanSvg(text: string): string {
  const m = /<svg[\s\S]*<\/svg>/i.exec(text); if (!m) throw new Error('No drawing came back. Try describing it another way.');
  const doc = new DOMParser().parseFromString(m[0].includes('xmlns=') ? m[0] : m[0].replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'), 'image/svg+xml'), root = doc.documentElement;
  if (doc.querySelector('parsererror') || root.localName !== 'svg') throw new Error('The drawing came back damaged. Try again.');
  for (const e of [...root.querySelectorAll('*')]) if (!OK.has(e.localName.toLowerCase())) e.remove();
  for (const e of [root, ...root.querySelectorAll('*')]) for (const a of [...e.attributes]) if (/^on/i.test(a.name) || a.name === 'style' && /url\(\s*['"]?(?!#)/i.test(a.value) || /href$/i.test(a.name) && !a.value.startsWith('#') || /url\(\s*['"]?(?!['"]?#)/i.test(a.value)) e.removeAttribute(a.name);
  if (!root.querySelector('path,circle,ellipse,rect,polygon,polyline,line')) throw new Error('The drawing came back empty. Try again.');
  const v = (root.getAttribute('viewBox') || '0 0 1200 1200').trim().split(/[\s,]+/).map(Number), r = v[3] / v[2]; if (v.length !== 4 || !(r > 0.1 && r < 10)) throw new Error('The drawing came back damaged. Try again.');
  root.setAttribute('viewBox', v.join(' ')); root.setAttribute('width', String(Math.round(2600 / Math.max(1, r)))); root.setAttribute('height', String(Math.round(2600 / Math.max(1, 1 / r))));
  return new XMLSerializer().serializeToString(root);
}
export async function draw(ask: Ask, prompt: string, signal: AbortSignal, onCount: (n: number) => void): Promise<Blob> {
  const r = await ask(prompt, { signal, modelTier: 'complex', cache: false, onText: ({ text }: { text: string }) => onCount((text.match(/<(path|circle|ellipse|rect|poly|line )/g) || []).length) });
  if (r.truncated) throw new Error('The drawing was too detailed to finish. Ask for something simpler.'); return new Blob([cleanSvg(r.text)], { type: 'image/svg+xml' });
}
/** The same idea drawn by the private server, as a picture on plain white. `before` is a picture to change. */
export async function drawOnServer(o: { idea: string; style: string; colors: string[]; before?: string }, signal: AbortSignal): Promise<Blob> {
  const { image } = await Promise.race([api<{ image: string }>('POST', 'draw', o), new Promise<never>((_, no) => signal.addEventListener('abort', () => no(new DOMException('', 'AbortError'))))]);
  const t = image.startsWith('iVBOR') ? 'png' : image.startsWith('UklGR') ? 'webp' : 'jpeg'; return new Blob([Uint8Array.from(atob(image), (c) => c.charCodeAt(0))], { type: 'image/' + t });
}
/** A small copy on white, for asking for a change. */
export function smallCopy(src: HTMLCanvasElement): string { const c = document.createElement('canvas'), k = 440 / Math.max(src.width, src.height), g = (c.width = c.height = 504, c.getContext('2d')!); g.fillStyle = '#fff'; g.fillRect(0, 0, 504, 504); g.imageSmoothingQuality = 'high'; g.drawImage(src, 252 - (src.width * k) / 2, 252 - (src.height * k) / 2, src.width * k, src.height * k); return c.toDataURL('image/png'); }
export const whyNot = (e: unknown) => { const x = e as { code?: string; message?: string; name?: string }; if (x?.name === 'AbortError' || /abort|cancel/i.test(x?.code || '')) return 'Stopped.'; if (x?.code === 'not_granted') return 'Drawing needs your OK to use Claude. Reload and allow it, or add a picture instead.'; if (x?.code === 'rate_limited') return 'Claude is at its limit for now. Wait a few minutes, or add a picture instead.'; return x?.message || 'The drawing did not work. Try again.'; };
