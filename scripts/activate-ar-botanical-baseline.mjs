import fs from 'node:fs/promises';
import {arSourceWindowStart} from '../server/ar-default-page.mjs';
import {atomicJson} from '../server/sync.mjs';
import {AR_BOTANICAL_DEPARTMENTS} from '../web/du-botanical-model.mjs';

const root='web/ar/botanical/';
const read=name=>fs.readFile(root+name+'.json','utf8').then(JSON.parse);
const [directory,state,...seasonal]=await Promise.all(['source-directory','state','spring','autumn'].map(read));
const at=Date.parse(directory.observedAt),now=Date.now();
if(!(at>=arSourceWindowStart(now)&&at<=now)||directory.complete!==true||state.complete!==true||
 state.observedAt!==directory.observedAt||state.pending!==0||state.galleryGaps?.length!==0||state.sourceGaps!==0||
 !Array.isArray(directory.coverage)||directory.coverage.length!==4||directory.coverage.some(x=>x.declared!==x.observed))
 throw Error('Argos seasonal release requires a current, complete, reconciled source and no unresolved products or original images');
const seen=new Set(),counts={};
for(const collection of seasonal){
 const season=collection.collectionId;
 if(collection.retailerId!=='ar'||!['spring','autumn'].includes(season)||counts[season]!==undefined||
  collection.observedAt!==directory.observedAt||collection.collectionComplete!==true||
  !Array.isArray(collection.products)||!collection.products.length)throw Error('Incomplete Argos season: '+season);
 const scopes=new Set(AR_BOTANICAL_DEPARTMENTS.filter(d=>d.season===season).map(d=>d.id));
 counts[season]=collection.products.length;
 for(const item of collection.products){
  const gallery=item.originalImages||[],cover=gallery.find(x=>x.url===item.originalImageUrl);
  if(seen.has(item.sku)||!scopes.has(item.department)||item.collectionId!==season||item.retailerId!=='ar'||
   item.inStock!==true||item.botanicalAudit?.disposition!=='include'||!cover||cover.nativeSha256!==item.originalImageEvidence?.sha256||
   gallery.some(x=>x.selectedSku!==item.sku||!x.nativeCachePath||!/^[a-f0-9]{64}$/.test(x.nativeSha256||'')))
   throw Error('Missing genuine original or verified seasonal membership: '+item.sku);
  seen.add(item.sku);
 }
}
await atomicJson(root+'baseline-review.json',{reviewedAt:new Date().toISOString(),observedAt:directory.observedAt,
 spring:seasonal.find(x=>x.collectionId==='spring').revision,autumn:seasonal.find(x=>x.collectionId==='autumn').revision,counts});
console.log(JSON.stringify({argosCatalogueReady:true,counts,observedAt:directory.observedAt,skus:seen.size}));
