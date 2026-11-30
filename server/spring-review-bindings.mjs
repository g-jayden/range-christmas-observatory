import{createHash}from'node:crypto';
import{exactNativeGalleryMember}from'./native-gallery-identity.mjs';
import{springReviewFingerprint,springListingOfferFingerprint,springExactOfferFingerprint,revalidateSpringReviews}from'./spring-review-fingerprint.mjs';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const authorityHash=r=>createHash('sha256').update(JSON.stringify(canonical(r))).digest('hex');

export function effectiveSpringReviews(snapshot,authored,bindings={}){
 const bound=boundSpringReviews(snapshot,authored,bindings);
 return {...bound,revalidation:revalidateSpringReviews(snapshot,bound.reviews)};
}

// Machine metadata never rewrites the human decision file. A binding applies
// only to the exact authored record and unchanged current product facts.
export function boundSpringReviews(snapshot,authored,bindings={}){
 const reviews=JSON.parse(JSON.stringify(authored)),products=new Map((snapshot.products||[]).map(p=>[String(p.sku),p]));let applied=0;
 for(const[sku,b]of Object.entries(bindings.products||{})){
  const review=reviews.products?.[sku],product=products.get(sku);
  if(!review||!product||b.authorityHash!==authorityHash(review)||!b.sourceContentHash||!b.sourceFactsFingerprint)continue;
  const facts=springReviewFingerprint(product);
  if(facts===b.sourceFactsFingerprint&&(!review.sourceFactsFingerprint||review.sourceFactsFingerprint===facts)){
   review.sourceContentHash=b.sourceContentHash;
  }else{
   const photo=product.originalImageEvidence;
   if(review.disposition!=='include'||review.wholeProductFrame!==true||!b.offerFactsFingerprint||
     b.offerFactsFingerprint!==springExactOfferFingerprint(product)||
     !review.imageHash||photo?.sha256!==review.imageHash||photo.sourceUrl!==b.reviewedNativeUrl||
     !product.originalImages?.some(frame=>frame.url===photo.sourceUrl&&exactNativeGalleryMember(product,frame)))continue;
   review.sourceContentHash=product.detailEvidence.sourceContentHash;
  }
  review.sourceFactsFingerprint=facts;
  applied++;
 }
 return{reviews,audit:{applied,authoritativeRecordsChanged:0,sourceRequests:0,firecrawlCredits:0}};
}
export function springReviewBindings(snapshot,authored,effective){
 const products={},sourceProducts=new Map((snapshot.products||[]).map(product=>[String(product.sku),product]));
 for(const[sku,review]of Object.entries(effective.products||{})){
  const original=authored.products?.[sku];
  if(!original||!review.reviewArtifact||!review.reason||!review.sourceContentHash||!review.sourceFactsFingerprint)continue;
  const binding={authorityHash:authorityHash(original),sourceContentHash:review.sourceContentHash,sourceFactsFingerprint:review.sourceFactsFingerprint};
  const product=sourceProducts.get(sku),photo=product?.originalImageEvidence;
  if(review.disposition==='include'&&review.wholeProductFrame===true&&review.imageHash&&photo?.sha256===review.imageHash&&
   product.detailEvidence?.sourceContentHash===review.sourceContentHash&&springReviewFingerprint(product)===review.sourceFactsFingerprint&&
   product.originalImages?.some(frame=>frame.url===photo.sourceUrl&&exactNativeGalleryMember(product,frame))){
   const offerFactsFingerprint=springExactOfferFingerprint(product);
   if(offerFactsFingerprint)Object.assign(binding,{offerFactsFingerprint,reviewedNativeUrl:photo.sourceUrl});
  }
  products[sku]=binding;
 }
 return{version:1,sourceObservedAt:snapshot.observedAt,products};
}

export function applySpringReviewAmendments(snapshot,authored,amendments,images){
 const products={...authored.products};
 for(const product of snapshot.products||[]){
  const change=amendments.products?.[product.sku];
  if(!change)continue;
  const {prior,record}=change,previous=authored.products?.[product.sku];
  if(prior?(previous?.sourceContentHash!==prior.sourceContentHash||previous?.imageHash!==prior.imageHash||previous?.reviewedAt!==prior.reviewedAt):Boolean(previous))continue;
  const fingerprint=record?.listingPhotoOnly?springListingOfferFingerprint(product):springReviewFingerprint(product);
  if(!record?.reviewArtifact||!record.reason||!record.sourceFactsFingerprint||
   record.sourceFactsFingerprint!==fingerprint)continue;
  const image=images[record.selectedNativeSourceUrl];
  if(image?.ok!==true||image.hash!==record.imageHash||
   !product.originalImages?.some(frame=>frame.url===record.selectedNativeSourceUrl&&exactNativeGalleryMember(product,frame)))continue;
  products[product.sku]={...record,sourceContentHash:product.detailEvidence?.sourceContentHash||null};
 }
 return {...authored,products};
}
