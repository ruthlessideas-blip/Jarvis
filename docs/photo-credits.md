# Photo credits

Unless the table says otherwise, photographs come from [Burst by Shopify](https://burst.shopify.com) under its "some rights reserved" license: free for commercial and noncommercial use, and may be changed. They may not be sold as photo files, gathered into a competing stock library, or credited to someone else. Read the current license before reusing the files outside this app.

| Files in `src/photos` | Photo |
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
| near-collar | person-holds-up-an-orange-dress-shirt |
| near-vee, near-scoop | blue-t-shirt, with the front of the neck reshaped |
| near-stand | black-jacket-for-men, with the wearer's neck removed. The inside of the collar is drawn |
| near-bag | backpack-in-black |
| near-pants | matching-hoodie-and-sweatpants |
| near-fringe | white-dress-and-tattoo |
| near-tote | Built from two photos: cloth from white-dress-and-tattoo, wall and table from backpack-in-black. The shape and stitching are drawn |
| near-band | white-t-shirt-detail. The rib band and backdrop are drawn |
| near-cap (tan-cap) | [Nappy](https://nappy.co) photo z8ZXufcbGuwvVoMNyAqnG, free for commercial and personal use. Two sewn badges removed |
| polo-front | simple-beige-mens-shirt with the collar from person-holds-up-an-orange-dress-shirt. The button placket is drawn |
| hood-back | dark-grey-mens-shirt-back with the hood from kids-hoodie-back, shown on a mannequin, with its print removed |
| jersey-front | white-tshirt-template |
| croptee-front | a-person-in-a-plain-black-t-shirt-on-white-background |
| leggings-front | ladies-leggings-legs, with the top above them turned grey |
| tote-front | Built like near-tote, from the same two photos |
| tank-front | fitness-workout |
| cap-front | young-man-adjusts-his-baseball-cap, with the team logo removed |
| bag-front | backpack-in-black |
| socks-front | white-socks-back, on a new backdrop |
| skirt-front | leather-skirt, with the top above it turned grey. [PxHere](https://pxhere.com) photo 733181, listed there as CC0 |
| dress-front | flowing-summer-green-dress |
| near-shorts, shorts-front (teal-shorts) | [Nappy](https://nappy.co) photo eW1qQueS0seuuLmJRgJ5l, same terms |
| near-beanie (grey-beanie) | [PxHere](https://pxhere.com) photo 158800, listed there as CC0 |
| near-leggings (grey-leggings) | [PxHere](https://pxhere.com), woman in a side plank, listed there as CC0. Turned upright on a new backdrop |

**Edits.** Cropped so faces are mostly out of frame, studio backdrops and exposure matched, garment color removed. Only the clothing is recolored, printed on or joined. The people shown did not endorse any brand, so do not imply that they did.

**Rebuild.** Download each photo at 2700 px wide from `https://burst.shopifycdn.com/photos/<name>.jpg?width=2700`, get `u2net_cloth_seg.onnx` from the rembg releases, then run `python scripts/build-photos.py <photos> <model> src/photos`. The close-ups need 5000 px copies and `scripts/build-closeups.py`, with the same arguments.

For the Nappy and PxHere photos, save the full-size file under the name in brackets.
