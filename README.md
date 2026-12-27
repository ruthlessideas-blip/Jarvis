# Fit Link Builder

A clothing brand studio. Run as many brands as you like, switch between them, design on 23 garment types, and turn any picture into 18 kinds of decoration.

## What it does

- **Brands.** Each has its own colors, logo, lettering, story and price level. Switching brand recolors the studio and swaps the product list.
- **Brand Kit.** Logos and marks, colors with the nearest Pantone code, lettering, and a neck label, hem tag, patch and hangtag designed once. One tap puts them on any garment.
- **Blanks.** Twelve good ones to start from, then all 411 with filters for fabric weight, fit, wash and color. 250 have the supplier's real measurements, and designs on those are measured on the size you pick.
- **Six views.** Front, back, both sleeves, inside neck and hem. Close-ups of tops are real photos, dyed and joined like the full view. Hats and bags have a Tag view.
- **Placement in inches.** Live size and distance from the real seam, snapping, alignment, and the usual print area. Warnings for low DPI, lines too thin for the method, art across a seam, pocket or zip, and colors that vanish into the cloth.
- **Lettering.** Arched, badge, college, stack, bar and ballpark layouts, and a worn-in finish that prints as shown.
- **Studio.** Drop in a picture and see it as an inlaid panel, jacquard knit, embroidery, chenille, puff, halftone, foil and more. Artwork is cut to the garment panel, bends over the folds and carries the fabric texture.
- **Any garment.** Use a drawn garment, one of 411 real blanks with live-catalog colors and prices, or a photo of your own garment.
- **Make it.** Compares print on demand, a local decorator and cut and sew. Shows cost, margin and problems to fix before you order.
- **Collabs.** Two brands, shared products, sign-off and profit split.
- **Print on demand mode.** Describe an idea and it gets drawn (by Claude in the Claude version, by Cloudflare's AI on the private server, 25 a day), or add a picture. Then pick a real stock garment, pick a print site, and save the art at that site's size with photos and listing words. The site link comes back to Products. Tool lists open at the end or on request.
- **On people.** Tees, short tees, polos, jerseys, long sleeves, crewnecks, hoodies, zip hoodies, jackets, varsity jackets, tanks, dresses, skirts, shorts, leggings, caps, beanies and sweatpants are shown on real people. Backpacks and socks are real photos too, and the tote is built from real cloth. The cloth is stored as light and shadow, so any color, fabric or artwork takes on the real folds. Other garments use the pattern view, or your own photo.
- **Stitch.** Sew up to four more garments onto any garment: halves, diagonals, panels, sleeves, hoods, layers, or a bottom under a top. Five seam finishes. Works on people for the studio-photo garments and on the pattern for everything.
- **Selling.** Social images in four sizes, wholesale line sheet, Shopify import file, pre-order break-even, size split and branded extras.
- **Makers.** Who is best at what in printing, blanks, factories, mockups and selling.
- **Production package.** A PDF sheet with placements, colors, methods, label specs and sizes, plus a ZIP with 300 DPI art, vector lettering, original uploads and label files.
- **Samples.** Price for one, progress, and a check that lays a photo of the real thing over the design.
- **Exports.** Tech pack, mockup images and print files tagged at 300 DPI.

## Run it

```
npm install
npm run dev
npm test
npm run build     # one self-contained file: dist/index.html
npm run catalog   # refresh blanks from Printful's public catalog, about 15 minutes
```

## Where things live

| Path | Purpose |
|---|---|
| `src/lib/garments.ts` | Garment patterns: panels, seams, folds, placements |
| `src/lib/art.ts` | Picture looks and the 18 techniques |
| `src/lib/blanks.ts` | Fabric weight, fit, sizes, print areas, seams to measure from |
| `src/data/sizes.json` | Size guides, from `scripts/fetch-sizes.mjs` and `scripts/pack-sizes.py` |
| `src/lib/kit.ts` | Labels, tags, patches and the Brand Kit |
| `src/lib/type.ts` | Lettering layouts and the worn-in finish |
| `src/lib/inspect.ts` | Reads the art to find production problems |
| `src/lib/pantone.ts` | Nearest Pantone match and color difference |
| `src/lib/sheet.ts` | The production PDF and ZIP, with `pdf.ts`, `zip.ts` and `trace.ts` |
| `src/lib/render.ts` | WebGL renderer that sets artwork into the cloth |
| `src/lib/stitch.ts` | Which garment owns which area, and how two garments line up |
| `src/lib/pod.ts` | Print sites, their file sizes, stock garment choice, listings and tool lists |
| `src/lib/dream.ts` | Drawing from words, and the filter that keeps answers to plain shapes |
| `src/lib/people.ts` | Photos of people: which garment, where artwork lands, cutting lines |
| `src/photos/` | Prepared photos, made by `scripts/build-photos.py` |
| `src/lib/craft.ts` | Production routes, cost estimates, design checks |
| `src/lib/store.ts` | Saving (browser, or cloud when hosted as a Claude artifact), undo, backup |
| `src/ui/` | Screens |
| `docs/apparel-knowledge.md` | The research behind the rules, with sources |
| `docs/merch-platforms.md` | What the leading merch sites do best, and what was built from it |
| `docs/photo-credits.md` | Photo sources, license and how they were edited |

## Phones

Below 600 px the menu sits at the bottom and the garment stays in view above the tools. One finger moves art, two fingers size and turn it. Files go to the share sheet. iPhones cannot make a picture above 16.7 million pixels, so large print sheets there come out just under 300 DPI, or about 249 DPI on a 15 × 18 in sheet.

## Private server

`server/worker.js` is a Cloudflare Worker for one owner and the people they add. It hosts the app behind a password, saves work in D1 and pictures in KV, and creates products in a Printful "Manual order / API" store. The Printful token is encrypted with a Worker secret and never sent back to the browser. It can make an unpaid draft order for one sample. It never confirms or pays for an order, and the address is passed on without being saved.

- **Bindings:** `DB` (D1, tables in `server/schema.sql`), `KV`, `MASTER` (secret, 32 random bytes as hex), `SETUP_HASH` (SHA-256 of a one-time setup code), and `UPLOAD_HASH` only while uploading the app.
- **People:** the owner adds someone by name and sends them a link. A link signs in one device, once, and has no password. From there each person can make a new link for their other device. Invitations last 7 days and device links 24 hours. Only a hash of each link is stored. People can design and edit everything, but cannot add people or use Printful. Removing someone signs out all their devices.
- **Working together:** every record has a version. A save based on an old version is sent back with the newer one, and `src/lib/merge.ts` joins them. If two people change the same value, the later save wins. Open pages check for changes every 6 seconds. Deleted records stay in D1 with `gone=1`.
- **Order of an update:** database, then Worker, then app page. The Worker accepts saves from the previous app version, but not the other way round.
- **Update the app:** build, run `node server/page.mjs` to make `dist/server.html`, set `UPLOAD_HASH`, `PUT /api/app` with the code in `x-upload`, then remove `UPLOAD_HASH`. Always keep the existing `MASTER`, or the saved Printful token cannot be read.
- **Lost password:** delete the `pw` row in `meta`, set a new `SETUP_HASH`, and open `/#setup=<code>`.
- **Print files** sit at links that cannot be guessed and expire after 30 days. Printful downloads them from there.

## Not built yet

- Direct sending to Printify, Gelato and Apliiq, and embroidery, sleeves and hats on Printful.
- Paying for a sample inside the app. The draft is paid for on Printful, so no card details pass through here.
- Exact print areas for every blank. Printful only gives those to connected accounts, so the studio shows the usual 12 × 16 in area.
- Creating listings in a Shopify store.

- Front photos of cropped tops and bucket hats, and back photos of jacket and polo collars, bottoms, dresses, tanks, hats and backpacks.
- Costs outside the Printful catalog are planning estimates, not quotes.
