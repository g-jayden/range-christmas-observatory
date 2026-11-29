import {applyAutumnPhysicalReviews,autumnHumanReview} from './autumn-reviewed-evidence.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {AUTUMN_DEPARTMENTS,autumnDepartment,autumnPhotoDecision,autumnTextSupportsPalette} from '../web/autumn-model.mjs';
import {springTrendEvidence} from '../web/spring-photo-policy.mjs';
import {hasExactProductDetail} from '../web/sku-source-policy.mjs';
import {atomicJson,collectStableCategory} from './sync.mjs';
import {loadPolicy} from './collection-policy.mjs';
import {openCreditBudget} from './credit-budget.mjs';
import {createFirecrawlBrowserReader} from './firecrawl-browser.mjs';
import {parseDetails,applyDetails} from './details.mjs';
import {materialFacts} from './appearance.mjs';
import {springBodyColourFacts} from './spring-colours.mjs';
import {springDimensionFacts} from './spring-dimensions.mjs';
import {springSourceText} from '../web/spring-source-facts.mjs';
import {SPRING_VISUAL_PROMPTS,SPRING_VISUAL_PROMPT_VERSION,springVisualScores} from './spring-visual-prompts.mjs';
import {localVisualClassifier} from './local-visual-classifier.mjs';
import {exactNativeGalleryMember} from './native-gallery-identity.mjs';
import {catalogueIdentityIndex} from './catalogue-identities.mjs';
import {publishCollectionCheckpoint} from './collection-checkpoints.mjs';

const sources=[
 {id:'4127867',url:'https://www.therange.co.uk/autumn-trends/home-decor/floristry-and-wreaths/'},
 {id:'4127870',url:'https://www.therange.co.uk/autumn-trends/home-decor/ornaments-and-decoration/'},
 {id:'4308818',url:'https://www.therange.co.uk/home-furnishings-and-lighting/home-furnishings/home-decor-trends/the-autumn-collection/'}
];
const read=(file,fallback)=>fs.readFile('web/'+file,'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return fallback;});
const explicit=/(?:^|\b)(?:autumn(?:al)?|fall foliage|harvest (?:wreath|garland))\b/i;
const botanical=/(?:^|\b)(?:artificial|faux|wreath|garland|pampas|stem|teardrop|swag|foliage)\b/i;
const nativeValid=g=>/^https:\/\/(?:www\.therange\.co\.uk|kube-media-unpublished\.rstore\.com)\/media\//.test(g?.url||'');
const sameListing=(a,b)=>a&&String(a.variantId)===String(b.variantId)&&a.variantPath===b.variantPath&&
 (a.listingVariantImageUrl||a.variantImageUrl)===b.variantImageUrl&&a.variantName===b.variantName;
function listedProduct(row,observedAt,old){
 const reusable=sameListing(old,row);
 const image=row.variantImageUrl||row.imageUrl;
 const sourceUrl=new URL(row.variantPath.replace('#','/#'),'https://www.therange.co.uk/').href;
 if(!/^https:\/\/www\.therange\.co\.uk\//.test(sourceUrl))throw Error('Unexpected official autumn product URL');
 return {...(reusable?old:{}),...row,sku:String(row.sku),sourceUrl,listingVariantImageUrl:image,observedAt,
  retailerId:'the-range',collectionId:'autumn',kind:'decoration',recordType:'sku',priceGBP:row.price/100,currency:'GBP',
  newStatus:row.newIn===true,detailsReady:reusable&&hasExactProductDetail(old)};
}

export async function updateAutumn(){
 const reviewed=await read('autumn/verified-reviews.json',{});
 const previous=await read('autumn/catalogue.json',{}),spring=await read('spring/source.json',{}),
  priorVisual=await read('spring/visual-cache.json',{}),cache=await read('autumn/visual-cache.json',{entries:{}}),
  previousPhotos=await read('autumn/native-index.json',{entries:{}});
 const visualFor=hash=>cache.entries[hash]||priorVisual.entries?.[hash];
 const reusable=new Map([...(spring.products||[]),...(previous.products||[])].map(p=>[String(p.sku),p]));
 const springReviewed=await read('spring/candidate-catalogue.json',{});
 const springSkus=new Set((springReviewed.products||[]).map(p=>String(p.sku)));
 await fs.mkdir('web/autumn',{recursive:true});
 const observedAt=new Date().toISOString(),history={...previous.history};
 const policy={...await loadPolicy(),repairImagesOnly:true,preferNativePreviewAssets:true,
  imageCheckpoint:'web/autumn/native-index.json',imageBatchProbe:false,freeSourceEnabled:true};
 const budget=await openCreditBudget(policy);
 let reader,closed=false;
 try{
  reader=await createFirecrawlBrowserReader({policy,budget});
  const official=await Promise.all(sources.map(async source=>({...source,...await collectStableCategory(source.id,reader)})));
  const rows=new Map();
  for(const source of official){
   if(!source.audit.complete||source.audit.countDiscrepancies?.length||source.audit.expected!==source.products.length)
    throw Error('Official autumn category totals changed during collection: '+source.id);
   for(const row of source.products){
    const saved=rows.get(String(row.sku))?.row;
    if(saved&&['price','variantId','variantImageUrl','inStock','newIn'].some(key=>saved[key]!==row[key]))
     throw Error('Official autumn offers disagree for '+row.sku);
    rows.set(String(row.sku),{row,officialAutumn:true,observedAt});
   }
  }
  if(spring.source?.complete)for(const row of spring.products){
   const text=row.variantName||row.name,id=String(row.sku),visual=visualFor(row.originalImageEvidence?.sha256);
   if(rows.has(id)||!autumnDepartment(row)||!explicit.test(text)&&!(botanical.test(text)&&springTrendEvidence(visual)?.season==='autumn'&&autumnTextSupportsPalette(row)&&row.springAudit?.disposition!=='include'))continue;
   const rawImage=row.listingVariantImageUrl||row.variantImageUrl;
   rows.set(id,{row:{...row,variantImageUrl:rawImage},officialAutumn:false,observedAt:spring.observedAt});
  }
  const candidates=[];
  for(const [sku,input] of rows){
   const {row,officialAutumn}=input,dept=autumnDepartment(row);
   if(!dept||row.inStock!==true||!Number.isInteger(row.price)||!/^\d{1,12}$/.test(sku)||!/^\d+$/.test(String(row.variantId)))continue;
   const old=reusable.get(sku),product=listedProduct(row,input.observedAt,old);
   const seen=history[sku]||{firstObservedAt:observedAt,everNew:false};
   if(product.newStatus&&!seen.everNew&&previous.baselineReady)seen.firstNewObservedAt=observedAt;
   seen.everNew||=product.newStatus;history[sku]=seen;
   Object.assign(product,seen,{arrivalEvidence:seen.firstNewObservedAt?'observed-after-baseline':'initial-baseline'});
   // Same listing and verified detail may be reused. Share a family read only
   // when the selected-SKU parser can prove the precise variant from that read.
   if(!hasExactProductDetail(product)&&(!sameListing(old,row)||Date.parse(old.autumnDetailAttemptAt||0)<Date.now()-7*86400000)){
    try{
     const detail=parseDetails(await reader.raw(product.sourceUrl,{formats:['rawHtml','markdown']}),sku,product.sourceUrl);
     applyDetails(product,detail);
     product.autumnDetailAttemptAt=observedAt;
    }catch(error){
     if(error.budgetLimited)throw error;
     product.autumnDetailAttemptAt=observedAt;
     product.detailIssue={observedAt,error:String(error.message).slice(0,240)};
    }
   }
   product.department=dept;
   if(springSkus.has(sku))product.springAudit={disposition:'include'};
   const gallery=(product.originalImages||[]).filter(g=>exactNativeGalleryMember(product,g)&&nativeValid(g)).map(g=>({...g,selectedSku:sku}));
   const listing={url:product.listingVariantImageUrl,selectedSku:sku,variantId:String(product.variantId),method:'exact-official-listing-variant'};
   const selected=gallery.find(g=>g.url===product.originalImageEvidence?.sourceUrl)||gallery.find(g=>g.thumbnail===listing.url)||gallery[0];
   product.originalImages=gallery.length?gallery:nativeValid(listing)?[listing]:[];
   candidates.push({product,officialAutumn,selected:selected||product.originalImages[0]});
  }
  const photoByUrl={...spring.imageAudit?.entries,...previousPhotos.entries};
  const targets=candidates.filter(x=>x.selected).map(x=>({variantImageUrl:x.selected.url}));
  const photos=await reader.auditImages(targets,{entries:photoByUrl},{bodyBatchSize:80});
  const pending=[],included=[];
  let engine;
  for(let start=0;start<candidates.length;start+=12){
   const batch=candidates.slice(start,start+12);
   for(const x of batch){
    const {product:p,selected}=x,e=photos.entries[selected?.url];
    if(!e?.ok){delete p.originalImageEvidence;delete p.originalCachedImageUrl;x.photoFailure=photos.failures.find(f=>f.url===selected?.url)?.error;continue;}
    p.originalImageUrl=e.url;p.originalCachedImageUrl=e.cachedImageUrl;p.cachedImageUrl=e.cachedImageUrl;
    p.variantImageUrl=p.listingVariantImageUrl;
    p.originalImageEvidence={sourceUrl:e.url,sha256:e.hash,width:e.width,height:e.height,bytes:e.bytes,mime:e.mime,observedAt:e.observedAt};
    p.imageCacheEvidence={...p.originalImageEvidence};
    if(p.previewImage?.originalSha256!==e.hash||p.previewImage?.sourceUrl!==e.url){delete p.previewImage;delete p.previewAudit;}
   }
   const needsVision=batch.filter(x=>x.product.originalImageEvidence&&!visualFor(x.product.originalImageEvidence.sha256));
   if(needsVision.length){
    engine||=await localVisualClassifier();
    const result=await engine(needsVision.map(x=>'web/'+x.product.originalCachedImageUrl),SPRING_VISUAL_PROMPTS);
    for(const [i,x] of needsVision.entries()){
     const {sha256:imageHash}=x.product.originalImageEvidence;
     cache.entries[imageHash]={imageHash,promptVersion:SPRING_VISUAL_PROMPT_VERSION,...springVisualScores(result[i])};
    }
   }
   for(const {product:p,officialAutumn,photoFailure} of batch){
    const visual=visualFor(p.originalImageEvidence?.sha256),human=autumnHumanReview(p,reviewed.products?.[p.sku],p.originalImageEvidence);
    const result=human&&(!springSkus.has(p.sku)||explicit.test(p.variantName||p.name))?human:autumnPhotoDecision(p,visual,{officialAutumn});
    if(result.state==='exclude')continue;
    if(result.state==='review'){pending.push({sku:p.sku,name:p.variantName,sourceUrl:p.sourceUrl,firstNewObservedAt:p.firstNewObservedAt,...result,...(photoFailure?{photoFailure}:{})});continue;}
    p.autumnEvidence={...result,officialAutumn,imageHash:visual.imageHash};
    p.department= result.department;p.departmentIds=[p.department];
    if(!hasExactProductDetail(p))p.sourceDetailMode='listing-photo-and-price';
    else{
     delete p.sourceDetailMode;
     const form=p.department==='autumn-potted'?'spring-potted':p.department==='autumn-stems'?'spring-stems':'spring-wreath-garland';
     const size=springDimensionFacts(p,form,{products:candidates.map(c=>c.product)});
     p.dimensions=size.dimensions;
     if(size.status==='unresolved')p.titleResolvedConflict={source:'official-listing-title',size:true};
     p.material=materialFacts(p.specifications||{},springSourceText(p)).label;
    }
    p.colorValues=springBodyColourFacts(p,visual).colours;
    included.push(p);
   }
  }
  const identity=catalogueIdentityIndex(included,{reviews:await read('catalogue-identity-reviews.json',{})});
  const physical=applyAutumnPhysicalReviews(included.filter(p=>!identity.canonical['the-range:'+p.sku]),await read('autumn/physical-product-review.json',{}));
  const products=physical.products;
  const revision=createHash('sha256').update(JSON.stringify(products)).digest('hex');
  const status={revision,observedAt,products:products.length,reviewPending:pending.length,collectionComplete:true,
   totals:Object.fromEntries(AUTUMN_DEPARTMENTS.map(d=>[d.id,products.filter(p=>p.department===d.id).length])),
   officialSources:official.map(({id,url,audit})=>({id,url,...audit})),botanicalSource: spring.source?.complete?{observedAt:spring.observedAt,expected:spring.source.expected}:null,
   nativeVerified:photos.loaded,automaticArrivalChecks:true,emailAlertsEnabled:false};
  if(!products.length)throw Error('No verified autumn product with exact original photo');
  await atomicJson('web/autumn/catalogue.json',{...status,retailerId:'the-range',collectionId:'autumn',baselineReady:true,history,products});
  await atomicJson('web/autumn/status.json',status);
  await atomicJson('web/autumn/review.json',{observedAt,pending,aliases:{...identity.canonical,...physical.aliases}});
  await atomicJson('web/autumn/visual-cache.json',cache);
  await reader.close();closed=true;
  const native=reader.metrics();
  await budget.settle({credits:native.firecrawlCredits||0,receipt:native.receipt,report:{mode:'range-autumn',native,products:products.length}});
  await publishCollectionCheckpoint({stage:'autumn-catalogue'});
  console.log(JSON.stringify({phase:'autumn-catalogue',...status,officialSources:status.officialSources.map(x=>({id:x.id,expected:x.expected})),native}));
 }catch(error){
  if(!closed)await reader?.close().catch(()=>{});
  const native=reader?.metrics()||{};
  if(!closed)await budget.settle({credits:native.firecrawlCredits||0,receipt:native.receipt,report:{mode:'range-autumn',native,error:error.message}});
  throw error;
 }
}

if(process.argv[1]?.endsWith('/update-autumn.mjs'))await updateAutumn();
