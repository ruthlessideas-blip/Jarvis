// Turns one-color art into clean outlines, so a cutter or screen shop gets a real vector file instead of a picture.
type Pt = [number, number];
/** Closed outlines around everything at or above `at`, by marching squares. */
export function outlines(a: Uint8ClampedArray | Uint8Array | Float32Array, w: number, h: number, at = 128): Pt[][] {
  const v = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]), next = new Map<number, number>(), pos = new Map<number, Pt>(), S = (w + 2) * 2, key = (x: number, y: number, side: number) => (y + 1) * S + (x + 1) * 2 + side; // side 0: along the top of a cell, 1: down its left
  const mix = (p: number, q: number) => (at - p) / (q - p), top = (x: number, y: number) => { const k = key(x, y, 0); if (!pos.has(k)) pos.set(k, [x + mix(v(x, y), v(x + 1, y)), y]); return k; }, left = (x: number, y: number) => { const k = key(x, y, 1); if (!pos.has(k)) pos.set(k, [x, y + mix(v(x, y), v(x, y + 1))]); return k; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const c = (v(x, y) >= at ? 8 : 0) | (v(x + 1, y) >= at ? 4 : 0) | (v(x + 1, y + 1) >= at ? 2 : 0) | (v(x, y + 1) >= at ? 1 : 0); if (!c || c === 15) continue; const T = () => top(x, y), B = () => top(x, y + 1), L = () => left(x, y), R = () => left(x + 1, y), go = (p: number, q: number) => next.set(p, q);
    // Walk with the ink on the right-hand side.
    if (c === 1) go(B(), L()); else if (c === 2) go(R(), B()); else if (c === 3) go(R(), L()); else if (c === 4) go(T(), R()); else if (c === 5) { go(T(), L()); go(B(), R()); } else if (c === 6) go(T(), B()); else if (c === 7) go(T(), L()); else if (c === 8) go(L(), T()); else if (c === 9) go(B(), T()); else if (c === 10) { go(L(), B()); go(R(), T()); } else if (c === 11) go(R(), T()); else if (c === 12) go(L(), R()); else if (c === 13) go(B(), R()); else go(L(), B());
  }
  const out: Pt[][] = []; while (next.size) { const s = next.keys().next().value!; const p: Pt[] = []; let k: number | undefined = s; while (k !== undefined && next.has(k)) { p.push(pos.get(k)!); const n: number = next.get(k)!; next.delete(k); k = n; } if (p.length > 5) out.push(p); } return out;
}
/** Drops points that sit within `tol` of a straight line between their neighbors. */
export function simplify(p: Pt[], tol: number): Pt[] {
  if (p.length < 4) return p; const half = Math.floor(p.length / 2), keep = new Uint8Array(p.length + 1), q = [...p, p[0]]; keep[0] = keep[half] = keep[p.length] = 1; const st: [number, number][] = [[0, half], [half, p.length]];
  while (st.length) { const [a, b] = st.pop()!, [x1, y1] = q[a], [x2, y2] = q[b], l = Math.hypot(x2 - x1, y2 - y1) || 1; let m = 0, at = 0; for (let i = a + 1; i < b; i++) { const d = Math.abs((x2 - x1) * (y1 - q[i][1]) - (x1 - q[i][0]) * (y2 - y1)) / l; if (d > m) { m = d; at = i; } } if (m > tol) { keep[at] = 1; st.push([a, at], [at, b]); } } return p.filter((_, i) => keep[i]);
}
export function svgOf(a: Uint8ClampedArray | Uint8Array | Float32Array, w: number, h: number, color: string, inches: number): string {
  const d = outlines(a, w, h).map((p) => 'M' + simplify(p, 0.35).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z').join(''); return `<svg xmlns="http://www.w3.org/2000/svg" width="${inches.toFixed(3)}in" height="${((inches * h) / w).toFixed(3)}in" viewBox="0 0 ${w} ${h}"><path fill="${color}" fill-rule="evenodd" d="${d}"/></svg>`;
}
