import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {sameEvidenceIdentity} from './verified-evidence.mjs';

const classificationFields=['kind','department','departmentIds','classificationEvidence','taxonomyAudit'];
const confirmedSpecificationFields=['material','dimensions','specifications','specificationCorrections','retailerSpecificationConflicts'];
const identityFields=['sku','variantName','variantId','sourceUrl','sourceResolutionEvidence','listingVariantImageUrl','variantImageUrl','imageUrl','attributeObservedAt'];

export function publishedRangeReviewIndex(products){
 return new Map(products.map(product=>{
  const fields=product.specificationCorrections
   ? [...identityFields,...classificationFields,...confirmedSpecificationFields]
   : [...identityFields,...classificationFields];
  return [String(product.sku),Object.fromEntries(fields.filter(field=>product[field]!==undefined).map(field=>[field,product[field]]))];
 }));
}

// A preserved arrival or compact source row can have fresher offer data but
// an older physical classification. Apply the current exact product's review
// without touching prices, source timestamps, availability or arrival history.
export function applyPublishedRangeReview(product, review){
 if(!review?.taxonomyAudit||!sameEvidenceIdentity(product,review))return false;
 const productDetailAt=Date.parse(product.attributeObservedAt)||0;
 const reviewDetailAt=Date.parse(review.attributeObservedAt)||0;
 const fields=review.specificationCorrections&&reviewDetailAt>=productDetailAt
  ? [...classificationFields,...confirmedSpecificationFields]
  : classificationFields;
 let changed=false;
 for(const field of fields){
  if(review[field]===undefined||JSON.stringify(product[field])===JSON.stringify(review[field]))continue;
  product[field]=review[field];
  changed=true;
 }
 return changed;
}

export async function publishRangeReviews(root,bySku){
 let updated=0;
 for(const name of ['catalogue','decorations','lights','themes','new-arrivals']){
  const file=path.join(root,name+'.json');
  const data=JSON.parse(await fs.readFile(file,'utf8'));
  const changed=(data.products||[]).filter(product=>applyPublishedRangeReview(product,bySku.get(String(product.sku)))).length;
  if(!changed)continue;
  if(name==='new-arrivals')data.revision=createHash('sha256').update(JSON.stringify({at:data.observedAt,products:data.products,
   history:data.history,availableSkus:data.availableSkus})).digest('hex');
  await fs.writeFile(file,JSON.stringify(data));
  updated+=changed;
 }
 return {updated};
}
