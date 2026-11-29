import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {publishedEvidenceRevision} from '../server/isolated-evidence-publication.mjs';
import {control} from '../server/cloud-client.mjs';
import {atomicJson} from '../server/sync.mjs';

const read=name=>fs.readFile('web/autumn/'+name+'.json','utf8').then(JSON.parse);
const [catalogue,status,review]=await Promise.all(['catalogue','status','review'].map(read));
if(catalogue.revision!==status.revision||catalogue.observedAt!==review.observedAt)throw Error('Mismatched autumn evidence snapshots');
// A source-free sync may read evidence already committed by an earlier job.
const hasThisRunMarker=await fs.access('runtime/evidence-publication.json').then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
if(!hasThisRunMarker&&(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='g-jayden/range-christmas-observatory'||
 execFileSync('git',['status','--porcelain','--','web/autumn']).toString().trim()))throw Error('Saved Autumn evidence must match the committed workflow checkout');
const committedRevision=hasThisRunMarker?publishedEvidenceRevision():execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(committedRevision))throw Error('Committed autumn revision required for daily reporting');
const products=catalogue.products.map(p=>({
 ...Object.fromEntries(['sku','variantId','retailerId','collectionId','kind','department','departmentIds','variantName','name','sourceUrl','inStock','priceGBP',
  'observedAt','firstNewObservedAt','arrivalEvidence','newStatus','sourceDetailMode','autumnEvidence','originalImageEvidence'].map(k=>[k,p[k]])),
 originalImages:[{url:p.originalImageEvidence.sourceUrl,selectedSku:p.sku}]
}));
const payload={observedAt:catalogue.observedAt,collectionComplete:catalogue.collectionComplete,committedRevision,
 botanicalSource:catalogue.botanicalSource,officialSources:catalogue.officialSources.map(({id,expected,observed,unique,complete})=>({id,expected,observed,unique,complete})),
 products,pending:review.pending.map(({sku,department,firstNewObservedAt})=>({sku,department,firstNewObservedAt})),reviewPending:status.reviewPending};
const result=await control('/internal/autumn-sync',payload);
if(result.ignored){console.log(JSON.stringify({phase:'newer-autumn-catalogue-preserved'}));process.exit(0);}
if(result.products!==products.length||!result.baselineReady)throw Error('Worker did not accept the committed autumn baseline');
await atomicJson('web/autumn/status.json',{...status,emailAlertsEnabled:result.ownerSubscriptionConfigured,mailSyncRevision:committedRevision,mailEvidencePending:result.evidencePending});
console.log(JSON.stringify({phase:'autumn-unified-digest-inventory',...result,mailSent:false}));
