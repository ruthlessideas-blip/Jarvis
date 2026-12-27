// Downloads Printful's public size guides, about 15 minutes. Can be stopped and run again.
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
mkdirSync('sizes-raw',{recursive:true});
const c=JSON.parse(readFileSync('src/data/catalog.json')).products;
for(const p of c){const f=`sizes-raw/${p.id}.json`; if(existsSync(f))continue; for(let i=0;i<6;i++){const r=await fetch(`https://api.printful.com/products/${p.id}/sizes?unit=inches`); if(r.ok||r.status===404){writeFileSync(f,await r.text());break} await new Promise(r=>setTimeout(r,20000));} await new Promise(r=>setTimeout(r,1300));}
console.log('done');
