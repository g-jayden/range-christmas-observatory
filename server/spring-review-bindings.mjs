import{createHash}from'node:crypto';
import{exactNativeGalleryMember}from'./native-gallery-identity.mjs';
import{springReviewFingerprint,revalidateSpringReviews}from'./spring-review-fingerprint.mjs';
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
 for(const[sku,b]of Object.entries(bindings.products||{})){const r=reviews.products?.[sku],p=products.get(sku);if(!r||!p||b.authorityHash!==authorityHash(r)||!b.sourceContentHash||!b.sourceFactsFingerprint||springReviewFingerprint(p)!==b.sourceFactsFingerprint||r.sourceFactsFingerprint&&r.sourceFactsFingerprint!==b.sourceFactsFingerprint)continue;
  r.sourceContentHash=b.sourceContentHash;r.sourceFactsFingerprint=b.sourceFactsFingerprint;applied++;
 }
 return{reviews,audit:{applied,authoritativeRecordsChanged:0,sourceRequests:0,firecrawlCredits:0}};
}
export function springReviewBindings(snapshot,authored,effective){
 const products={};for(const[sku,r]of Object.entries(effective.products||{})){const original=authored.products?.[sku];if(!original||!r.reviewArtifact||!r.reason||!r.sourceContentHash||!r.sourceFactsFingerprint)continue;products[sku]={authorityHash:authorityHash(original),sourceContentHash:r.sourceContentHash,sourceFactsFingerprint:r.sourceFactsFingerprint};}
 return{version:1,sourceObservedAt:snapshot.observedAt,products};
}

export function applySpringReviewAmendments(snapshot,authored,amendments,images){
 const products={...authored.products};
 for(const product of snapshot.products){
  const change=amendments.products?.[product.sku];
  if(!change)continue;
  const {prior,record}=change,previous=authored.products?.[product.sku];
  if(prior?(previous?.sourceContentHash!==prior.sourceContentHash||previous?.imageHash!==prior.imageHash||previous?.reviewedAt!==prior.reviewedAt):Boolean(previous))continue;
  if(!record?.reviewArtifact||!record.reason||!record.sourceFactsFingerprint||
   record.sourceFactsFingerprint!==springReviewFingerprint(product))continue;
  const image=images[record.selectedNativeSourceUrl];
  if(image?.ok!==true||image.hash!==record.imageHash||
   !product.originalImages?.some(frame=>frame.url===record.selectedNativeSourceUrl&&exactNativeGalleryMember(product,frame)))continue;
  products[product.sku]={...record,sourceContentHash:product.detailEvidence.sourceContentHash};
 }
 return {...authored,products};
}
