import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {collectDuSpring} from '../server/du-spring-source.mjs';
import {duBotanicalProducts,botanicalHash,useBotanicalTitleMeasurement} from '../server/du-botanical-products.mjs';
import {BOTANICAL_VISUAL_VERSION,analyseDuBotanical} from '../server/du-botanical-visual.mjs';
import {DU_BOTANICAL_POLICY,PALETTE_REFERENCES,duBotanicalText,duBotanicalPhotoDecision,botanicalColours} from '../server/du-botanical-policy.mjs';
import {RETAILER_BOTANICAL_DEPARTMENTS,retailerBotanicalRoot} from '../web/du-botanical-model.mjs';
import {readBmBotanicalSource} from '../server/bm-botanical-run.mjs';
import {bmBotanicalProducts} from '../server/bm-botanical-products.mjs';
import {asdaBotanicalProducts,asdaPreviouslyExcludedOffer} from '../server/asda-botanical-products.mjs';
import {asdaAsset,asdaImageProperties,recoverAsdaNativeTiles} from '../server/asda-native-tiles.mjs';
import {atomicJson} from '../server/sync.mjs';
import {arBotanicalProduct} from '../server/ar-botanical-products.mjs';
import {readArBotanicalImage} from '../server/ar-botanical-image.mjs';
import {bindArListingPhotoReview} from '../server/ar-botanical-photo-review.mjs';

const bm=process.argv.includes('--bm'),asda=process.argv.includes('--asda'),ar=process.argv.includes('--ar');
const retailerId=bm?'bm':asda?'asda':ar?'ar':'du',retailer=bm?'B&M':asda?'ASDA · George':ar?'Argos':'Dunelm',archiveGallery=bm||asda||ar;
const departments=RETAILER_BOTANICAL_DEPARTMENTS.filter(d=>d.retailerId===retailerId);
const root='web/'+retailerBotanicalRoot(retailerId),library='images/'+retailerId,work='runtime/'+retailerId+'-botanical';
const scheduled=process.argv.includes('--scheduled')||retailerId==='du'&&process.env.DU_BOTANICAL_SCHEDULED==='true';
const origin=bm?'https://cdn.bmstores.co.uk':asda?'https://asda.scene7.com':ar?'https://media.4rgos.it':'https://images.dunelm.com';
const read=(file,fallback)=>fs.readFile(file,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return fallback;throw e;});
await Promise.all([root,'web/'+library,work].map(dir=>fs.mkdir(dir,{recursive:true})));
const previous=await read(root+'/state.json',{}),reviewed=await read(root+'/reviews.json',{});
const initialVisualReviewComplete=(asda||ar)&&Boolean((await read(root+'/baseline-review.json',null))?.reviewedAt);
const now=Date.now(),calendarDay=at=>new Date(Date.parse(at)+28800000).toISOString().slice(0,10);
const cutoff=Date.parse(calendarDay(new Date(now).toISOString())+'T06:00:00+08:00');
if(scheduled&&!process.argv.includes('--apply-reviews')&&previous.complete&&Date.parse(previous.observedAt)>=cutoff&&
   previous.automaticArrivalChecks===true){
 console.log(retailer+' spring and autumn already verified after 06:00 Beijing');
 process.exit(0);
}
const segment=bm?process.env.BM_BOTANICAL_SOURCE_FILE:asda?process.env.ASDA_BOTANICAL_SOURCE_FILE:ar?process.env.AR_BOTANICAL_SOURCE_FILE:process.env.DU_BOTANICAL_SOURCE_FILE;
const directory=segment?await read(segment,null):bm?await readBmBotanicalSource():(asda||ar)?await read(root+'/source-directory.json',null):await collectDuSpring();
if(!directory||(archiveGallery?!directory.complete:!Array.isArray(directory.categories)||directory.categories.length<10))throw Error('Official '+retailer+' botanical directory unavailable or incomplete');
if(!directory.complete&&previous.complete)throw Error('Some Dunelm families could not be checked; keep the previous complete publication');
if(!segment&&!archiveGallery)await atomicJson(work+'/source.json',directory);
const products=bm?bmBotanicalProducts(directory):asda?asdaBotanicalProducts(directory):ar?directory.rows.map(row=>arBotanicalProduct(row,directory.details?.[row.sku])).filter(Boolean):duBotanicalProducts(directory);
const candidates=products.map(product=>{
 const text=duBotanicalText(product),review=ar&&reviewed[product.sku];
 if(text.reason==='outside-six-artificial-botanical-forms'&&review?.listingPhotoSha256&&
  departments.some(d=>d.form===review.form&&d.season===review.season)){
  const hinted=duBotanicalText({...product,sourceForm:review.form});
  if(hinted.disposition==='candidate')return {product,text:hinted,needsExactReview:true};
 }
 return {product,text};
}).filter(row=>row.text.disposition==='candidate');
const imageIndex=await read(work+'/native-index.json',{}),visibleFrames=await read(root+'/visual-cache.json',{}),runIndex=await read(work+'/visual-cache.json',{});
const visuals={...visibleFrames,...runIndex};
await fs.mkdir(work+'/candidates',{recursive:true});
const disk=image=>image.staging||'web/'+image.file;
const auditDay=directory.observedAt;
if(archiveGallery&&Date.now()-Date.parse(auditDay)>86400000)throw Error(retailer+' botanical directory is stale');
let cursor=0,verified=0,requests=0;
const queue=Array.from(new Set(candidates.map(({product})=>product.images[0]).filter(Boolean)));
const indexed=new Map();
const digest=value=>botanicalHash(value);
const save=(file,data)=>atomicJson(file,data);
const galleryOwners=new Map();
if(asda)for(const {product} of candidates)for(const frame of product.originalImages)if(!galleryOwners.has(frame.url))galleryOwners.set(frame.url,{product,frame});

async function readAsdaNative(url,response){
 if(response.ok)return Buffer.from(await response.arrayBuffer());
 // Scene7 declines a single unscaled response for some large originals.
 // Use its exact official pixel tiles only when the asset itself is available.
 if(![400,403].includes(response.status)||!url.endsWith('?scl=1'))return null;
 const {product,frame}=galleryOwners.get(url)||{};
 if(!product)return null;
 const headers=await fetch(asdaAsset(url)+'?req=imageprops,text',{signal:AbortSignal.timeout(20000)});
 if(!headers.ok)return null;
 const properties=asdaImageProperties(await headers.text());
 if(Math.max(properties.width,properties.height)<=2000)return null;
 const result=await recoverAsdaNativeTiles({...product,images:[frame.thumbnail]},{thumbnailUrl:frame.thumbnail,sourceFingerprint:product.detailEvidence.sourceContentHash});
 return result.bytes;
}

async function nativeImage(url){
 if(indexed.has(url))return indexed.get(url);
 const promise=(async()=>{
  const requestedOrigin=new URL(url).origin;
  if(requestedOrigin!==origin&&!(asda&&requestedOrigin==='https://asdagroceries.scene7.com'))throw Error('Invalid botanical gallery origin');
  const saved=imageIndex[url]||visibleFrames.photoIndex?.[url];
  const file=saved?.file;
  let old;
  if(file){
   old=await fs.readFile(disk(saved)).catch(()=>null);
   if(old&&digest(old)!==saved.hash)old=null;
   if(old&&now-Date.parse(saved.checkedAt)<7*86400000)return imageIndex[url]=saved;
  }
  for(let attempt=0;attempt<3;attempt++){
   requests++;
   try{
    const options={headers:old&&saved.etag?{'If-None-Match':saved.etag}:undefined};
    const native=ar?await readArBotanicalImage(url,options,{sharp}):null;
    const response=native?.response||await fetch(url,{...options,signal:AbortSignal.timeout(20000)});
    if(response.status===304&&old)return imageIndex[url]={...saved,checkedAt:new Date().toISOString()};
    const bytes=ar?native.bytes:asda?await readAsdaNative(url,response):response.ok?Buffer.from(await response.arrayBuffer()):null;
    if(!bytes)throw Object.assign(Error(retailer+' photo HTTP '+response.status),{status:response.status});
    const {width,height,format}=await sharp(bytes).metadata(),extension=format==='jpeg'?'jpg':format;
    if(!(width>=100&&height>=100)||!['jpg','png','webp','avif'].includes(extension))throw Error(retailer+' photo response not a usable gallery image');
    const hash=digest(bytes),file=library+'/'+hash+'.'+extension;
    const staging=work+'/candidates/'+hash+'.'+extension;
    await fs.writeFile(staging,bytes);
    return imageIndex[url]={file,staging,hash,width,height,bytes:bytes.length,sourceUrl:url,checkedAt:new Date().toISOString(),etag:response.headers.get('etag')};
   }catch(error){
    if(attempt===2||error.status&&![408,429,500,502,503,504].includes(error.status))break;
   }
  }
  return null;
 })();
 indexed.set(url,promise);
 return promise;
}
const workers=Promise.all(Array.from({length:8},async()=>{
 while(cursor<queue.length){
  const photo=await nativeImage(queue[cursor++]);
  if(photo)verified++;
  if(cursor%100===0)console.log(JSON.stringify({phase:retailer+' native botanical photos',started:cursor,total:queue.length,verified,requests}));
 }
}));
await workers;
await save(work+'/native-index.json',imageIndex);
const workQueue=[...new Map(queue.map(u=>imageIndex[u]).filter(Boolean).filter(image=>visuals[image.hash]?.version!==BOTANICAL_VISUAL_VERSION).map(image=>[image.hash,image])).values()];
async function analyse(images){
 for(let at=0;at<images.length;at+=16){
  const batch=images.slice(at,at+16);
  const output=await analyseDuBotanical(batch.map(p=>({file:path.resolve(disk(p)),hash:p.hash})));
  batch.forEach((image,i)=>{visuals[image.hash]={...output[i],version:BOTANICAL_VISUAL_VERSION};});
  if(at%80===0||at+16>=images.length){
   const {photoIndex,...saved}=visuals;
   await save(work+'/visual-cache.json',saved);
   console.log(JSON.stringify({phase:retailer+' botanical photo and palette analysis',analysed:Math.min(at+16,images.length),total:images.length}));
  }
 }
}
await analyse(workQueue);
const assess=(text,image)=>{
 const visual=visuals[image?.hash];
 return duBotanicalPhotoDecision(text,visual,visual?.palette,visual?.quality);
};
const alternateCandidates=candidates.filter(({product,text})=>product.images.length>1&&
 (reviewed[product.sku]?.imageHash&&imageIndex[product.images[0]]?.hash!==reviewed[product.sku].imageHash||
 (archiveGallery||['exact-source-photo-missing','source-body-and-image-inconclusive'].includes(assess(text,imageIndex[product.images[0]]).reason))));
let recoveryCursor=0;
await Promise.all(Array.from({length:6},async()=>{
 while(recoveryCursor<alternateCandidates.length){
  const {product}=alternateCandidates[recoveryCursor++];
  await nativeImage(product.images[1]);
 }
}));
await save(work+'/native-index.json',imageIndex);
await analyse([...new Map(alternateCandidates.map(({product})=>imageIndex[product.images[1]]).filter(Boolean)
 .filter(image=>!visuals[image.hash]).map(image=>[image.hash,image])).values()]);
const kept={spring:[],autumn:[]},pending=[],galleryGaps=[],selected=new Map(),sourceSkus=new Set(products.map(p=>p.sku));
const oldSeason=previous.seen||{},previousKnown=new Set(previous.knownSkus||[]),unresolvedNew={...previous.unresolvedNew};
const reviewedListingPhotos=new Map(),listingPhotoIssues=[];
if(ar){
 const queue=candidates.filter(({product:p})=>reviewed[p.sku]?.listingPhotoSha256&&
  !(reviewed[p.sku].sourceContentHash===p.detailEvidence.sourceContentHash&&
   p.images.some(url=>imageIndex[url]?.hash===reviewed[p.sku].imageHash)));
 let at=0;
 await Promise.all(Array.from({length:8},async()=>{
  while(at<queue.length){
   const {product:p}=queue[at++];
   const result=await bindArListingPhotoReview(p,reviewed[p.sku],{sharp,nativeImage,readNative:item=>fs.readFile(disk(item))})
    .catch(()=>({issue:'official-photo-comparison-failed'}));
   if(result.photo)reviewedListingPhotos.set(p.sku,result.photo);
   else listingPhotoIssues.push({sku:p.sku,reason:result.issue});
  }
 }));
 await analyse([...new Map([...reviewedListingPhotos.values()].filter(image=>!visuals[image.hash])
  .map(image=>[image.hash,image])).values()]);
}
for(const {product:p} of candidates)if(previous.complete&&p.sourceNew&&!previousKnown.has(p.sku)&&!oldSeason[p.sku])unresolvedNew[p.sku]??=auditDay;
for(const {product:p,text,needsExactReview} of candidates){
 const main=imageIndex[p.images[0]],alt=imageIndex[p.images[1]];
 let image=main||alt,decision=assess(text,image);
 if(alt&&(decision.disposition!=='include'||archiveGallery&&(visuals[main?.hash]?.quality?.detail||0)>.5)){
  const alternate=assess(text,alt);
  if(alternate.disposition==='include'){image=alt;decision=alternate;}
 }
 const review=reviewed[p.sku],boundReview=reviewedListingPhotos.get(p.sku);
 const reviewImage=boundReview||p.images.map(url=>imageIndex[url]).find(item=>item?.hash===review?.imageHash);
 const sameReviewedOffer=boundReview||review?.sourceContentHash===p.detailEvidence.sourceContentHash||
  asda&&review?.sourceListingHash&&review.sourceListingHash===p.detailEvidence.sourceListingHash;
 if(needsExactReview&&!(reviewImage&&sameReviewedOffer))decision={...decision,disposition:'review',reason:'offered-form-needs-exact-original-photo'};
 if(asda&&asdaPreviouslyExcludedOffer(p,review))continue;
 if(reviewImage&&sameReviewedOffer&&review.reason){
  if(boundReview)Object.assign(review,{sourceContentHash:p.detailEvidence.sourceContentHash,imageHash:boundReview.hash});
  if(review.exclude)decision={...decision,disposition:'exclude',reason:review.reason};
  else if(['spring','autumn'].includes(review.season)&&departments.some(d=>d.form===review.form)&&
   (review.season==='autumn'?!text.springMotif:!text.explicitAutumn&&!text.autumnDescription)){
   image=reviewImage;decision={...decision,disposition:'include',season:review.season,form:review.form,reason:review.reason};
  }
 }
 if(decision.disposition==='exclude'){
  if(ar)delete unresolvedNew[p.sku];
  continue;
 }
 if(decision.disposition!=='include'){
  pending.push({sku:p.sku,name:p.variantName,sourceUrl:p.sourceUrl,image:image?.file,imageUrl:image?.sourceUrl,
   imageHash:image?.hash,sourceContentHash:p.detailEvidence.sourceContentHash,text,reason:decision.reason,visual:visuals[image?.hash]});
  continue;
 }
 const season=decision.season,department=retailerId+'-'+season+'-'+decision.form,visual=visuals[image.hash];
 Object.assign(p,{collectionId:season,department,departmentIds:[department],imageUrl:image.sourceUrl,variantImageUrl:image.sourceUrl,
  cachedImageUrl:image.file,originalImageUrl:image.sourceUrl,originalCachedImageUrl:image.file,
  imageCacheEvidence:{sourceUrl:image.sourceUrl,sha256:image.hash,observedAt:image.checkedAt,width:image.width,height:image.height},
  originalImageEvidence:{sourceUrl:image.sourceUrl,sha256:image.hash,observedAt:image.checkedAt,width:image.width,height:image.height},
  springAudit:season==='spring'?{disposition:'include',reason:decision.reason}:undefined,botanicalAudit:{version:archiveGallery?retailerId+'-botanical-season-and-offered-form-v1':DU_BOTANICAL_POLICY,
   disposition:'include',reason:decision.reason,imageHash:image.hash,sourceContentHash:p.detailEvidence.sourceContentHash},
  classificationEvidence:{imageChecked:true,requiresReview:false,reason:decision.reason},springNativePhotoVerified:season==='spring',visualEvidence:{...visual,sourceUrl:image.sourceUrl},
  colorValues:review?.colors&&reviewImage===image?review.colors:botanicalColours(p.sourceColour,visual,visual.palette),newStatus:p.sourceNew});
 p.treeColor=p.colorValues.join(' / ');
 useBotanicalTitleMeasurement(p,decision.form);
 if(oldSeason[p.sku]?.firstNewObservedAt){
  p.firstNewObservedAt=oldSeason[p.sku].firstNewObservedAt;p.arrivalEvidence='observed-after-baseline';
 }else if(unresolvedNew[p.sku]){
  p.firstNewObservedAt=unresolvedNew[p.sku];p.arrivalEvidence='observed-after-baseline';
 }
 if(image.staging)await fs.copyFile(image.staging,'web/'+image.file);
 if(bm){
  const gallery=await Promise.all(p.originalImages.map(g=>nativeImage(g.url)));
  const missing=p.originalImages.filter((_,i)=>!gallery[i]).map(g=>g.url);
  if(missing.length)galleryGaps.push({sku:p.sku,urls:missing});
  p.originalImages=await Promise.all(p.originalImages.map(async(g,i)=>{
   const item=gallery[i];if(!item)return g;
   if(item.staging)await fs.copyFile(item.staging,'web/'+item.file);
   const {staging,...evidence}=item;selected.set(g.url,evidence);
   return {...g,nativeCachePath:item.file,nativeSha256:item.hash,sourceWidth:item.width,sourceHeight:item.height};
  }));
  p.originalImages.sort((a,b)=>Number(b.url===image.sourceUrl)-Number(a.url===image.sourceUrl));
 }
 const {staging,...publishedImage}=image;
 selected.set(image.sourceUrl,publishedImage);
 kept[season].push(p);
}
if(asda||ar){
 const published=[...kept.spring,...kept.autumn],gallery=[...new Set(published.flatMap(p=>p.originalImages.map(g=>g.url)))];
 let nextFrame=0;
 await Promise.all(Array.from({length:8},async()=>{while(nextFrame<gallery.length)await nativeImage(gallery[nextFrame++]);}));
 for(const p of published){
  const missing=[];
  p.originalImages=await Promise.all(p.originalImages.map(async frame=>{
   const item=imageIndex[frame.url];
   if(!item){missing.push(frame.url);return frame;}
   if(item.staging)await fs.copyFile(item.staging,'web/'+item.file);
   const {staging,...evidence}=item;selected.set(frame.url,evidence);
   return {...frame,nativeCachePath:item.file,nativeSha256:item.hash,sourceWidth:item.width,sourceHeight:item.height};
  }));
  p.originalImages.sort((a,b)=>Number(b.url===p.originalImageUrl)-Number(a.url===p.originalImageUrl));
  if(missing.length)galleryGaps.push({sku:p.sku,urls:missing});
 }
 await save(work+'/native-index.json',imageIndex);
}
for(const season of ['spring','autumn']){
 const rows=kept[season].sort((a,b)=>a.department.localeCompare(b.department)||a.variantName.localeCompare(b.variantName)||a.sku.localeCompare(b.sku));
 const revision=digest(rows),categoryCounts=Object.fromEntries(departments.filter(d=>d.season===season).map(d=>[d.id,rows.filter(p=>p.department===d.id).length]));
 await save(root+'/'+season+'.json',{retailerId,collectionId:season,sourceUrl:directory.sourceUrl,observedAt:auditDay,baselineReady:true,
  browseReady:rows.length>0,collectionComplete:directory.complete,automaticArrivalChecks:scheduled,revision,
  ...((asda||ar)?{initialVisualReviewComplete}:{}),
  categoryCounts,products:rows});
 console.log(JSON.stringify({phase:retailer+' botanical publication',season,products:rows.length,categoryCounts,revision}));
}
const all=[...kept.spring,...kept.autumn],seen={...oldSeason};
for(const p of all)if(p.firstNewObservedAt){seen[p.sku]={firstNewObservedAt:p.firstNewObservedAt};delete unresolvedNew[p.sku];}
for(const sku of Object.keys(unresolvedNew))if(!sourceSkus.has(sku))delete unresolvedNew[sku];
const photoIndex=Object.fromEntries(selected);
await save(root+'/visual-cache.json',{photoIndex,...Object.fromEntries([...selected.values()].map(p=>[p.hash,visuals[p.hash]]))});
await save(work+'/pending.json',pending);
if(ar){
 await save(root+'/reviews.json',reviewed);
 await save(work+'/listing-review-status.json',{bound:reviewedListingPhotos.size,issues:listingPhotoIssues.sort((a,b)=>a.sku.localeCompare(b.sku))});
 console.log(JSON.stringify({phase:'Argos exact original photo reviews',bound:reviewedListingPhotos.size,issues:listingPhotoIssues.length}));
}
const state={observedAt:auditDay,complete:directory.complete,automaticArrivalChecks:scheduled,sourceFamilies:archiveGallery?directory.rows.length:directory.products.length,uniqueInStockSkus:products.length,
 seasonalSourceExclusions:directory.excludedFamilies?.length,sourceRequests:directory.sourceRequests,photoRequests:requests,firecrawlCredits:0,
 pending:pending.length,pendingCases:pending.map(({sku,reason})=>({sku,reason})),galleryGaps,sourceGaps:directory.errors?.length||0,
 directoryCoverage:archiveGallery?directory.coverage:directory.categories.map(c=>({id:c.id,expected:c.declared,observed:c.rows.length,pages:c.pages})),paletteReferences:ar?{...PALETTE_REFERENCES,autumn:[...PALETTE_REFERENCES.autumn,'https://thesuffolknest.com/collections/autumn']}:PALETTE_REFERENCES,products:{spring:kept.spring.length,autumn:kept.autumn.length},
 knownSkus:[...new Set([...(previous.knownSkus||[]),...sourceSkus])].sort(),seen,unresolvedNew};
await save(root+'/state.json',state);
await save(work+'/published-images.json',[...new Set([...selected.values()].map(p=>p.file))]);
console.log(JSON.stringify({...state,knownSkus:state.knownSkus.length,seen:undefined,unresolvedNew:Object.keys(unresolvedNew).length}));
