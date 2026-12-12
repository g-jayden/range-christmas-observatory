import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {arBotanicalProduct} from '../server/ar-botanical-products.mjs';
import {duBotanicalText} from '../server/du-botanical-policy.mjs';
import {AR_BOTANICAL_DEPARTMENTS} from '../web/du-botanical-model.mjs';
import {syncIndependentBotanicals} from '../cloud/asda-botanical-sync.mjs';
import {digestSourceBarrier} from '../cloud/daily-digest.mjs';
import {AR_BOTANICAL_OUTDOOR,arBotanicalOfferFromDetail,readArBotanicalShelf} from '../server/ar-botanical-source.mjs';
import {bindArListingPhotoReview} from '../server/ar-botanical-photo-review.mjs';

const at='2026-12-10T22:35:00Z',now=new Date('2026-12-10T23:05:00Z');
const listing={sku:'8389613',name:'Artificial Pink Tulips In White Ceramic Pot - 30cm',price:16,listedAt:at,deliverable:true,
 imageUrl:'https://media.4rgos.it/s/Argos/8389613_R_SET/1'};
const p=arBotanicalProduct(listing);
assert.equal(p.sourceDetailMode,'listing-photo-and-price');
assert.equal(p.priceGBP,16);
assert.equal(duBotanicalText(p).form,'potted');
assert(duBotanicalText(p).springMotif);
assert.equal(arBotanicalProduct({...listing,name:'Faux Christmas Wreath'}),null);
assert.equal(AR_BOTANICAL_DEPARTMENTS.length,12);
const autumn=arBotanicalProduct({...listing,name:'Faux Autumnal Wreath'});
assert(duBotanicalText(autumn).explicitAutumn);
assert.equal(duBotanicalText(autumn).form,'wreath');
const garland=arBotanicalProduct({...listing,name:'Faux Floral Autumn and Halloween Garland'});
assert(duBotanicalText(garland).explicitAutumn);
assert.equal(duBotanicalText(garland).form,'garland');
assert.equal(arBotanicalProduct({...listing,name:'NETTA 6FT 300 LED Indoor Outdoor Cherry Blossom Tree'}),null);
const stock={sku:listing.sku,structuredProduct:{name:listing.name,offers:{price:'16.00'}},flight:{availability:{deliverable:true}}};
assert.equal(arBotanicalOfferFromDetail(stock).deliverable,true);
assert.equal(arBotanicalOfferFromDetail({...stock,flight:{availability:{deliverable:true,globallyOutOfStock:true}}}).deliverable,false);
const fullOffers=[{id:listing.sku,attributes:listing},{id:'1480241',attributes:{name:'Artificial Obelisk Topiary'}}];
const counters={version:'1.0',currentPage:1,totalPages:1,totalNumberOfAllProducts:2,rank1CountForCurrentPage:1,
 products:[{id:listing.sku,title:listing.name}]};
const flight={pageProps:{productMetadata:{currentPage:1,numberOfResults:2,pageSize:60},productData:fullOffers}};
const html='<script id="sai-product-data">'+JSON.stringify(counters)+'</script><script>self.__next_f.push('+
 JSON.stringify([1,'a:'+JSON.stringify(flight)+'\n'])+')</script>';
const outdoor=await readArBotanicalShelf(AR_BOTANICAL_OUTDOOR,async()=>({html,observedAt:at}));
assert.deepEqual(outdoor.rows.map(row=>row.sku),[listing.sku,'1480241']);
assert.equal(outdoor.declared,2);
const photoBytes=await sharp({create:{width:196,height:196,channels:3,background:'#178136'}}).jpeg().toBuffer();
const unrelatedPhoto=await sharp({create:{width:196,height:196,channels:3,background:'#0d418a'}}).jpeg().toBuffer();
const photoRecord={hash:'candidate-original'};
const review={name:listing.name,listingPhotoSha256:createHash('sha256').update(photoBytes).digest('hex')};
const photoDependencies={sharp,nativeImage:async()=>photoRecord,readNative:async()=>photoBytes,
 fetcher:async url=>{
  assert.equal(url.pathname,'/s/Argos/'+listing.sku+'_R_SET/1');
  return new Response(photoBytes);
 }};
assert.equal((await bindArListingPhotoReview(p,review,photoDependencies)).photo,photoRecord);
assert.equal((await bindArListingPhotoReview(p,{...review,name:'Other plant'},photoDependencies)).issue,'changed-official-offer');
assert.equal((await bindArListingPhotoReview(p,review,{...photoDependencies,readNative:async()=>unrelatedPhoto})).issue,'listing-image-did-not-match-an-original');
assert.equal((await bindArListingPhotoReview(p,review,{...photoDependencies,fetcher:async()=>new Response(unrelatedPhoto)})).issue,'changed-official-listing-photo');
const dbValues=new Map(),db={get:async key=>dbValues.get(key),put:async(key,value)=>dbValues.set(key,value),
 list:async({prefix})=>new Map([...dbValues].filter(([key])=>key.startsWith(prefix))),transaction:async fn=>fn(db)};
const scope='ar-spring-potted',candidate={...p,department:scope,departmentIds:[scope],collectionId:'spring'};
const body={complete:true,observedAt:at,committedRevision:'a'.repeat(40),products:[candidate]};
assert.equal((await syncIndependentBotanicals('ar',db,body,{now})).queued,0);
assert((await digestSourceBarrier(db,[scope],+now)).ready);
assert(!(await digestSourceBarrier(db,['ar-tree'],+now)).ready);
await assert.rejects(syncIndependentBotanicals('ar',db,{...body,products:[{...candidate,sourceUrl:'https://www.argos.co.uk/product/8516747'}]},{now}),/exact SKU link/);
console.log('Argos exact SKU, source fallback, spring and autumn separation, independent confirmed inventory and no false baseline alert passed');
