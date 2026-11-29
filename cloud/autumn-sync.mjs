import {AUTUMN_DEPARTMENTS,isAutumnScope} from '../web/autumn-model.mjs';
import {unrelatedProductPhoto} from '../web/sku-source-policy.mjs';

const hash=/^[a-f0-9]{64}$/;
const sku=/^\d{1,12}$/;
const iso=v=>Date.parse(v);

// A seasonal scan uses the same Range SKU keys, so a product that appeared
// in a different season cannot be mailed a second time under another key.
export async function syncAutumnInventory({body,storage,ownerId,verifyProduct,now=new Date().toISOString()}){
 const at=iso(body?.observedAt),time=iso(now);
 if(!Number.isFinite(at)||at>time||!body.collectionComplete||!/^[a-f0-9]{40}$/.test(body.committedRevision||'')||
    !Array.isArray(body.products)||!Array.isArray(body.pending)||!body.products.length||
    body.reviewPending!==body.pending.length||![2,3].includes(body.officialSources?.length)||
    new Set(body.officialSources.map(x=>x.id)).size!==body.officialSources.length||
    !['4127867','4127870'].every(id=>body.officialSources.some(x=>x.id===id))||
    !body.officialSources.every(x=>['4127867','4127870','4308818'].includes(x.id)&&x.complete===true&&x.expected===x.unique&&x.expected===x.observed))
  throw Error('Committed official autumn inventory required');
 const unique=new Map();
 for(const p of body.products){
  if(!sku.test(p.sku)||unique.has(p.sku)||p.collectionId!=='autumn'||p.retailerId!=='the-range'||p.inStock!==true||
     !isAutumnScope(p.department)||p.departmentIds?.length!==1||p.departmentIds[0]!==p.department||
     !Number.isFinite(p.priceGBP)||p.priceGBP<0||!hash.test(p.originalImageEvidence?.sha256||'')||
     p.originalImageEvidence.sha256!==p.autumnEvidence?.imageHash||p.autumnEvidence?.state!=='include'||unrelatedProductPhoto(p)||
     !p.originalImages?.some(g=>g.url===p.originalImageEvidence.sourceUrl&&String(g.selectedSku)===p.sku))
    throw Error('Each autumn product needs exact offer, department and original photo');
  verifyProduct(p);unique.set(p.sku,p);
 }
 const day=new Date(time+28800000).toISOString().slice(0,10),start=iso(day+'T06:00:00+08:00');
 const fresh=at>=start&&iso(body.botanicalSource?.observedAt)>=start&&iso(body.botanicalSource?.observedAt)<=time;
 return await storage.transaction(async db=>{
  const prior=await db.get('autumn-monitor');
  if(iso(prior?.observedAt)>at)return {ignored:true};
  const baseline=await db.get('baseline/range-autumn-v1');
  if(!baseline)await db.put('baseline/range-autumn-v1',{observedAt:body.observedAt,skus:unique.size});
  for(const p of unique.values()){
   const existing=await db.get('pending/'+p.sku);
   if(p.newStatus!==true)continue;
   if(!baseline||p.arrivalEvidence!=='observed-after-baseline'){
    if(!existing&&!await db.get('event/'+p.sku))await db.put('seen/'+p.sku,true);
    continue;
   }
   if(!fresh||iso(p.firstNewObservedAt)<=iso(baseline.observedAt)||await db.get('seen/'+p.sku)||await db.get('event/'+p.sku))continue;
   if(existing&&existing.collectionId!=='autumn')continue;
   await db.put('pending/'+p.sku,{...p,firstDetectedAt:existing?.firstDetectedAt||p.firstNewObservedAt});
  }
  if(fresh)for(const [key,p] of await db.list({prefix:'pending/'})){
   if(p.collectionId!=='autumn'||unique.has(p.sku)||p.unavailableSince)continue;
   // Await a recoverable current gallery instead of treating it as disappearance.
   if(body.pending.some(row=>row.sku===p.sku))continue;
   await db.put(key,{...p,unavailableSince:now});
  }
  let evidencePending=0;
  if(baseline)for(const p of body.pending){
   if(!sku.test(p.sku)||!isAutumnScope(p.department))throw Error('Invalid pending autumn identity');
   if(!p.firstNewObservedAt||!(iso(p.firstNewObservedAt)>iso(baseline.observedAt)))continue;
   if(!await db.get('seen/'+p.sku)&&!await db.get('event/'+p.sku))evidencePending++;
  }
  if(fresh&&evidencePending===0&&hash.test(ownerId||'')&&!await db.get('autumn-owner-opt-in')){
   const sub=await db.get('sub/'+ownerId);
   if(sub?.confirmedAt){await db.put('sub/'+ownerId,{...sub,scopes:[...new Set([...sub.scopes,...AUTUMN_DEPARTMENTS.map(d=>d.id)])]});
    await db.put('autumn-owner-opt-in',now);}
  }
  await db.put('autumn-monitor',{observedAt:body.observedAt,botanicalObservedAt:body.botanicalSource?.observedAt,
   committedRevision:body.committedRevision,collectionComplete:fresh,automaticArrivalChecks:true,evidencePending,checkedAt:now,products:unique.size});
  return {baselineReady:true,sourceFresh:fresh,evidencePending,products:unique.size,ownerSubscriptionConfigured:Boolean(await db.get('autumn-owner-opt-in'))};
 });
}

export async function dispatchAutumnDue({storage,env,now=Date.now(),fetcher=fetch}){
 const shifted=new Date(now+28800000),day=shifted.toISOString().slice(0,10),minutes=shifted.getUTCHours()*60+shifted.getUTCMinutes();
 if(minutes<380||minutes>=540||!env.GITHUB_DISPATCH_TOKEN||!await storage.get('baseline/range-autumn-v1'))return {due:false};
 const start=iso(day+'T06:00:00+08:00'),monitor=await storage.get('autumn-monitor');
 if(iso(monitor?.observedAt)>=start&&monitor.collectionComplete)return {due:false};
 const api='https://api.github.com/repos/g-jayden/range-christmas-observatory/actions/workflows/autumn.yml';
 const headers={authorization:'Bearer '+env.GITHUB_DISPATCH_TOKEN,accept:'application/vnd.github+json','content-type':'application/json'};
 const state=await storage.get('autumn-clock');
 if(state?.day===day&&(state.attempts>=2||now-iso(state.lastAt)<25*60000))return {due:false};
 const check=await fetcher(api+'/runs?branch=main&per_page=6',{headers,signal:AbortSignal.timeout(16000)});
 if(!check.ok)return {due:true,dispatchAccepted:false,status:check.status};
 const result=await check.json();
 if(result.workflow_runs?.some(run=>iso(run.created_at)>=start&&['queued','in_progress','waiting','requested','pending','action_required'].includes(run.status)))
  return {due:true,alreadyRunning:true};
 let claimed=false;
 await storage.transaction(async tx=>{
  const current=await tx.get('autumn-clock');
  if(current?.day===day&&(current.attempts>=2||now-iso(current.lastAt)<25*60000))return;
  await tx.put('autumn-clock',{day,lastAt:new Date(now).toISOString(),attempts:current?.day===day?current.attempts+1:1});
  claimed=true;
 });
 if(!claimed)return {due:false};
 const request=await fetcher(api+'/dispatches',{method:'POST',headers,body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(16000)});
 return {due:true,dispatchAccepted:request.status===204,status:request.status};
}
