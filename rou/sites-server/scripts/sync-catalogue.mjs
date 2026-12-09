import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COLLECTIBLES } from '../../client/catalogue.js';
// Run from the original rou checkout when catalogue/prices/artwork change.
const root = new URL('../', import.meta.url);
mkdirSync(new URL('shared/', root), {recursive:true});
mkdirSync(new URL('public/assets/collectibles/', root), {recursive:true});
copyFileSync(new URL('../../client/catalogue.js', import.meta.url), new URL('shared/catalogue.js', root));
for(const item of COLLECTIBLES) copyFileSync(new URL(`../../${item.image}`, import.meta.url),new URL(`public/${item.image}`,root));
console.log('Synchronized catalogue and collectible artwork into',fileURLToPath(root));
