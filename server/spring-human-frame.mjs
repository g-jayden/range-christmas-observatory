import {exactNativeGalleryMember} from './native-gallery-identity.mjs';
import {springListingOfferFingerprint} from './spring-review-fingerprint.mjs';

export function springReviewedFrameMatches(p,review,url,hash){
 if(review?.disposition!=='include'||review.wholeProductFrame!==true&&review.identifiablePartialFrame!==true||!review.reviewArtifact||!review.reason||
    !/^[a-f0-9]{64}$/.test(hash||'')||review.imageHash!==hash||review.selectedNativeSourceUrl&&review.selectedNativeSourceUrl!==url)return false;
 const member=p.originalImages?.find(g=>g.url===url&&exactNativeGalleryMember(p,g)&&(g.variantId==null||String(g.variantId)===String(p.variantId)));
 if(!member)return false;
 if(review.listingPhotoOnly===true)return member.listingEvidence?.listingOnly===true&&member.listingEvidence.sha256===hash&&
  review.sourceFactsFingerprint===springListingOfferFingerprint(p);
 return p.detailsReady===true&&p.detailEvidence?.verifiedProductSection===true&&String(p.detailEvidence.selectedSku)===String(p.sku)&&
  review.sourceContentHash===p.detailEvidence.sourceContentHash;
}

// A human inspection can correct a heuristic full-frame false negative, but
// only for the exact saved original and description that were inspected.
export function springHumanFrameAudit(p,review){
 const native=p.originalImageEvidence;
 if(!springReviewedFrameMatches(p,review,native?.sourceUrl,native?.sha256))return null;
 if(p.previewImage?.sourceUrl&&p.previewImage.sourceUrl!==native.sourceUrl)return null;
 if(p.previewImage?.originalSha256&&p.previewImage.originalSha256!==native.sha256)return null;
 const partial=review.identifiablePartialFrame===true;
 return{...p.previewAudit,status:'kept',issues:partial?['detail']:[],method:partial?'human-exact-native-identifiable-partial-frame':review.nativeEquivalence?'human-inspected-thumbnail-and-pixel-verified-native-pair':'human-exact-native-whole-product-frame',automatedAudit:p.previewAudit?.automatedAudit||{status:p.previewAudit?.status,issues:p.previewAudit?.issues||[]},humanReview:{imageHash:review.imageHash,sourceContentHash:review.sourceContentHash,artifact:review.reviewArtifact,reviewedAt:review.reviewedAt,...(review.nativeEquivalence?{originalInspectedImageHash:review.nativeEquivalence.reviewedThumbnailHash,nativeEquivalence:review.nativeEquivalence}:{} )}};
}
