# Fit Link Builder

A clothing brand studio. Run as many brands as you like, switch between them, design on 23 garment types, and turn any picture into 16 kinds of decoration.

## What it does

- **Brands.** Each has its own colors, logo, lettering, story and price level. Switching brand recolors the studio and swaps the product list.
- **Studio.** Drop in a picture and see it as an inlaid panel, jacquard knit, embroidery, chenille, puff, halftone, foil and more. Artwork is cut to the garment panel, bends over the folds and carries the fabric texture.
- **Any garment.** Use a drawn garment, one of 411 real blanks with live-catalog colors and prices, or a photo of your own garment.
- **Make it.** Compares print on demand, a local decorator and cut and sew. Shows cost, margin and problems to fix before you order.
- **Collabs.** Two brands, shared products, sign-off and profit split.
- **Print on demand mode.** Describe an idea and Claude draws it, or add a picture. Then pick a real stock garment, pick a print site, and save the art at that site's size with photos and listing words. The site link comes back to Products. Tool lists open at the end or on request.
- **On people.** Tees, jerseys, long sleeves, crewnecks, hoodies, zip hoodies, jackets, varsity jackets and sweatpants are shown on real people. The cloth is stored as light and shadow, so any color, fabric or artwork takes on the real folds. Other garments use the pattern view, or your own photo.
- **Stitch.** Sew up to four more garments onto any garment: halves, diagonals, panels, sleeves, hoods, layers, or a bottom under a top. Five seam finishes. Works on people for the studio-photo garments and on the pattern for everything.
- **Selling.** Social images in four sizes, wholesale line sheet, Shopify import file, pre-order break-even, size split and branded extras.
- **Makers.** Who is best at what in printing, blanks, factories, mockups and selling.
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
| `src/lib/art.ts` | Picture looks and the 16 techniques |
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

## Not built yet

- Direct upload to Printful, Printify, Gelato or Apliiq. Their APIs need a private key per account, which has to sit on a server and never in this page.

- Photos of people in caps, dresses, polos, tanks, shorts, leggings, skirts and other accessories, and back views of hoods and jackets.
- Placing orders with Printful or any other partner. That needs an account key and a small server, because keys cannot live in a web page.
- Team logins and permissions.
- Costs outside the Printful catalog are planning estimates, not quotes.
