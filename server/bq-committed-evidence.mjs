import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {applyBqReviewedAmendments} from './bq-reviewed-amendments.mjs';
import {readBqSnapshot,writeBqCatalogue} from './bq-catalogue.mjs';
import {enrichBqProducts} from './bq-appearance.mjs';
import {bqPendingReviewReasons,validateBqRelease} from './bq-release.mjs';
import {unrelatedProductPhoto} from '../web/sku-source-policy.mjs';

async function deriveBqCommittedEvidence({sourceRoot,outputRoot,publicCatalogue}){
 const read=(name,packed=false)=>fs.readFile(sourceRoot+'/bq/'+name)
  .then(bytes=>JSON.parse(packed?gunzipSync(bytes):bytes.toString('utf8')));
 const optional=(name,packed,fallback)=>read(name,packed).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return fallback;
 });
 const snapshot=await readBqSnapshot({root:sourceRoot});
 const sourceRevision=snapshot.revision,sourceObservedAt=snapshot.observedAt;
 const [index,visual,reviews,selections,attempt]=await Promise.all([
  read('image-index.json.gz',true),read('visual-cache.json.gz',true),
  read('reviews.json'),read('preview-selections.json'),optional('collection-status.json',false,null)
 ]);
 if(attempt)snapshot.currentCollectionAttempt={
  complete:attempt.complete,checkedAt:attempt.checkedAt||attempt.observedAt,
  error:attempt.error||null,firecrawlCredits:attempt.firecrawlCredits||0
 };
 for(const [name,packed]of [
  ['review-amendments.json',false],['review-amendments-supplement.json.gz',true],['review-amendments-20261122.json',false]
 ]){
  applyBqReviewedAmendments(snapshot.products,{index,visual,reviews,selections},await optional(name,packed,{}));
 }
 enrichBqProducts(snapshot,index,visual,reviews,selections);
 const report=validateBqRelease(snapshot,index,visual,{strictReview:false});

 // Publish reviewed products independently. Keep pending rows and their
 // exact evidence in the detail shards for audit, outside the product lists.
 if(publicCatalogue){
  snapshot.publicationReviewPending=[];
  for(const product of snapshot.products){
   if(unrelatedProductPhoto(product)){
    product.department=null;
    product.departmentIds=[];
    continue;
   }
   const reasons=bqPendingReviewReasons(product,index);
   if(!reasons.length)continue;
   snapshot.publicationReviewPending.push({
    sku:product.sku,sourceUrl:product.sourceUrl,candidateDepartment:product.department,reasons
   });
   product.department=null;
   product.departmentIds=[];
  }
  validateBqRelease(snapshot,index,visual);
 }
 snapshot.analysisDerivation={
  sourceRevision,sourceObservedAt,derivedAt:new Date().toISOString(),
  method:'committed-exact-SKU-facts-and-image-hash-bound-reviews',
  reviewAcceptance:publicCatalogue?'reviewed-products-only':'per-product-approval-required',
  sourceRequests:0,firecrawlCredits:0
 };
 if(snapshot.observedAt!==sourceObservedAt)throw Error('Source-free analysis changed source freshness');
 await writeBqCatalogue(snapshot,{root:outputRoot});
 return {...report,sourceObservedAt,publicationReviewPending:snapshot.publicationReviewPending?.length||0,
  sourceRequests:0,firecrawlCredits:0};
}

export const publishBqCommittedEvidence=({sourceRoot='web',outputRoot='public'}={})=>
 deriveBqCommittedEvidence({sourceRoot,outputRoot,publicCatalogue:true});

export async function prepareBqInternalEvidence({sourceRoot='web',purpose}={}){
 const outputRoot=purpose==='native-recovery'?'runtime/native-recovery-evidence':purpose==='report-candidates'?'runtime/digest-evidence':null;
 if(!outputRoot)throw Error('Explicit internal B&Q evidence purpose required');
 return deriveBqCommittedEvidence({sourceRoot,outputRoot,publicCatalogue:false});
}
