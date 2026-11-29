import{acceptedArPreviewEntries}from'../server/ar-saved-preview.mjs';
import{gzipSync}from'node:zlib';
import fs from'node:fs/promises';import{gunzipSync}from'node:zlib';import{writeArCatalogue}from'../server/ar-catalogue.mjs';
import{retailerEnabled}from'../web/retailer-activation.mjs';
const s=JSON.parse(gunzipSync(await fs.readFile('web/ar/staged-catalogue.json.gz')));
const directory=JSON.parse(await fs.readFile('web/ar/source-directory.json','utf8'));
if(directory.complete!==true||directory.observedAt!==s.observedAt||s.sourceAudits?.length!==7||
 s.sourceAudits.some(a=>!a.complete||a.unique!==a.expected)||s.pendingDetails?.length||
 s.imageAudit?.products!==s.products.length)throw Error('Current complete Argos source and staged image census required');
const holdPending=retailerEnabled('ar');
if(!holdPending&&(s.imageAudit.nativeOriginals!==s.products.length||s.imageAudit.metadataVerified!==s.imageAudit.allGalleryUrls))throw Error('Complete native image proof required for initial Argos activation');
s.automaticArrivalChecks=true;
const status=await writeArCatalogue(s,{accept:true,holdPending});
await fs.writeFile('web/ar/accepted-preview-baseline.json.gz',gzipSync(JSON.stringify({version:1,sourceObservedAt:s.observedAt,entries:acceptedArPreviewEntries(s)})));const file='web/retailer-activation.mjs',code=await fs.readFile(file,'utf8');if(!code.includes('ar:false')&&!code.includes('ar:true'))throw Error('Explicit Argos activation flag missing');await fs.writeFile(file,code.replace('ar:false','ar:true'));await fs.writeFile('web/argos-acquisition-status.json',JSON.stringify({...JSON.parse(await fs.readFile('web/argos-acquisition-status.json','utf8')),retailerId:'ar',state:status.state,catalogueAccepted:true,sourceProductIds:s.sourceProductIds,sourceCounts:s.sourceCounts,sourceObservedAt:s.observedAt,products:status.displayRecords,pendingReview:status.classificationPending,imageAudit:s.imageAudit,activatedAt:new Date().toISOString(),photoOnlySourceLimitations:s.products.filter(p=>p.previewImage?.sourceLimitation).length}));console.log(JSON.stringify({phase:'Argos complete source and native photo acceptance',...status}));
