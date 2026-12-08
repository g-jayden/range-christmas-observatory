import {ASDA_BOTANICAL_DEPARTMENTS,retailerBotanicalScope} from '../web/du-botanical-model.mjs';
import {retailerStorageSku} from '../web/retailers.mjs';

export const isAsdaBotanicalScope=id=>retailerBotanicalScope(id)?.retailerId==='asda';

export async function syncAsdaBotanicals(storage,body,{ownerId,verifyProductUrl,now=new Date()}={}){
 const observed=Date.parse(body.observedAt),at=now.getTime();
 if(body.complete!==true||!Number.isFinite(observed)||at-observed>86400000||observed>at||
  !/^[a-f0-9]{40}$/.test(body.committedRevision||'')||!Array.isArray(body.products))throw Error('Complete committed ASDA seasonal source required');
 const current=new Map();
 for(const p of body.products){
  const scope=retailerBotanicalScope(p.department),key=retailerStorageSku(p);
  if(p.retailerId!=='asda'||!/^\d{7,12}$/.test(p.sku)||p.inStock!==true||scope?.retailerId!=='asda'||scope.season!==p.collectionId||
    p.departmentIds?.length!==1||p.departmentIds[0]!==p.department||current.has(key))throw Error('Invalid seasonal ASDA SKU');
  if(p.sku.length===7){
   const u=new URL(p.sourceUrl);
   if(u.origin!=='https://www.asda.com'||!u.pathname.startsWith('/groceries/product/faux-plants-flowers/')||!u.pathname.endsWith('/'+p.sku))
    throw Error('Invalid ASDA Groceries SKU link');
  }else verifyProductUrl(p);
  current.set(key,p);
 }
 const result=await storage.transaction(async db=>{
  const previous=await db.get('asda-botanical-monitor'),baseline=await db.get('baseline/asda-botanical-v1');
  if(Date.parse(previous?.observedAt)>observed)return {superseded:true,queued:0};
  let queued=0;
  for(const [key,product] of current){
   const original=await db.get('seen/'+key),first=Date.parse(product.firstNewObservedAt);
   if(!baseline&&product.arrivalEvidence!=='observed-after-baseline'){
    if(!original&&!await db.get('pending/'+key))await db.put('seen/'+key,true);
   }else if(!original&&product.arrivalEvidence==='observed-after-baseline'&&Number.isFinite(first)&&first<=observed&&first>=Date.parse(baseline?.observedAt||body.observedAt)){
    const old=await db.get('pending/'+key);
    if(!old||old.unavailableSince){await db.put('pending/'+key,{...product,newStatus:true,firstDetectedAt:old?.firstDetectedAt||product.firstNewObservedAt});queued++;}
   }
  }
  for(const [key,product] of await db.list({prefix:'pending/asda:'})){
   if(isAsdaBotanicalScope(product.department)&&!current.has(retailerStorageSku(product))&&!product.unavailableSince)
    await db.put(key,{...product,unavailableSince:now.toISOString()});
  }
  if(!baseline)await db.put('baseline/asda-botanical-v1',{observedAt:body.observedAt});
  const owner=/^[a-f0-9]{64}$/.test(ownerId||'')?await db.get('sub/'+ownerId):null;
  if(owner?.confirmedAt&&!await db.get('asda-botanical-owner-opt-in')){
   await db.put('sub/'+ownerId,{...owner,scopes:[...new Set([...owner.scopes,...ASDA_BOTANICAL_DEPARTMENTS.map(d=>d.id)])]});
   await db.put('asda-botanical-owner-opt-in',now.toISOString());
  }
  await db.put('asda-botanical-monitor',{observedAt:body.observedAt,committedRevision:body.committedRevision,collectionComplete:true,products:current.size,checkedAt:now.toISOString()});
  return {queued,ownerSubscriptionConfigured:Boolean(owner?.confirmedAt)};
 });
 return {...result,collectionComplete:true,observedAt:body.observedAt};
}
