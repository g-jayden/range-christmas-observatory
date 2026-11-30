import{springDimensionFacts}from'./spring-dimensions.mjs';
import{springDailyReviewProducts}from'./spring-daily-review-plan.mjs';
import{prepareSpringSavedNativePreviews}from'./spring-local-native-previews.mjs';
import{springSourceText}from'../web/spring-source-facts.mjs';
import{applySpringManufacturerPhotos}from'./spring-manufacturer-photo.mjs';
import{revalidateSpringReviews}from'./spring-review-fingerprint.mjs';
import{applySpringReviewAmendments,boundSpringReviews,springReviewBindings}from'./spring-review-bindings.mjs';
import fs from'node:fs/promises';import{springBodyColourFacts}from'./spring-colours.mjs';import{springReviewExcludes,springReviewedFamilyReferences}from'./spring-review-evidence.mjs';import{catalogueIdentityIndex}from'./catalogue-identities.mjs';import path from'node:path';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
import{SPRING_VERSION,SPRING_DEPARTMENTS,springSourceDecision,springImageDecision,springSpecialDepartment}from'../web/spring-model.mjs';
import {springPhotoFlags} from '../web/spring-photo-policy.mjs';
import {unrelatedProductPhoto} from '../web/sku-source-policy.mjs';
import{exactNativeGalleryMember}from'./native-gallery-identity.mjs';
import{readSpring}from'./update-spring.mjs';import{atomicJson}from'./sync.mjs';import{loadPolicy,detailFingerprint}from'./collection-policy.mjs';import{openCreditBudget}from'./credit-budget.mjs';import{createFirecrawlBrowserReader}from'./firecrawl-browser.mjs';
import{materializeCommittedImage}from'./committed-image-file.mjs';import{optimiseProductPreviews,applyProductPreviews}from'./product-previews.mjs';
import{applySavedSpringPreviewOriginals,bindSpringSavedGalleryNatives}from'./spring-native-preview.mjs';
import{springHumanFrameAudit}from'./spring-human-frame.mjs';
import{bindSpringListingNativeImages}from'./spring-listing-native.mjs';
import{springListingRecoveryCandidates,applySpringListingRecovery}from'./spring-listing-recovery.mjs';
import{applySpringListingEquivalences}from'./spring-listing-equivalence.mjs';
import{prepareSpringHumanPreviews,applyHumanSelectedSpringOriginals,springRejectedNativeFrames}from'./spring-human-previews.mjs';
import{materialFacts}from'./appearance.mjs';
import{pairedSpringPhotoReviews}from'./spring-paired-photo-review.mjs';
const read=async(file,fallback)=>fs.readFile(file,'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return fallback;});
import{SPRING_VISUAL_PROMPTS,SPRING_VISUAL_PROMPT_VERSION,springVisualScores}from'./spring-visual-prompts.mjs';
import{localVisualClassifier as classifier}from'./local-visual-classifier.mjs';
export async function reviewSpring({repair=true}={}){
 const snapshot=await readSpring();if(!snapshot.source?.complete||snapshot.source.expected!==snapshot.products.length)throw Error('Complete official spring root observation required');
 const listingImages=await read('web/spring/image-checkpoint.json',{});const manufacturer=await applySpringManufacturerPhotos(snapshot,{...snapshot.imageAudit?.entries,...listingImages.entries});const {nativeEntries,...manufacturerAudit}=manufacturer;snapshot.manufacturerPhotoAudit=manufacturerAudit;snapshot.imageAudit||={};snapshot.imageAudit.entries={...snapshot.imageAudit.entries,...nativeEntries};snapshot.listingNativeEquivalenceAudit=await applySpringListingEquivalences(snapshot,{...snapshot.imageAudit?.entries,...listingImages.entries});snapshot.listingNativeBindingAudit=bindSpringListingNativeImages(snapshot);
 const humanReviews=await read('web/spring/manual-reviews.json',{products:{}});
 const amendments=await read('web/spring/review-amendments.json',{products:{}});
 const authoredReviews=applySpringReviewAmendments(snapshot,humanReviews,amendments,{...snapshot.imageAudit?.entries,...listingImages.entries});
 const bindings=await read('web/spring/review-bindings.json',{}),bound=boundSpringReviews(snapshot,authoredReviews,bindings);let reviews=bound.reviews;snapshot.reviewBindingAudit=bound.audit;snapshot.reviewRevalidationAudit=revalidateSpringReviews(snapshot,reviews);await atomicJson('web/spring/review-bindings.json',springReviewBindings(snapshot,authoredReviews,reviews));const candidates=snapshot.products.filter(p=>springSourceDecision(p).disposition!=='exclude'&&!springReviewExcludes(p,reviews.products[p.sku]));
 const dailyWork=new Set(springDailyReviewProducts(snapshot,{amendmentSkus:Object.keys(amendments.products||{})}).map(p=>p.sku)),imageCandidates=candidates.filter(p=>dailyWork.has(p.sku));
 console.log(JSON.stringify({phase:'spring-local-image-work-plan',inventoryProducts:snapshot.products.length,botanicalCandidates:candidates.length,imageProducts:imageCandidates.length,mode:process.env.SPRING_MODE||'all',sourceRequests:0,firecrawlCredits:0}));
 const pairReviewedOriginals=async()=>{const saved=await read('web/spring/image-checkpoint.json',{}),paired=await pairedSpringPhotoReviews(imageCandidates,reviews,{...snapshot.imageAudit?.entries,...saved.entries});reviews=paired.reviews;snapshot.humanPairedOriginalAudit=paired.audit;};
 const selectHumanOriginals=async()=>{const saved=await read('web/spring/image-checkpoint.json',{});return applyHumanSelectedSpringOriginals(imageCandidates,reviews,{...snapshot.imageAudit?.entries,...saved.entries});};let reader,budget;
 try{if(repair){const policy={...await loadPolicy(),maxRunSeconds:18000,repairImagesOnly:true,preferNativePreviewAssets:true,imageCheckpoint:'web/spring/image-checkpoint.json',imageBatchProbe:false};budget=await openCreditBudget(policy);reader=await createFirecrawlBrowserReader({policy,budget});
   // Only URLs proven by this exact SKU gallery are eligible. No resize URL
   // guessing, generative enhancement or enlargement of low-resolution files.
   for(const p of imageCandidates){const review=reviews.products[p.sku],selected=review?.disposition==='include'&&review.wholeProductFrame===true&&review.sourceContentHash===p.detailEvidence?.sourceContentHash&&review.imageHash&&review.reviewArtifact?review.selectedNativeSourceUrl:null;const gallery=p.originalImages?.filter(g=>exactNativeGalleryMember(p,g)&&(g.variantId==null||String(g.variantId)===String(p.variantId)))||[],g=gallery.find(g=>g.url===selected)||gallery.find(g=>g.url===p.originalImageUrl);if(g)p.variantImageUrl=g.url;}
   const candidateSkus=new Set(imageCandidates.map(p=>p.sku)),listingCandidates=springListingRecoveryCandidates(snapshot).filter(p=>candidateSkus.has(p.sku));if(listingCandidates.length){const audit=await reader.auditImages(listingCandidates,snapshot.imageAudit||{},{bodyBatchSize:80});snapshot.listingImageRecoveryAudit=applySpringListingRecovery(snapshot,listingCandidates,audit);snapshot.imageAudit={...snapshot.imageAudit,entries:{...snapshot.imageAudit?.entries,...audit.entries}};console.log(JSON.stringify({phase:'spring-exact-listing-original-recovery',...snapshot.listingImageRecoveryAudit}));}
   snapshot.imageAudit=await reader.auditImages(imageCandidates,snapshot.imageAudit||{},{bodyBatchSize:80});
   for(const p of imageCandidates){const e=p.imageCacheEvidence;if(e&&p.originalImages?.some(g=>g.url===e.sourceUrl&&exactNativeGalleryMember(p,g))){p.originalImageUrl=e.sourceUrl;p.originalCachedImageUrl=p.cachedImageUrl;p.originalImageEvidence={...e};}}
   await pairReviewedOriginals();snapshot.humanSelectedOriginalAudit=await selectHumanOriginals();const human=await prepareSpringHumanPreviews(imageCandidates,reviews),needsPreview=imageCandidates.filter(p=>!human.prepared.has(p.sku));snapshot.humanPreviewAudit={prepared:human.prepared.size,sourceRequests:0,firecrawlCredits:0};
   snapshot.localNativeComparisonAudit=await prepareSpringSavedNativePreviews(needsPreview,snapshot.imageAudit.entries);snapshot.previewAudit=await optimiseProductPreviews(needsPreview,{reader,maxCandidates:Infinity,nativeGalleryOnly:true,batchSize:160,rejectedFrames:springRejectedNativeFrames(needsPreview,reviews)});await applyProductPreviews(needsPreview);
   // Preserve the native bytes of the chosen whole-product preview for PDFs
   // and the annotated long-press image, independently of the small card WebP.
   const selected=needsPreview.filter(p=>p.previewImage?.sourceUrl&&p.originalImages?.some(g=>g.url===p.previewImage.sourceUrl&&exactNativeGalleryMember(p,g))).map(p=>({...p,variantImageUrl:p.previewImage.sourceUrl}));if(selected.length){const a=await reader.auditImages(selected,snapshot.imageAudit,{bodyBatchSize:80});const by=new Map(selected.map(p=>[p.sku,p]));for(const p of imageCandidates){const s=by.get(p.sku);if(s?.imageCacheEvidence){p.originalCachedImageUrl=s.cachedImageUrl;p.originalImageUrl=s.variantImageUrl;p.originalImageEvidence={...s.imageCacheEvidence};}}snapshot.imageAudit.entries={...snapshot.imageAudit.entries,...a.entries};}
   await reader.close();const native=reader.metrics();await budget.settle({credits:native.firecrawlCredits,receipt:native.receipt,report:{mode:'range-spring-native-photos',native}});snapshot.photoCollectionAudit={native};
  }else{await pairReviewedOriginals();snapshot.humanSelectedOriginalAudit=await selectHumanOriginals();const human=await prepareSpringHumanPreviews(imageCandidates,reviews),needsPreview=imageCandidates.filter(p=>!human.prepared.has(p.sku));snapshot.humanPreviewAudit={prepared:human.prepared.size,sourceRequests:0,firecrawlCredits:0};const saved=await read('web/spring/image-checkpoint.json',{});snapshot.localNativeComparisonAudit=await prepareSpringSavedNativePreviews(needsPreview,{...snapshot.imageAudit?.entries,...saved.entries});snapshot.previewAudit=await optimiseProductPreviews(needsPreview,{maxCandidates:Infinity,nativeGalleryOnly:true,rejectedFrames:springRejectedNativeFrames(needsPreview,reviews)});await applyProductPreviews(needsPreview);}
  const savedImages=await read('web/spring/image-checkpoint.json',{});snapshot.savedPreviewOriginalAudit=await applySavedSpringPreviewOriginals(imageCandidates,{...snapshot.imageAudit?.entries,...savedImages.entries});snapshot.savedGalleryNativeAudit=bindSpringSavedGalleryNatives(candidates,{...snapshot.imageAudit?.entries,...savedImages.entries});
  const cache=await read('web/spring/visual-cache.json',{version:SPRING_VERSION,entries:{}}),files=[];
  for(const p of imageCandidates){const hash=p.originalImageEvidence?.sha256||p.imageCacheEvidence?.sha256,file=p.originalCachedImageUrl||p.cachedImageUrl;if(!hash||!file)continue;try{await materializeCommittedImage(file,hash);files.push({p,hash,file:path.resolve('web',file)});}catch(e){p.imageIssue={error:e.message};}}
  const queue=files.filter(i=>!cache.entries[i.hash]||cache.entries[i.hash].version!==SPRING_VERSION||cache.entries[i.hash].promptVersion!==SPRING_VISUAL_PROMPT_VERSION),model=queue.length?await classifier():null;
  for(let start=0;start<queue.length;start+=12){const batch=queue.slice(start,start+12),results=await model(batch.map(i=>i.file),SPRING_VISUAL_PROMPTS);
   for(let i=0;i<batch.length;i++)cache.entries[batch[i].hash]={version:SPRING_VERSION,promptVersion:SPRING_VISUAL_PROMPT_VERSION,imageHash:batch[i].hash,model:'Xenova/clip-vit-base-patch32-q8',...springVisualScores(results[i]),checkedAt:new Date().toISOString()};
   if(start%120===0||start+12>=queue.length){await atomicJson('web/spring/visual-cache.json',cache);console.log(JSON.stringify({phase:'local-spring-source-photo-review',analysed:Math.min(start+12,queue.length),total:queue.length,reused:files.length-queue.length,firecrawlCredits:0}));}
  }
  const included=[],excluded=[],pending=[];
  for(const p of snapshot.products){const hash=p.originalImageEvidence?.sha256||p.imageCacheEvidence?.sha256,visual=cache.entries[hash],photoUrl=p.originalImageEvidence?.sourceUrl||p.imageCacheEvidence?.sourceUrl;p.springNativePhotoVerified=Boolean(p.originalImages?.some(g=>g.url===photoUrl&&exactNativeGalleryMember(p,g)));let decision=springImageDecision(p,visual);const manual=reviews.products[p.sku];
   const listingBound=springReviewExcludes(p,manual);const manualBound=manual?.disposition==='exclude'?listingBound:(p.detailsReady&&p.springNativePhotoVerified&&manual?.imageHash===hash&&manual.sourceContentHash===p.detailEvidence?.sourceContentHash);
   const humanFrame=springHumanFrameAudit(p,manual);
   const partialEnough=decision.photoEvidence?.kind==='identifiable-partial'&&manual?.disposition==='review'&&
    /close-up|cropp|partially obscured|stem ends|whole-product|whole plant|full-product/i.test(manual.reason||'')&&
    !/unrelated|different.*variant|logo|disagree|conflict|ambiguous|only.*(?:pot|planter)/i.test(manual.reason||'');
   if(manual&&manualBound&&!partialEnough&&['include','exclude','review'].includes(manual.disposition)&&manual.reason){decision={...decision,...manual,method:'human-source-description-and-native-photo-review'};}
   if(humanFrame){
    p.previewAudit=humanFrame;
    decision={...decision,...manual,method:'human-source-description-and-native-photo-review',
     photoEvidence:{kind:manual.identifiablePartialFrame?'identifiable-partial':'recognisable-botanical',imageHash:hash,method:humanFrame.method},
     sourceDetailMode:manual.listingPhotoOnly?'listing-photo-and-price':undefined};
   }
   if(unrelatedProductPhoto(p))decision={...decision,disposition:'exclude',reason:'unrelated-product-photo'};
   const partial=decision.photoEvidence?.kind==='identifiable-partial';
   const mismatchedPreview=(p.previewImage?.originalSha256&&p.previewImage.originalSha256!==p.originalImageEvidence?.sha256)||
    (p.previewImage?.sourceUrl&&p.previewImage.sourceUrl!==p.originalImageEvidence?.sourceUrl);
   if(decision.disposition==='include'&&mismatchedPreview){
    if(partial&&p.originalCachedImageUrl){
     delete p.previewImage;
     p.cachedImageUrl=p.originalCachedImageUrl;
    }else decision={...decision,disposition:'review',reason:'selected-preview-native-original-not-verified'};
   }
   const unacceptable=springPhotoFlags(p).some(i=>['logo','diagram','packaging','banner','watermark-only'].includes(i)||!partial&&['detail','cropped'].includes(i));
   if(decision.disposition==='include'&&(unacceptable||!partial&&!['kept','selected'].includes(p.previewAudit?.status)))
    decision={...decision,disposition:'review',reason:'recognisable-exact-product-photo-required'};
   if(decision.disposition==='include'){
    const physicalForm=humanFrame?manual.formDepartment||manual.department:decision.formDepartment||decision.department;
    const photoFacts=manualBound||humanFrame?manual.photoFacts:null;
    if(photoFacts?.imageHash===hash&&photoFacts?.sourceContentHash===(p.detailEvidence?.sourceContentHash||null)){
     const {speciesZh,speciesEn,quantity,completeSetVisible}=photoFacts;
     p.springPhotoFacts={
      ...(typeof speciesZh==='string'&&/^[\p{Script=Han}／、· -]{1,40}$/u.test(speciesZh)&&typeof speciesEn==='string'&&/^[a-z][a-z .'-]{1,60}$/i.test(speciesEn)?{speciesZh,speciesEn}:{}),
      ...(completeSetVisible===true&&Number.isInteger(quantity)&&quantity>0?{quantity}:{})
     };
    }else delete p.springPhotoFacts;
    decision.department=springSpecialDepartment(p,humanFrame?manual.department:decision.department);
    if(decision.sourceDetailMode)p.sourceDetailMode=decision.sourceDetailMode;
    else delete p.sourceDetailMode;
    if(!decision.sourceDetailMode){
     const facts=springDimensionFacts(p,physicalForm,{products:snapshot.products,review:manualBound?manual:null});
     p.springDimensionAudit={status:facts.status,...facts.audit};p.dimensions=facts.dimensions;
     if(facts.status==='unresolved')p.titleResolvedConflict={source:'official-listing-title',size:true,note:'The recorded size disagreement uses the exact listing title in product views.'};
     else if(p.titleResolvedConflict?.size)delete p.titleResolvedConflict;
    }
   }
   p.springAudit={version:SPRING_VERSION,...decision,visual:undefined,imageHash:hash||null,sourceContentHash:p.detailEvidence?.sourceContentHash||null,checkedAt:new Date().toISOString()};
   if(decision.disposition==='include'){const material=materialFacts(p.specifications||{},springSourceText(p));p.material=material.label;p.materialEvidence=material;const originalGallery=p.originalImages?.filter(g=>exactNativeGalleryMember(p,g))||[],nativeUrls=new Set(originalGallery.map(g=>g.url)),thumbUrls=new Set(originalGallery.map(g=>g.thumbnail));p.sourceFamilyReferenceImages=[...new Set(p.images||[])].filter(u=>!nativeUrls.has(u)&&!thumbUrls.has(u)).map(url=>({url,reason:'官网同系列参考图；不作为此 SKU 的商品原图 · Source family reference, not this SKU native photo'}));p.sourceFamilyReferenceImages.push(...springReviewedFamilyReferences(p,manual));delete p.style;p.department=decision.department;p.departmentIds=[decision.department];p.classificationEvidence={id:decision.department,method:'exact-SKU-description-and-local-image-season-audit',requiresReview:false};
    p.paletteEvidence=springBodyColourFacts(p,visual);if((manualBound||humanFrame)&&manual?.disposition==='include'&&Array.isArray(manual.colours)&&manual.colours.length)p.paletteEvidence={...p.paletteEvidence,colours:manual.colours,method:'human-source-description-and-exact-native-photo-colour-review',reviewed:true};p.colorValues=p.paletteEvidence.colours;p.treeColor=p.colorValues?.join(' / ')||'颜色待核验';
    if(!p.originalImageEvidence&&p.imageCacheEvidence){p.originalCachedImageUrl=p.cachedImageUrl;p.originalImageUrl=p.imageCacheEvidence.sourceUrl;p.originalImageEvidence={...p.imageCacheEvidence};}included.push(p);
   }else if(decision.disposition==='exclude')excluded.push({sku:p.sku,name:p.variantName,reason:decision.reason,evidence:decision.evidence});else pending.push({sku:p.sku,name:p.variantName,reason:decision.reason,candidate:decision.department,sourceUrl:p.sourceUrl,imageHash:hash,visual});
  }
  const identityReviews=await read('web/catalogue-identity-reviews.json',{}),identity=catalogueIdentityIndex(included,{reviews:identityReviews}),bySku=new Map(included.map(p=>[p.sku,p]));for(const [key,canonicalSku]of Object.entries(identity.canonical)){const sku=key.split(':')[1],canonical=bySku.get(canonicalSku);if(canonical)canonical.aliasSkus=[...new Set([...(canonical.aliasSkus||[]),sku])];}const unique=included.filter(p=>!identity.canonical['the-range:'+p.sku]);
  const revision=createHash('sha256').update(JSON.stringify(unique)).digest('hex'),catalogue={version:SPRING_VERSION,retailerId:'the-range',collectionId:'spring',observedAt:snapshot.observedAt,revision,products:unique,source:snapshot.source,sourceAudits:[snapshot.source],baselineReady:snapshot.baselineReady,collectionComplete:snapshot.source.complete,ready:pending.length===0,automaticArrivalChecks:true};
  await atomicJson('web/spring/source.json',snapshot);await atomicJson('web/spring/candidate-catalogue.json',catalogue);if(catalogue.ready)await atomicJson('web/spring/catalogue.json',catalogue);await atomicJson('web/spring/review.json',{version:SPRING_VERSION,observedAt:snapshot.observedAt,totalSourceSkus:snapshot.products.length,included:included.length,displayedUnique:unique.length,aliases:identity.canonical,excluded,pending,counts:Object.fromEntries(SPRING_DEPARTMENTS.map(d=>[d.id,unique.filter(p=>p.department===d.id).length]))});
  await atomicJson('web/spring/status.json',{observedAt:snapshot.observedAt,revision,totalSourceSkus:snapshot.products.length,products:unique.length,rawIncluded:included.length,exactDuplicateOffers:included.length-unique.length,excluded:excluded.length,reviewPending:pending.length,ready:!pending.length,photoCoverage:unique.filter(p=>p.originalImageEvidence?.sha256).length,collection:snapshot.collectionAudit?.native,photos:snapshot.photoCollectionAudit?.native});console.log(JSON.stringify({phase:'spring-classified',products:unique.length,rawIncluded:included.length,exactDuplicateOffers:included.length-unique.length,excluded:excluded.length,pending:pending.length}));return catalogue;
 }catch(e){await atomicJson('web/spring/source.json',snapshot);await reader?.close().catch(()=>{});if(budget){const n=reader?.metrics()||{};await budget.settle({credits:n.firecrawlCredits||0,receipt:n.receipt,report:{mode:'range-spring-photo-review',error:e.message,native:n}});}throw e;}finally{await reader?.close();}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fileURLToPath(new URL('file://'+process.argv[1])))await reviewSpring({repair:process.env.SPRING_LOCAL_ONLY!=='1'});
