import assert from 'node:assert/strict';
import {asdaBotanicalProducts} from '../server/asda-botanical-products.mjs';
import {duBotanicalText} from '../server/du-botanical-policy.mjs';
import {ASDA_BOTANICAL_DEPARTMENTS} from '../web/du-botanical-model.mjs';
import {inDepartment,isToday} from '../web/catalogue-model.mjs';
import {syncAsdaBotanicals} from '../cloud/asda-botanical-sync.mjs';
import {digestSourceBarrier} from '../cloud/daily-digest.mjs';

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
assert.equal(duBotanicalText(products[0]).form,'potted');
assert.equal(duBotanicalText(products[1]).form,'tree');
assert.throws(()=>asdaBotanicalProducts({...input,coverage:[{declared:5,observed:4}]}),/unreconciled/);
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
console.log('ASDA seasonal size, native SKU identity, Christmas and empty-planter exclusion, independent inventory gate and unique consolidated NEW event passed');
