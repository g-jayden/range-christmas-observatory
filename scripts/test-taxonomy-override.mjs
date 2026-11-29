import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reviewedTaxonomyOverride} from '../server/taxonomy-override.mjs';
import {objectMemberships} from '../web/taxonomy.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const p={sku:'123',variantName:'Generic Root Wreath',sourceDescription:'A year-round rustic accent.',detailEvidence:{selectedSku:'123',verifiedProductSection:true,sourceContentHash:hash('official exact SKU page')}};
const o={title:p.variantName,disposition:'exclude'};
assert.equal(reviewedTaxonomyOverride(p,o),null,'Two absent image hashes are not image evidence');
const description={...o,evidenceMode:'exact-source-description',detailHash:p.detailEvidence.sourceContentHash,descriptionHash:hash(p.sourceDescription)};
assert.equal(reviewedTaxonomyOverride(p,description),'source-description-and-exact-SKU-reviewed');
for(const changed of [{...p,sku:'456'},{...p,sourceDescription:'A Christmas wreath.'},{...p,detailEvidence:{...p.detailEvidence,sourceContentHash:hash('updated source')}},{...p,detailEvidence:{...p.detailEvidence,verifiedProductSection:false}}])assert.equal(reviewedTaxonomyOverride(changed,description),null,'An exclusion must expire when exact source evidence changes');
assert.equal(reviewedTaxonomyOverride(p,{...description,disposition:'include'}),null);
assert.equal(reviewedTaxonomyOverride(p,{...description,object:{id:'wreath'}}),null,'Description-only exclusions cannot supply an image-backed object review');
const imageHash=hash('exact product image');
assert.equal(reviewedTaxonomyOverride({...p,imageCacheEvidence:{sha256:imageHash}},{...o,imageHash}),'source-image-and-exact-SKU-reviewed');
assert.equal(reviewedTaxonomyOverride({...p,imageCacheEvidence:{sha256:hash('new photo')}},{...o,imageHash}),null);
console.log('PASS: image review requires a real matching SHA; description-only exclusion requires unchanged exact SKU, verified page and description, and cannot admit or classify products.');

const original='https://www.therange.co.uk/media/1/5/diagram.jpg',diagramHash=hash('original native diagram');
const sourceUrl='https://www.therange.co.uk/p/flat-tree-light/m6699667';
const source={htmlVerified:true,selectedSku:'123',variantId:'456',variantSkus:['123'],offerSkus:['123'],sourceUrl,text:'Wall-mounting Christmas tree light (1.4m)'};
const light={...p,variantId:'456',kind:'tree',variantName:'Flat Tree Light 150cm',imageCacheEvidence:{sha256:imageHash},
 detailEvidence:{...p.detailEvidence,exactVariantSource:{selectedSku:'123',variantId:'456',singleSkuPageInformation:source}},
 originalImages:[{url:original,nativeSha256:diagramHash,sourceWidth:1500,sourceHeight:1500,selectedSku:'123',variantId:'456'}]};
const reviewed={title:light.variantName,imageHash,object:{id:'lights',subtype:'wall-mounted-tree-silhouette'},
 displayImage:{dimensionEvidence:{sourceUrl,descriptionSha256:hash(source.text),imageUrl:original,imageSha256:diagramHash,width:1500,height:1500}}};
assert.equal(reviewedTaxonomyOverride(light,reviewed),'source-image-and-exact-SKU-reviewed');
assert.deepEqual(objectMemberships(light,reviewed.object),['lights','indoor-lights']);
for(const edit of [p=>p.detailEvidence.exactVariantSource.singleSkuPageInformation.text='Another size',
 p=>p.detailEvidence.exactVariantSource.singleSkuPageInformation.offerSkus.push('999'),
 p=>p.originalImages[0].nativeSha256=hash('replacement'),p=>p.originalImages[0].selectedSku='999']){
 const changed=structuredClone(light);edit(changed);assert.equal(reviewedTaxonomyOverride(changed,reviewed),null);
}
