// Refreshes src/data/catalog.json from Printful's public catalog API (no key needed).
// Usage: npm run catalog   (takes several minutes: it stays under the public rate limit)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const API = 'https://api.printful.com';
const cache = process.env.CATALOG_CACHE || '.catalog-cache';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await mkdir(cache, { recursive: true });

async function get(path) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(API + path);
    if (res.ok) return (await res.json()).result;
    if (res.status !== 429 && res.status < 500) throw new Error(`${path}: HTTP ${res.status}`);
    await sleep(15000 * (attempt + 1));
  }
  throw new Error(`${path}: gave up after repeated rate limiting`);
}

// First match wins, so specific garments come before generic ones.
const FAMILIES = [
  [null, /swim|bikini|rash guard|shoe|slides|flip.?flop|sneaker|slip-on|tree skirt|gift bag|baby.*bodysuit|sticker|poster|mug|pillow|blanket|towel|flag|case\b|rug|ornament|tag \||pet|dog|candle|bottle|tumbler|notebook|canvas print|card|jewel|necklace|bracelet|earring|mouse|laptop|magnet|apron|bib|umbrella|journal|puzzle|luggage|wrapping|stocking|pin button|patch|glass|coaster|scrunchie|headband|gaiter|bandana|face mask|scarf|lanyard|keychain/i],
  ['socks', /sock/i], ['tank', /tank top|racerback|muscle|sleeveless/i],
  ['beanie', /beanie/i], ['bucket', /bucket/i], ['cap', /\bcap\b|\bhat\b|snapback|trucker|visor/i],
  ['tote', /tote/i], ['bag', /bag|backpack|fanny|duffle/i],
  ['bra', /sports bra/i],
  ['leggings', /legging|biker/i], ['shorts', /short(s|\b)(?! sleeve|-sleeve)|trunks|boxer/i],
  ['pants', /jogger|sweatpant|pants|trouser/i], ['skirt', /skirt/i], ['dress', /dress/i],
  ['varsity', /varsity|letterman/i], ['ziphoodie', /zip.*hood|hood.*zip/i],
  ['hoodie', /hoodie/i],
  ['jacket', /jacket|windbreaker|bomber|coach|anorak|vest|parka|quarter-zip|quarter zip|1\/4 zip|half zip|fleece pullover/i],
  ['hoodie', /hood/i], ['crewneck', /sweatshirt|crew ?neck sweat|sweater|crewneck(?!.*t-shirt)/i],
  ['polo', /polo/i], ['jersey', /jersey(?!.*(t-shirt|tee|short sleeve))/i],
  ['longsleeve', /long sleeve|3\/4|raglan/i], ['tank', /tank|muscle|sleeveless/i],
  ['croptee', /crop|baby tee/i], ['tee', /t-shirt|tee\b|shirt|garment-dyed/i],
];

const ORDER = ['XXS', '2XS', 'XS', 'S', 'S/M', 'M', 'L', 'L/XL', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'];
const bySize = (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b);

const products = (await get('/products')).filter((p) => !p.is_discontinued);
const out = [];
for (const p of products) {
  const label = `${p.title} ${p.type_name}`;
  const family = FAMILIES.find(([, re]) => re.test(label))?.[0];
  if (!family) continue;
  const file = `${cache}/${p.id}.json`;
  let detail;
  if (existsSync(file)) detail = JSON.parse(await readFile(file, 'utf8'));
  else {
    detail = await get(`/products/${p.id}`);
    await writeFile(file, JSON.stringify(detail));
    await sleep(2100);
  }
  const { variants } = detail;
  if (!variants.length) continue;
  const colors = new Map();
  for (const v of variants) if (v.color && !colors.has(v.color)) colors.set(v.color, v.color_code || '#ffffff');
  const prices = variants.map((v) => Number(v.price));
  const regions = [...new Set(variants.flatMap((v) => Object.keys(v.availability_regions || {})))];
  out.push({
    id: p.id, family, brand: p.brand || 'Printful', model: p.model, title: p.title,
    from: Math.min(...prices), to: Math.max(...prices),
    colors: [...colors], sizes: [...new Set(variants.map((v) => v.size).filter(Boolean))].sort(bySize),
    material: (variants[0].material || []).map((m) => `${Math.round(m.percentage)}% ${m.name}`).join(', '),
    techniques: (p.techniques || []).map((t) => t.key), regions,
    placements: [...new Set((p.files || []).filter((f) => f.type !== 'mockup').map((f) => f.type))],
    extra: Object.fromEntries((p.files || []).filter((f) => f.type !== 'mockup' && Number(f.additional_price) > 0).map((f) => [f.type, Number(f.additional_price)])),
    weight: /([\d.]+)\s*oz\.?\/yd/i.exec(p.description)?.[1] ?? null,
  });
}
await mkdir('src/data', { recursive: true });
const fetched = new Date().toISOString().slice(0, 10);
await writeFile('src/data/catalog.json', `{"source":"Printful public catalog API","fetched":"${fetched}","currency":"USD","products":[\n${out.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`);
console.log(`${out.length} garments saved`);
