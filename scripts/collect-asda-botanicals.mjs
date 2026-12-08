import fs from 'node:fs/promises';
import {collectFreeAsdaBotanicalDetails,readAsdaBotanicalDirectory,readAsdaBotanicalPage} from '../server/asda-botanical-source.mjs';
import {parseAsdaPage} from '../server/asda-source.mjs';
import {ASDA_GROCERY_SEARCHES,asdaGroceryDetail,asdaGroceryResults} from '../server/asda-grocery-botanicals.mjs';
import {fetchFirecrawlFresh} from '../server/firecrawl-fresh-connection.mjs';
import {loadPolicy} from '../server/collection-policy.mjs';
import {ensureCollectionCreditReservation,unrestrictedCollection} from '../server/collection-limits.mjs';
import {openCreditBudget,reserveCredits} from '../server/credit-budget.mjs';
import {atomicJson} from '../server/sync.mjs';

const root='web/asda/botanical',file=root+'/source-directory.json';
const key=process.env.FIRECRAWL_API_KEY;
const saved=await fs.readFile(file,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const now=Date.now(),day=new Date(now+28800000).toISOString().slice(0,10),cutoff=Date.parse(day+'T06:00:00+08:00');
if(saved?.complete&&Date.parse(saved.observedAt)>=cutoff&&!process.argv.includes('--refresh-details')){
 console.log('ASDA seasonal directory already captured today');
 process.exit(0);
}
await fs.mkdir(root,{recursive:true});
let budget,policy,confirmed=0,pendingExposure=0;
const receipts=[];
async function paidPage(url,parse,proxy){
 if(!key)throw Error('ASDA public page is unavailable and no Firecrawl credential is configured');
 if(!budget){
  policy=await loadPolicy();
  const response=await fetch('https://api.firecrawl.dev/v2/team/credit-usage',{headers:{authorization:'Bearer '+key},signal:AbortSignal.timeout(20000)});
  const balance=await response.json();
  if(!response.ok||!Number.isFinite(balance.data?.remainingCredits))throw Error('ASDA Firecrawl account balance unavailable');
  await reserveCredits(policy,{accountRemaining:balance.data.remainingCredits});
  budget=await openCreditBudget(policy);
 }
 if(unrestrictedCollection(policy))await ensureCollectionCreditReservation(budget,policy,{spent:confirmed+pendingExposure,confirmedCredits:confirmed});
 else if(confirmed+pendingExposure>=budget.limit)throw Error('ASDA botanical collection budget unavailable');
 const options={url,formats:['rawHtml'],onlyMainContent:false,maxAge:0,proxy,location:{country:'GB',languages:['en-GB']},parsers:[],timeout:90000,
  ...(proxy==='enhanced'?{waitFor:2000}:{})};
 pendingExposure++;
 const response=await fetchFirecrawlFresh('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(options),signal:AbortSignal.timeout(115000)});
 const result=await response.json(),data=result.data,cost=data?.metadata?.creditsUsed??result.metadata?.creditsUsed;
 const verified=Number.isFinite(cost);
 if(verified){pendingExposure--;confirmed+=cost;}
 receipts.push({id:data?.metadata?.scrapeId||result.id||null,credits:verified?cost:null,billingVerified:verified});
 const sourceStatus=data?.metadata?.statusCode;
 if(!response.ok||result.success===false||sourceStatus!==200){
  throw Object.assign(Error('ASDA seasonal provider HTTP '+response.status+' / '+sourceStatus),{providerStatus:response.status,sourceStatus});
 }
 try{return parse(data.rawHtml);}
 catch(error){
  // A rendered storefront can return HTTP 200 before loading its actual inventory.
  throw Object.assign(Error(new URL(url).pathname+': '+error.message),{providerStatus:response.status,sourceStatus,sourcePayloadMissing:true});
 }
}
async function paid(url,parse=parseAsdaPage){
 try{return await paidPage(url,parse,'basic');}
 catch(error){
  if(error.providerStatus!==200||!error.sourcePayloadMissing&&![403,406,408,425,429,500,502,503,504].includes(error.sourceStatus))throw error;
  console.log('ASDA public page retry · '+new URL(url).pathname+' · '+(error.sourcePayloadMissing?'inventory markup missing':'source HTTP '+error.sourceStatus));
  return paidPage(url,parse,'enhanced');
 }
}
async function groceryPage(url,parse){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('ASDA Groceries HTTP '+response.status);
  return parse(await response.text());
 }catch{return paid(url,parse);}
}
let paidPages=false;
try{
 const previous=process.argv.includes('--refresh-details')&&saved?{...saved,rows:saved.rows.map(row=>({...row,detailAttemptedAt:null}))}:saved;
 const directory=await readAsdaBotanicalDirectory({previous,readPage:async url=>{
  if(!paidPages){try{return await readAsdaBotanicalPage(url);}catch(error){console.log('ASDA free catalogue read: '+error.message);paidPages=true;}}
  return paid(url);
 },readDetails:async items=>{
  const rows=await collectFreeAsdaBotanicalDetails(items),missing=rows.filter(r=>r.status!==200);
  if(!missing.length||!key)return rows;
  // The renderer can serve a product page directly when browser subrequests
  // from a catalogue return a challenge page. Keep successful exact details.
  const recovered=[];
  for(const item of missing){
   try{
    const data=await paid(item.url);
    recovered.push({...item,status:data.product?.id===item.sku?200:0,data,observedAt:new Date().toISOString()});
   }catch{recovered.push(item);}
  }
  return [...rows.filter(r=>r.status===200),...recovered];
 }});
 const grocerySearches=[];
 for(const url of ASDA_GROCERY_SEARCHES)grocerySearches.push(await groceryPage(url,html=>asdaGroceryResults(html,url)));
 const primaryBarcodes=new Set(directory.rows.flatMap(({listing})=>(listing.media?.images||[]).map(g=>g.imageId?.match(/^\d{13}/)?.[0]).filter(Boolean)));
 const groceryOffers=new Map(grocerySearches.flatMap(page=>page.offers).filter(row=>!primaryBarcodes.has(row.barcode)).map(row=>[row.sku,row]));
 const previousGroceries=new Map((saved?.groceries||[]).map(row=>[row.sku,row]));
 directory.groceries=[];
 for(const row of groceryOffers.values()){
  const cached=previousGroceries.get(row.sku);
  if(cached?.barcode===row.barcode&&cached.url===row.url&&now-Date.parse(cached.detailObservedAt)<14*86400000){
   directory.groceries.push({...cached,available:true,price:row.price});
  }else{
   const current=await groceryPage(row.url,html=>asdaGroceryDetail(html,row.url));
   if(current.barcode!==row.barcode)throw Error('ASDA Groceries barcode changed during collection: '+row.sku);
   directory.groceries.push(current);
  }
 }
 directory.coverage.push(...grocerySearches.map(page=>page.coverage));
 await atomicJson(file,directory);
 console.log(JSON.stringify({coverage:directory.coverage,exactDetails:directory.rows.filter(r=>r.detail).length,candidates:directory.rows.length,confirmedFirecrawlCredits:confirmed,pendingExposure}));
}finally{
 if(budget)await budget.settle({credits:confirmed,receipt:{receipts,billingVerified:!pendingExposure,pendingExposure},report:{retailerId:'asda',collection:'botanical',firecrawlCredits:confirmed,billingVerified:!pendingExposure,pendingExposure,completedAt:new Date().toISOString()}});
}
