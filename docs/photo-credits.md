# Photo credits

All photographs come from [Burst by Shopify](https://burst.shopify.com) under its "some rights reserved" license: free for commercial and noncommercial use, and may be changed. They may not be sold as photo files, gathered into a competing stock library, or credited to someone else. Read the current license before reusing the files outside this app.

| Files in `src/photos` | Burst photo |
|---|---|
| tee-front | simple-beige-mens-shirt |
| tee-back | menswear-beige-t-shirt |
| long-front | mens-tunic-in-grey |
| long-back | dark-grey-mens-shirt-back |
| bomber-front | black-jacket-for-men |
| wind-front | lightweight-mens-jacket |
| hoodie-front, zip-front | mens-tunic-in-grey with the hood from man-in-tan-hoodie-looks-up-at-camera. Pocket and cords are drawn. The zip is from black-jacket-for-men |
| street-hoodie | man-in-tan-hoodie-looks-up-at-camera |
| set-hoodie | matching-hoodie-and-sweatpants |
| studio-tee | torso-of-a-person-standing-in-white-shirt-and-blue-jeans |
| near-tee-sleeve | bright-red-t-shirt-shoulder |
| near-long-sleeve | mens-tunic-in-grey |
| near-hood-sleeve | man-on-stool-in-hoodie-and-sweatpants |
| near-jacket-sleeve | black-jacket-for-men |
| near-neck | blue-t-shirt, with the opening stretched slightly |
| near-hem, near-hem-long, near-hem-rib | white-t-shirt-detail, with its patch removed. The rib band is drawn |

**Edits.** Cropped so faces are mostly out of frame, studio backdrops and exposure matched, garment color removed. Only the clothing is recolored, printed on or joined. The people shown did not endorse any brand, so do not imply that they did.

**Rebuild.** Download each photo at 2700 px wide from `https://burst.shopifycdn.com/photos/<name>.jpg?width=2700`, get `u2net_cloth_seg.onnx` from the rembg releases, then run `python scripts/build-photos.py <photos> <model> src/photos`. The close-ups need 5000 px copies and `scripts/build-closeups.py`, with the same arguments.
