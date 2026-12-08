import fs from 'node:fs/promises';
import {ASDA_BOTANICAL_CATALOGUES,asdaBotanicalDetailAction,collectFreeAsdaBotanicalDetails,readAsdaBotanicalDirectory,readAsdaBotanicalPage} from '../server/asda-botanical-source.mjs';
import {parseAsdaPage} from '../server/asda-source.mjs';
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
async function paid(url,script){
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
 const options={url,formats:script?['markdown']:['rawHtml'],onlyMainContent:false,maxAge:0,parsers:[],timeout:90000,
  ...(script?{actions:[{type:'executeJavascript',script}]}:{})};
 pendingExposure++;
 const response=await fetchFirecrawlFresh('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(options),signal:AbortSignal.timeout(115000)});
 const result=await response.json(),data=result.data,cost=data?.metadata?.creditsUsed??result.metadata?.creditsUsed;
 const verified=Number.isFinite(cost);
 if(verified){pendingExposure--;confirmed+=cost;}
 receipts.push({id:data?.metadata?.scrapeId||result.id||null,credits:verified?cost:null,billingVerified:verified});
 if(!response.ok||result.success===false||data?.metadata?.statusCode!==200)throw Error('ASDA seasonal provider HTTP '+response.status+' / '+data?.metadata?.statusCode);
 if(!script)return parseAsdaPage(data.rawHtml);
 const value=data.actions?.javascriptReturns?.[0]?.value;
 const rows=typeof value==='string'?JSON.parse(value):value;
 if(!Array.isArray(rows))throw Error('ASDA botanical product detail batch missing');
 return rows;
}
let paidPages=false;
try{
 const directory=await readAsdaBotanicalDirectory({previous:saved,readPage:async url=>{
  if(!paidPages){try{return await readAsdaBotanicalPage(url);}catch(error){console.log('ASDA free catalogue read: '+error.message);paidPages=true;}}
  return paid(url);
 },readDetails:async items=>{
  if(paidPages)return paid(ASDA_BOTANICAL_CATALOGUES[0][1],asdaBotanicalDetailAction(items));
  const rows=await collectFreeAsdaBotanicalDetails(items),missing=rows.filter(r=>r.status!==200);
  if(!missing.length||!key)return rows;
  return [...rows.filter(r=>r.status===200),...await paid(ASDA_BOTANICAL_CATALOGUES[0][1],asdaBotanicalDetailAction(missing))];
 }});
 await atomicJson(file,directory);
 console.log(JSON.stringify({coverage:directory.coverage,exactDetails:directory.rows.filter(r=>r.detail).length,candidates:directory.rows.length,confirmedFirecrawlCredits:confirmed,pendingExposure}));
}finally{
 if(budget)await budget.settle({credits:confirmed,receipt:{receipts,billingVerified:!pendingExposure,pendingExposure},report:{retailerId:'asda',collection:'botanical',firecrawlCredits:confirmed,billingVerified:!pendingExposure,pendingExposure,completedAt:new Date().toISOString()}});
}
