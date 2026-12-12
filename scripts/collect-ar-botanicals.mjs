import fs from 'node:fs/promises';
import {atomicJson} from '../server/sync.mjs';
import {arSourceWindowStart,createArDefaultPageReader} from '../server/ar-default-page.mjs';
import {arDirectoryPageProps,arStructuredProduct,arProductFlightFacts} from '../server/ar-state-parser.mjs';
import {arBotanicalOffer} from '../server/ar-botanical-products.mjs';
import {AR_BOTANICAL_SOURCE,AR_BOTANICAL_CLEARANCE,AR_BOTANICAL_OUTDOOR,AR_BOTANICAL_AUTUMN,AR_BOTANICAL_LIGHTING_OFFERS,
 arBotanicalPageStock,arBotanicalOfferFromDetail,readArBotanicalShelf} from '../server/ar-botanical-source.mjs';
import {botanicalHash} from '../server/du-botanical-products.mjs';

const root='web/ar/botanical',runtime='runtime/ar-botanical';
const read=async(file,fallback)=>fs.readFile(file,'utf8').then(JSON.parse).catch(error=>{
 if(error.code==='ENOENT')return fallback;
 throw error;
});
const snapshot=root+'/source-directory.json';
const previous=await read(snapshot,null);
const cutoff=arSourceWindowStart(Date.now());
const auditResume=process.env.GITHUB_REF==='refs/heads/integration/argos-botanicals-20261211'&&process.argv.includes('--resume-audit');
const shelfCutoff=auditResume?Math.max(cutoff-15*60000,Date.now()-30*60000):cutoff;
if(previous?.complete&&Date.parse(previous.observedAt)>=cutoff&&!process.argv.includes('--refresh-details')){
 console.log('Already observed the complete Argos spring and autumn inventory today');
 process.exit(0);
}
await Promise.all([root,runtime].map(path=>fs.mkdir(path,{recursive:true})));
const authorization=await read('web/argos-collection-authorization.json',{});
const key=authorization.retailerId==='ar'&&authorization.enabled&&authorization.scheduledPaidCollection?process.env.FIRECRAWL_API_KEY:null;
const logFile=root+'/collection-ledger.json',ledger=await read(logFile,{retailerId:'ar',collection:'botanical',receipts:[]});
let receiptWrites=Promise.resolve();
const supplementalRoutes=[AR_BOTANICAL_CLEARANCE,AR_BOTANICAL_OUTDOOR,AR_BOTANICAL_AUTUMN];
const extra=supplementalRoutes.map(url=>new URL(url).pathname);
const isolated=createArDefaultPageReader({key,root:runtime+'/pages',additionalPublicPaths:extra,onReceipt:receipt=>{
 ledger.receipts.push(receipt);
 receiptWrites=receiptWrites.then(()=>atomicJson(logFile,ledger));
 return receiptWrites;
}});
let freeDenied=false;
async function official(url,parse,options){
 if(!freeDenied)try{
  const response=await fetch(url,{signal:AbortSignal.timeout(12000)});
  if(response.ok)return parse(await response.text(),new Date().toISOString());
  if([403,406,425].includes(response.status))freeDenied=true;
 }catch{}
 if(!key)throw Error('Argos public page unavailable and no existing paid source authorization is configured');
 const page=await isolated.read(url,options);
 return parse(page.html,page.observedAt);
}
const shelfFile=runtime+'/active-shelves.json',shelves=await read(shelfFile,{});
const coverage=[],offers=new Map();
for(const [name,url] of [['primary',AR_BOTANICAL_SOURCE],['clearance',AR_BOTANICAL_CLEARANCE],['outdoor',AR_BOTANICAL_OUTDOOR],['autumn',AR_BOTANICAL_AUTUMN]]){
 const existing=shelves[name];
 const shelf=existing?.url===url&&existing.declared===existing.observed&&Date.parse(existing.observedAt)>=shelfCutoff&&existing.rows?.length===existing.observed?
  existing:await readArBotanicalShelf(url,(pageUrl,options)=>official(pageUrl,(html,observedAt)=>{
   arDirectoryPageProps(html);
   return {html,observedAt};
  },options));
 shelves[name]=shelf;
 await atomicJson(shelfFile,shelves);
 console.log(JSON.stringify({shelf:name,observed:shelf.observed,pages:shelf.pages,reused:shelf===existing}));
 const {rows,...counts}=shelf;
 coverage.push({id:name,...counts});
 for(const row of rows){
  if(name==='autumn'&&!/\b(?:artificial|faux floral|garlands?|wreaths?|swags?|tear[ -]?drops?)\b/i.test(row.name))continue;
  const old=offers.get(row.sku);
  if(!old||!Number.isFinite(old.price)&&Number.isFinite(row.price))offers.set(row.sku,row);
  if(name==='autumn')offers.get(row.sku).autumnListing=true;
 }
}
const observedAt=coverage.map(p=>p.observedAt).sort()[0];
const productsFile=runtime+'/detail-checkpoint.json',saved=await read(productsFile,previous?.details||{});
const detailKey=row=>botanicalHash([row.sku,row.name,row.imageUrl]);
async function recover(sku){
 const url='https://www.argos.co.uk/product/'+sku;
 return official(url,(html,productObservedAt)=>{
  const structuredProduct=arStructuredProduct(html,sku);
  if(structuredProduct.offers?.priceCurrency!=='GBP')throw Error('Argos detail offer is not denominated in GBP');
  return {sku,sourceUrl:url,observedAt:productObservedAt,structuredProduct,flight:arProductFlightFacts(html,sku),pageStock:arBotanicalPageStock(html,sku)};
 });
}
const detailOnly=new Set([...AR_BOTANICAL_LIGHTING_OFFERS,...[...offers.values()].filter(row=>
 typeof row.deliverable!=='boolean'&&typeof row.reservable!=='boolean').map(row=>row.sku)]);
for(const sku of detailOnly){
 const row=offers.get(sku);
 if(row&&(typeof row.deliverable==='boolean'||typeof row.reservable==='boolean'))continue;
 const detail=await recover(sku);
 const current=arBotanicalOfferFromDetail(detail);
 offers.set(sku,{...row,...current});
 saved[sku]={...detail,listingKey:detailKey(offers.get(sku))};
}
const todo=[...offers.values()].filter(arBotanicalOffer).filter(row=>{
 const old=saved[row.sku],age=Date.now()-Date.parse(old?.observedAt||0);
 return old?.listingKey!==detailKey(row)||age>(old.structuredProduct?14:3)*86400000||
  process.argv.includes('--refresh-details')&&!old.structuredProduct;
});
let position=0,completed=0,detailWrites=Promise.resolve();
await Promise.all(Array.from({length:6},async()=>{
 while(position<todo.length){
  const row=todo[position++];
  try{saved[row.sku]={...await recover(row.sku),listingKey:detailKey(row)};}
  catch(error){saved[row.sku]={sku:row.sku,observedAt:new Date().toISOString(),listingKey:detailKey(row),issue:String(error.message).slice(0,180)};}
  if(++completed%20===0)detailWrites=detailWrites.then(()=>atomicJson(productsFile,saved));
 }
}));
await detailWrites;
await atomicJson(productsFile,saved);
const details=Object.fromEntries([...offers.keys()].filter(sku=>saved[sku]).map(sku=>[sku,saved[sku]]));
await atomicJson(snapshot,{retailerId:'ar',sourceUrl:AR_BOTANICAL_SOURCE,complete:true,observedAt,coverage,rows:[...offers.values()],details});
console.log(JSON.stringify({observedAt,coverage,exactOffers:offers.size,details:Object.values(details).filter(p=>p.structuredProduct).length,detailIssues:Object.values(details).filter(p=>p.issue).length}));
