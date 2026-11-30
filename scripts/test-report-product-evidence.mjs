import assert from 'node:assert/strict';import {reportProductEvidence,mergeReportProduct} from '../server/report-product-evidence.mjs';
const p={sku:'1',sourceUrl:'https://www.therange.co.uk/p/test/#1',detailsReady:true,detailEvidence:{selectedSku:'1',verifiedProductSection:true},priceGBP:10},source={sourceAudits:[{complete:true,records:['1'],batches:[{url:'https://search-lon.therange.co.uk/api/productlist?filters='+encodeURIComponent(JSON.stringify({in_stock_f:['true']}))}]}]};
assert(reportProductEvidence(p,p,source,{retailerId:'the-range'}).accepted);
for(const photo of[{previewReviewRequired:true},{sourcePhotoQuarantined:true}])assert(reportProductEvidence({...p,...photo},p,source,{retailerId:'the-range'}).reasons.includes('whole-product-photo-unaccepted'),'A verified product description cannot override an explicitly rejected/unfinished whole-product photo review');
for(const s of [{}, {sourceAudits:[{...source.sourceAudits[0],complete:false}]},{sourceAudits:[{...source.sourceAudits[0],records:['2']}]},{sourceAudits:[{...source.sourceAudits[0],batches:[{url:'https://search-lon.therange.co.uk/api/productlist'}]}]}])assert(!reportProductEvidence(p,p,s,{retailerId:'the-range'}).accepted);
assert(!reportProductEvidence({...p,inStock:false},p,source,{retailerId:'the-range'}).accepted);assert(!reportProductEvidence(p,p,source,{retailerId:'du'}).accepted);assert(reportProductEvidence({...p,inStock:true},p,{}, {retailerId:'du'}).accepted);assert(!reportProductEvidence({...p,inStock:true,sourceUrl:p.sourceUrl+'changed'},p,{}, {retailerId:'du'}).accepted);
console.log('PASS: exact membership of a complete official filtered Range directory establishes stock; missing, partial, unfiltered, other-SKU and explicit-out-of-stock evidence are rejected.');

const merged=mergeReportProduct({...p,inStock:true,priceGBP:19.99,observedAt:"current",detailsReady:false},{...p,priceGBP:16.99,observedAt:"old",detailsReady:true,specifications:{Height:"60cm"}});assert.equal(merged.priceGBP,19.99);assert.equal(merged.observedAt,"current");assert.equal(merged.detailsReady,false);assert.equal(merged.specifications.Height,"60cm");
assert(reportProductEvidence({...p,inStock:true,sourceImageConflict:{note:'Wrong colour photo'}},p,{}, {retailerId:'bq'}).reasons.includes('official-title-photo-conflict'));
assert.equal(mergeReportProduct({...p,sourceImageConflict:{note:'Current conflict'}},{...p,sourceImageConflict:{note:'Stale conflict'}}).sourceImageConflict.note,'Current conflict');
const {listingTitleResolution,unrelatedProductPhoto}=await import('../web/sku-source-policy.mjs');
const photoHash='a'.repeat(64),fingerprint='b'.repeat(64);
const baubles={...p,retailerId:'bq',sourceUrl:'https://www.diy.com/example',inStock:true,variantName:'66 Pack 16mm Christmas Baubles',
 previewImage:{sha256:photoHash},specifications:{Size:'8cm'},sourceImageConflict:{kind:'official-source-facts-disagree',
 sourceFingerprint:fingerprint,imageHash:photoHash,note:'Official title/specs say 66 × 16mm; description says 62-piece 8cm.'}};
assert.equal(listingTitleResolution(baubles).size,true);
assert(reportProductEvidence(baubles,baubles,{}, {retailerId:'bq'}).accepted);
assert.equal(listingTitleResolution({...baubles,previewImage:{sha256:'c'.repeat(64)}}),null);
const otherVariant={...baubles,sourceImageConflict:{type:'official-title-photo-colour-conflict',
  sourceFingerprint:fingerprint,imageHash:photoHash,otherSourceSku:'2',note:'Reviewed photo belongs to another SKU'}};
assert(unrelatedProductPhoto(otherVariant));
assert(!reportProductEvidence(otherVariant,otherVariant,{}, {retailerId:'bq'}).accepted);
const craft={...p,inStock:true,variantName:'DIY Beaded Christmas Tree Kit'};
const wallTree={...p,inStock:true,variantName:'Felt Christmas Tree Set with 40 Ornaments for Wall Decoration'};
assert(reportProductEvidence(craft,craft,{}, {retailerId:'du'}).reasons.includes('craft-kit-outside-finished-product-scope'));
assert(reportProductEvidence(wallTree,wallTree,{}, {retailerId:'du'}).accepted);
const {bqMemberships}=await import('../web/bq-model.mjs');
const {bqVisualTypeCompatible}=await import('../server/bq-type-evidence.mjs');
assert.equal(bqMemberships(wallTree).primary,'bq-hanging');
assert(bqVisualTypeCompatible(wallTree,'bq-hanging',{objectTop:[{id:'bq-tree'}]}).compatible);
assert.equal(bqMemberships(craft).primary,null);


const {reportFieldProduct}=await import('../server/report-product-evidence.mjs'),{productSize}=await import('../web/product-facts.mjs'),now=Date.parse('2026-11-20T09:00:00Z'),original='https://asda.scene7.com/is/image/Asda/verified?scl=1',listed={retailerId:'asda',sku:'060150506',variantName:'Scottish Everlastings 10cm Rose Clip 6pc Set',sourceUrl:'https://direct.asda.com/george/example/060150506,default,pd.html',inStock:true,priceGBP:10,observedAt:'2026-11-20T02:04:40Z',detailsReady:false,department:'asda-tree-decorations',originalImageUrl:original,originalImages:[{url:original,selectedSku:'060150506'}],specifications:{Height:'99cm'},dimensions:{axes:[{key:'Height',cm:99}],label:'Old 99cm'},sourceDescription:'Old description',previewImage:{issues:[]}},closed={baselineReady:true,collectionComplete:true,observedAt:listed.observedAt,products:[listed]},accept=reportProductEvidence(listed,listed,closed,{retailerId:'asda',now});assert(accept.accepted);assert.equal(accept.descriptionVerified,false);const report=reportFieldProduct(listed,accept);assert.equal(report.priceGBP,10);assert.equal(report.detailsReady,false);assert.equal(report.sourceDescription,'');assert.equal(productSize(report),'详情待核验 · Product details unavailable');assert.equal(listed.specifications.Height,'99cm','A report-field view never rewrites the catalogue or marks old descriptions fresh');
for(const variantName of ['Rose Clip 6pc Set','Rose Clip 10-20cm Set']){const changed={...listed,variantName}; assert(reportProductEvidence(changed,changed,{...closed,products:[changed]},{retailerId:'asda',now}).accepted);}
for(const changed of [{...listed,originalImages:[{url:original,selectedSku:'another'}]},{...listed,previewReviewRequired:true},{...listed,previewImage:{issues:['logo']}},{...listed,sourceImageConflict:{note:'Photo contradicts title'}},{...listed,classificationEvidence:{requiresReview:true}},{...listed,observedAt:'2026-11-19T02:04:40Z'}]){const source={...closed,observedAt:changed.observedAt,products:[changed]};assert(!reportProductEvidence(changed,changed,source,{retailerId:'asda',now}).accepted);}
assert(!reportProductEvidence(listed,listed,{...closed,collectionComplete:false},{retailerId:'asda',now}).accepted);assert(!reportProductEvidence(listed,listed,{...closed,products:[]},{retailerId:'asda',now}).accepted);assert(!reportProductEvidence(listed,listed,{...closed,products:[{...listed,priceGBP:11}]},{retailerId:'asda',now}).accepted);console.log('Current official stock, price and the exact native photo can qualify without unavailable descriptions or measurements; contradictory and foreign photos are rejected.');

const currentOffer={...p,sku:'77',variantId:'v77',variantName:'Current 60cm green tree',listingVariantImageUrl:'https://www.therange.co.uk/media/77.jpg',sourceUrl:'https://www.therange.co.uk/p/tree/#77',priceGBP:22,detailsReady:false};
const exactDetails={...currentOffer,detailsReady:true,specifications:{Height:'60cm'},detailEvidence:{selectedSku:'77',verifiedProductSection:true}};
assert.equal(mergeReportProduct(currentOffer,exactDetails).specifications.Height,'60cm');
for(const mutate of[
 d=>d.sku='78',d=>d.variantId='another',d=>d.variantName='Old 180cm tree',
 d=>d.sourceUrl='https://www.therange.co.uk/p/another/#77',
 d=>d.listingVariantImageUrl='https://www.therange.co.uk/media/another.jpg'
]){const stale=structuredClone(exactDetails);mutate(stale);const result=mergeReportProduct(currentOffer,stale);assert.equal(result.specifications,undefined,'Changed source identity cannot import old size or photo evidence');assert.equal(result.variantName,currentOffer.variantName);assert.equal(result.priceGBP,22);assert.equal(result.detailsReady,false);}
const bqCurrent={...currentOffer,retailerId:'bq',sourceUrl:'https://www.diy.com/product/77_BQ.prd',variantName:'Current exact listing name'},bqDetails={...bqCurrent,variantName:'Longer source detail title',specifications:{Height:'60cm'}};
assert.equal(mergeReportProduct(bqCurrent,bqDetails).variantName,bqCurrent.variantName,'Details cannot silently replace the current official listing name');
assert.equal(mergeReportProduct(bqCurrent,{...bqDetails,sku:'78'}).specifications,undefined);
console.log('PASS: report detail merges reject renamed, relocated, foreign-SKU, wrong-variant and changed-photo Range evidence, while current official names and prices remain authoritative.');
