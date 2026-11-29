import {knownForeignProductPhoto} from './bq-foreign-photo-model.mjs';

export function hasExactProductDetail(product){
 const detail=product.detailEvidence;
 return product.detailsReady!==false&&detail?.verifiedProductSection===true&&String(detail.selectedSku)===String(product.sku);
}

export function listingPhotoAndPriceOnly(product){
 return product.sourceDetailMode==='listing-photo-and-price'||
  !hasExactProductDetail(product)&&(product.detailsReady===false||Boolean(product.detailIssue));
}

// A colour disagreement belongs to the offered product. A gallery proved to
// show another physical product is excluded from browsing and reports.
export function unrelatedProductPhoto(product){
 const conflict=product.sourceImageConflict;
 return product.sourcePhotoQuarantined===true||
  conflict?.galleryQuarantine?.state==='all-source-photos-mismatch'||
  ['known-unrelated-official-photo-cluster','known-unrelated-selected-photo','unrelated-product-gallery'].includes(conflict?.kind)||
  knownForeignProductPhoto(product);
}
