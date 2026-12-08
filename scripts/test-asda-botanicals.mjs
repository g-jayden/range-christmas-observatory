import assert from 'node:assert/strict';
import {asdaBotanicalProducts,asdaPreviouslyExcludedOffer} from '../server/asda-botanical-products.mjs';
import {duBotanicalText} from '../server/du-botanical-policy.mjs';
import {ASDA_BOTANICAL_DEPARTMENTS} from '../web/du-botanical-model.mjs';
import {inDepartment,isToday} from '../web/catalogue-model.mjs';
import {dispatchAsdaBotanicalsDue} from '../cloud/asda-clock.mjs';
import {syncAsdaBotanicals} from '../cloud/asda-botanical-sync.mjs';
import {digestSourceBarrier} from '../cloud/daily-digest.mjs';
import {asdaGroceryResults} from '../server/asda-grocery-botanicals.mjs';

const stamp='2026-12-08T22:30:00.000Z',now=new Date('2026-12-08T23:35:00.000Z');
const row=(id,name,category='D26M18G01C07')=>({id,name,productAvailable:true,primaryCategoryID:category,URL:'https://direct.asda.com/george/home/artificial-plants/example/'+id+',default,pd.html',price:{list:{value:12,currency:'GBP'}},media:{images:[{image:{url:'https://asda.scene7.com/is/image/Asda/native-'+id+'?wid=218'}}]}});
const input={complete:true,observedAt:stamp,coverage:[{declared:5,observed:5}],rows:[
 row('060194406','Artificial String of Hearts in Ceramic Pot'),row('060193629','90cm Artificial Red Acer Tree'),
 row('060193366','Green Artificial Fern Christmas Wreath','D18M2G1C9'),row('060184359','Love Life Plant Pot - Home'),
 row('060161334','LEGO Botanicals Daisies - Artificial Flowers 11508')
]};
const products=asdaBotanicalProducts(input);
assert.equal(ASDA_BOTANICAL_DEPARTMENTS.length,12);
assert.deepEqual(products.map(p=>p.sku),['060194406','060193629']);
assert.equal(products[0].detailsReady,false);
assert.equal(products[0].originalImages[0].selectedSku,products[0].sku);
assert.equal(products[0].priceGBP,12);
const reviewedExclusion={exclude:true,reason:'Non-seasonal exact offer',imageHash:'a'.repeat(64),
 imageUrl:products[0].images[0].replace('?scl=1','?wid=1200'),sourceListingHash:products[0].detailEvidence.sourceListingHash};
assert(asdaPreviouslyExcludedOffer(products[0],reviewedExclusion));
assert(!asdaPreviouslyExcludedOffer(products[0],{...reviewedExclusion,imageUrl:products[1].images[0]}));
assert(!asdaPreviouslyExcludedOffer(products[1],reviewedExclusion));

assert.equal(duBotanicalText(products[0]).form,'potted');
assert.equal(duBotanicalText(products[1]).form,'tree');
assert.throws(()=>asdaBotanicalProducts({...input,coverage:[{declared:5,observed:4}]}),/unreconciled/);
const groceryUrl='https://www.asda.com/groceries/product/faux-plants-flowers/cream-bottom-planter/7380021';
const grocery={sku:'7380021',url:groceryUrl,title:'Cream Bottom Planter',barcode:'5057172880980',category:'1215685921565',available:true,price:6,colour:'green',detailObservedAt:stamp,
 description:'Faux Plant in a cream speckled ceramic bottom Shaped Pot.',images:['https://asdagroceries.scene7.com/is/image/asdagroceries/T_5057172880980?scl=1']};
assert.equal(asdaBotanicalProducts({...input,groceries:[grocery]}).at(-1).sourceForm,'potted');
const duplicate=row('060222233','Faux Plant in Cream Pot');duplicate.media.images[0].image.url='https://asda.scene7.com/is/image/Asda/5057172880980?wid=218';
assert(!asdaBotanicalProducts({...input,rows:[...input.rows,duplicate],groceries:[grocery]}).some(p=>p.sku===grocery.sku));
const shelf=`<span data-locator="txt_search_results_number">(1 search results)</span><div data-testid="search-pagination"><div id="7380021" class="product-module fixture"><img src="https://asdagroceries.scene7.com/is/image/asdagroceries/T_5057172880980?$ProdListProd$"><a data-locator="txt-product-name" href="${groceryUrl}">Cream Bottom Planter</a><p data-locator="txt-product-price">£6.00</p><button data-locator="btn-module-add">Add</button></div></div>`;
assert.equal(asdaGroceryResults(shelf,'https://www.asda.com/groceries/search/faux%20plant').offers[0].sku,'7380021');
assert.throws(()=>asdaGroceryResults(shelf.replace('1 search results','2 search results'),'https://www.asda.com/groceries/search/faux%20plant'),/did not reconcile/);
const department='asda-spring-potted',product={...products[0],department,departmentIds:[department],collectionId:'spring',botanicalAudit:{disposition:'include'}};
assert(inDepartment(product,department));
assert(!inDepartment(product,'asda-autumn-potted'));
assert(!isToday(product,now));
const entries=new Map(),db={get:async k=>entries.get(k),put:async(k,v)=>entries.set(k,v),list:async({prefix})=>new Map([...entries].filter(([k])=>k.startsWith(prefix))),transaction:async fn=>fn(db)};
const ownerId='a'.repeat(64),options={ownerId,now,verifyProductUrl:p=>assert.equal(new URL(p.sourceUrl).origin,'https://direct.asda.com')};
await db.put('sub/'+ownerId,{confirmedAt:'2026-12-01T00:00:00Z',scopes:['asda-tree']});
const scan={complete:true,observedAt:stamp,committedRevision:'f'.repeat(40),products:[product]};
assert.equal((await syncAsdaBotanicals(db,scan,options)).queued,0);
assert.equal((await digestSourceBarrier(db,[department],now.getTime())).ready,true);
assert.equal((await digestSourceBarrier(db,['asda-tree'],now.getTime())).ready,false);
const next={...product,sku:products[1].sku,sourceUrl:products[1].sourceUrl,arrivalEvidence:'observed-after-baseline',firstNewObservedAt:'2026-12-08T23:00:00Z'};
assert.equal((await syncAsdaBotanicals(db,{...scan,observedAt:next.firstNewObservedAt,products:[product,next]},options)).queued,1);
assert.equal((await syncAsdaBotanicals(db,{...scan,observedAt:next.firstNewObservedAt,products:[product,next]},options)).queued,0);
const clockOptions={storage:db,env:{GITHUB_DISPATCH_TOKEN:'fixture'},now:now.getTime(),fetcher:async (url,request)=>{
 assert(url.endsWith('/asda-botanicals.yml/dispatches'));
 assert.deepEqual(JSON.parse(request.body),{ref:'main',inputs:{refreshDetails:false}});
 return new Response(null,{status:204});
}};
assert.equal((await dispatchAsdaBotanicalsDue(clockOptions)).due,false,'Current committed inventory requires no source request');
await db.put('asda-botanical-monitor',{collectionComplete:true,committedRevision:'f'.repeat(40),observedAt:'2026-12-08T21:41:00Z'});
assert.equal((await dispatchAsdaBotanicalsDue({...clockOptions,now:Date.parse('2026-12-08T22:09:00Z')})).due,false);
assert.equal((await dispatchAsdaBotanicalsDue({...clockOptions,productionQueue:{independentActive:[{path:'.github/workflows/asda-botanicals.yml'}]}})).sameRetailerBusy,true);
assert.equal((await dispatchAsdaBotanicalsDue(clockOptions)).dispatched,true);
assert.equal((await dispatchAsdaBotanicalsDue(clockOptions)).bounded,true);
console.log('ASDA seasonal size, native SKU identity, Christmas and empty-planter exclusion, independent inventory gate and unique consolidated NEW event passed');
