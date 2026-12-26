# Fit Link Builder

A clothing brand studio. Run as many brands as you like, switch between them, design on 23 garment types, and turn any picture into 16 kinds of decoration.

## What it does

- **Brands.** Each has its own colors, logo, lettering, story and price level. Switching brand recolors the studio and swaps the product list.
- **Studio.** Drop in a picture and see it as an inlaid panel, jacquard knit, embroidery, chenille, puff, halftone, foil and more. Artwork is cut to the garment panel, bends over the folds and carries the fabric texture.
- **Any garment.** Use a drawn garment, one of 411 real blanks with live-catalog colors and prices, or a photo of your own garment.
- **Make it.** Compares print on demand, a local decorator and cut and sew. Shows cost, margin and problems to fix before you order.
- **Collabs.** Two brands, shared products, sign-off and profit split.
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
| `src/lib/craft.ts` | Production routes, cost estimates, design checks |
| `src/lib/store.ts` | Saving (browser, or cloud when hosted as a Claude artifact), undo, backup |
| `src/ui/` | Screens |
| `docs/apparel-knowledge.md` | The research behind the rules, with sources |

## Not built yet

- Placing orders with Printful or any other partner. That needs an account key and a small server, because keys cannot live in a web page.
- Team logins and permissions.
- Costs outside the Printful catalog are planning estimates, not quotes.
