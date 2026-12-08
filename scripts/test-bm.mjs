import assert from 'node:assert/strict';import fs from 'node:fs/promises';
await import('./test-firecrawl-stream-response.mjs');
import {buildBmSnapshot,bmGallery} from '../server/bm-products.mjs';import {bmDirectoryScript} from '../server/bm-source.mjs';import {BM_DEPARTMENTS,bmMemberships} from '../web/bm-model.mjs';import {isToday,isNew} from '../web/catalogue-model.mjs';
const d=JSON.parse(await fs.readFile('test/fixtures/bm-directory.json')),initial=buildBmSnapshot(d),get=(s,id)=>s.products.find(p=>p.sku===id),green=get(initial,'4131861'),snow=get(initial,'4131862');
assert.equal(BM_DEPARTMENTS.length,6);assert.equal(green.productCode,snow.productCode);assert.notEqual(green.sku,snow.sku);assert.notEqual(green.variantId,snow.variantId);assert.notEqual(green.images[0],snow.images[0]);assert(green.originalImages.every(g=>g.selectedSku===green.sku&&g.sourceRecordId===green.bmSource.recordId));assert.match(green.sourceDescription,/90cm/);assert.equal(green.dimensions.values.Height,90);assert.match(green.availabilityNote,/individual store inventory is not guaranteed/);
for(const p of initial.products){assert.equal(isToday(p,d.observedAt),false);assert.equal(p.detailEvidence.selectedSku,p.sku);assert(p.images.every(u=>new URL(u).origin==='https://cdn.bmstores.co.uk'));assert(p.priceGBP>0);}
for(const id of ['426227','424723','413346'])assert.equal(get(initial,id).department,null,'Hook, skirt or food cannot enter the requested six-category statistics');assert.equal(get(initial,'436587').department,'bm-garland');assert.equal(bmMemberships({baseName:'Mini Wreath Hanging Tree Decoration',bmSource:{groups:['baubles']}}).primary,'bm-baubles');assert.equal(bmMemberships({baseName:'9ft Garland Artificial Wreath Green',bmSource:{groups:['wreaths-garlands']}}).primary,'bm-garland');assert.equal(bmMemberships({baseName:'Autumn Wreath',bmSource:{groups:['wreaths-garlands']}}).primary,null);
const tree=get(initial,'387183');assert.equal(tree.images.length,2,'3-5ft in historical filenames means the documented 3.5ft product, not a 5ft reference');assert.equal(tree.sourceFamilyReferenceImages.length,0);assert(get(initial,'437232').sharedGallery);assert(get(initial,'437232').originalImages.every(g=>g.sourceFamilyShared));assert.equal(get(initial,'354937').heightCm,null,'A 40-60cm range must not become an invented exact height');assert(!get(initial,'354937').dimensions.values.Height);assert(!get(initial,'354937').dimensions.values.Max,'A source range must not enter numeric size charts as its upper endpoint');assert.equal(green.dimensions.values.Max,undefined,'A title height must not be repeated as a second maximum dimension');assert.equal(green.style,'标准款','Snowy in the list of other designs cannot change the selected green tree style');
const changed=structuredClone(d),h=changed.categories.flatMap(c=>c.rows).find(h=>h.productcode==='425409');h.productlastpricehideview=false;h.productlastprice=h.productsellprice+5;h.isnewarrival=true;changed.observedAt='2026-11-11T01:00:00Z';const arrived=buildBmSnapshot(changed,{previous:{products:[],notificationBaselineReady:true}}),p=get(arrived,'425409');assert.equal(p.originalPrice,Math.round((h.productsellprice+5)*100));assert.equal(p.originalPriceKind,'WAS');assert.equal(isToday(p,changed.observedAt),true);assert.equal(isToday(p,'2026-11-11T16:00:00Z'),false);assert.equal(isNew(p),true);
assert.equal(get(buildBmSnapshot(changed,{previous:{...initial,notificationBaselineReady:true}}),'425409').firstNewObservedAt,undefined,'Initial assortment must not become a fake new-arrival email');h.productlastpricehideview=true;h.productrrphideview=true;assert.equal(get(buildBmSnapshot(changed),'425409').originalPrice,null,'A hidden WAS/RRP may not appear as a real source reduction');
const broken=structuredClone(d);broken.categories[0].declared++;assert.throws(()=>buildBmSnapshot(broken),/incomplete/);assert.throws(()=>buildBmSnapshot({...d,complete:false}),/Complete/);
const script=bmDirectoryScript();assert(script.includes('restrictedApiKey'));assert(!script.includes('attributesToRetrieve:["*"]'));assert(!script.includes("'referer'"));assert(!script.includes("'origin'"));
console.log('B&M exact variant codes, native gallery identity, source completeness, physical categories, size ranges, native reductions, initial baseline and Beijing midnight passed');

const {bmImageFresh}=await import('../server/bm-image-freshness.mjs');const now=Date.parse('2026-11-11T00:00:00Z'),cached={file:'images/bm/test.jpg',checkedAt:'2026-11-10T00:00:00Z'};assert.equal(bmImageFresh(cached,'2026-11-11T00:00:00Z',{now}),false,'Every new source snapshot must conditionally revalidate prior image bytes');assert.equal(bmImageFresh(cached,'2026-11-09T23:59:00Z',{now}),true,'A repeat of an already verified observation must not download unchanged bytes again');assert.equal(bmImageFresh(cached,'invalid',{now}),false);

for(const id of ['4370711','4370712','4370741','4370742'])assert.equal(get(initial,id).department,'bm-lights','Illuminated heart/star designs must not become round Christmas wreaths');assert.equal(get(initial,'4370741').dimensions.values.Width,40);assert.equal(get(initial,'4370742').dimensions.maxCm,40);assert.equal(get(initial,'4370721').dimensions.maxCm,38);assert.equal(get(initial,'4370722').department,'bm-wreath');assert.equal(get(initial,'4370711').dimensions.maxCm,36);assert(get(initial,'4370741').material.includes('榛树枝'));assert(!get(initial,'387185').material.includes('204'),'Branch tip count is not a material');

const {collectBmDirectory}=await import('../server/bm-directory-transport.mjs');let calls=0;
const captured=await collectBmDirectory({key:'fixture-only',pause:async()=>{},fetcher:async(url,options)=>{calls++;const b=JSON.parse(options.body);assert(!('proxy'in b));assert(!('location'in b));assert(b.actions[0].script.includes('real browser origin')||b.actions[0].script.includes('browser origin required'));if(calls===1)throw Object.assign(Error('fetch failed'),{cause:{code:'UND_ERR_CONNECT_TIMEOUT'}});return Response.json({success:true,data:{metadata:{creditsUsed:1,statusCode:200}}});}});assert.equal(calls,2);assert.equal(captured.result.data.metadata.creditsUsed,1);
calls=0;await assert.rejects(collectBmDirectory({key:'fixture-only',fetcher:async()=>{calls++;throw Object.assign(Error('response lost'),{cause:{code:'UND_ERR_SOCKET'}});}}),e=>e.requestMayHaveBeenSent===true&&e.transportCode==='UND_ERR_SOCKET');assert.equal(calls,1,'An ambiguous paid response must not be retried as a free connection failure');
console.log('B&M uses the provider default route; a proved preconnection failure has one bounded retry while an ambiguous lost response never creates a fake confirmed fee or a duplicate paid request.');

const{fetchFirecrawlFresh}=await import('../server/firecrawl-fresh-connection.mjs'),{EventEmitter}=await import('node:events');let usedOptions,submitted;const api=await fetchFirecrawlFresh('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{authorization:'Bearer fixture-only'},body:'{"url":"https://www.bmstores.co.uk/products/christmas"}'},{request:(url,options,onResponse)=>{assert.equal(url.origin,'https://api.firecrawl.dev');usedOptions=options;const req=new EventEmitter();req.end=body=>{submitted=body;queueMicrotask(()=>{const res=new EventEmitter();res.statusCode=200;res.headers={'content-type':'application/json'};onResponse(res);res.emit('data',Buffer.from('{"success":true}'));res.emit('end');});};req.destroy=error=>req.emit('error',error);return req;}});assert.equal(usedOptions.agent,false,'The paid POST must not reuse an API socket left idle during Git publication');assert.equal(usedOptions.method,'POST');assert.equal((await api.json()).success,true);assert.equal(JSON.parse(submitted).url,'https://www.bmstores.co.uk/products/christmas');assert.throws(()=>fetchFirecrawlFresh('https://other.invalid/v2/scrape'),/Exact Firecrawl/);console.log('The B&M paid request uses a fresh standard TLS connection after long Git checkpoints, sends once, and never redirects a credential to another host.');

const {bmBotanicalProducts}=await import('../server/bm-botanical-products.mjs');
const {duBotanicalText,duBotanicalPhotoDecision}=await import('../server/du-botanical-policy.mjs');
const floralPath='Home & Furniture > Home Accessories > Vases & Artificial Flowers';
const fakeBotanical=(sku,title,{description='',stock='In Stock',category=floralPath,photo='vase'}={})=>({
 objectID:'item-'+sku,productcode:sku,productcodebm:'440023',title,productstockstatus:stock,productsellprice:3.5,url:'/products/artificial-flower-'+sku,
 longdescription:description,globaldisclaimer:'This product is artificial.',acategoryhierarchical:{lvl2:[category]},
 aproductimages:[{objectID:'photo-'+sku,imgfull:'https://cdn.bmstores.co.uk/images/hpcProductImage/imgFull/'+photo+'.jpg'}]
});
const rawBotanical={complete:true,observedAt:d.observedAt,coverage:[{id:'directory:'+floralPath,declared:6,observed:6}],rows:[
 fakeBotanical('4400231','Foliage in Handbag Vase - White',{stock:'Hurry Low Stock',description:'Artificial yellow tulip arrangement in a white vase.'}),
 fakeBotanical('4400232','Foliage in Handbag Vase - Pink',{description:'Artificial pink tulip arrangement in a pink vase.'}),
 fakeBotanical('4400233','Artificial Maple Stem - Rust',{photo:'maple',description:'A rust autumn maple stem.'}),
 fakeBotanical('4400234','Green Foliage Mantle Garland',{category:'Christmas > Christmas Decorations > Wreaths and Garlands'}),
 fakeBotanical('4400235','Artificial Daisy Stem',{stock:'Out of Stock'}),
 fakeBotanical('4400236','LEGO Botanicals Tulip Bouquet',{description:'Artificial flower building kit.'})
]};
const botanicals=bmBotanicalProducts(rawBotanical);
const botanicalVisual={imageHash:'a'.repeat(64),form:{potted:.91,stems:.72,other:.03},season:{spring:.7,autumn:.05,green:.4,christmas:.01}};
assert.equal(botanicals.some(p=>p.sku==='4400235'),false);
assert.equal(botanicals.some(p=>p.sku==='4400236'),false,'Building toys only imitate artificial flowers');
const spring=botanicals.find(p=>p.sku==='4400231'),autumn=botanicals.find(p=>p.sku==='4400233'),xmas=botanicals.find(p=>p.sku==='4400234');
assert.equal(spring.priceGBP,3.5);assert.equal(spring.originalImages[0].selectedSku,spring.sku);
assert.equal(duBotanicalText(spring).form,'potted');
assert.equal(duBotanicalPhotoDecision(duBotanicalText(spring),botanicalVisual,{warm:.01,green:.26,spring:.65},{document:.01}).season,'spring');
assert.equal(duBotanicalPhotoDecision(duBotanicalText(autumn),{...botanicalVisual,season:{spring:.03,autumn:.73,green:.07,christmas:.03}},{warm:.71,green:.1,spring:.02},{document:.01}).season,'autumn');
assert.equal(duBotanicalText(xmas).disposition,'exclude','A generic title does not override a Christmas category');
assert.throws(()=>bmBotanicalProducts({...rawBotanical,coverage:[{declared:6,observed:5}]}),/coverage/);
const bonsai=fakeBotanical('423997','Warm Earth Small Bonsai in Ribbed Pot',{description:'An artificial evergreen bonsai.'});
bonsai.acategoryhierarchical.lvl2.push('Christmas > Christmas Gifts > For Home');
const set=fakeBotanical('434844','Diffuser & Plant Set - Vanilla & Tonka',{description:'Includes an artificial plant and tray.',category:'Home & Furniture > Home Accessories > Candles & Diffusers'});
const otherProducts=bmBotanicalProducts({...rawBotanical,rows:[bonsai,set,
 fakeBotanical('415950','Candle and Diffuser Set with Succulent',{description:'Includes a succulent.'}),
 fakeBotanical('428739','Willow Tree Silk Emulsion Paint',{description:'Realistic finish in a tree-inspired colour.'})]});
assert.deepEqual(otherProducts.map(p=>p.sku),['423997','434844']);
assert.equal(duBotanicalText(otherProducts[0]).form,'tree','An ordinary bonsai can appear in a Christmas gift promotion');
assert.equal(duBotanicalText(otherProducts[1]).form,'potted','A set with an explicitly artificial plant retains its potted form');
const {productNames}=await import('../web/product-names.mjs');
assert.match(productNames({...otherProducts[1],department:'bm-spring-potted'}).zh,/香薰套装/);
console.log('B&M botanical directory reconciliation, exact low-stock variant, seasonal form and native colour, Christmas exclusion passed.');
