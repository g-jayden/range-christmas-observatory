import assert from'node:assert/strict';import{arPreviewFingerprint,savedArPreview}from'../server/ar-saved-preview.mjs';
const source='https://media.4rgos.it/i/Argos/exact',sha='a'.repeat(64),p={sku:'1234567',sourceUrl:'https://www.argos.co.uk/product/1234567',variantName:'Exact Christmas Tree',department:'ar-tree',detailEvidence:{descriptionHash:'description',specificationHash:'specification'},originalImages:[{url:source,selectedSku:'1234567'}]},s={selectedSku:p.sku,sourceFingerprint:arPreviewFingerprint(p),objectType:p.department,imageSourceUrl:source,sha256:sha,accepted:true,photoAgreement:{agrees:true},nativeImageEvidence:{selectedSku:p.sku,sourceUrl:source,sourcePreviewHash:sha,width:1200,height:900}},index={[source]:{hash:sha,sourceWidth:1200,sourceHeight:900}};
assert(savedArPreview(p,s,index));assert(savedArPreview({...p,priceGBP:99,newStatus:true,observedAt:'today'},s,index),'Offer/NEW refresh must not rerank an unchanged verified product photograph');for(const changed of[{...p,sku:'7654321'},{...p,variantName:'A changed source product'},{...p,department:'ar-wreath'},{...p,detailEvidence:{...p.detailEvidence,specificationHash:'changed'}},{...p,originalImages:[{url:source,selectedSku:'wrong'}]}])assert.equal(savedArPreview(changed,s,index),null);assert.equal(savedArPreview(p,s,{[source]:{hash:'b'.repeat(64)}}),null);assert.equal(savedArPreview(p,{...s,photoAgreement:{agrees:false}},index),null);assert.equal(savedArPreview(p,{...s,nativeImageEvidence:{...s.nativeImageEvidence,sourcePreviewHash:'changed'}},index),null);console.log('Accepted Argos previews survive offer refreshes only with exact SKU, class, source facts, gallery membership, preview bytes and original-image binding; changed evidence must be reviewed.');

assert.equal(savedArPreview(p,s,{[source]:{hash:sha,sourceWidth:2400,sourceHeight:1800}}),null,'A higher resolution published original invalidates the old native-image binding');
const upgraded={...p,detailEvidence:{...p.detailEvidence,specificationHash:'new-parser-derived-title-height',legacySpecificationHash:p.detailEvidence.specificationHash}};
assert(savedArPreview(upgraded,s,index),'The same current official source passed through the prior parser preserves an accepted exact photo after a dimension-parser upgrade');
assert.equal(savedArPreview({...upgraded,detailEvidence:{...upgraded.detailEvidence,legacySpecificationHash:'changed-actual-official-dimensions'}},s,index),null,'A changed actual source specification must not pass parser compatibility');
assert.equal(savedArPreview({...upgraded,detailEvidence:{...upgraded.detailEvidence,descriptionHash:'changed-description'}},s,index),null,'Parser compatibility never bypasses changed descriptions');

const {writeArCatalogue}=await import('../server/ar-catalogue.mjs');
const {reportProductEvidence}=await import('../server/report-product-evidence.mjs');
const fs=(await import('node:fs/promises')).default;
const os=(await import('node:os')).default;
const path=(await import('node:path')).default;
const approved={...p,departmentIds:['ar-tree'],detailsReady:true,priceGBP:25,inStock:true,
 detailEvidence:{verifiedProductSection:true,selectedSku:p.sku},
 originalCachedImageUrl:'images/ar/exact.jpg',originalImageEvidence:s.nativeImageEvidence,
 previewImage:{sourceUrl:source,sourceWidth:1200,sourceHeight:900},images:[source],specifications:{Height:'120cm'}};
const bad={...approved,sku:'1234568',classificationEvidence:{requiresReview:true},originalImageEvidence:{...approved.originalImageEvidence,selectedSku:'1234568'},originalImages:[{url:source,selectedSku:'1234568'}]};
const observedAt='2026-11-29T00:00:00Z',snapshot={observedAt,collectionComplete:true,baselineReady:true,automaticArrivalChecks:true,pendingDetails:[],sourceProductIds:2,products:[approved,bad]};
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ar-release-reviewed-'));try{
 await assert.rejects(writeArCatalogue(snapshot,{root:dir,accept:true}),/pending for 1 products/);
 const report=await writeArCatalogue(snapshot,{root:dir,accept:true,holdPending:true});
 assert.equal(report.state,'active-with-pending-review');assert.equal(report.displayRecords,1);assert.equal(report.details,2);assert.equal(report.observedAt,observedAt);
 const publicCatalogue=JSON.parse(await fs.readFile(dir+'/catalogue.json'));
 assert.deepEqual(publicCatalogue.photoAcceptance.pending,[bad.sku]);assert.equal(publicCatalogue.products[0].department,'ar-tree');assert.equal(publicCatalogue.products[1].department,null);
 assert(reportProductEvidence({...approved,publicationHeld:['category']},approved,publicCatalogue,{retailerId:'ar'}).reasons.includes('current-product-review-pending'));
 assert.equal(bad.department,'ar-tree');assert.equal(bad.classificationEvidence.requiresReview,true);
 await assert.rejects(writeArCatalogue({...snapshot,products:[approved,approved]},{root:dir,accept:true,holdPending:true}),/Complete current Argos source required/);
}finally{await fs.rm(dir,{recursive:true,force:true});}
console.log('PASS: an existing complete Argos census can publish verified products and preserve pending records while keeping all held products out of category cards and PDFs.');
