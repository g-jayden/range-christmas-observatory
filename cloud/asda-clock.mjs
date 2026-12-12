import {retailerSourceBusy} from './retailer-clock-source.mjs';
import {hasCommittedRetailerSource} from './retailer-published.mjs';

const christmas={
 id:'asda',baseline:'asda-christmas-v1',monitor:'asda-monitor',minutes:360,
 isComplete:hasCommittedRetailerSource,inputs:{rebuildOnly:false}
};
const botanicals={
 id:'asda-botanicals',baseline:'asda-botanical-v1',monitor:'asda-botanical-monitor',minutes:370,
 isComplete:source=>source?.collectionComplete===true&&/^[a-f0-9]{40}$/.test(source.committedRevision||''),
 inputs:{refreshDetails:false}
};

async function dispatchCollection({storage,env,now=Date.now(),fetcher=fetch,productionQueue},target){
 const base={firecrawlCredits:0,sourceRequestsMade:false,mailSent:false};
 if(!env.GITHUB_DISPATCH_TOKEN||!await storage.get('baseline/'+target.baseline))return {...base,enabled:false};
 if(retailerSourceBusy(productionQueue,target.id))return {...base,enabled:true,waiting:true,sameRetailerBusy:true};
 const shifted=new Date(now+28800000),day=shifted.toISOString().slice(0,10);
 if(shifted.getUTCHours()*60+shifted.getUTCMinutes()<target.minutes)return {...base,enabled:true,due:false};
 const source=await storage.get(target.monitor);
 if(target.isComplete(source)&&Date.parse(source.observedAt)>=Date.parse(day+'T06:00:00+08:00'))return {...base,enabled:true,due:false};
 const key=target.id+'-clock';
 let claim;
 await storage.transaction(async db=>{
  const previous=await db.get(key);
  if(previous?.day===day&&(previous.attempts>=3||previous.pendingUntil>now||now-Date.parse(previous.lastAttemptAt)<15*60000))return;
  claim={day,attempts:previous?.day===day?previous.attempts+1:1,lastAttemptAt:new Date(now).toISOString(),pendingUntil:now+120000};
  await db.put(key,claim);
 });
 if(!claim)return {...base,enabled:true,due:true,bounded:true};
 let status=0;
 try{
  const response=await fetcher('https://api.github.com/repos/g-jayden/range-christmas-observatory/actions/workflows/'+target.id+'.yml/dispatches',{
   method:'POST',headers:{authorization:'Bearer '+env.GITHUB_DISPATCH_TOKEN,accept:'application/vnd.github+json','content-type':'application/json','user-agent':'range-christmas-scheduler','x-github-api-version':'2022-11-28'},
   body:JSON.stringify({ref:'main',inputs:target.inputs}),signal:AbortSignal.timeout(20000)
  });
  status=response.status;
 }catch{}
 await storage.put(key,{...claim,pendingUntil:0,lastStatus:status});
 return {...base,enabled:true,due:true,dispatched:status===204,status,attempts:claim.attempts};
}

export const dispatchAsdaDue=options=>dispatchCollection(options,christmas);
export const dispatchAsdaBotanicalsDue=options=>dispatchCollection(options,botanicals);

export const dispatchArgosBotanicalsDue=options=>dispatchCollection(options,{...botanicals,
 id:'ar-botanicals',baseline:'ar-botanical-v1',monitor:'ar-botanical-monitor'
});
