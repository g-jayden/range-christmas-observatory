import {createHash} from 'node:crypto';
import {productBody,productDescription} from '../web/taxonomy.mjs';

const digest=value=>createHash('sha256').update(value).digest('hex');
const sha=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

export function matchesReviewedDimensionEvidence(product,evidence){
 const sku=String(product.sku),variantId=String(product.variantId);
 const detail=product.detailEvidence,variant=detail?.exactVariantSource,source=variant?.singleSkuPageInformation;
 if(detail?.verifiedProductSection!==true||source?.htmlVerified!==true)return false;
 if([detail.selectedSku,variant.selectedSku,source.selectedSku].some(id=>String(id)!==sku))return false;
 if([variant.variantId,source.variantId].some(id=>String(id)!==variantId)||source.sourceUrl!==evidence.sourceUrl)return false;
 if([source.variantSkus,source.offerSkus].some(list=>list?.length!==1||String(list[0])!==sku))return false;
 if(typeof source.text!=='string'||!sha(evidence.descriptionSha256)||digest(source.text)!==evidence.descriptionSha256)return false;
 const diagram=product.originalImages?.find(g=>g.url===evidence.imageUrl&&String(g.selectedSku)===sku&&String(g.variantId)===variantId);
 return Boolean(diagram&&sha(evidence.imageSha256)&&diagram.nativeSha256===evidence.imageSha256&&
  diagram.sourceWidth===evidence.width&&diagram.sourceHeight===evidence.height);
}

// A missing photograph must never count as a matching image. Description-only
// review can exclude an out-of-scope SKU, but cannot establish a product class.
export function reviewedTaxonomyOverride(product,override){
 if(!override||override.title!==productBody(product))return null;
 const dimensions=override.displayImage?.dimensionEvidence;
 if(dimensions&&!matchesReviewedDimensionEvidence(product,dimensions))return null;
 if(sha(override.imageHash)&&override.imageHash===product.imageCacheEvidence?.sha256)return 'source-image-and-exact-SKU-reviewed';
 const detail=product.detailEvidence;
 if(override.disposition==='exclude'&&!override.object&&!override.treeStyle&&override.evidenceMode==='exact-source-description'&&sha(override.detailHash)&&override.detailHash===detail?.sourceContentHash&&detail.verifiedProductSection&&String(detail.selectedSku)===String(product.sku)&&sha(override.descriptionHash)&&override.descriptionHash===digest(productDescription(product)))return 'source-description-and-exact-SKU-reviewed';
 return null;
}
