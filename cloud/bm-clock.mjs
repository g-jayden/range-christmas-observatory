import{retailerSourceBusy}from'./retailer-clock-source.mjs';
import{hasCommittedRetailerSource}from'./retailer-published.mjs';
export async function dispatchBmDue({storage,env,now=Date.now(),fetcher=fetch,productionQueue}){
 await dispatchApprovedBmPublication({storage,env,now,fetcher});
 const base={firecrawlCredits:0,sourceRequestsMade:false,mailSent:false};if(!env.GITHUB_DISPATCH_TOKEN||!await storage.get('baseline/bm-christmas-v1'))return {...base,enabled:false};
 if(retailerSourceBusy(productionQueue,'bm'))return {...base,enabled:true,waiting:true,sameRetailerBusy:true};
 const shifted=new Date(now+28800000),day=shifted.toISOString().slice(0,10);const bootstrap=shifted.getUTCHours()<6&&day==='2026-12-08'&&
  !await storage.get('baseline/bm-botanical-v1')&&!await storage.get('bm-botanical-initial-dispatch');
 if(shifted.getUTCHours()<6&&!bootstrap)return {...base,enabled:true,due:false};
 if(bootstrap){
  let claimed=false;
  await storage.transaction(async db=>{
   if(await db.get('bm-botanical-initial-dispatch'))return;
   await db.put('bm-botanical-initial-dispatch',{startedAt:new Date(now).toISOString(),state:'dispatching'});
   claimed=true;
  });
  if(!claimed)return {...base,enabled:true,due:false};
  const status=await sendBmDispatch(fetcher,env);
  await storage.put('bm-botanical-initial-dispatch',{startedAt:new Date(now).toISOString(),status});
  return {...base,enabled:true,due:true,dispatched:status===204,status};
 }
 const status=await storage.get('bm-monitor');if(hasCommittedRetailerSource(status)&&Date.parse(status.observedAt)>=Date.parse(day+'T06:00:00+08:00'))return {...base,enabled:true,due:false};
 let claim;await storage.transaction(async db=>{const p=await db.get('bm-clock');if(p?.day===day&&(p.attempts>=3||p.pendingUntil>now||now-Date.parse(p.lastAttemptAt)<15*60000))return;claim={day,attempts:p?.day===day?p.attempts+1:1,lastAttemptAt:new Date(now).toISOString(),pendingUntil:now+120000};await db.put('bm-clock',claim);});
 if(!claim)return {...base,enabled:true,due:true,bounded:true};const statusCode=await sendBmDispatch(fetcher,env);
 await storage.put('bm-clock',{...claim,pendingUntil:0,lastStatus:statusCode});return {...base,enabled:true,due:true,dispatched:statusCode===204,status:statusCode,attempts:claim.attempts};
}

async function sendBmDispatch(fetcher,env){
 let statusCode=0;
 try{const r=await fetcher('https://api.github.com/repos/g-jayden/range-christmas-observatory/actions/workflows/bm.yml/dispatches',{method:'POST',headers:{authorization:'Bearer '+env.GITHUB_DISPATCH_TOKEN,accept:'application/vnd.github+json','content-type':'application/json','user-agent':'range-christmas-scheduler','x-github-api-version':'2022-11-28'},body:JSON.stringify({ref:'main',inputs:{mode:'daily'}}),signal:AbortSignal.timeout(20000)});statusCode=r.status;}catch{}
 return statusCode;
}

// A source-free recovery for an already committed and verified catalogue.
async function dispatchApprovedBmPublication({storage,env,now,fetcher}){
 const revision=env.APPROVED_BM_BOTANICAL_PUBLISH;
 if(!/^[a-f0-9]{40}$/.test(revision||'')||!env.GITHUB_DISPATCH_TOKEN||now>=Date.parse('2026-12-09T00:00:00Z'))return;
 const key='bm-botanical-pages/'+revision;
 let claim;
 await storage.transaction(async db=>{
  if(await db.get(key))return;
  claim={revision,startedAt:new Date(now).toISOString(),state:'checking'};
  await db.put(key,claim);
 });
 if(!claim)return;
 try{
  const base='https://api.github.com/repos/g-jayden/range-christmas-observatory/actions/workflows/static-pages.yml';
  const headers={authorization:'Bearer '+env.GITHUB_DISPATCH_TOKEN,accept:'application/vnd.github+json','content-type':'application/json',
   'user-agent':'range-christmas-scheduler','x-github-api-version':'2022-11-28'};
  const existing=await fetcher(base+'/runs?head_sha='+revision+'&per_page=10',{headers,signal:AbortSignal.timeout(12000)});
  if(!existing.ok)throw Error('publication status HTTP '+existing.status);
  const running=(await existing.json()).workflow_runs.find(run=>run.status!=='completed'||run.conclusion==='success');
  if(running){await storage.put(key,{...claim,state:'already-requested',runId:running.id});return;}
  const request=await fetcher(base+'/dispatches',{method:'POST',headers,body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(20000)});
  await storage.put(key,{...claim,state:request.status===204?'requested':'dispatch-failed',status:request.status});
 }catch(error){await storage.put(key,{...claim,state:'check-failed',error:String(error.message).slice(0,150)});}
}
