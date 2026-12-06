import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {duApiFamilies} from './du-api.mjs';
import {duListing,duProduct,duState} from './du-source.mjs';

const run=promisify(execFile);
export const DU_SPRING_URL='https://www.dunelm.com/category/home-decor/flowers-and-plants/artificial-flowers-and-plants';
const seasonal=['autumn','christmas'];
const botanical=/^artificial-(?:flowers|plants|bouquets|stems|trees|floor-plants|trailing-plants|outdoor-plants|garlands|wreaths)(?:-in-(?:pots|vases))?$/;
const supplementalDirectories=[
 ['hanging-plants','product-type=artificial-hanging-plants'],
 ['hanging-decorations','product-type=hanging-decorations'],
 ['hanging-ornaments','product-type=hanging-ornaments'],
 ['letterbox-flowers','product-type=letterbox-flowers'],
 ['new-in','highlights=new-in'],
 ['spring-summer','season=spring-summer']
];
const christmas='https://www.dunelm.com/category/christmas/shop-all-christmas?type=artificial-flowers-plants';
const productUrl=row=>new URL(row.url,DU_SPRING_URL);

async function mapLimited(items,limit,fn){
 const result=[];let cursor=0;
 await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{
  while(cursor<items.length){const i=cursor++;result[i]=await fn(items[i]);}
 }));
 return result;
}

export async function collectDuSpring({log=console.log,includeAutumn=true,savedCategories=null}={}){
 let requests=0;
 const errors=[];
 async function read(url,parse){
  const address=new URL(url);
  if(!['https://www.dunelm.com','https://enriched-product-api.dunelm.com'].includes(address.origin))throw Error('Unexpected Dunelm source');
  let failure;
  for(let attempt=0;attempt<2;attempt++){
   if(attempt)await new Promise(resolve=>setTimeout(resolve,700));
   requests++;
   try{
    const {stdout}=await run('curl',['--fail','--silent','--show-error','--compressed','--max-time','30',address.href],{maxBuffer:24000000});
    return parse(stdout);
   }catch(error){failure=error;}
  }
  throw failure;
 }
 const listing=url=>read(url,html=>duListing(duState(html)));
 const root=savedCategories?null:await listing(DU_SPRING_URL);
 const facets=root?.filters?.find(f=>f.key==='product-type')?.filters?.filter(f=>botanical.test(f.key))||[];
 if(!savedCategories&&(!facets.some(f=>f.key==='artificial-flowers')||!facets.some(f=>f.key==='artificial-wreaths')))throw Error('Dunelm artificial botanical store facets missing');
 const active=root?.filters.find(f=>f.key==='season')?.filters||[];
 const directories=[...facets.map(f=>({id:f.key,url:DU_SPRING_URL+'?product-type='+f.key})),
  ...seasonal.filter(k=>active.some(f=>f.key===k)).map(id=>({id,url:DU_SPRING_URL+'?season='+id,excluded:true})),
  {id:'christmas-floristry',url:christmas,excluded:true},{id:'floristry',url:DU_SPRING_URL,first:root},
  ...supplementalDirectories.map(([id,query])=>({id,url:DU_SPRING_URL+'?'+query,supplemental:true}))];
 const categories=savedCategories||await mapLimited(directories,4,async({id,url,first,excluded,supplemental})=>{
  for(let attempt=0;attempt<2;attempt++){
   const start=attempt||!first?await listing(url):first;
   const rows=[...start.products];let stable=true;
   for(let page=2;page<=start.totalPages;page++){
    const address=new URL(url);address.searchParams.set('page',page);
    const next=await listing(address);
    stable&&=next.totalProducts===start.totalProducts&&next.totalPages===start.totalPages;
    rows.push(...next.products);
   }
   if(stable&&rows.length===start.totalProducts&&new Set(rows.map(p=>p.productId)).size===rows.length){
    log(JSON.stringify({phase:'Dunelm spring official directory',id,products:rows.length,pages:start.totalPages}));
    return{id,url,excluded:Boolean(excluded),supplemental:Boolean(supplemental),declared:rows.length,pages:start.totalPages,rows};
   }
   if(attempt)throw Error('Dunelm catalogue count or unique page reconciliation failed: '+id+' ('+rows.length+'/'+start.totalProducts+')');
  }
 });
 const excludedFamilies=new Set(categories.filter(c=>c.excluded&&(!includeAutumn||c.id!=='autumn')).flatMap(c=>c.rows.map(row=>row.productId)));
 const autumnFamilies=new Set(categories.filter(c=>c.id==='autumn').flatMap(c=>c.rows.map(row=>row.productId)));
 const families=new Map();
 for(const c of categories.filter(c=>!c.excluded||includeAutumn&&c.id==='autumn')){
  for(const row of c.rows){
   if(!/^\d{10}$/.test(row.productId)||!/^\d{8}$/.test(row.skuId))throw Error('Unrecognised Dunelm listing identity');
   if(excludedFamilies.has(row.productId)||savedCategories&&!autumnFamilies.has(row.productId))continue;
   const entry=families.get(row.productId)||{row,rows:new Map(),groups:[]};
   if(!c.supplemental||!families.has(row.productId))entry.groups.push(c.id);entry.rows.set(row.skuId,row);families.set(row.productId,entry);
  }
 }
 const ids=[...families.keys()];
 const batches=Array.from({length:Math.ceil(ids.length/16)},(_,i)=>ids.slice(i*16,i*16+16));
 let checked=0;
 const products=(await mapLimited(batches,4,async batch=>{
  const data=await read('https://enriched-product-api.dunelm.com/skus?product_ids='+batch.join(',')+'&buyable=true',JSON.parse).catch(()=>[]);
  const details=[];
  for(const id of batch){
   const listing=families.get(id);
   try{
    const [family]=duApiFamilies(data.filter(r=>r.productId===id),[id]);
    if([...listing.rows.keys()].some(sku=>!family.skus.some(v=>v.id===sku))||family.skus.length<Number(listing.row.skuCount))throw Error('Incomplete official SKU family');
    details.push(family);
   }catch{
    try{
     const family=await read(productUrl(listing.row),html=>duProduct(duState(html),id));
     family.productUrl=family.productUrl||productUrl(listing.row).pathname.split('/').at(-1);
     if(family.skus.length<Number(listing.row.skuCount)||[...listing.rows.keys()].some(sku=>!family.skus.some(v=>v.id===sku)))throw Error('Official product page did not verify all directory SKUs');
     details.push(family);
    }catch(error){errors.push({id,error:String(error.message).slice(0,170)});}
   }
  }
  checked+=batch.length;
  log(JSON.stringify({phase:'Dunelm spring exact official SKU families',checked,total:ids.length,unresolved:errors.length}));
  return details;
 })).flat();
 return {sourceUrl:DU_SPRING_URL,sourceRequests:requests,firecrawlCredits:0,observedAt:new Date().toISOString(),complete:errors.length===0,
  errors,products,excludedFamilies:[...excludedFamilies],autumnFamilies:[...autumnFamilies],categories,families:[...families].map(([id,entry])=>[id,{groups:entry.groups,rows:[...entry.rows.values()]}])};
}
