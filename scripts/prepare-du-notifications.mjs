import fs from 'node:fs/promises';import {createHash} from 'node:crypto';import {control} from '../server/cloud-client.mjs';import {buildMailAssets} from '../server/mail-assets.mjs';import {atomicJson} from '../server/sync.mjs';
const snapshot=JSON.parse(await fs.readFile('web/du/catalogue.json','utf8'));if(!snapshot.baselineReady)throw Error('Complete Dunelm exact-SKU source baseline required before enabling notifications');
const read=async file=>fs.readFile('web/du/botanical/'+file+'.json','utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const status=await control('/public/status'),state=await read('state'),seasonal=[];
const beijingDay=value=>new Date(Date.parse(value)+28800000).toISOString().slice(0,10);
const cutoff=Date.parse(beijingDay(snapshot.observedAt)+'T06:00:00+08:00');
const botanicalReady=status.duBotanicalContract==='dunelm-botanical-v1'&&state?.complete&&state.automaticArrivalChecks===true&&
 beijingDay(state.observedAt)===beijingDay(snapshot.observedAt)&&
 (Date.parse(snapshot.observedAt)<cutoff||Date.parse(state.observedAt)>=cutoff);
if(botanicalReady){
 for(const season of ['spring','autumn']){
  const catalogue=await read(season);
  if(catalogue?.observedAt!==state.observedAt||catalogue.collectionComplete!==true)throw Error('Dunelm botanical catalogue does not match the current verified source');
  seasonal.push(...catalogue.products);
 }
}
const christmas=snapshot.products.filter(p=>p.departmentIds.length),christmasSkus=new Set(christmas.map(p=>p.sku));
const products=[...christmas,...seasonal.filter(p=>!christmasSkus.has(p.sku))],bySku=new Map(products.map(p=>[p.sku,p]));
const plan=await control('/internal/du-sync',{complete:true,botanicalComplete:Boolean(botanicalReady),observedAt:snapshot.observedAt,products:products.map(p=>({
 retailerId:'du',sku:p.sku,variantName:p.variantName,sourceUrl:p.sourceUrl,inStock:p.inStock,department:p.department,departmentIds:p.departmentIds,
 collectionId:p.collectionId,arrivalEvidence:p.arrivalEvidence,firstNewObservedAt:p.firstNewObservedAt
}))});
if(!plan.ownerSubscriptionConfigured)throw Error('Dunelm owner notification scopes were not confirmed by the private service');
const events=[],failures=[];for(const candidate of plan.candidates){const p=bySku.get(candidate.sku);try{
 if(p?.classificationEvidence?.requiresReview)throw Error('This exact SKU has an unresolved image/description conflict');if(p?.imageIssue||!p?.visualEvidence||!p?.detailsReady&&!p?.botanicalAudit||!p.inStock||!p.originalCachedImageUrl)throw Error('Dunelm exact SKU or original image evidence missing');const b=await fs.readFile('web/'+p.originalCachedImageUrl);if(createHash('sha256').update(b).digest('hex')!==p.originalImageEvidence?.sha256)throw Error('Dunelm native image digest mismatch');const product={...p,newStatus:true,notificationEvidenceMode:'verified-information-card'},assets=await buildMailAssets(product,null,{verifiedCardOnly:true});events.push({product:{...product,mailAssets:assets.manifest},screenshotVerifiedAt:p.attributeObservedAt});
 }catch(e){failures.push({sku:candidate.sku,error:String(e.message).slice(0,180)});}}
snapshot.notificationBaselineReady=plan.baselineReady;snapshot.notificationBaselineAt||=new Date().toISOString();await atomicJson('web/du/catalogue.json',snapshot);await atomicJson('runtime/du-outbox.private.json',{events});console.log(JSON.stringify({phase:'Dunelm notification preparation',baselineReady:plan.baselineReady,ownerSubscriptionConfigured:true,botanicalComplete:plan.botanicalComplete===true,pending:plan.candidates.length,ready:events.length,deferred:failures,firecrawlCredits:0}));if(failures.length)process.exitCode=1;
