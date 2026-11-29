import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadPolicy} from './collection-policy.mjs';
import {openCreditBudget} from './credit-budget.mjs';
import {createFirecrawlBrowserReader} from './firecrawl-browser.mjs';
import {atomicJson} from './sync.mjs';

// These two listing photos are 300px. The exact selected variants' product
// galleries advertise each larger original paired with its existing thumbnail.
const source='https://www.therange.co.uk/media/';
const exactOriginals={
 '1338048':{variantId:'9580779',sourcePath:'hill-interiors-raven-dahlia-artificial-flower',thumbnail:source+'7/9/1780517351_3309.jpg',url:source+'0/2/1780517351_5911.jpg'},
 '1302375':{variantId:'9367454',sourcePath:'pack-of-6-70-cm-artificial-trailing-grape-ivy-plants-yellow',thumbnail:source+'6/3/1793314206_3467.jpg',url:source+'8/7/1793314207_8163.jpg'}
};
const read=file=>fs.readFile('web/autumn/'+file+'.json','utf8').then(JSON.parse);
const [catalogue,status,index]=await Promise.all(['catalogue','status','native-index'].map(read));
if(status.revision!==catalogue.revision)throw Error('Mixed autumn catalogue revision');
const targets=catalogue.products.filter(p=>{
 const g=exactOriginals[p.sku];
 return g&&String(p.variantId)===g.variantId&&p.listingVariantImageUrl===g.thumbnail&&
 new URL(p.sourceUrl).pathname.replace(/\/$/,'').endsWith('/'+g.sourcePath)&&
 p.originalImageEvidence?.sourceUrl===g.thumbnail;
});
if(!targets.length){console.log(JSON.stringify({phase:'autumn-originals-up-to-date',firecrawlCredits:0}));process.exit(0);}
const policy={...await loadPolicy(),repairImagesOnly:true,preferNativePreviewAssets:true,imageCheckpoint:'web/autumn/native-index.json',imageBatchProbe:false};
const budget=await openCreditBudget(policy);let reader,upgraded=0,settled=false;
try{
 reader=await createFirecrawlBrowserReader({policy,budget});
 const images=await reader.auditImages(targets.map(p=>({variantImageUrl:exactOriginals[p.sku].url})),index,{bodyBatchSize:2});
 for(const p of targets){
  const g=exactOriginals[p.sku],n=images.entries[g.url],old=p.originalImageEvidence;
  if(!n?.ok||Math.min(n.width,n.height)<=Math.min(old.width,old.height))continue;
  const evidence={sourceUrl:g.url,sha256:n.hash,width:n.width,height:n.height,bytes:n.bytes,mime:n.mime,observedAt:n.observedAt};
  p.originalImages=[{url:g.url,thumbnail:g.thumbnail,variantId:g.variantId,selectedSku:p.sku,source:p.sourceUrl}];
  p.originalImageEvidence=evidence;p.originalImageUrl=g.url;p.originalCachedImageUrl=n.cachedImageUrl;
  p.cachedImageUrl=n.cachedImageUrl;p.imageCacheEvidence={...evidence};
  p.autumnEvidence={...p.autumnEvidence,imageHash:n.hash,previousImageHash:old.sha256,originalGalleryProof:'same-selected-variant-and-identical-source-photo-frame'};
  delete p.previewImage;delete p.previewAudit;upgraded++;
 }
 await reader.close();
 const native=reader.metrics();
 await budget.settle({credits:native.firecrawlCredits||0,receipt:native.receipt,report:{mode:'range-autumn-two-exact-originals',native,upgraded}});
 settled=true;
 const revision=createHash('sha256').update(JSON.stringify(catalogue.products)).digest('hex');
 await atomicJson('web/autumn/catalogue.json',{...catalogue,revision});
 await atomicJson('web/autumn/status.json',{...status,revision,nativeUpgrade:{targeted:targets.length,upgraded,firecrawlCredits:native.firecrawlCredits}});
 console.log(JSON.stringify({phase:'autumn-two-exact-originals',targeted:targets.length,upgraded,firecrawlCredits:native.firecrawlCredits}));
}catch(error){
 await reader?.close().catch(()=>{});
 if(!settled){const n=reader?.metrics()||{};await budget.settle({credits:n.firecrawlCredits||0,receipt:n.receipt,report:{mode:'range-autumn-two-exact-originals',error:error.message}});}
 throw error;
}
