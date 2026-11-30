import {knownForeignProductPhoto} from './bq-foreign-photo-model.mjs';

export function hasExactProductDetail(product){
 const detail=product.detailEvidence;
 return product.detailsReady!==false&&detail?.verifiedProductSection===true&&String(detail.selectedSku)===String(product.sku);
}

export function listingPhotoAndPriceOnly(product){
 return product.sourceDetailMode==='listing-photo-and-price'||
  !hasExactProductDetail(product)&&(product.detailsReady===false||Boolean(product.detailIssue));
}

function hasBoundConflictPhoto(product,conflict){
 const digest=/^[a-f0-9]{64}$/;
 return digest.test(conflict?.sourceFingerprint||'')&&digest.test(conflict?.imageHash||'')&&
  (!product.previewImage?.sha256||product.previewImage.sha256===conflict.imageHash);
}

export function listingTitleResolution(product){
 if(unrelatedProductPhoto(product))return null;
 if(product.titleResolvedConflict?.source==='official-listing-title')return product.titleResolvedConflict;
 const conflict=product.sourceImageConflict;
 if(!hasBoundConflictPhoto(product,conflict)||conflict.galleryQuarantine)return null;
 const {kind,fields=[],note=''}=conflict;
 const legacy=kind==='official-source-facts-disagree';
 const typed=kind==='title-description-conflict';
 const colour=typed&&fields.includes('colour')||
  legacy&&(/title\s*(?:and|\/)\s*photo agree|标题和原图一致/i.test(note))&&/description says|简介误写/i.test(note);
 const size=typed&&fields.includes('size')||
  legacy&&(/title\s*(?:and|\/)\s*specs say|标题及规格为/i.test(note))&&/description says|简介却/i.test(note);
 return colour||size?{source:'official-listing-title',colour,size,note}:null;
}

// A colour disagreement belongs to the offered product. A gallery proved to
// show another physical product is excluded from browsing and reports.
export function unrelatedProductPhoto(product){
 const conflict=product.sourceImageConflict;
 return product.sourcePhotoQuarantined===true||
  conflict?.galleryQuarantine?.state==='all-source-photos-mismatch'||
  conflict?.type==='official-title-photo-colour-conflict'&&Boolean(conflict.otherSourceSku)&&
   String(conflict.otherSourceSku)!==String(product.sku)&&hasBoundConflictPhoto(product,conflict)||
  ['known-unrelated-official-photo-cluster','known-unrelated-selected-photo','unrelated-product-gallery'].includes(conflict?.kind)||
  knownForeignProductPhoto(product);
}
