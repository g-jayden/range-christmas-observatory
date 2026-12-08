import {parseAsdaPage} from './asda-source.mjs';
import {asdaBotanicalOffer} from './asda-botanical-products.mjs';
import {botanicalHash} from './du-botanical-products.mjs';

const home='https://direct.asda.com/george/home/home-accessories/artificial-plants/';
export const ASDA_BOTANICAL_CATALOGUES=[
 ['artificial-plants',home+'D26M18G01C07,default,sc.html'],
 ['wreaths',home+'wreaths/D26M18G01C07S05,default,sc.html'],
 ['garden-decor','https://direct.asda.com/george/outdoor-garden/all-garden-ornaments-decor/D33M06G02C01,default,sc.html'],
 ['easter','https://direct.asda.com/george/home/easter/D26M11G01C90,default,sc.html'],
 ['botanical-wall-decor','https://direct.asda.com/george/home/home-accessories/vases-artificial-flowers/wall-d%C3%A9cor/D26M18G01C07S01,default,sc.html']
];

const pageUrl=(url,start,size)=>url+'?start='+start+'&sz='+size;
const listingId=p=>String(p.id||'');
export const asdaBotanicalDetailKey=p=>botanicalHash([p.id,p.name,p.colour,p.primaryCategoryID,p.media?.images?.map(g=>g.image?.url)]);
const validPdp=p=>{try{const u=new URL(p.URL);return u.origin==='https://direct.asda.com'&&u.pathname.startsWith('/george/')&&u.pathname.endsWith('/'+p.id+',default,pd.html');}catch{return false;}};

export async function readAsdaBotanicalDirectory({readPage,readDetails,previous,now=()=>new Date()}={}){
 const size=120,observedAt=now().toISOString(),listings=new Map(),coverage=[];
 for(const [id,url] of ASDA_BOTANICAL_CATALOGUES){
  const first=await readPage(pageUrl(url,0,size)),total=first.search?.totalCount;
  if(!Number.isInteger(total)||total<0||total>10000||id==='artificial-plants'&&!total)throw Error('ASDA botanical source total unavailable: '+id);
  const seen=new Set(),enriched=new Map();
  for(let start=0;start<Math.max(1,total);start+=size){
   const page=start?await readPage(pageUrl(url,start,size)):first;
   if(page.search?.totalCount!==total||page.search.pageSize!==size||!Array.isArray(page.search.products))throw Error('ASDA botanical pagination changed: '+id);
   const full=new Map(page.enriched.map(p=>[listingId(p),p]));
   for(const searchRow of page.search.products){
    const sku=listingId(searchRow),p=full.get(sku)||searchRow;
    if(!sku||seen.has(sku))throw Error('ASDA duplicate or missing directory identity: '+id);
    seen.add(sku);
    if(asdaBotanicalOffer(p)){
     if(!validPdp(p))throw Error('ASDA botanical product link missing: '+sku);
     enriched.set(sku,p);
    }
   }
  }
  if(seen.size!==total)throw Error('ASDA botanical count mismatch: '+id+' '+seen.size+'/'+total);
  coverage.push({id,url,declared:total,observed:seen.size});
  for(const [sku,row] of enriched)if(!listings.has(sku))listings.set(sku,row);
 }
 const prior=new Map((previous?.rows||[]).map(row=>[row.listing.id,row])),rows=[],missing=[];
 for(const listing of listings.values()){
  const key=asdaBotanicalDetailKey(listing),old=prior.get(listing.id),row={listing,detailKey:key};
  if(old?.detail?.id===listing.id&&old.detailKey===key&&Date.parse(observedAt)-Date.parse(old.detailObservedAt)<14*86400000)
   Object.assign(row,{detail:old.detail,detailObservedAt:old.detailObservedAt});
  else if(old?.detailKey===key&&!old?.detail&&Date.parse(observedAt)-Date.parse(old?.detailAttemptedAt)<3*86400000)
   Object.assign(row,{detailStatus:old.detailStatus,detailAttemptedAt:old.detailAttemptedAt});
  else missing.push(row);
  rows.push(row);
 }
 for(let i=0;i<missing.length;i+=24){
  const batch=missing.slice(i,i+24),response=await readDetails(batch.map(row=>({sku:row.listing.id,url:row.listing.URL}))).catch(error=>{
   console.warn('ASDA botanical details deferred: '+error.message);
   return [];
  });
  const bySku=new Map(response.map(r=>[r.sku,r]));
  for(const row of batch){
   const match=bySku.get(row.listing.id),detail=match?.data?.product;
   if(match?.status===200&&detail?.id===row.listing.id)Object.assign(row,{detail,detailObservedAt:match.observedAt||observedAt});
   else Object.assign(row,{detailStatus:match?.status||0,detailAttemptedAt:observedAt});
  }
 }
 return {retailerId:'asda',sourceUrl:ASDA_BOTANICAL_CATALOGUES[0][1],complete:true,observedAt,coverage,rows};
}

export async function readAsdaBotanicalPage(url,fetcher=fetch){
 const response=await fetcher(url,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('George official listing HTTP '+response.status);
 return parseAsdaPage(await response.text());
}

export async function collectFreeAsdaBotanicalDetails(items){
 return Promise.all(items.map(async item=>{
  try{const data=await readAsdaBotanicalPage(item.url);return {...item,status:data.product?.id===item.sku?200:0,data,observedAt:new Date().toISOString()};}
  catch{return {...item,status:0};}
 }));
}

