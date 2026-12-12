import{copyStaticFrontendAssets}from'../server/static-front-end-assets.mjs';
import{pathToFileURL}from'node:url';import path from'node:path';
const{retailerEnabled}=await import(pathToFileURL(path.resolve('web/retailer-activation.mjs')).href);
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {copyPublishedAssets} from './publish-assets.mjs';
await import('./apply-retailer-gallery-audits.mjs');
const{rebuildStoredRangeViews}=await import('../server/rebuild-range-views.mjs');const rangeViews=await rebuildStoredRangeViews({includeProducts:true});
const{publishedRangeReviewIndex,publishRangeReviews}=await import('../server/published-range-reviews.mjs');
const rangeReviews=rangeViews.rebuilt?publishedRangeReviewIndex(rangeViews.products):null;
delete rangeViews.products;delete rangeViews.sourceAudits;
console.log(JSON.stringify({phase:'Rebuild physical views from committed facts and source photos',...rangeViews}));
await fs.rm('public',{recursive:true,force:true});
await fs.mkdir('public',{recursive:true});
for(const name of ['catalogue.json','status.json','settings.json','service.json','next-collection-authorization.json','argos-collection-authorization.json','argos-acquisition-status.json','collection-policy.json','collection-ledger.json','monitor-state.json','new-arrivals.json','monitor-proof.json'])JSON.parse(await fs.readFile('web/'+name,'utf8'));
await copyStaticFrontendAssets('web','public');
const autumnStatus=await fs.readFile('web/autumn/status.json','utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
if(autumnStatus?.collectionComplete&&autumnStatus.products>0){
 await fs.mkdir('public/autumn',{recursive:true});
 for(const name of ['catalogue.json','status.json'])await fs.copyFile('web/autumn/'+name,'public/autumn/'+name);
 if(autumnStatus.emailAlertsEnabled===true){const model=await fs.readFile('public/autumn-model.mjs','utf8');await fs.writeFile('public/autumn-model.mjs',model.replace('export const AUTUMN_ALERTS_AVAILABLE=false;','export const AUTUMN_ALERTS_AVAILABLE=true;'));}
}else{
 const autumn=await fs.readFile('public/autumn-model.mjs','utf8');
 await fs.writeFile('public/autumn-model.mjs',autumn.replace('export const AUTUMN_AVAILABLE=true;','export const AUTUMN_AVAILABLE=false;'));
}
const{publishVerifiedSpringBrowse}=await import('../server/spring-browse-publication.mjs');const springBrowse=await publishVerifiedSpringBrowse();console.log(JSON.stringify({phase:'Publish individually verified spring products without waiting for unrelated pending SKUs',...springBrowse}));
if(!springBrowse.browseReady){const spring=await fs.readFile('public/spring-model.mjs','utf8');await fs.writeFile('public/spring-model.mjs',spring.replace('export const SPRING_AVAILABLE=true;','export const SPRING_AVAILABLE=false;'));const html=await fs.readFile('public/index.html','utf8');await fs.writeFile('public/index.html',html.replace('<option value="spring">春季产品 · Spring</option>','<option value="spring" disabled>春季产品 · Spring — 正在核验</option>'));}

const activationHash=createHash('sha256').update(await fs.readFile('public/retailer-activation.mjs')).digest('hex').slice(0,12);for(const f of ['retailers.mjs','catalogue-model.mjs','catalogue-navigation.mjs','controls.js']){const text=await fs.readFile('public/'+f,'utf8');await fs.writeFile('public/'+f,text.replaceAll("'./retailer-activation.mjs'","'./retailer-activation.mjs?v="+activationHash+"'"));}
for(const id of ['nx','jl']){await fs.mkdir('public/'+id,{recursive:true});for(const name of (retailerEnabled(id)?['catalogue.json','status.json','reviews.json','gallery-audit.json']:[]))try{await fs.copyFile('web/'+id+'/'+name,'public/'+id+'/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}const physicalHash=createHash('sha256').update(await fs.readFile('public/'+id+'-physical.mjs')).digest('hex').slice(0,12);let model=await fs.readFile('public/'+id+'-model.mjs','utf8');await fs.writeFile('public/'+id+'-model.mjs',model.replaceAll("'./"+id+"-physical.mjs'","'./"+id+"-physical.mjs?v="+physicalHash+"'"));const hash=createHash('sha256').update(await fs.readFile('public/'+id+'-model.mjs')).digest('hex').slice(0,12);for(const f of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-full.js','controls.js']){const text=await fs.readFile('public/'+f,'utf8');await fs.writeFile('public/'+f,text.replaceAll("'./"+id+"-model.mjs'","'./"+id+"-model.mjs?v="+hash+"'"));}}
for(const id of ['ar','mt','bq']){await fs.mkdir('public/'+id,{recursive:true});if(retailerEnabled(id))for(const name of ['catalogue.json','status.json','reviews.json','gallery-audit.json'])try{await fs.copyFile('web/'+id+'/'+name,'public/'+id+'/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}const hash=createHash('sha256').update(await fs.readFile('public/'+id+'-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-full.js','controls.js','product.html']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./"+id+"-model.mjs'","'./"+id+"-model.mjs?v="+hash+"'"));}}
await fs.mkdir('public/du',{recursive:true});for(const name of ['catalogue.json','status.json','reviews.json'])try{await fs.copyFile('web/du/'+name,'public/du/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}
const {publishDuBotanicals,publishRetailerBotanicals}=await import('../server/du-botanical-publication.mjs');
console.log(JSON.stringify({phase:'Publish verified Dunelm spring and autumn',...await publishDuBotanicals()}));
console.log(JSON.stringify({phase:'Publish verified B&M spring and autumn',...await publishRetailerBotanicals('bm')}));
const asdaBotanical=await publishRetailerBotanicals('asda','web','public',{copyNative:false});
console.log(JSON.stringify({phase:'Publish verified ASDA spring and autumn',...asdaBotanical}));
console.log(JSON.stringify({phase:'Publish verified Argos spring and autumn',...await publishRetailerBotanicals('ar','web','public',{copyNative:false})}));
const duHash=createHash('sha256').update(await fs.readFile('public/du-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-full.js','controls.js','product.html']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./du-model.mjs'","'./du-model.mjs?v="+duHash+"'"));}
await fs.mkdir('public/hb',{recursive:true});for(const name of ['catalogue.json','status.json','reviews.json'])try{await fs.copyFile('web/hb/'+name,'public/hb/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}
const hbHash=createHash('sha256').update(await fs.readFile('public/hb-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-full.js','controls.js','product.html']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./hb-model.mjs'","'./hb-model.mjs?v="+hbHash+"'"));}
await fs.mkdir('public/bm',{recursive:true});for(const name of ['catalogue.json','status.json','reviews.json'])try{await fs.copyFile('web/bm/'+name,'public/bm/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}
const bmModelHash=createHash('sha256').update(await fs.readFile('public/bm-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-full.js','controls.js','product.html']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./bm-model.mjs'","'./bm-model.mjs?v="+bmModelHash+"'"));}
await fs.mkdir('public/ms',{recursive:true});for(const name of ['catalogue.json','status.json','reviews.json','live-channel.json'])try{await fs.copyFile('web/ms/'+name,'public/ms/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}
const msModelHash=createHash('sha256').update(await fs.readFile('public/ms-model.mjs')).digest('hex').slice(0,12),retailerModelHash=createHash('sha256').update(await fs.readFile('public/retailers.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-navigation.js','dashboard-full.js','controls.js','product.html']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./ms-model.mjs'","'./ms-model.mjs?v="+msModelHash+"'").replaceAll("'./retailers.mjs'","'./retailers.mjs?v="+retailerModelHash+"'"));}
const asdaTaxonomyHash=createHash('sha256').update(await fs.readFile('web/taxonomy.mjs')).digest('hex').slice(0,12);const asdaSource=await fs.readFile('public/asda-model.mjs','utf8');await fs.writeFile('public/asda-model.mjs',asdaSource.replaceAll("'./taxonomy.mjs'","'./taxonomy.mjs?v="+asdaTaxonomyHash+"'"));
const asdaModelHash=createHash('sha256').update(await fs.readFile('public/asda-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs','catalogue-navigation.mjs','dashboard-navigation.js','dashboard-full.js','controls.js']){const source=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,source.replaceAll("'./asda-model.mjs'","'./asda-model.mjs?v="+asdaModelHash+"'"));}
const previewModelHash=createHash('sha256').update(await fs.readFile('web/product-preview.mjs')).digest('hex').slice(0,12);let previewDialog=await fs.readFile('public/product-preview-dialog.js','utf8');await fs.writeFile('public/product-preview-dialog.js',previewDialog.replaceAll("'./product-preview.mjs'","'./product-preview.mjs?v="+previewModelHash+"'"));const previewDialogHash=createHash('sha256').update(await fs.readFile('public/product-preview-dialog.js')).digest('hex').slice(0,12);let dashboard=await fs.readFile('public/dashboard-full.js','utf8');await fs.writeFile('public/dashboard-full.js',dashboard.replaceAll("'./product-preview-dialog.js'","'./product-preview-dialog.js?v="+previewDialogHash+"'"));
const taxonomyHash=createHash('sha256').update(await fs.readFile('web/taxonomy.mjs')).digest('hex').slice(0,12);let cm=await fs.readFile('public/catalogue-model.mjs','utf8');await fs.writeFile('public/catalogue-model.mjs',cm.replaceAll("'./taxonomy.mjs'","'./taxonomy.mjs?v="+taxonomyHash+"'"));
const themeHash=createHash('sha256').update(await fs.readFile('web/theme-model.mjs')).digest('hex').slice(0,12);for(const file of ['catalogue-model.mjs']){const t=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,t.replaceAll("'./theme-model.mjs'","'./theme-model.mjs?v="+themeHash+"'"));}
const modelHash=createHash('sha256').update(await fs.readFile('public/catalogue-model.mjs')).digest('hex').slice(0,12);
for(const file of ['dashboard-full.js','controls.js','catalogue-navigation.mjs','dashboard-navigation.js']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./catalogue-model.mjs'","'./catalogue-model.mjs?v="+modelHash+"'"));}
const navigationModelHash=createHash('sha256').update(await fs.readFile('public/catalogue-navigation.mjs')).digest('hex').slice(0,12);for(const file of ['dashboard-full.js','dashboard-navigation.js','controls.js']){const text=await fs.readFile('public/'+file,'utf8');await fs.writeFile('public/'+file,text.replaceAll("'./catalogue-navigation.mjs'","'./catalogue-navigation.mjs?v="+navigationModelHash+"'"));}
const navigationHash=createHash('sha256').update(await fs.readFile('public/dashboard-navigation.js')).digest('hex').slice(0,12);const main=await fs.readFile('public/dashboard-full.js','utf8');await fs.writeFile('public/dashboard-full.js',main.replaceAll("'./dashboard-navigation.js'","'./dashboard-navigation.js?v="+navigationHash+"'"));
// Hash the complete browser-module dependency graph so a changed original-image
// or report helper cannot remain stale behind an unchanged entry module URL.
const browserFiles=(await fs.readdir('public')).filter(f=>/\.(?:mjs|js)$/.test(f)),browserSources=new Map(await Promise.all(browserFiles.map(async f=>[f,await fs.readFile('public/'+f,'utf8')]))),moduleHashes=new Map();
function moduleHash(file,parents=new Set()){if(moduleHashes.has(file))return moduleHashes.get(file);if(parents.has(file))return '';const next=new Set([...parents,file]),source=browserSources.get(file)||'',dependencies=[...source.matchAll(/['"]\.\/([^'"]+\.(?:mjs|js))(?:\?v=[a-f0-9]+)?['"]/g)].map(m=>m[1]).filter(d=>browserSources.has(d)),hash=createHash('sha256').update(source+dependencies.map(d=>moduleHash(d,next)).join('')).digest('hex').slice(0,12);moduleHashes.set(file,hash);return hash;}
for(const [file,source]of browserSources)await fs.writeFile('public/'+file,source.replace(/(['"])(\.\/([^'"]+\.(?:mjs|js)))(?:\?v=[a-f0-9]+)?\1/g,(all,q,relative,dependency)=>browserSources.has(dependency)?q+relative+'?v='+moduleHash(dependency)+q:all));
for(const page of ['index.html','image-check.html']){
 let html=await fs.readFile('public/'+page,'utf8');
 for(const asset of ['catalogue-bootstrap.js','dashboard-full.css','dashboard-full.js','controls.js','image-check.js']){
  const hash=createHash('sha256').update(await fs.readFile('public/'+asset)).digest('hex').slice(0,12);html=html.replaceAll('"'+asset+'"','"'+asset+'?v='+hash+'"');
 }
 // Load the exact versioned dependency graph in parallel with the page instead
 // of waiting for a chain of module fetches before the first category can show.
 const preloads=new Set();async function preload(url){if(preloads.has(url))return;const file=url.split('?')[0].replace(/^\.\//,'');if(!browserSources.has(file))return;preloads.add(url.replace(/^\.\//,''));const source=await fs.readFile('public/'+file,'utf8');for(const m of source.matchAll(/['"]\.\/([^'"]+\.(?:mjs|js)(?:\?v=[a-f0-9]+)?)['"]/g))await preload(m[1]);}
 for(const m of html.matchAll(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/g))await preload(m[1]);
 html=html.replace('</head>',[...preloads].map(url=>'<link rel="modulepreload" href="'+url+'">').join('')+'</head>');
 await fs.writeFile('public/'+page,html);
}
for(const name of ['image-collection-authorization.json','paid-native-index.json','native-original-recovery-status.json','asda','product-evidence-health.json','product-evidence-repair.json','browser-image-repair-proof.json','preview-status.json','classified','taxonomy-status.json','taxonomy-audit.json','decorations.json','decorations-status.json','decoration-details','lights.json','lights-status.json','light-details','themes.json','themes-status.json','theme-details'])try{const source='web/'+name;const st=await fs.stat(source);if(st.isDirectory())await fs.cp(source,'public/'+name,{recursive:true});else await fs.copyFile(source,'public/'+name)}catch(e){if(e.code!=='ENOENT')throw e;}
for(const name of ['source-directory.json','reviews.json','visual-cache.json','state.json'])await fs.rm('public/asda/botanical/'+name,{force:true});
for(const season of ['spring','autumn'])if(!(season in asdaBotanical.seasons))await fs.rm('public/asda/botanical/'+season+'.json',{force:true});
await fs.rm('public/asda/botanical/baseline-review.json',{force:true});
if(retailerEnabled('bq')){const{publishBqCommittedEvidence}=await import('../server/bq-committed-evidence.mjs');console.log(JSON.stringify({phase:'B&Q derive corrected analysis from saved source without recollection',...await publishBqCommittedEvidence()}));}
if(retailerEnabled('ar'))await fs.cp('web/ar/details','public/ar/details',{recursive:true});
const{applyRecoveredRangeGalleryFiles}=await import('../server/range-gallery-recovery.mjs');console.log(JSON.stringify({phase:'Apply independently verified image-only galleries',...await applyRecoveredRangeGalleryFiles('public','web')}));
const{applyRangeNativeFiles}=await import('../server/range-native-index.mjs');console.log(JSON.stringify({phase:'Apply exact official native original mirrors',...await applyRangeNativeFiles('public','web')}));
const{applyRangeResidualFiles}=await import('../server/range-residual-evidence.mjs');console.log(JSON.stringify({phase:'Publish exact-SKU reviewed facts consistently in cards and lazy details',...await applyRangeResidualFiles('public','web')}));
await copyPublishedAssets('web','public',{repositoryImages:true});
if(rangeReviews)console.log(JSON.stringify({phase:'Keep catalogue and arrival classifications in sync',...await publishRangeReviews('public',rangeReviews)}));
const{publishedEvidenceHealth}=await import('../server/published-evidence-health.mjs');await fs.writeFile('public/product-evidence-health.json',JSON.stringify(await publishedEvidenceHealth('public')));
const{deriveCatalogueIdentities}=await import('../server/catalogue-identities.mjs');console.log(JSON.stringify({phase:'all-retailer-source-and-photo-identity-audit',...await deriveCatalogueIdentities('public')}));
// ASDA productSetProduct marks a set member; numeric members remain individual SKUs.
try{const p='public/asda/catalogue.json',d=JSON.parse(await fs.readFile(p,'utf8'));for(const item of d.products)item.recordType=item.sku.startsWith('SET')?'product-set':item.sku.startsWith('GEM')?'product-family':'sku';await fs.writeFile(p,JSON.stringify(d));}catch(e){if(e.code!=='ENOENT')throw e;}
const {buildBrowseCatalogues}=await import('./build-browse-catalogues.mjs');console.log(JSON.stringify({phase:'immutable-department-browsing-views',...await buildBrowseCatalogues('public',{fullViews:false})}));
await fs.writeFile('public/.nojekyll','');
const {packStaticJson}=await import('./pack-static-json.mjs');console.log(JSON.stringify({phase:'lossless-static-site-size-budget',...await packStaticJson('public')}));
const {verifyPublishedFrontend}=await import('./verify-published-frontend.mjs');console.log(JSON.stringify({phase:'verify-complete-published-browser-module-graph',...await verifyPublishedFrontend('public')}));
console.log('Static cloud website built.');

