import{fetchFirecrawlFresh}from'./firecrawl-fresh-connection.mjs';
import {bmDirectoryScript} from './bm-source.mjs';
// Retry only failures which prove the HTTP connection was never established.
// A lost response after a request was sent remains an unknown receipt.
const PRECONNECT=new Set(['UND_ERR_CONNECT_TIMEOUT','ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ENETUNREACH']);
export async function collectBmDirectory({key,includeBotanicals=false,fetcher=fetchFirecrawlFresh,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const body={url:'https://www.bmstores.co.uk/products/christmas',formats:['markdown'],onlyMainContent:false,maxAge:0,parsers:[],timeout:90000,actions:[{type:'executeJavascript',script:bmDirectoryScript({includeBotanicals})}]};
 for(let attempt=0;attempt<2;attempt++){
  let response;try{response=await fetcher('https://api.firecrawl.dev/v2/scrape',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(115000)});}catch(e){const code=e.cause?.code||e.code;if(attempt===0&&PRECONNECT.has(code)){await pause(1000);continue;}throw Object.assign(Error('B&M collector connection failed'+(code?' ('+code+')':'')),{cause:e,requestMayHaveBeenSent:!PRECONNECT.has(code),transportCode:code});}
  const result=await response.json();return {response,result};
 }
}

// Use the same origin-bound storefront reader in an ordinary local Chrome
// session before requesting the paid renderer.
export async function collectBmDirectoryFree({includeBotanicals=false,openBrowser}={}){
 let browser,timer;
 try{
  const launch=openBrowser||(()=>import('playwright').then(({chromium})=>chromium.launch({channel:'chrome',headless:true,timeout:15000})));
  browser=await launch();
  const page=await browser.newPage({locale:'en-GB'});
  const response=await page.goto('https://www.bmstores.co.uk/products/christmas',{waitUntil:'domcontentloaded',timeout:22000});
  if(!response?.ok())throw Error('Official B&M Chrome HTTP '+(response?.status()??0));
  await page.locator('[data-config="algolia"]').waitFor({state:'attached',timeout:5000});
  const directory=await Promise.race([page.evaluate(bmDirectoryScript({includeBotanicals})),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('B&M Chrome directory timed out')),65000);})]);
  if(directory?.complete!==true||includeBotanicals&&directory.botanical?.complete!==true)
   throw Error(directory?.botanical?.error||'B&M Chrome directory did not reconcile');
  return {directory};
 }catch(error){return {directory:null,error:String(error.message).split('\n')[0].slice(0,220)};}
 finally{clearTimeout(timer);await browser?.close().catch(()=>{});}
}
