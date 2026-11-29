import fs from 'node:fs/promises';import {createHash}from'node:crypto';import{AR_DEPARTMENTS}from'../web/ar-model.mjs';
export function arReviewIssues(p){
 const reasons=[];
 if(p.classificationEvidence?.requiresReview)reasons.push('category');
 if(p.paletteEvidence?.needsReview)reasons.push('body-colour');
 if(p.previewReviewRequired)reasons.push('whole-product-photo');
 const e=p.originalImageEvidence;
 if(!p.previewImage||!p.originalCachedImageUrl||p.imageIssue||p.nativeImageIssue||
  !e||e.selectedSku!==p.sku||e.sourceUrl!==p.previewImage.sourceUrl||
  !p.originalImages?.some(g=>g.url===e.sourceUrl&&g.selectedSku===p.sku)||
  e.width!==p.previewImage.sourceWidth||e.height!==p.previewImage.sourceHeight)reasons.push('exact-native-photo');
 if(p.departmentIds?.length!==1||p.departmentIds[0]!==p.department||!AR_DEPARTMENTS.some(d=>d.id===p.department))reasons.push('category-identity');
 return reasons;
}

export async function writeArCatalogue(snapshot,{root='web/ar',accept=false,holdPending=false}={}){
 if(!snapshot.collectionComplete||snapshot.pendingDetails?.length||snapshot.products.length!==snapshot.sourceProductIds||new Set(snapshot.products.map(p=>p.sku)).size!==snapshot.products.length)throw Error('Complete current Argos source required');
 const scoped=snapshot.products.filter(p=>p.department),bad=scoped.filter(p=>arReviewIssues(p).length),pending=new Map(bad.map(p=>[p.sku,arReviewIssues(p)]));
 if(accept&&!holdPending&&bad.length)throw Error('Argos exact original/photo/physical review remains pending for '+bad.length+' products');
 await fs.mkdir(root+'/details',{recursive:true});const buckets=new Map(),products=[];
 for(const raw of snapshot.products){
  const reasons=pending.get(raw.sku);
  const p=accept&&holdPending&&reasons?{...raw,department:null,departmentIds:[],publicationHeld:reasons}:raw;
  const bucket=createHash('sha256').update(p.sku).digest('hex').slice(0,2),file='ar/details/'+bucket+'.json';if(!buckets.has(bucket))buckets.set(bucket,{});buckets.get(bucket)[p.sku]=p;const{sourceDescription,productSummary,originalImages,images,visualEvidence,specifications,...card}=p;products.push({...card,detailsUrl:file,originalImages:originalImages.slice(0,0)});}
 for(const[bucket,data]of buckets)await fs.writeFile(root+'/details/'+bucket+'.json',JSON.stringify(data));
 const sourceConsistencyAudit={conflicts:scoped.filter(p=>p.sourceConsistency?.state==='source-conflict').map(p=>({sku:p.sku,sourceUrl:p.sourceUrl,reason:p.sourceImageConflict?.note})),currentSourceRecordsPreserved:true,unsafeExportsBlocked:true};
 const catalogue={...snapshot,sourceConsistencyAudit,products,automaticArrivalChecks:snapshot.automaticArrivalChecks===true,photoAcceptance:{accepted:bad.length===0,pending:bad.map(p=>p.sku)},revision:createHash('sha256').update(JSON.stringify(products)).digest('hex')};await fs.writeFile(root+'/catalogue.json',JSON.stringify(catalogue));
 const status={retailerId:'ar',state:accept?(bad.length?'active-with-pending-review':sourceConsistencyAudit.conflicts.length?'active-with-source-conflicts':'active'):'verifying',observedAt:snapshot.observedAt,revision:catalogue.revision,uniqueSourceSkus:snapshot.sourceProductIds,displayRecords:scoped.length-(accept&&holdPending?bad.length:0),details:snapshot.products.length,sourceCounts:snapshot.sourceCounts,sourceAudits:snapshot.sourceAudits,imageAudit:snapshot.imageAudit,classificationPending:bad.length,publicationReviewPending:accept&&holdPending?bad.map(p=>({sku:p.sku,sourceUrl:p.sourceUrl,department:p.department,reasons:pending.get(p.sku)})):[],sourceConsistencyAudit,sourceRequests:0,firecrawlCredits:0};await fs.writeFile(root+'/status.json',JSON.stringify(status));return status;
}
