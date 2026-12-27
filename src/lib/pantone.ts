// Nearest Pantone match for a screen color. These are the on-screen values commonly listed for each coated chip, so they are a
// starting point: ink and thread are always matched to a printed swatch book.
const LIST = 'Yellow FEDD00|100 F6EB61|102 FCE300|109 FFD100|116 FFCD00|120 FBDB65|122 FED141|123 FFC72C|124 EAAA00|130 F2A900|137 FFA300|143 F1B434|144 ED8B00|151 FF8200|152 E57200|155 EFD19F|158 E87722|165 FF671F|Orange 021 FE5000|166 E35205|167 BE531C|173 CF4520|174 963821|176 FFB1BB|177 FF808B|178 FF585D|179 E03C31|Warm Red F9423A|182 FABBCB|185 E4002B|186 C8102E|187 A6192E|188 76232F|189 F8A3BC|196 ECC7CD|199 D50032|200 BA0C2F|201 9D2235|202 862633|1235 FFB81C|1655 FC4C02|1665 DC4405|1788 EE2737|1795 D22630|Rubine Red CE0058|Rhodamine Red E10098|203 ECB3CB|210 F99FC9|213 E31C79|219 DA1884|Purple BB29BB|Violet 440099|2587 8246AF|2685 330072|263 D7C6E6|264 C1A7E2|267 5F259F|268 582C83|269 512D6D|Blue 072 10069F|Reflex Blue 001489|Process Blue 0085CA|2728 0047BB|280 012169|281 00205B|282 041E42|286 0033A0|287 003087|288 002D72|289 0C2340|290 B9D9EB|291 9BCBEB|292 69B3E7|293 003DA5|294 002F6C|296 051C2C|299 00A3E0|300 005EB8|301 004B87|302 003B5C|303 002A3A|2925 009CDE|306 00B5E2|311 05C3DE|312 00A9CE|313 0092BC|314 007FA3|315 00677F|316 004851|317 B1E4E3|320 009CA6|321 008C95|322 007377|327 008675|3272 00A499|330 00534C|Green 00AB84|333 3CDBC0|339 00B388|340 00965E|341 007A53|342 006747|343 115740|347 009A44|348 00843D|349 046A38|350 2C5234|354 00B140|355 009639|356 007A33|357 215732|361 43B02A|362 509E2F|363 4C8C2B|364 4A7729|368 78BE20|369 64A70B|370 658D1B|371 546223|375 97D700|376 84BD00|382 C4D600|383 A8AD00|384 949300|390 B5BD00|448 4A412A|574 4E5B31|575 67823A|576 789D4A|577 A9C47F|5743 3E4827|462 5C462B|463 744F28|464 8B5B29|465 B9975B|466 C6AA76|467 D3BC8D|468 DDCBA4|469 693F23|476 4E3629|477 623B2A|478 703F2A|483 653024|484 9A3324|4625 4F2C1D|7401 F5E1A4|7406 F1C400|7409 F0B323|7427 971B2F|7499 F1E6B2|7500 DFD1A7|7501 D9C89E|7502 CEB888|7527 D6D2C4|7528 C5B9AC|7529 B7A99A|7530 A39382|7531 7A6855|7533 473729|Warm Gray 1 D7D2CB|Warm Gray 3 BFB8AF|Warm Gray 6 A59C94|Warm Gray 9 83786F|Warm Gray 11 6E6259|Cool Gray 1 D9D9D6|Cool Gray 3 C8C9C7|Cool Gray 5 B1B3B3|Cool Gray 7 97999B|Cool Gray 9 75787B|Cool Gray 11 53565A|424 707372|425 54585A|426 25282A|432 333F48|433 1D252D|7546 253746|7547 131E29|Black 2D2926|Black 3 212721|Black 6 101820|Black 7 3D3935';
const lin = (v: number) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92), f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
export function lab(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16), r = lin((n >> 16) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** How different two colors look, CIE94. Under 3 is hard to see, over 10 is plainly another color. */
export function apart(a: string, b: string): number {
  const p = lab(a), q = lab(b), c1 = Math.hypot(p[1], p[2]), c2 = Math.hypot(q[1], q[2]), dc = c1 - c2, dh = Math.max(0, (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 - dc * dc);
  return Math.sqrt((p[0] - q[0]) ** 2 + (dc / (1 + 0.045 * c1)) ** 2 + dh / (1 + 0.015 * c1) ** 2);
}
const CHIPS = LIST.split('|').map((s) => { const i = s.lastIndexOf(' '); return { code: `PMS ${s.slice(0, i)} C`, hex: '#' + s.slice(i + 1).toLowerCase() }; });
export interface Chip { code: string; hex: string; off: number }
const seen = new Map<string, Chip>();
export function pantone(hex: string): Chip {
  const k = hex.toLowerCase(), hit = seen.get(k); if (hit) return hit; let best: Chip = { ...CHIPS[0], off: 1e9 }; for (const c of CHIPS) { const off = apart(k, c.hex); if (off < best.off) best = { ...c, off }; }
  if (lab(k)[0] > 97) best = { code: 'White', hex: '#ffffff', off: apart(k, '#ffffff') }; seen.set(k, best); return best;
}
