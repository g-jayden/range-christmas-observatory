import assert from'node:assert/strict';
import{boundSpringReviews,springReviewBindings,effectiveSpringReviews}from'../server/spring-review-bindings.mjs';
import{revalidateSpringReviews,springReviewFingerprint}from'../server/spring-review-fingerprint.mjs';
const p={sku:'1',variantId:'2',detailsReady:true,sourceUrl:'https://www.therange.co.uk/a/#1',variantName:'Pink blossom',sourceDescription:'Pink spring flowers',specifications:{Height:'40cm'},originalImages:[{url:'https://www.therange.co.uk/media/full.jpg',selectedSku:'1',variantId:'2'}],detailEvidence:{verifiedProductSection:true,selectedSku:'1',sourceContentHash:'old'}};
const source={observedAt:'2026-11-24T06:01:25Z',products:[p]},authored={products:{1:{disposition:'include',reason:'Viewed the complete exact product',reviewArtifact:'human-sheet',imageHash:'human-image',sourceContentHash:'old'}}},before=JSON.stringify(authored);
const effective=boundSpringReviews(source,authored).reviews;revalidateSpringReviews(source,effective);const bindings=springReviewBindings(source,authored,effective);assert.equal(JSON.stringify(authored),before,'Collection cannot mutate human records');
const fresh=structuredClone(source);fresh.products[0].priceGBP=99;fresh.products[0].detailEvidence.sourceContentHash='new';const bound=boundSpringReviews(fresh,authored,bindings);assert.equal(bound.audit.applied,1);assert.equal(revalidateSpringReviews(fresh,bound.reviews).revalidated,1);assert.equal(bound.reviews.products[1].sourceContentHash,'new');assert.equal(bound.reviews.products[1].imageHash,'human-image');assert.equal(JSON.stringify(authored),before);
const changedHuman=structuredClone(authored);changedHuman.products[1].reason='New human correction';changedHuman.products[1].disposition='review';assert.equal(boundSpringReviews(fresh,changedHuman,bindings).audit.applied,0,'Concurrent human edits invalidate the old machine binding');
const changedFacts=structuredClone(fresh);changedFacts.products[0].specifications.Height='80cm';assert.equal(boundSpringReviews(changedFacts,authored,bindings).audit.applied,0,'A real size change cannot reuse a binding');
const forged=structuredClone(bindings);forged.products[1].imageHash='wrong-image';forged.products[1].disposition='exclude';assert.equal(boundSpringReviews(fresh,authored,forged).reviews.products[1].imageHash,'human-image');assert.equal(boundSpringReviews(fresh,authored,forged).reviews.products[1].disposition,'include','Bindings cannot replace human decisions or image identities');
assert.equal(bindings.products[1].sourceFactsFingerprint,springReviewFingerprint(p));console.log('PASS: machine source bindings preserve human files, survive metadata refresh, reject changed human decisions or facts and cannot override image identity or disposition.');
const archive=effectiveSpringReviews(fresh,authored,bindings);assert.equal(archive.reviews.products[1].sourceContentHash,'new');assert.equal(JSON.stringify(authored),before);assert.equal(archive.reviews.products[1].imageHash,'human-image');assert.equal(effectiveSpringReviews(changedFacts,authored,bindings).reviews.products[1].sourceContentHash,'old');assert.equal(effectiveSpringReviews(fresh,changedHuman,bindings).reviews.products[1].disposition,'review');console.log('PASS: the pre-review archive restore can reuse unchanged exact factual/native bindings after a price refresh, without changing human authority or accepting changed facts.');

const aliasSource=structuredClone(source),offer=aliasSource.products[0],picture=offer.originalImages[0].url;
Object.assign(offer,{id:'912',productCode:'M1234',name:'First family label',brand:'Example',originalImageEvidence:{sha256:'human-image',sourceUrl:picture}});
offer.detailEvidence.exactVariantSource={selectedSku:offer.sku,variantId:offer.variantId,sourceUrl:offer.sourceUrl,sha256:'a'.repeat(64),description:'Complete exact pink blossom',features:[]};
const aliasAuth=structuredClone(authored);aliasAuth.products[1].wholeProductFrame=true;
const oldEvidence=effectiveSpringReviews(aliasSource,aliasAuth).reviews;
const aliasBindings=springReviewBindings(aliasSource,aliasAuth,oldEvidence);
const moved=structuredClone(aliasSource),changed=moved.products[0];
changed.name='Other family label';changed.sourceUrl='https://www.therange.co.uk/new-alias/#1';changed.sourceDescription='Changed family description';
changed.detailEvidence.sourceContentHash='new-alias';changed.detailEvidence.exactVariantSource.sourceUrl=changed.sourceUrl;
assert.equal(effectiveSpringReviews(moved,aliasAuth,aliasBindings).reviews.products[1].sourceContentHash,'new-alias');
for(const mutate of [
 p=>p.specifications.Height='90cm',
 p=>p.detailEvidence.exactVariantSource.description='Different SKU contents',
 p=>p.originalImageEvidence.sha256='other-image',
 p=>p.originalImages.push({url:'https://www.therange.co.uk/media/other.jpg',selectedSku:p.sku,variantId:p.variantId}),
 p=>p.productCode='M4321'
]){
 const changedOffer=structuredClone(moved);mutate(changedOffer.products[0]);
 assert.equal(effectiveSpringReviews(changedOffer,aliasAuth,aliasBindings).reviews.products[1].sourceContentHash,'old');
}
console.log('PASS: a family page rename preserves the exact reviewed offer only while specifications, source text, gallery and native pixels agree.');
