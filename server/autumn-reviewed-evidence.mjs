import {createHash} from 'node:crypto';
import {applyDetails} from './details.mjs';
import {materialFacts} from './appearance.mjs';
import {autumnDepartment} from '../web/autumn-model.mjs';

const hash=/^[a-f0-9]{64}$/;
const samePath=(a,b)=>{try{
 const x=new URL(a),y=new URL(b);
 return x.origin==='https://www.therange.co.uk'&&x.origin===y.origin&&x.pathname.replace(/\/$/,'')===y.pathname.replace(/\/$/,'');
}catch{return false;}};

export function autumnHumanReview(p,evidence,photo){
 const r=evidence?.row,src=evidence?.matchedOfficialOffer;
 const name=p.variantName||p.name,sku=String(p.sku);
 if(!r||!src||String(r.sku)!==sku||src.sku!==sku||String(r.variantId)!==String(p.variantId)||
  (r.variantName||r.name)!==name||!samePath(src.sourceUrl,p.sourceUrl)||!evidence.selected?.url||
  photo?.sourceUrl!==evidence.selected.url||photo.sha256!==evidence.imageHash||!hash.test(photo.sha256)||
  evidence.reviewedForm!==autumnDepartment(p)||!evidence.frameNote||!evidence.scrapeId)return null;
 return {state:'include',department:evidence.reviewedForm,seasonEvidence:'exact-native-photo-and-official-offer-review'};
}

// Use the paid source only for the narrow PDP verification. The actual
// originals here are reused from the already audited public archive.
export function promoteAutumnReview(pending,evidence,index,{observedAt,history}={}){
 const {row,matchedOfficialOffer:offer,selected,images,description,reviewedAt}=evidence||{};
 const stored=index?.[selected?.url];
 if(!stored?.ok||!hash.test(stored.hash)||stored.hash!==evidence.imageHash||!/^(images\/source\/[a-f0-9]{64}\.(?:jpg|png|webp|avif|gif))$/.test(stored.cachedImageUrl||'')||
    row.sku!==pending.sku||offer.inStock!==true||row.inStock!==true||offer.priceGBP!==row.price/100||
    (row.variantName||row.name)!==pending.name||!samePath(offer.sourceUrl,pending.sourceUrl))return null;
 const {sku,variantId,variantName,name,variantPath,price,originalPrice,brand,id,newIn}=row;
 const p={sku,variantId,variantName,name,variantPath,price,originalPrice,brand,id,newIn,observedAt,
  sourceUrl:pending.sourceUrl,inStock:true,priceGBP:offer.priceGBP,currency:'GBP',retailerId:'the-range',collectionId:'autumn',
  kind:'decoration',recordType:'sku',newStatus:newIn===true,...history,
  arrivalEvidence:history?.firstNewObservedAt?'observed-after-baseline':'initial-baseline',
  listingVariantImageUrl:row.listingVariantImageUrl||row.variantImageUrl};
 const photo={sourceUrl:selected.url,sha256:stored.hash,width:stored.width,height:stored.height,bytes:stored.bytes,mime:stored.mime,observedAt:stored.observedAt};
 if(images.some(g=>String(g.selectedSku)!==sku||String(g.variantId)!==String(variantId)||!/^https:\/\/www\.therange\.co\.uk\/media\//.test(g.url))||
    !images.some(g=>g.url===selected.url&&g.thumbnail===p.listingVariantImageUrl))return null;
 const decision=autumnHumanReview(p,evidence,photo);if(!decision)return null;
 if(description?.exactSingleSku&&description.sourceText){
  const featuresText=description.sourceText,specs=description.specifications;
  applyDetails(p,{sku,sourceUrl:p.sourceUrl,featuresText,specs,images:images.map(image=>image.url),originalImages:images,observedAt:reviewedAt,
   contentHash:createHash('sha256').update(JSON.stringify({featuresText,specs})).digest('hex'),verificationMethod:'official-single-SKU-PDP-and-JSON-LD-offer'});
  p.material=materialFacts(specs,featuresText).label;
 }else{p.detailsReady=false;p.sourceDetailMode='listing-photo-and-price';}
 return {...p,originalImages:images,originalImageUrl:selected.url,variantImageUrl:p.listingVariantImageUrl,originalCachedImageUrl:stored.cachedImageUrl,
  cachedImageUrl:stored.cachedImageUrl,originalImageEvidence:photo,imageCacheEvidence:photo,
  department:decision.department,departmentIds:[decision.department],colorValues:evidence.colours||[],
  autumnEvidence:{...decision,imageHash:stored.hash,checkedAt:reviewedAt}};
}

// A supplier can publish identical goods under several display names and
// backgrounds. Only individually inspected, current model/photo members merge.
export function applyAutumnPhysicalReviews(products,review={}){
 const bySku=new Map(products.map(p=>[String(p.sku),p])),aliases={};
 for(const product of products){
  const colour=review.colourProofs?.[product.sku];
  if(colour?.sha256===product.originalImageEvidence?.sha256&&Array.isArray(colour?.colours)){
   product.colorValues=colour.colours;
   product.paletteEvidence={colours:colour.colours,method:'inspected-exact-official-original'};
  }
 }
 for(const group of review.groups||[]){
  const bound=group.members.flatMap(member=>{
   const p=bySku.get(member.sku);
   return p&&p.inStock===true&&String(p.variantId)===member.variantId&&p.specifications?.['Model Number']===member.model&&
    p.originalImageEvidence?.sha256===member.imageHash?[p]:[];
  });
  const preferred=bound.find(p=>p.sku===group.canonical);
  const canonical=preferred||bound[0];
  const equivalent=bound.filter(p=>p!==canonical&&p.seller===canonical?.seller&&p.department===canonical?.department);
  if(!equivalent.length)continue;
  canonical.aliasSkus=[...new Set([...(canonical.aliasSkus||[]),...equivalent.map(p=>p.sku)])];
  const offers=[...(canonical.autumnEquivalentOffers||[]),...[canonical,...equivalent].map(p=>({
   sku:p.sku,sourceUrl:p.sourceUrl,priceGBP:p.priceGBP,brand:p.brand,inStock:p.inStock
  }))];
  canonical.autumnEquivalentOffers=[...new Map(offers.map(offer=>[offer.sku,offer])).values()];
  for(const alias of equivalent)aliases[alias.sku]=canonical.sku;
 }
 return {products:products.filter(p=>!aliases[p.sku]),aliases};
}
