import {bqFingerprint} from './bq-products.mjs';
import {createHash} from 'node:crypto';
import {bqAsset} from './bq-images.mjs';
import {normaliseColors} from './appearance.mjs';

// A supplier can attach another colour's photo to an otherwise valid SKU.
// Keep the source listing visible, but do not turn that mismatch into a
// price-labelled image or a supposedly verified new-product report.
export function applyBqSourceImageConflict(product,review,currentImageHash){
  delete product.sourceImageConflict;
  delete product.sourcePhotoQuarantined;
  delete product.titleResolvedConflict;
  const conflict=review?.sourceImageConflict;
  const proof=conflict?.galleryQuarantine,gallery=[...new Set((product.originalImages||[]).map(g=>bqAsset(g.url)))];
  const knownQuarantinedAngle=proof?.state==='all-source-photos-mismatch'&&proof.galleryFingerprint===createHash('sha256').update(JSON.stringify(gallery)).digest('hex')&&proof.images?.length===gallery.length&&new Set(proof.images.map(g=>g.asset)).size===gallery.length&&proof.images.every(g=>gallery.includes(g.asset)&&/^[a-f0-9]{64}$/.test(g.imageHash||''))&&product.originalImageUrl&&proof.images.some(g=>g.asset===bqAsset(product.originalImageUrl)&&g.imageHash===currentImageHash);
  if(conflict&&review.sourceFingerprint===bqFingerprint(product)&&(review.imageHash===currentImageHash||knownQuarantinedAngle)){
    product.sourceImageConflict={...conflict,sourceFingerprint:review.sourceFingerprint,imageHash:currentImageHash};
    if(conflict.galleryQuarantine)product.sourcePhotoQuarantined=true;
    // Older bound reviews recorded the same evidence as prose. Accept the
    // verified title where the disagreement is with the supplier description.
    const note=String(conflict.note||'');
    const titleAndPhotoAgree=/title\s*(?:and|\/)\s*photo agree|标题和原图一致/i.test(note);
    const titleAndSpecsAgree=/title\s*(?:and|\/)\s*specs say|标题及规格为/i.test(note)&&/description says|简介却/i.test(note);
    const descriptionOnly=conflict.kind==='title-description-conflict'||titleAndPhotoAgree||titleAndSpecsAgree;
    if(descriptionOnly&&!conflict.galleryQuarantine){
      const colour=titleAndPhotoAgree||conflict.fields?.includes('colour');
      const size=titleAndSpecsAgree||conflict.fields?.includes('size');
      product.titleResolvedConflict={source:'official-listing-title',colour:Boolean(colour),size:Boolean(size),note:conflict.note};
      if(colour){
        const colours=normaliseColors(product.variantName||product.name||'');
        if(colours.length){
          product.colorValues=colours;
          product.treeColor=colours.join(' / ');
          product.paletteEvidence={...product.paletteEvidence,colours,needsReview:false,method:'title-and-product-photo-over-description'};
        }
      }
    }
  }
}
