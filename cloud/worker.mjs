import {isAsdaBotanicalScope,syncIndependentBotanicals} from './asda-botanical-sync.mjs';
import {BM_BOTANICAL_DEPARTMENTS,DU_BOTANICAL_DEPARTMENTS,duBotanicalScope,retailerBotanicalScope} from '../web/du-botanical-model.mjs';
import {dispatchAutumnDue,syncAutumnInventory} from './autumn-sync.mjs';
import{syncSpring,dispatchSpringDue}from'./spring-sync.mjs';
import{dispatchApprovedNativeRecovery}from'./approved-native-recovery.mjs';
import {dispatchDigestDue} from './digest-clock.mjs';
import {AR_DEPARTMENTS} from '../web/ar-model.mjs';
import {dailyDigestPlans,deliverDailyDigest,dailyDigestOwnerTest,dailyDigestOwnerCorrection,dailyDigestReadySubset,reconcileDigestInventory} from './daily-digest.mjs';
import{publicImage}from'./public-image.mjs';
import{markRetailerPublished,recordRetailerScan}from'./retailer-published.mjs';
import{pagesLease}from'./pages-lease.mjs';
import{dataPublicationLease}from'./data-publication-lease.mjs';
import{recoverAbandonedFull,fullRefreshState}from'./full-refresh-owner.mjs';
import {MT_DEPARTMENTS} from '../web/mt-model.mjs';
import {BQ_DEPARTMENTS} from '../web/bq-model.mjs';
import {syncAdditionalRetailer} from './retailer-sync.mjs';
import {dispatchAdditionalDue} from './additional-retailer-clock.mjs';
import {NX_DEPARTMENTS} from '../web/nx-model.mjs';
import {JL_DEPARTMENTS} from '../web/jl-model.mjs';
import {dispatchNxDue} from './nx-clock.mjs';
import {dispatchDuDue} from './du-clock.mjs';
import {dispatchHbDue} from './hb-clock.mjs';
import {productionQueueState} from './production-queue.mjs';
import {dispatchBmDue} from './bm-clock.mjs';
import {retailerName,retailerStorageSku,retailerAssetId,independentRetailer,validRetailerSku} from '../web/retailers.mjs';
import {dispatchMsDue} from './ms-clock.mjs';
import {dispatchAsdaDue,dispatchAsdaBotanicalsDue,dispatchArgosBotanicalsDue} from './asda-clock.mjs';
import {catalogueMirror,FALLBACK_CATALOGUE_REVISION} from './catalogue-mirror.mjs';
import {endedMonitorOwner,githubRunReader} from './monitor-owner.mjs';
import {sourceRetryDue,sourceRecovery} from './source-recovery.mjs';
import {evidenceRetryDue,evidenceDeadline,completeMonitorState,MONITOR_PIPELINE_VERSION} from './evidence-recovery.mjs';
import {mailAssetUrl,pinMailAssets,publishedManifestUrl} from './published-mail-assets.mjs';
import {DEPARTMENTS,DEPARTMENT_MAP as BASE_DEPARTMENT_MAP,colourLabel,STYLE_EN,sourcePrice} from '../web/catalogue-model.mjs';
import {firstRun,advanceRun,scheduleLabel,nextNewCheck,advanceNewCheck} from '../server/schedule.mjs';
import {dispatchDue} from './dispatch-clock.mjs';
import {payloadIdentity,retryState,deliveryFailure} from './delivery-policy.mjs';
import {NOTIFICATION_CONTRACT,verifyPublishedNotification} from './notification-evidence.mjs';
const DEPARTMENT_MAP={...BASE_DEPARTMENT_MAP,...Object.fromEntries([...AR_DEPARTMENTS,...MT_DEPARTMENTS,...BQ_DEPARTMENTS].map(d=>[d.id,d]))};
const SITE='https://g-jayden.github.io';
const HOME=SITE+'/range-christmas-observatory/';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(v=>v.toString(16).padStart(2,'0')).join('');
const storageSku=retailerStorageSku;
const assetId=retailerAssetId;
const verifyProductUrl=p=>verifyUrl(p.sourceUrl,p.retailerId==='ar'?['argos.co.uk']:p.retailerId==='mt'?['matalan.co.uk']:p.retailerId==='bq'?['diy.com']:p.retailerId==='nx'?['next.co.uk']:p.retailerId==='jl'?['johnlewis.com']:p.retailerId==='du'?['dunelm.com']:p.retailerId==='hb'?['home.bargains']:p.retailerId==='bm'?['bmstores.co.uk']:p.retailerId==='ms'?['marksandspencer.com']:p.retailerId==='asda'?['direct.asda.com']:['therange.co.uk']);
// Internal baseline ingestion can precede the public navigation release.
const allowedScopes=[...new Set([...DEPARTMENTS,...AR_DEPARTMENTS,...NX_DEPARTMENTS,...JL_DEPARTMENTS,...MT_DEPARTMENTS,...BQ_DEPARTMENTS].map(d=>d.id))];
const accepts=(sub,p)=>(!p.taxonomyAudit||p.taxonomyAudit.disposition==='include')&&sub.scopes.some(scope=>(!independentRetailer(p)&&scope===p.kind)||(p.departmentIds||[p.department]).includes(scope));
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const validEmail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(s);
function response(value,status=200){return Response.json(value,{status,headers:{'cache-control':'no-store'}})}
function checkAuth(req,secret){if(!secret||req.headers.get('authorization')!=='Bearer '+secret)throw Object.assign(Error('无权执行此操作。'),{status:401});}
function verifyUrl(raw,hosts){const u=new URL(raw);if(u.protocol!=='https:'||!hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))throw Error('非允许的来源地址。');return u.href;}
function mailAssets(p){
 const m=p.mailAssets;if(!m?.card?.url||!m?.original?.url)throw Error('完整信息卡或官网原图尚未生成');
 const allowed=raw=>mailAssetUrl(raw,assetId(p));
 const original=m.mailOriginal||m.original;
 return [{name:'NEW-'+p.sku+'-card.png',url:allowed(m.card.url)},{name:'NEW-'+p.sku+'-original.'+new URL(original.url).pathname.split('.').pop(),url:allowed(original.url)},...(m.proof?.url?[{name:'NEW-'+p.sku+'-source-page.png',url:allowed(m.proof.url)}]:[])];
}
function productMail(p,origin,test=false,unsubscribe=null){
 const m=p.mailAssets,has=m?.card?.url&&m?.original?.url;if(has)mailAssets(p);
 const checked=p.newEvidence?.observedAt||p.observedAt||p.detectedAt;
 const header=test?'测试示例 · Test example; source NEW, not a first discovery today':'NEW · '+(DEPARTMENT_MAP[p.kind==='decoration'?p.department:p.kind]?.label||'圣诞装饰品 · Christmas Decorations');
 const original=m?.mailOriginal||m?.original,ext=has?new URL(original.url).pathname.split('.').pop():null;
 const price=sourcePrice(p);
 const attributes=[['SKU',p.sku],['价格 · Price','£'+Number(p.priceGBP).toFixed(2)],...(price.reduced?[['原站划线原价 · Source original price','£'+(price.originalPence/100).toFixed(2)]]:[]),...(price.promoText?[['原站促销 · Source offer',price.promoText]]:[]),['尺寸 · Size',p.kind==='tree'?p.heightLabel:p.dimensions?.label||p.skirtDiameterCm&&p.skirtDiameterCm+'cm'||'原站未注明 · Not specified'],['本体颜色 · Body colours',(p.colorValues||[]).map(colourLabel).join(' / ')||p.treeColor||'待核验 · Unconfirmed'],['材质 · Materials',p.material||'原站未注明 · Not specified']];
 if(p.kind==='tree')attributes.push(['分类 · Shape',p.style+' · '+(STYLE_EN[p.style]||'Other')]);
 return `<div style="font:16px/1.8 Arial,sans-serif;max-width:900px;margin:auto;color:#173c32"><p>${retailerName(p.retailerId)} · ${esc(header)}</p><h1>${esc(p.variantName)}</h1>${has?`<p style="background:#eef4ed;padding:14px">直接保存到手机：长按下方图片选择“保存图片／存储图像”，或打开邮件底部的图片附件保存。<br>Long-press an image to save it, or open the image attachments below.<br>完整信息卡 · Product card: NEW-${esc(p.sku)}-card.png<br>官网原图 · Source original: NEW-${esc(p.sku)}-original.${esc(ext)}</p><h2>完整商品信息卡 · Full product card</h2><img src="${esc(m.card.url)}" alt="完整商品信息卡 · Full product card; long-press to save" width="900" style="display:block;width:100%;max-width:900px;height:auto;border:0"><h2>官网原图 · Original product photo</h2><img src="${esc(original.url)}" alt="官网原图 · Original source photo; long-press to save" width="900" style="display:block;width:100%;max-width:900px;height:auto;border:0"><p>官网原图 ${Number(m.original.width)}×${Number(m.original.height)} 像素。${m.mailOriginal?'邮件附件为原尺寸无损 PNG 副本，像素完全一致；官网原始文件保留在下载页。<br>Full-size lossless PNG with identical pixels; the native original is retained on the download page.':'原文件未经放大或二次压缩；保存附件可保留原始文件。<br>Original source bytes, with no enlargement or recompression. Save the attachment to retain the original file.'}</p>`:`<img src="${origin}/shots/${p.imageAccess}" alt="具体SKU原站截图 · Exact SKU source screenshot" style="width:100%;height:auto">`}<p>${p.retailerId==='bm'&&p.sharedGallery?'官网同系列共用图，尺寸以本商品规格为准 · Source family-shared image; current product dimensions apply.<br>':''}${attributes.map(([label,value])=>esc(label)+'：'+esc(value)).join('<br>')}</p><p><a href="${esc(p.sourceUrl)}">${p.retailerId==='bm'?'官网商品页／到店购买 · Official product page; buy in-store':'查看原站具体SKU购买页 · View exact SKU product page'}</a></p><p style="font-size:13px;color:#607168">价格与NEW核验 · Price / NEW checked: ${esc(checked)}。下单时以官网为准 · Confirm live details before purchase.${test?' 本测试不改变新品基线 · This test does not change the NEW baseline.':''}</p><p>${unsubscribe?`<a href="${esc(unsubscribe)}">取消订阅 · Unsubscribe</a> · `:''}<a href="${HOME}">查看分析网站 · View analysis</a> · <a href="${esc(origin)}/observatory/?retailer=${independentRetailer(p)?p.retailerId:'the-range'}&amp;scope=${encodeURIComponent(p.department||p.kind)}">备用入口 · Alternate access</a></p></div>`;
}
export class Control{
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.db=ctx.storage;}
 async config(){return await this.db.get('config')||firstRun();}
 async monitorState(){
  const m=await this.db.get('monitor')||{};
  if(m.scheduleVersion!=='daily-source-0600-digest-0700-v3'){delete m.intervalMinutes;Object.assign(m,{scheduleVersion:'daily-source-0600-digest-0700-v3',schedule:'每天北京时间06:00采集，07:00统一汇总一份新品PDF',time:'06:00',deliveryTime:'07:00',timezone:'Asia/Shanghai',nextRunAt:nextNewCheck(),state:m.state||(m.lastSuccess?'active':'not-started')});await this.db.put('monitor',m)}
  return m;
 }
 async deliveryStatus(){
  const events=await this.db.list({prefix:'event/'}),subs=await this.db.list({prefix:'sub/'}),revision=await this.deliveryRevision();let pendingDeliveries=0,readyDeliveries=0,blockedDeliveries=0,waitingDeliveries=0;
  for(const p of events.values()){
   const fingerprint=await hash(payloadIdentity(p,revision)),assetState=retryState(await this.db.get('delivery-asset-error/'+storageSku(p)),fingerprint);
   for(const [key,sub]of subs)if(sub.confirmedAt&&Date.parse(sub.confirmedAt)<=Date.parse(p.detectedAt)&&accepts(sub,p)&&!await this.db.get('delivered/'+storageSku(p)+'/'+key.slice(4))){
    pendingDeliveries++;const state=assetState==='ready'?retryState(await this.db.get('delivery-error/'+storageSku(p)+'/'+key.slice(4)),fingerprint):assetState;
    if(state==='ready')readyDeliveries++;else if(state==='blocked')blockedDeliveries++;else waitingDeliveries++;
   }
  }
  return {pendingDeliveries,readyDeliveries,blockedDeliveries,waitingDeliveries,lastDelivery:await this.db.get('last-delivery')||null};
 }
 async deliveryRevision(){return hash(JSON.stringify([this.env.BREVO_API_KEY||'',this.env.MAIL_FROM||'']));}
 async send(to,subject,html,attachments=[],idempotencyKey){
  if(!this.env.BREVO_API_KEY||!this.env.MAIL_FROM)throw Object.assign(Error('邮件服务尚未连接，尚未发送邮件。'),{status:503});
  // Brevo limits this header's length. Keep one stable 36-character ID per event/recipient.
  const k=idempotencyKey&&String(idempotencyKey),providerKey=k?[k.slice(0,8),k.slice(8,12),'5'+k.slice(13,16),'8'+k.slice(17,20),k.slice(20,32)].join('-'):null;
  const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':this.env.BREVO_API_KEY,'content-type':'application/json'},body:JSON.stringify({sender:{email:this.env.MAIL_FROM,name:'圣诞新品观察'},to:[{email:to}],subject,htmlContent:html,...(providerKey?{headers:{idempotencyKey:providerKey}}:{}),...(attachments.length?{attachment:attachments}:{})}),signal:AbortSignal.timeout(20000)});
  if(!r.ok){let detail;try{detail=await r.json()}catch{}throw Object.assign(Error('邮件服务未接受邮件，请稍后重试。'),{status:502,providerStatus:r.status,providerCode:String(detail?.code||'unknown'),providerMessage:String(detail?.message||'').slice(0,500)});}
  return (await r.json()).messageId;
 }
 async recoverAbandonedMonitor(){
  const held=await this.db.get('lease/monitor');if(!held)return;
  let owner;try{owner=await endedMonitorOwner(held,githubRunReader(this.env));}catch{return;}
  if(!owner)return;
  const previous=await this.monitorState();await this.db.transaction(async db=>{
   if((await db.get('lease/monitor'))?.lease!==held.lease)return;
   const ready=previous.stage==='evidence'&&Date.now()<Date.parse(evidenceDeadline(previous.lastDiscoverySuccess));
   await db.delete('lease/monitor');await db.put('monitor',{...completeMonitorState(previous,{success:false,catalogueReady:ready,sourceObservedAt:previous.lastDiscoverySuccess,evidenceRetryable:true,retryable:true,error:'上次任务已结束，已释放占用并安排对应阶段恢复 · Ended run released for stage recovery'},{}),nextRunAt:advanceNewCheck(previous.nextRunAt),abandonedRunId:owner.runId});
  });
 }
 async fetch(req){
  try{return await this.route(req)}catch(e){const privateRoute=/^\/(internal|admin)\//.test(new URL(req.url).pathname);return response({error:e.status?e.message:'操作未完成，请稍后重试。',...(privateRoute&&e.providerStatus?{providerStatus:e.providerStatus,providerCode:e.providerCode,providerMessage:e.providerMessage}:{}),...(privateRoute&&e.assetStatus?{assetStatus:e.assetStatus,assetName:e.assetName,assetContentType:e.assetContentType}:{})},e.status||500)}
 }
 async route(req){
  const url=new URL(req.url),route=url.pathname;
  if(route==='/public/published-site'&&req.method==='GET')return response(await this.db.get('published-site')||{commit:FALLBACK_CATALOGUE_REVISION});
  if(route==='/public/status'&&req.method==='GET'){
   const config=await this.config(),monitor=await this.monitorState(),clock=await this.db.get('dispatch-clock');
   const dispatchClock={enabled:Boolean(this.env.GITHUB_DISPATCH_TOKEN),pipelineVersion:MONITOR_PIPELINE_VERSION,lastAttemptAt:clock?.lastAttemptAt||null,lastAcceptedAt:clock?.lastAcceptedAt||null,lastStatus:clock?.lastStatus||null,attempts:clock?.attempts||0};
   const pending=[...(await this.db.list({prefix:'pending/'})).values()];return response({bmBotanicalContract:'bm-botanical-v1',duBotanicalContract:'dunelm-botanical-v1',approvedNativeRecovery:await this.db.get('approved-native-recovery-20261120-v1')||null,notificationContract:NOTIFICATION_CONTRACT,config,schedule:scheduleLabel(config),productionQueue:await this.db.get('production-queue')||null,springMonitor:await this.db.get('spring-monitor')||null,springClock:await this.db.get('spring-clock')||null,arMonitor:await this.db.get('ar-monitor')||null,arClock:await this.db.get('ar-clock')||null,mtMonitor:await this.db.get('mt-monitor')||null,mtClock:await this.db.get('mt-clock')||null,bqMonitor:await this.db.get('bq-monitor')||null,bqClock:await this.db.get('bq-clock')||null,nxMonitor:await this.db.get('nx-monitor')||null,nxClock:await this.db.get('nx-clock')||null,jlMonitor:await this.db.get('jl-monitor')||null,jlClock:await this.db.get('jl-clock')||null,duMonitor:await this.db.get('du-monitor')||null,duClock:await this.db.get('du-clock')||null,hbMonitor:await this.db.get('hb-monitor')||null,hbClock:await this.db.get('hb-clock')||null,bmMonitor:await this.db.get('bm-monitor')||null,bmClock:await this.db.get('bm-clock')||null,bmBotanicalInitialDispatch:await this.db.get('bm-botanical-initial-dispatch')||null,bmBotanicalPublication:this.env.APPROVED_BM_BOTANICAL_PUBLISH?await this.db.get('bm-botanical-pages/'+this.env.APPROVED_BM_BOTANICAL_PUBLISH)||null:null,msMonitor:await this.db.get('ms-monitor')||null,msClock:await this.db.get('ms-clock')||null,asdaMonitor:await this.db.get('asda-monitor')||null,asdaClock:await this.db.get('asda-clock')||null,dispatchClock,fullRefresh:await fullRefreshState(this.db),baselineReady:Boolean(await this.db.get('seeded')),monitor:{...monitor,...await this.deliveryStatus(),pendingScreenshots:pending.filter(p=>!p.unavailableSince).length,pendingUnavailable:pending.filter(p=>p.unavailableSince).length},mailReady:Boolean(this.env.BREVO_API_KEY&&this.env.MAIL_FROM),dailyPdfDigest:this.env.DAILY_PDF_DIGEST==='true',dailyDigestStatus:await this.db.get('daily-digest-status')||null,dailyDigestProductStatus:await this.db.get('daily-digest-product-status')||null,dailyDigestPreparedStatus:await this.db.get('daily-digest-prepared-status')||null,lastDailyDigest:await this.db.get('last-daily-digest')||null,lastDailyDigestCorrection:await this.db.get('last-daily-digest-correction')||null,recent:await this.db.get('recent')||[]});
  }
  if(route.startsWith('/shots/')&&req.method==='GET'){
   const access=route.slice(7);if(!/^[a-f\d]{64}$/.test(access))return response({error:'Not found'},404);
   const sku=await this.db.get('image-access/'+access),event=sku&&await this.db.get('event/'+sku);if(!event)return response({error:'Image expired; use email attachment'},404);
   if(event.notificationTransport===NOTIFICATION_CONTRACT&&event.mailAssets?.card?.url)return Response.redirect(mailAssetUrl(event.mailAssets.card.url,assetId(event)),302);
   const chunks=[];for(let i=0;i<event.screenshotParts;i++)chunks.push(await this.db.get('shot/'+sku+'/'+i));
   return new Response(Uint8Array.from(atob(chunks.join('')),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png','cache-control':'public,max-age=86400'}});
  }
  if(['/confirm','/unsubscribe'].includes(route)&&req.method==='GET'){
   const raw=url.searchParams.get('token')||'';if(raw.length>160)return response({error:'无效链接'},400);
   const label=route==='/confirm'?'确认订阅新品邮件 · Confirm subscription':'确认取消新品邮件 · Confirm unsubscribe';
   return new Response(`<!doctype html><html lang="zh-CN"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${label}</title><body style="font:18px/1.8 system-ui;padding:30px;max-width:650px;margin:auto"><h1>${label}</h1><p>订阅所选圣诞品类。每天北京时间06:00开始采集，07:00统一发送一份新品汇总 PDF；核验未完成则整份延后：按店铺与类目排列，每页八张官网原图，附价格和尺寸。<br>Collection starts at 06:00 Beijing. One complete PDF is scheduled for 07:00; incomplete verification delays the whole report. Verified arrivals are grouped in a PDF, eight original source photos per page, with prices and sizes.</p><form method="post"><input type="hidden" name="token" value="${esc(raw)}"><button style="font:inherit;padding:12px">${label}</button></form><p><a href="${HOME}">返回产品分析网站 · View analysis</a></p></body></html>`,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer'}});
  }
  if(['/confirm','/unsubscribe'].includes(route)&&req.method==='POST'){
   const form=await req.formData(),key=await hash(String(form.get('token')||'')),record=await this.db.get('token/'+key);
   if(!record||record.action!==route||record.expires<Date.now())return response({error:'链接失效，请回网站重新申请。'},400);
   const sub=await this.db.get('sub/'+record.id);if(!sub)return response({error:'订阅不存在'},400);
   if(route==='/confirm'){sub.confirmedAt=new Date().toISOString();await this.db.put('sub/'+record.id,sub);await this.db.delete('token/'+key)}
   else{await this.db.delete('sub/'+record.id);await this.db.delete('token/'+key)}
   return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><p>${route==='/confirm'?'订阅已确认 · Subscription confirmed. 只推送订阅后新发现的NEW，不补发已有基线商品 · Existing baseline products are excluded.':'已取消订阅 · Unsubscribed.'}</p><a href="${HOME}">返回网站 · View analysis</a>`,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store'}});
  }
  if(req.method==='POST'&&route==='/unsubscribe-by-email'){
   const b=await req.json(),email=String(b.email||'').trim().toLowerCase();if(!validEmail(email))return response({error:'请输入一个有效邮箱地址。'},400);
   const id=await hash(email);await this.db.delete('sub/'+id);
   for(const [key,value]of await this.db.list({prefix:'token/'}))if(value.id===id)await this.db.delete(key);
   return response({message:'该邮箱的新品邮件订阅已取消，后续不再推送。'});
  }
  if(req.method==='POST'&&route==='/subscribe'){
   const body=await req.json(),email=String(body.email||'').trim().toLowerCase();
   if(!validEmail(email))return response({error:'请输入一个有效邮箱地址。'},400);
   if(!this.env.BREVO_API_KEY||!this.env.MAIL_FROM)return response({error:'邮件服务尚未完成连接，订阅尚未保存或发送。'},503);
   const id=await hash(email),old=await this.db.get('sub/'+id),limitKey='rate/'+await hash(req.headers.get('cf-connecting-ip')||'unknown');
   if(old?.confirmedAt)return response({message:'该邮箱已有已确认的订阅，无需重复申请；修改范围可先从原邮件取消订阅。'});
   const hour=Math.floor(Date.now()/3600000),rate=await this.db.get(limitKey)||{hour,count:0};if(rate.hour!==hour){rate.hour=hour;rate.count=0}
   if(rate.count>=5||old&&Date.now()-old.requestedAt<60000)return response({error:'申请过于频繁，请稍后重试。'},429);
   rate.count++;await this.db.put(limitKey,rate);
   const confirm=token(),unsub=token(),now=Date.now(),scopes=allowedScopes.filter(x=>(body.scopes||['tree','skirt']).includes(x));if(!scopes.length)return response({error:'至少选择一个产品范围。'},400);
   await this.send(email,'请确认新品订阅 · Confirm NEW subscription',`<h2>确认接收新品 · Confirm subscription</h2><p>每天北京时间06:00采集所选品类，07:00统一发送一份新品 PDF；核验未完成则整份延后，按店铺和类目排列，每页八张官网原图，附官网价格和尺寸。<br>Collection starts at 06:00 Beijing. One complete PDF is scheduled for 07:00; incomplete verification delays the whole report. Verified arrivals are grouped by retailer and department in a PDF, eight original photos per page, with source prices and sizes.</p><p>订阅范围 · Departments: ${scopes.map(id=>esc(DEPARTMENT_MAP[id].label)).join(' / ')}</p><p><a href="${HOME}confirm.html#token=${encodeURIComponent(confirm)}">确认订阅 · Confirm subscription</a></p><p>如果不是你申请，请忽略此邮件。确认链接24小时内有效。<br>Ignore this email if you did not request it. Link expires in 24 hours.</p>`);
   await this.db.put('sub/'+id,{email,scopes,requestedAt:now,confirmedAt:null,unsubscribe:unsub});
   await this.db.put('token/'+await hash(confirm),{id,action:'/confirm',expires:now+86400000});
   await this.db.put('token/'+await hash(unsub),{id,action:'/unsubscribe',expires:now+3660*86400000});
   return response({message:'确认邮件已发送，请点击邮件里的链接完成订阅。'});
  }
  if(route.startsWith('/admin/')){
   checkAuth(req,this.env.ADMIN_TOKEN);
   if(route==='/admin/review-event'&&req.method==='POST'){
    const b=await req.json(),sku=String(b.sku||'');if(!/^\d{1,12}$/.test(sku))throw Error('Invalid review SKU');
    const p=await this.db.get('event/'+sku);if(!p)return response({error:'只能更新已有真实新品的已发布信息卡'},409);
    const r=await fetch(HOME+'mail-assets/'+sku+'/manifest.json'+(b.cardVersion?'?review='+encodeURIComponent(b.cardVersion):''),{signal:AbortSignal.timeout(10000)});if(!r.ok)return response({error:'核验后的信息卡尚未发布'},503);
    const m=await r.json();if(b.cardVersion&&m.cardVersion!==b.cardVersion)return response({error:'更正信息卡版本尚未发布，保留队列等待'},503);if(m.sku!==sku||m.sourceUrl!==p.sourceUrl||m.priceGBP!==p.priceGBP||!Array.isArray(m.colors)||!m.original?.sha256)throw Error('Reviewed manifest does not match observed SKU');
    mailAssets({...p,mailAssets:m});
    const version=await hash(JSON.stringify([m.colors,m.material,m.style,m.cardVersion,m.original.sha256]));
    const changed=JSON.stringify(p.colorValues)!==JSON.stringify(m.colors)||p.material!==m.material;
    if(changed)p.pendingReviewCorrection=version;
    Object.assign(p,{colorValues:m.colors,treeColor:m.colors.join(' / '),material:m.material,style:m.style,heightLabel:m.height,mailAssets:m});await this.db.put('event/'+sku,p);
    let correctionsSent=0;
    if(b.sendCorrection===true&&p.pendingReviewCorrection){
     const subs=await this.db.list({prefix:'sub/'});
     for(const [subKey,sub]of subs){
      const delivered='delivered/'+sku+'/'+subKey.slice(4),key='correction/'+sku+'/'+subKey.slice(4)+'/'+p.pendingReviewCorrection;
      if(!sub.confirmedAt||!accepts(sub,p)||!await this.db.get(delivered)||await this.db.get(key))continue;
      for(const asset of mailAssets(p)){const ready=await fetch(asset.url,{method:'HEAD',signal:AbortSignal.timeout(10000)});if(!ready.ok||!ready.headers.get('content-type')?.startsWith('image/'))return response({error:'更正附件尚未可访问，已保留恢复记录'},503);}
      const html='<p>商品数据更正 · Product data correction：已按同一SKU的官网原图和描述修正颜色或材质，请以本封附件为准。这不是再次上新的通知。<br>Use the corrected product card attached to this email. This is a correction, not a new discovery.</p>'+productMail(p,url.origin,false,url.origin+'/unsubscribe?token='+encodeURIComponent(sub.unsubscribe));
      const id=await this.send(sub.email,'【数据更正 · Correction】'+p.variantName,html,mailAssets(p),await hash(key));await this.db.put(key,{acceptedAt:new Date().toISOString(),providerId:id});correctionsSent++;
      if(correctionsSent>=8)return response({updated:true,correctionsSent,morePending:true});
     }
     delete p.pendingReviewCorrection;await this.db.put('event/'+sku,p);
    }
    return response({updated:true,changed,correctionsSent,firecrawlCredits:0});
   }
   if(route==='/admin/notification-status'&&req.method==='GET')return response({...await this.deliveryStatus(),pending:[...(await this.db.list({prefix:'pending/'})).values()].map(p=>({sku:p.sku,kind:p.kind,name:p.variantName,sourceUrl:p.sourceUrl,priceGBP:p.priceGBP,variantImageUrl:p.variantImageUrl,firstDetectedAt:p.firstDetectedAt,unavailableSince:p.unavailableSince||null}))});
   if(route==='/admin/defer-unavailable'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.skus)||b.skus.length>100||!Number.isFinite(Date.parse(b.observedAt)))throw Error('Invalid source availability review');
    for(const sku of b.skus){const p=await this.db.get('pending/'+sku);if(p)await this.db.put('pending/'+sku,{...p,unavailableSince:b.observedAt});}
    const pending=[...(await this.db.list({prefix:'pending/'})).values()],m=await this.monitorState();if(!pending.some(p=>!p.unavailableSince)){await this.db.put('monitor',{...m,state:(await this.deliveryStatus()).pendingDeliveries?'delivery-pending':'active',lastError:null,lastSuccess:m.checkedAt});}return response({deferredUnavailable:b.skus.length,firecrawlCredits:0});
   }
   if(['/admin/recover-event','/admin/deliver'].includes(route)&&req.method==='POST')return this.route(new Request(url.origin+route.replace('/admin/','/internal/'),{method:'POST',headers:{authorization:'Bearer '+this.env.CONTROL_TOKEN,'content-type':'application/json'},body:await req.text()}));
   if(route==='/admin/test-email'&&req.method==='POST')return this.route(new Request(url.origin+'/internal/test-email',{method:'POST',headers:{authorization:'Bearer '+this.env.CONTROL_TOKEN,'content-type':'application/json'},body:await req.text()}));
   if(route==='/admin/subscription-scopes'&&req.method==='POST'){
    const b=await req.json(),email=String(b.email||'').toLowerCase().trim(),id=await hash(email),sub=await this.db.get('sub/'+id);
    if(!sub?.confirmedAt)return response({error:'邮箱尚未确认订阅'},409);
    const scopes=allowedScopes.filter(s=>(b.scopes||[]).includes(s));if(!scopes.length)throw Error('Invalid subscription scope');sub.scopes=scopes;await this.db.put('sub/'+id,sub);return response({updated:true,scopes});
   }
   if(route==='/admin/schedule'&&req.method==='POST'){
    const body=await req.json(),config={...firstRun(body),revision:token(),effectiveAt:new Date().toISOString()};await this.db.put('config',config);return response({config,message:'云端计划已保存，下一次起按新周期执行。'});
   }
  }
  if(route.startsWith('/internal/')){
   checkAuth(req,this.env.CONTROL_TOKEN);
   if(route==='/internal/digest-plan'&&req.method==='POST')return response(await dailyDigestPlans(this.db,{prepareAhead:true}));
   if(route==='/internal/digest-reconcile-inventory'&&req.method==='POST')return response(await reconcileDigestInventory(this.db,await req.json()));
   if(route==='/internal/digest-subset'&&req.method==='POST')return response(await dailyDigestReadySubset(this.db,await req.json()));
   if(route==='/internal/digest-owner-test'&&req.method==='POST'){const b=await req.json();return response(await dailyDigestOwnerTest(this.db,{ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID,products:b.products,requestId:b.requestId}));}
   if(route==='/internal/digest-owner-correction'&&req.method==='POST'){const b=await req.json();return response(await dailyDigestOwnerCorrection(this.db,{...b,ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID}));}
   if(route==='/internal/digest-ready'&&req.method==='POST')return response(await deliverDailyDigest(this.db,{body:await req.json(),send:this.send.bind(this),origin:url.origin}));
   if(route==='/internal/retailer-published'&&req.method==='POST')return response(await markRetailerPublished({storage:this.db,body:await req.json()}));
   if(route==='/internal/pages-publication-lease'&&req.method==='POST')return response(await pagesLease({storage:this.db,body:await req.json()}));
   if(route==='/internal/data-publication-lease'&&req.method==='POST')return response(await dataPublicationLease({storage:this.db,body:await req.json()}));
   if(route==='/internal/published-site'&&req.method==='POST'){const b=await req.json();if(!/^[a-f0-9]{40}$/.test(b.commit||''))throw Error('Invalid published revision');await this.db.put('published-site',{commit:b.commit,updatedAt:new Date().toISOString()});return response({published:true,commit:b.commit,firecrawlCredits:0});}
   if(route==='/internal/clock-tick'&&req.method==='POST'){await dispatchApprovedNativeRecovery({storage:this.db,env:this.env});await this.recoverAbandonedMonitor();await recoverAbandonedFull({storage:this.db,env:this.env});const productionQueue=await productionQueueState({env:this.env});await this.db.put('production-queue',{...productionQueue,checkedAt:new Date().toISOString()});const spring=await dispatchSpringDue({storage:this.db,env:this.env});await dispatchAutumnDue({storage:this.db,env:this.env}).catch(error=>console.error('Autumn scheduler:',error.message));const digest=await dispatchDigestDue({storage:this.db,env:this.env,send:this.send.bind(this),origin:url.origin.startsWith('https://range-control.internal')?'https://range-christmas-control.1148522155.workers.dev':url.origin});const nx=await dispatchNxDue({storage:this.db,env:this.env,productionQueue});const jl=await dispatchAdditionalDue({id:'jl',storage:this.db,env:this.env,productionQueue}),ar=await dispatchAdditionalDue({id:'ar',storage:this.db,env:this.env,productionQueue}),mt=await dispatchAdditionalDue({id:'mt',storage:this.db,env:this.env,productionQueue}),bq=await dispatchAdditionalDue({id:'bq',storage:this.db,env:this.env,productionQueue});const du=await dispatchDuDue({storage:this.db,env:this.env,productionQueue}),hb=await dispatchHbDue({storage:this.db,env:this.env,productionQueue}),bm=await dispatchBmDue({storage:this.db,env:this.env,productionQueue}),asda=await dispatchAsdaDue({storage:this.db,env:this.env,productionQueue}),asdaBotanicals=await dispatchAsdaBotanicalsDue({storage:this.db,env:this.env,productionQueue}),arBotanicals=await dispatchArgosBotanicalsDue({storage:this.db,env:this.env,productionQueue}),ms=await dispatchMsDue({storage:this.db,env:this.env,productionQueue});if(!productionQueue.clear)return response({enabled:Boolean(this.env.GITHUB_DISPATCH_TOKEN),waiting:true,productionQueue,digest,spring,nx,jl,ar,mt,bq,asda,asdaBotanicals,arBotanicals,ms,bm,hb,du,firecrawlCredits:0,sourceRequestsMade:false,mailSent:false});return response({...await dispatchDue({storage:this.db,env:this.env,config:await this.config(),monitor:{...await this.monitorState(),...await this.deliveryStatus()},fullLease:await this.db.get('lease/full'),monitorLease:await this.db.get('lease/monitor'),initialized:Boolean(await this.db.get('seeded'))}),asda,asdaBotanicals,arBotanicals,ms,bm,hb,du,nx,jl,ar,mt,bq,digest,spring});}
   if(route==='/internal/test-email'&&req.method==='POST'){
    const b=await req.json(),email=String(b.email||'').trim().toLowerCase(),sub=validEmail(email)&&await this.db.get('sub/'+await hash(email));
    if(!sub?.confirmedAt)return response({error:'测试邮箱尚未确认订阅'},409);
    const p=b.product;if(!/^\d{1,12}$/.test(String(p?.sku))||p.newStatus!==true)throw Error('测试商品必须有真实NEW证据');verifyProductUrl(p);
    const assets=mailAssets(p),key=String(b.requestId||'');if(!/^[A-Za-z0-9_-]{4,100}$/.test(key))throw Error('Invalid test request');const prior=await this.db.get('test/'+key);if(prior)return response({accepted:true,alreadySent:true});
    const messageId=await this.send(email,'【测试】邮箱直接保存图片｜'+p.variantName,productMail(p,url.origin,true),assets,await hash('test/'+key));await this.db.put('test/'+key,{messageId,at:new Date().toISOString()});return response({accepted:true,messageId});
   }
   if(route==='/internal/classification-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products)||b.products.length>500||typeof b.version!=='string')throw Error('Invalid classification sync');
    const events=await this.db.list({prefix:'event/'}),pending=await this.db.list({prefix:'pending/'});let eventsUpdated=0,pendingUpdated=0,excludedPending=0;
    for(const a of b.products){if(!/^\d{1,12}$/.test(a.sku)||!['include','exclude','review'].includes(a.disposition)||!Array.isArray(a.memberships))throw Error('Invalid SKU classification');
     for(const [prefix,records]of [['event/',events],['pending/',pending]]){const key=prefix+a.sku,p=records.get(key);if(!p)continue;
      p.taxonomyAudit={version:b.version,disposition:a.disposition,primary:a.primary,memberships:a.memberships};p.department=a.primary;p.departmentIds=a.memberships;
      // A queued, published event retains its exact evidence version. A later
      // catalogue sync must not replace it with mutable main/Pages assets.
      if(!p.mailAssets?.publishedRevision&&a.mailAssets&&a.mailAssets.sku===p.sku&&a.mailAssets.sourceUrl===p.sourceUrl){mailAssets({...p,mailAssets:a.mailAssets});p.mailAssets=a.mailAssets;p.priceGBP=a.mailAssets.priceGBP;p.originalPrice=a.mailAssets.originalPrice;p.promoText=a.mailAssets.promoText;p.colorValues=a.mailAssets.colors;p.material=a.mailAssets.material;p.style=a.mailAssets.style;}
      if(prefix==='pending/'){pendingUpdated++;if(a.disposition!=='include'){p.unavailableSince||=new Date().toISOString();excludedPending++;}}else eventsUpdated++;
      await this.db.put(key,p);
     }
    }
    return response({synced:true,eventsUpdated,pendingUpdated,excludedPending,sent:0,seenHistoryChanged:false});
   }
   if(route==='/internal/mail-status'&&req.method==='GET'){
    const subs=[...(await this.db.list({prefix:'sub/'})).values()],pending=[...(await this.db.list({prefix:'pending/'})).values()];return response({notificationContract:NOTIFICATION_CONTRACT,dailyPdfDigest:this.env.DAILY_PDF_DIGEST==='true',...await this.deliveryStatus(),confirmedSubscriptions:subs.filter(s=>s.confirmedAt).length,pendingSubscriptions:subs.filter(s=>!s.confirmedAt).length,pendingScreenshots:pending.filter(p=>!p.unavailableSince).length,pendingUnavailable:pending.filter(p=>p.unavailableSince).length});
   }
   if(route==='/internal/pending-evidence'&&req.method==='GET'){
    const pending=[...(await this.db.list({prefix:'pending/'})).values()],active=pending.filter(p=>!p.unavailableSince&&(!p.taxonomyAudit||p.taxonomyAudit.disposition==='include'));
    return response({notificationContract:NOTIFICATION_CONTRACT,dailyPdfDigest:this.env.DAILY_PDF_DIGEST==='true',candidates:active,totalActive:active.length,unavailable:pending.length-active.length,monitor:await this.monitorState()});
   }
   if(route==='/internal/evidence-recovered'&&req.method==='POST'){
    const b=await req.json(),m=await this.monitorState(),pending=[...(await this.db.list({prefix:'pending/'})).values()];
    if(b.sourceObservedAt!==m.lastDiscoverySuccess||!Number.isInteger(b.scanned)||b.scanned<0||pending.some(p=>!independentRetailer(p)&&!p.unavailableSince&&(!p.taxonomyAudit||p.taxonomyAudit.disposition==='include')))return response({error:'仍有待核验新品，不能把本轮标为完成'},409);
    const delivery=await this.deliveryStatus();await this.db.put('monitor',{...completeMonitorState(m,{success:true,catalogueReady:true,sourceObservedAt:b.sourceObservedAt,scanned:b.scanned,newCount:b.queued||0},delivery),nextRunAt:m.nextRunAt});return response({recovered:true,sourceObservedAt:m.lastDiscoverySuccess,firecrawlCredits:0});
   }
   if(route==='/internal/seed'&&req.method==='POST'){
    if(await this.db.get('seeded'))return response({seeded:true,changed:false});
    const b=await req.json();if(!Array.isArray(b.records))throw Error('Invalid baseline');
    const values={config:b.config?{...firstRun(),...b.config}:firstRun()};
    for(const p of b.records){if(!/^\d{1,12}$/.test(String(p.sku)))throw Error('Invalid SKU');if(p.everNew)values['seen/'+storageSku(p)]=true}
    // Only the first authenticated seed may migrate subscriptions with existing consent.
    const subscriptions=b.confirmedSubscriptions||[];if(!Array.isArray(subscriptions)||subscriptions.length>10000)throw Error('Invalid subscription migration');
    for(const sub of subscriptions){const email=String(sub.email||'').trim().toLowerCase(),confirmed=Date.parse(sub.confirmedAt),scopes=allowedScopes.filter(kind=>(sub.scopes||[]).includes(kind));if(!validEmail(email)||!Number.isFinite(confirmed)||confirmed>Date.now()||!scopes.length)throw Error('Unverified subscription migration');const id=await hash(email),unsubscribe=token();values['sub/'+id]={email,scopes,requestedAt:confirmed,confirmedAt:new Date(confirmed).toISOString(),unsubscribe};values['token/'+await hash(unsubscribe)]={id,action:'/unsubscribe',expires:Date.now()+3660*86400000};}
    const entries=Object.entries(values);for(let i=0;i<entries.length;i+=100)await this.db.put(Object.fromEntries(entries.slice(i,i+100)));await this.db.put('seeded',new Date().toISOString());return response({seeded:true,changed:true});
   }
   if(route==='/internal/extend-baseline'&&req.method==='POST'){
    const b=await req.json();if(!['christmas-decorations-v1','christmas-lights-v1','christmas-themes-v1'].includes(b.scope)||!Array.isArray(b.records))throw Error('Invalid scoped baseline');
    if(await this.db.get('baseline/'+b.scope))return response({seeded:true,changed:false});
    const records=b.records;if(records.some(p=>!/^\d{1,12}$/.test(String(p.sku))))throw Error('Invalid baseline SKU');
    for(const p of records)if(p.everNew&&!await this.db.get('pending/'+storageSku(p))&&!await this.db.get('event/'+storageSku(p)))await this.db.put('seen/'+storageSku(p),true);
    await this.db.put('baseline/'+b.scope,{observedAt:b.observedAt,products:records.length});return response({seeded:true,changed:true,products:records.length});
   }
   if(route==='/internal/claim'&&req.method==='POST'){
    await this.recoverAbandonedMonitor();
    const options=await req.json(),config=await this.config(),monitorState=await this.monitorState(),now=Date.now(),lease=token(),initialized=await this.db.get('seeded');
    let full=false,monitor=false,evidenceRecovery=false;
    await this.db.transaction(async db=>{
     const m=await db.get('lease/monitor');
     const wantsMonitor=initialized&&this.env.BREVO_API_KEY&&(options.forceMonitor===true||evidenceRetryDue(monitorState,now)||sourceRetryDue(monitorState,now)||now>=Date.parse(monitorState.nextRunAt));
     const f=await db.get('lease/full');if(!wantsMonitor&&now>=Date.parse(config.nextRunAt)&&(!f||f.expires<now)){full=true;await db.put('lease/full',{lease,createdAt:now,ownerRunId:/^\d+$/.test(String(options.ownerRunId||''))?String(options.ownerRunId):null,expires:now+7*3600000,revision:config.revision||null,due:config.nextRunAt})}
     if(wantsMonitor&&(!m||m.expires<now)){monitor=true;evidenceRecovery=evidenceRetryDue(monitorState,now);await db.put('lease/monitor',{lease,createdAt:now,ownerRunId:/^\d+$/.test(String(options.ownerRunId||''))?String(options.ownerRunId):null,expires:now+100*60000});await db.put('monitor',{...monitorState,state:'checking',stage:evidenceRecovery?'evidence':'discovery'});}
    });
    return response({config,full,monitor,lease,evidenceRecovery});
   }
   if(route==='/internal/discovery-ready'&&req.method==='POST'){
    const b=await req.json(),lease=await this.db.get('lease/monitor');if(lease?.lease!==b.lease)return response({error:'监测租约不匹配'},409);
    const at=Date.parse(b.sourceObservedAt);if(!Number.isFinite(at)||at>Date.now()||Date.now()>=Date.parse(evidenceDeadline(b.sourceObservedAt))||!Number.isInteger(b.scanned)||b.scanned<0)throw Error('Invalid verified discovery checkpoint');
    const previous=await this.monitorState();await this.db.put('monitor',{...previous,...sourceRecovery(previous,{success:true}),state:'checking',stage:'evidence',lastDiscoverySuccess:b.sourceObservedAt,evidenceSourceAt:b.sourceObservedAt,evidenceDeadlineAt:evidenceDeadline(b.sourceObservedAt),scanned:b.scanned});return response({saved:true});
   }
   if(route==='/internal/full-complete'&&req.method==='POST'){
    const b=await req.json(),lease=await this.db.get('lease/full');if(lease?.lease!==b.lease)return response({error:'运行租约不匹配'},409);
    const c=await this.config();if(b.success&&(c.revision||null)===lease.revision)await this.db.put('config',advanceRun(c));
    await this.db.delete('lease/full');return response({config:await this.config()});
   }
   if(route==='/internal/hb-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete Home Bargains scan');const baseline=await this.db.get('baseline/hb-christmas-v1'),now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(/^[a-f0-9]{64}$/.test(ownerId||'')&&!await this.db.get('hb-owner-opt-in')){const sub=await this.db.get('sub/'+ownerId);if(sub?.confirmedAt){sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(id=>id.startsWith('hb-'))])];await this.db.put('sub/'+ownerId,sub);await this.db.put('hb-owner-opt-in',now);}}
    const current=new Map();for(const p of b.products){if(p.retailerId!=='hb'||!validRetailerSku('hb',p.sku)||!p.departmentIds?.length||!p.departmentIds.every(id=>id.startsWith('hb-')&&allowedScopes.includes(id)))throw Error('Invalid Home Bargains exact-SKU classification');verifyProductUrl(p);const k=storageSku(p);current.set(k,p);
     if(!baseline)await this.db.put('seen/'+k,true);
     else if(!await this.db.get('seen/'+k)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){const pending=await this.db.get('pending/'+k);if(!pending||pending.unavailableSince)await this.db.put('pending/'+k,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});}
    }
    for(const [key,p]of await this.db.list({prefix:'pending/hb:'})){if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});}
    if(!baseline)await this.db.put('baseline/hb-christmas-v1',{observedAt:b.observedAt,products:b.products.length});await recordRetailerScan(this.db,'hb',{observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,collectionComplete:b.complete===true});return response({ownerSubscriptionConfigured:Boolean(await this.db.get('hb-owner-opt-in')),baselineReady:true,candidates:[...(await this.db.list({prefix:'pending/hb:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(route==='/internal/autumn-sync'&&req.method==='POST')return response(await syncAutumnInventory({body:await req.json(),storage:this.db,ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID,verifyProduct:verifyProductUrl}));
   if(route==='/internal/spring-sync'&&req.method==='POST')return response(await syncSpring({body:await req.json(),storage:this.db,ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID,verifyProduct:verifyProductUrl}));
   if(['/internal/ar-sync','/internal/mt-sync','/internal/bq-sync'].includes(route)&&req.method==='POST'){const id=route.includes('/ar-')?'ar':route.includes('/mt-')?'mt':'bq';return response(await syncAdditionalRetailer({id,body:await req.json(),storage:this.db,allowedScopes,ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID,verifyProduct:verifyProductUrl}));}
   if(route==='/internal/nx-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete Next scan');const baseline=await this.db.get('baseline/nx-christmas-v1'),now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(/^[a-f0-9]{64}$/.test(ownerId||'')&&!await this.db.get('nx-owner-opt-in')){const sub=await this.db.get('sub/'+ownerId);if(sub?.confirmedAt){sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(id=>id.startsWith('nx-'))])];await this.db.put('sub/'+ownerId,sub);await this.db.put('nx-owner-opt-in',now);}}
    const current=new Map();for(const p of b.products){if(p.retailerId!=='nx'||!validRetailerSku('nx',p.sku)||!p.departmentIds?.length||!p.departmentIds.every(id=>id.startsWith('nx-')&&allowedScopes.includes(id)))throw Error('Invalid Next exact-SKU classification');verifyProductUrl(p);const k=storageSku(p);current.set(k,p);
     if(!baseline)await this.db.put('seen/'+k,true);
     else if(!await this.db.get('seen/'+k)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){const pending=await this.db.get('pending/'+k);if(!pending||pending.unavailableSince)await this.db.put('pending/'+k,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});}
    }
    for(const [key,p]of await this.db.list({prefix:'pending/nx:'})){if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});}
    if(!baseline)await this.db.put('baseline/nx-christmas-v1',{observedAt:b.observedAt,products:b.products.length});const priorMonitor=await this.db.get('nx-monitor');await this.db.put('nx-monitor',{...(priorMonitor?.observedAt===b.observedAt?{committedRevision:priorMonitor.committedRevision,committedAt:priorMonitor.committedAt}:{}),collectionComplete:true,observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,automaticArrivalChecks:b.automaticArrivalChecks===true,evidencePending:Number.isInteger(b.evidencePending)?b.evidencePending:0});return response({ownerSubscriptionConfigured:Boolean(await this.db.get('nx-owner-opt-in')),baselineReady:true,candidates:[...(await this.db.list({prefix:'pending/nx:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(route==='/internal/jl-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete John Lewis scan');const baseline=await this.db.get('baseline/jl-christmas-v1'),now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(/^[a-f0-9]{64}$/.test(ownerId||'')&&!await this.db.get('jl-owner-opt-in')){const sub=await this.db.get('sub/'+ownerId);if(sub?.confirmedAt){sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(id=>id.startsWith('jl-'))])];await this.db.put('sub/'+ownerId,sub);await this.db.put('jl-owner-opt-in',now);}}
    const current=new Map();for(const p of b.products){if(p.retailerId!=='jl'||!validRetailerSku('jl',p.sku)||!p.departmentIds?.length||!p.departmentIds.every(id=>id.startsWith('jl-')&&allowedScopes.includes(id)))throw Error('Invalid John Lewis exact-SKU classification');verifyProductUrl(p);const k=storageSku(p);current.set(k,p);
     if(!baseline)await this.db.put('seen/'+k,true);
     else if(!await this.db.get('seen/'+k)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){const pending=await this.db.get('pending/'+k);if(!pending||pending.unavailableSince)await this.db.put('pending/'+k,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});}
    }
    for(const [key,p]of await this.db.list({prefix:'pending/jl:'})){if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});}
    if(!baseline)await this.db.put('baseline/jl-christmas-v1',{observedAt:b.observedAt,products:b.products.length});const priorMonitor=await this.db.get('jl-monitor');await this.db.put('jl-monitor',{...(priorMonitor?.observedAt===b.observedAt?{committedRevision:priorMonitor.committedRevision,committedAt:priorMonitor.committedAt}:{}),collectionComplete:true,observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,automaticArrivalChecks:b.automaticArrivalChecks===true});return response({ownerSubscriptionConfigured:Boolean(await this.db.get('jl-owner-opt-in')),baselineReady:true,candidates:[...(await this.db.list({prefix:'pending/jl:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(route==='/internal/du-sync'&&req.method==='POST'){
    const b=await req.json();
    if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete Dunelm scan');
    const baseline=await this.db.get('baseline/du-christmas-v1'),botanicalBaseline=await this.db.get('baseline/du-botanical-v1');
    const botanical=b.botanicalComplete===true,now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(botanicalBaseline&&!botanical)throw Error('The complete Dunelm scan requires current spring and autumn coverage');
    const current=new Map();
    for(const p of b.products){
     const season=duBotanicalScope(p.department);
     if(p.retailerId!=='du'||!/^\d{8}$/.test(p.sku)||!p.departmentIds?.length||
        !p.departmentIds.every(id=>id.startsWith('du-')&&allowedScopes.includes(id))||
        season&&(!botanical||p.collectionId!==season.season||p.departmentIds.length!==1||p.departmentIds[0]!==p.department)||
        !season&&p.departmentIds.some(duBotanicalScope))throw Error('Invalid Dunelm exact-SKU classification');
     verifyProductUrl(p);
     const key=storageSku(p);
     if(current.has(key))throw Error('Duplicate Dunelm SKU in combined source scan');
     current.set(key,p);
    }
    if(/^[a-f0-9]{64}$/.test(ownerId||'')){
     const owner=await this.db.get('sub/'+ownerId),christmasOptIn=await this.db.get('du-owner-opt-in'),botanicalOptIn=await this.db.get('du-botanical-owner-opt-in');
     if(owner?.confirmedAt&&(!christmasOptIn||botanical&&!botanicalOptIn)){
      const scopes=[...owner.scopes];
      if(!christmasOptIn)scopes.push(...allowedScopes.filter(id=>id.startsWith('du-')&&!duBotanicalScope(id)));
      if(botanical&&!botanicalOptIn)scopes.push(...DU_BOTANICAL_DEPARTMENTS.map(d=>d.id));
      await this.db.put('sub/'+ownerId,{...owner,scopes:[...new Set(scopes)]});
      if(!christmasOptIn)await this.db.put('du-owner-opt-in',now);
      if(botanical&&!botanicalOptIn)await this.db.put('du-botanical-owner-opt-in',now);
     }
    }
    const keys=[...current.keys()],seen=new Map();
    for(let start=0;start<keys.length;start+=100){
     const values=await this.db.get(keys.slice(start,start+100).map(k=>'seen/'+k));
     for(const [key,value]of values)seen.set(key,value);
    }
    for(const [key,p]of current){
     const existing=duBotanicalScope(p.department)?botanicalBaseline:baseline;
     if(!existing&&p.arrivalEvidence!=='observed-after-baseline')await this.db.put('seen/'+key,true);
     else if(!seen.get('seen/'+key)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){
      const pending=await this.db.get('pending/'+key);
      if(!pending||pending.unavailableSince)await this.db.put('pending/'+key,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});
     }
    }
    for(const [key,p]of await this.db.list({prefix:'pending/du:'}))if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});
    if(!baseline)await this.db.put('baseline/du-christmas-v1',{observedAt:b.observedAt,products:b.products.length});
    if(botanical&&!botanicalBaseline)await this.db.put('baseline/du-botanical-v1',{observedAt:b.observedAt});
    await recordRetailerScan(this.db,'du',{observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,collectionComplete:true,botanicalComplete:botanical});
    return response({ownerSubscriptionConfigured:Boolean(await this.db.get('du-owner-opt-in')),baselineReady:true,botanicalComplete:botanical,
     candidates:[...(await this.db.list({prefix:'pending/du:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(route==='/internal/bm-sync'&&req.method==='POST'){
    const b=await req.json(),bmBotanicalScope=id=>retailerBotanicalScope(id)?.retailerId==='bm'?retailerBotanicalScope(id):undefined;
    if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete B&M scan');
    const baseline=await this.db.get('baseline/bm-christmas-v1'),botanicalBaseline=await this.db.get('baseline/bm-botanical-v1');
    const botanical=b.botanicalComplete===true,now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(botanicalBaseline&&!botanical)throw Error('The complete B&M scan requires current spring and autumn coverage');
    const current=new Map();
    for(const p of b.products){
     const season=bmBotanicalScope(p.department);
     if(p.retailerId!=='bm'||!/^\d{6,9}$/.test(p.sku)||!p.departmentIds?.length||
        !p.departmentIds.every(id=>id.startsWith('bm-')&&allowedScopes.includes(id))||
        season&&(!botanical||p.collectionId!==season.season||p.departmentIds.length!==1||p.departmentIds[0]!==p.department)||
        !season&&p.departmentIds.some(bmBotanicalScope))throw Error('Invalid B&M exact-SKU classification');
     verifyProductUrl(p);
     const key=storageSku(p);
     if(current.has(key))throw Error('Duplicate B&M SKU in combined source scan');
     current.set(key,p);
    }
    if(/^[a-f0-9]{64}$/.test(ownerId||'')){
     const owner=await this.db.get('sub/'+ownerId),christmasOptIn=await this.db.get('bm-owner-opt-in'),botanicalOptIn=await this.db.get('bm-botanical-owner-opt-in');
     if(owner?.confirmedAt&&(!christmasOptIn||botanical&&!botanicalOptIn)){
      const scopes=[...owner.scopes];
      if(!christmasOptIn)scopes.push(...allowedScopes.filter(id=>id.startsWith('bm-')&&!bmBotanicalScope(id)));
      if(botanical&&!botanicalOptIn)scopes.push(...BM_BOTANICAL_DEPARTMENTS.map(d=>d.id));
      await this.db.put('sub/'+ownerId,{...owner,scopes:[...new Set(scopes)]});
      if(!christmasOptIn)await this.db.put('bm-owner-opt-in',now);
      if(botanical&&!botanicalOptIn)await this.db.put('bm-botanical-owner-opt-in',now);
     }
    }
    const keys=[...current.keys()],seen=new Map();
    for(let start=0;start<keys.length;start+=100){
     const values=await this.db.get(keys.slice(start,start+100).map(k=>'seen/'+k));
     for(const [key,value]of values)seen.set(key,value);
    }
    for(const [key,p]of current){
     const existing=bmBotanicalScope(p.department)?botanicalBaseline:baseline;
     if(!existing&&p.arrivalEvidence!=='observed-after-baseline')await this.db.put('seen/'+key,true);
     else if(!seen.get('seen/'+key)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){
      const pending=await this.db.get('pending/'+key);
      if(!pending||pending.unavailableSince)await this.db.put('pending/'+key,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});
     }
    }
    for(const [key,p]of await this.db.list({prefix:'pending/bm:'}))if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});
    if(!baseline)await this.db.put('baseline/bm-christmas-v1',{observedAt:b.observedAt,products:b.products.length});
    if(botanical&&!botanicalBaseline)await this.db.put('baseline/bm-botanical-v1',{observedAt:b.observedAt});
    await recordRetailerScan(this.db,'bm',{observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,collectionComplete:true,botanicalComplete:botanical});
    return response({ownerSubscriptionConfigured:Boolean(await this.db.get('bm-owner-opt-in')),baselineReady:true,botanicalComplete:botanical,
     candidates:[...(await this.db.list({prefix:'pending/bm:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(route==='/internal/ms-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products)||!Number.isFinite(Date.parse(b.observedAt))||b.complete!==true)throw Error('Invalid complete M&S scan');const baseline=await this.db.get('baseline/ms-christmas-v1'),now=new Date().toISOString(),ownerId=this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID;
    if(/^[a-f0-9]{64}$/.test(ownerId||'')&&!await this.db.get('ms-owner-opt-in')){const sub=await this.db.get('sub/'+ownerId);if(sub?.confirmedAt){sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(id=>id.startsWith('ms-'))])];await this.db.put('sub/'+ownerId,sub);await this.db.put('ms-owner-opt-in',now);}}
    const current=new Map();for(const p of b.products){if(p.retailerId!=='ms'||!/^\d{8,12}$/.test(p.sku)||!p.departmentIds?.length||!p.departmentIds.every(id=>id.startsWith('ms-')&&allowedScopes.includes(id)))throw Error('Invalid M&S exact-SKU classification');verifyProductUrl(p);const k=storageSku(p);current.set(k,p);
     if(!baseline)await this.db.put('seen/'+k,true);
     else if(!await this.db.get('seen/'+k)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'){const pending=await this.db.get('pending/'+k);if(!pending||pending.unavailableSince)await this.db.put('pending/'+k,{...p,newStatus:true,firstDetectedAt:pending?.firstDetectedAt||p.firstNewObservedAt||now});}
    }
    for(const [key,p]of await this.db.list({prefix:'pending/ms:'})){if(!current.get(storageSku(p))?.inStock&&!p.unavailableSince)await this.db.put(key,{...p,unavailableSince:now});}
    if(!baseline)await this.db.put('baseline/ms-christmas-v1',{observedAt:b.observedAt,products:b.products.length});await recordRetailerScan(this.db,'ms',{observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,collectionComplete:b.complete===true});return response({ownerSubscriptionConfigured:Boolean(await this.db.get('ms-owner-opt-in')),baselineReady:true,candidates:[...(await this.db.list({prefix:'pending/ms:'})).values()].filter(p=>!p.unavailableSince)});
   }
   if(['/internal/asda-botanical-sync','/internal/ar-botanical-sync'].includes(route)&&req.method==='POST'){
    const retailer=route.includes('/ar-')?'ar':'asda';
    return response(await syncIndependentBotanicals(retailer,this.db,await req.json(),{ownerId:this.env.OWNER_SUBSCRIPTION_ID||this.env.ASDA_OWNER_SUBSCRIPTION_ID,verifyProductUrl}));
   }
   if(route==='/internal/asda-sync'&&req.method==='POST'){
    const b=await req.json();if(!Array.isArray(b.products))throw Error('Invalid ASDA scan');const baseline=await this.db.get('baseline/asda-christmas-v1'),now=new Date().toISOString();
    const ownerId=this.env.ASDA_OWNER_SUBSCRIPTION_ID;if(/^[a-f0-9]{64}$/.test(ownerId||'')&&!await this.db.get('asda-owner-opt-in')){const sub=await this.db.get('sub/'+ownerId);if(sub?.confirmedAt){sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(s=>s.startsWith('asda-')&&!isAsdaBotanicalScope(s))])];await this.db.put('sub/'+ownerId,sub);await this.db.put('asda-owner-opt-in',now);}}
    for(const p of b.products){if(p.retailerId!=='asda'||!/^\d{8,12}$/.test(p.sku)||!(p.departmentIds||[]).every(id=>id.startsWith('asda-')&&allowedScopes.includes(id)))throw Error('Invalid ASDA identity');verifyProductUrl(p);const k=storageSku(p);
     if(!baseline)await this.db.put('seen/'+k,true);
     else if(!await this.db.get('seen/'+k)&&p.inStock&&p.arrivalEvidence==='observed-after-baseline'&&!await this.db.get('pending/'+k))await this.db.put('pending/'+k,{...p,newStatus:true,firstDetectedAt:p.firstNewObservedAt||now});
    }
    if(!baseline&&b.complete===true)await this.db.put('baseline/asda-christmas-v1',{observedAt:b.observedAt,products:b.products.length});
    await recordRetailerScan(this.db,'asda',{observedAt:b.observedAt,scanned:b.products.length,checkedAt:now,collectionComplete:b.complete===true});return response({ownerSubscriptionConfigured:Boolean(await this.db.get('asda-owner-opt-in')),baselineReady:Boolean(baseline)||b.complete===true,candidates:[...(await this.db.list({prefix:'pending/asda:'})).values()].filter(p=>!isAsdaBotanicalScope(p.department))});
   }
   if(route==='/internal/asda-subscription'&&req.method==='POST'){
    const b=await req.json(),id=String(b.subscriptionId||'');if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid confirmed subscription identity');const sub=await this.db.get('sub/'+id);if(!sub?.confirmedAt)return response({error:'Existing confirmed subscription required'},409);
    sub.scopes=[...new Set([...sub.scopes,...allowedScopes.filter(s=>s.startsWith('asda-'))])];await this.db.put('sub/'+id,sub);return response({updated:true,confirmed:true,retailerId:'asda'});
   }
   if(route==='/internal/monitor-plan'&&req.method==='POST'){
    const b=await req.json(),lease=await this.db.get('lease/monitor');if(lease?.lease!==b.lease)return response({error:'监测租约不匹配'},409);
    if(!Array.isArray(b.products))throw Error('Invalid scan');
    for(const p of b.products){if(!/^\d{1,12}$/.test(p.sku))throw Error('Invalid SKU');verifyProductUrl(p);if(p.newStatus&&!await this.db.get('seen/'+storageSku(p))){const pending=await this.db.get('pending/'+storageSku(p));if(!pending)await this.db.put('pending/'+storageSku(p),{...p,firstDetectedAt:new Date().toISOString()});else if(pending.unavailableSince){delete pending.unavailableSince;await this.db.put('pending/'+storageSku(p),pending);}}}
    return response({candidates:[...(await this.db.list({prefix:'pending/'})).values()].filter(p=>!independentRetailer(p)&&!p.unavailableSince&&(!p.taxonomyAudit||p.taxonomyAudit.disposition==='include'))});
   }
   if(['/internal/event','/internal/recover-event','/internal/asda-event','/internal/ms-event','/internal/bm-event','/internal/hb-event','/internal/du-event','/internal/nx-event','/internal/jl-event','/internal/mt-event','/internal/bq-event'].includes(route)&&req.method==='POST'){
    const b=await req.json(),lease=await this.db.get('lease/monitor');if(route==='/internal/event'&&lease?.lease!==b.lease)return response({error:'监测租约不匹配'},409);
    const p=b.product;if(route==='/internal/mt-event'&&p?.retailerId!=='mt'||route==='/internal/bq-event'&&p?.retailerId!=='bq')throw Error('Exact retailer required');if(route==='/internal/nx-event'&&p?.retailerId!=='nx')throw Error('Next exact retailer required');if(route==='/internal/jl-event'&&p?.retailerId!=='jl')throw Error('John Lewis exact retailer required');if(route==='/internal/du-event'&&p?.retailerId!=='du')throw Error('Dunelm exact retailer required');if(route==='/internal/hb-event'&&p?.retailerId!=='hb')throw Error('Home Bargains exact retailer required');if(route==='/internal/bm-event'&&p?.retailerId!=='bm')throw Error('B&M exact retailer required');if(route==='/internal/ms-event'&&p?.retailerId!=='ms')throw Error('M&S exact retailer required');if(route==='/internal/asda-event'&&p?.retailerId!=='asda')throw Error('ASDA exact retailer required');if(p?.taxonomyAudit&&p.taxonomyAudit.disposition!=='include')return response({error:'商品不属于已核验圣诞范围'},422);if(!validRetailerSku(p?.retailerId,p?.sku))throw Error('Invalid SKU');verifyProductUrl(p);
    if(await this.db.get('seen/'+storageSku(p)))return response({alreadyRecorded:true});
    if(route==='/internal/recover-event'||route==='/internal/asda-event'||route==='/internal/ms-event'||route==='/internal/bm-event'||route==='/internal/hb-event'||route==='/internal/du-event'||route==='/internal/nx-event'||route==='/internal/jl-event'||route==='/internal/mt-event'||route==='/internal/bq-event'){
     const pending=await this.db.get('pending/'+storageSku(p));
     if(!pending||pending.unavailableSince||p.newStatus!==true||p.sourceUrl!==pending.sourceUrl||p.detailEvidence?.selectedSku!==p.sku||!p.detailEvidence?.verifiedProductSection||!(p.mailAssets?.proof?.url||p.mailAssets?.evidenceMode==='verified-information-card'&&(independentRetailer(p)||b.notificationTransport===NOTIFICATION_CONTRACT)))return response({error:'只能恢复已有待处理且证据完整的真实新品'},409);
     mailAssets(p);
    }
    let evidence;
    if(b.notificationTransport===NOTIFICATION_CONTRACT){const pending=await this.db.get('pending/'+storageSku(p));if(!pending||pending.unavailableSince||p.newStatus!==true||pending.sourceUrl!==p.sourceUrl)return response({error:'只能接收已有待处理的同一SKU新品'},409);evidence=await verifyPublishedNotification(p);p.mailAssets=evidence.manifest;}
    else if(!b.screenshotBase64||b.screenshotBase64.length>7000000||!/^[A-Za-z0-9+/=]+$/.test(b.screenshotBase64))return response({error:'新品图像内容未随请求提交，且没有可验证的已发布附件清单。'},422);
    const pending=await this.db.get('pending/'+storageSku(p)),parts=evidence?[]:b.screenshotBase64.match(/.{1,60000}/g),imageAccess=await hash(token()),record={...p,imageAccess,screenshotParts:parts.length,notificationTransport:evidence?.contract,attachmentVerifiedAt:evidence?.verifiedAt,detectedAt:pending?.firstDetectedAt||new Date().toISOString(),screenshotVerifiedAt:b.screenshotVerifiedAt};
    const values={};parts.forEach((part,i)=>values['shot/'+storageSku(p)+'/'+i]=part);const entries=Object.entries(values);for(let i=0;i<entries.length;i+=100)await this.db.put(Object.fromEntries(entries.slice(i,i+100)));
    const recorded=await this.db.transaction(async db=>{if(await db.get('seen/'+storageSku(p)))return false;
     if(evidence){const pending=await db.get('pending/'+storageSku(p));if(!pending||pending.unavailableSince||pending.sourceUrl!==p.sourceUrl)throw Object.assign(Error('待处理新品在附件校验期间发生变化'),{status:409});}
     await db.put({['event/'+storageSku(p)]:record,['seen/'+storageSku(p)]:true,['image-access/'+imageAccess]:storageSku(p)});await db.delete('pending/'+storageSku(p));
     const recent=await db.get('recent')||[];recent.unshift({sku:p.sku,retailerId:p.retailerId||'the-range',name:p.variantName,kind:p.kind,imageUrl:p.variantImageUrl||p.imageUrl,sourceUrl:p.sourceUrl,priceGBP:p.priceGBP,detectedAt:record.detectedAt});await db.put('recent',recent.slice(0,30));return true;});
    return response(recorded?{recorded:true}:{alreadyRecorded:true});
   }
   if(route==='/internal/monitor-complete'&&req.method==='POST'){
    const b=await req.json(),lease=await this.db.get('lease/monitor');if(lease?.lease!==b.lease)return response({error:'监测租约不匹配'},409);
    const previous=await this.monitorState();
    for(const sku of b.unavailableSkus||[]){const p=await this.db.get('pending/'+sku);if(p)await this.db.put('pending/'+sku,{...p,unavailableSince:new Date().toISOString()});}
    if(b.catalogueReady===undefined&&previous.stage==='evidence'&&Date.now()<Date.parse(previous.evidenceDeadlineAt)){b.catalogueReady=true;b.sourceObservedAt=previous.evidenceSourceAt;b.evidenceRetryable=b.retryable===true;}
    const delivery=await this.deliveryStatus();await this.db.put('monitor',{...completeMonitorState(previous,b,delivery),nextRunAt:advanceNewCheck(previous.nextRunAt)});await this.db.delete('lease/monitor');return response({saved:true});
   }
   if(route==='/internal/deliver'&&req.method==='POST'){
    if(this.env.DAILY_PDF_DIGEST==='true'){const spring=await dispatchSpringDue({storage:this.db,env:this.env});const digest=await dispatchDigestDue({storage:this.db,env:this.env,send:this.send.bind(this),origin:url.origin.startsWith('https://range-control.internal')?'https://range-christmas-control.1148522155.workers.dev':url.origin});return response({accepted:0,attempted:0,failed:0,morePending:false,waitingForDigest:true,...await this.deliveryStatus(),digest});}
    const events=await this.db.list({prefix:'event/'}),subs=await this.db.list({prefix:'sub/'}),revision=await this.deliveryRevision();let accepted=0,attempted=0,failed=0;
    const failures=[];
    const recordFailure=async(key,p,fingerprint,e)=>{const record=deliveryFailure(await this.db.get(key),fingerprint,e);await this.db.put(key,record);failed++;failures.push({sku:p.sku,attempts:record.attempts,blocked:record.blocked,providerStatus:record.providerStatus,providerCode:record.providerCode,assetStatus:record.assetStatus});};
    deliveryBatch:for(const [eventKey,p] of events){
     const created=Date.parse(p.detectedAt);if(Date.now()-created>14*86400000){await this.db.delete(eventKey);await this.db.delete('image-access/'+p.imageAccess);for(let i=0;i<p.screenshotParts;i++)await this.db.delete('shot/'+storageSku(p)+'/'+i);continue}
     let fingerprint=await hash(payloadIdentity(p,revision));
     const assetKey='delivery-asset-error/'+storageSku(p);
     if(retryState(await this.db.get(assetKey),fingerprint)!=='ready')continue;
     const recipients=[];
     for(const [key,sub]of subs)if(sub.confirmedAt&&Date.parse(sub.confirmedAt)<=created&&accepts(sub,p)&&!await this.db.get('delivered/'+storageSku(p)+'/'+key.slice(4))&&retryState(await this.db.get('delivery-error/'+storageSku(p)+'/'+key.slice(4)),fingerprint)==='ready')recipients.push([key,sub]);
     if(!recipients.length)continue;
     if(attempted>=8)break;
     // Only the published, exact-SKU manifest can refresh the queued assets.
     // A bad product must not abort the remaining verified products.
     let attachments;
     try{
      if(p.mailAssets?.cardVersion&&p.mailAssets.original?.sha256){
       const r=await fetch(publishedManifestUrl(p),{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Object.assign(Error('新品信息卡尚未发布'),{assetStatus:r.status});
       let m=await r.json();if(m.sku!==p.sku||m.sourceUrl!==p.sourceUrl||m.priceGBP!==p.priceGBP||m.original?.sha256!==p.mailAssets.original.sha256)throw Error('已发布附件与核验SKU不一致');if(p.mailAssets.publishedRevision)m=pinMailAssets(m,p.mailAssets.publishedRevision);
       mailAssets({...p,mailAssets:m});Object.assign(p,{mailAssets:m,colorValues:m.colors,treeColor:(m.colors||[]).join(' / '),material:m.material,style:m.style,heightLabel:m.height});await this.db.put(eventKey,p);fingerprint=await hash(payloadIdentity(p,revision));
      }
      if(p.mailAssets?.card&&p.mailAssets?.original){
       attachments=mailAssets(p);
       for(const asset of attachments){const ready=await fetch(asset.url,{method:'HEAD',signal:AbortSignal.timeout(10000)});if(!ready.ok||!ready.headers.get('content-type')?.startsWith('image/'))throw Object.assign(Error('新品附件尚未发布'),{assetStatus:ready.status});}
      }else{const chunks=[];for(let i=0;i<p.screenshotParts;i++)chunks.push(await this.db.get('shot/'+storageSku(p)+'/'+i));attachments=[{name:'NEW-'+p.sku+'.png',content:chunks.join('')}];}
      await this.db.delete(assetKey);
     }catch(e){attempted++;await recordFailure(assetKey,p,fingerprint,e);continue;}
     for(const [subKey,sub]of recipients){
      if(attempted>=8)break deliveryBatch;
      const delivered='delivered/'+storageSku(p)+'/'+subKey.slice(4),errorKey='delivery-error/'+storageSku(p)+'/'+subKey.slice(4);
      if(retryState(await this.db.get(errorKey),fingerprint)!=='ready')continue;
      attempted++;
      try{
       const html=productMail(p,url.origin,false,url.origin+'/unsubscribe?token='+encodeURIComponent(sub.unsubscribe));
       const id=await this.send(sub.email,(retailerName(p.retailerId))+'｜NEW｜'+p.variantName,html,attachments,await hash(storageSku(p)+'/'+subKey));
       const acceptedAt=new Date().toISOString();await this.db.put(delivered,{acceptedAt,providerId:id});await this.db.delete(errorKey);accepted++;await this.db.put('last-delivery',{accepted,at:acceptedAt});
      }catch(e){await recordFailure(errorKey,p,fingerprint,e);}
     }
    }
    const status=await this.deliveryStatus(),monitor=await this.monitorState(),pendingCaptures=[...(await this.db.list({prefix:'pending/'})).values()].some(p=>!p.unavailableSince);
    if(!status.pendingDeliveries&&!pendingCaptures&&monitor.state!=='error'&&(accepted||['delivery-pending','delivery-blocked','delivery-waiting'].includes(monitor.state)||monitor.state==='not-started'&&status.lastDelivery))await this.db.put('monitor',{...monitor,state:'active',lastError:null,lastSuccess:monitor.lastSuccess||null,lastDelivery:status.lastDelivery,pendingDeliveries:0,nextRunAt:Date.parse(monitor.nextRunAt)<=Date.now()?nextNewCheck():monitor.nextRunAt});
    else if(status.pendingDeliveries&&monitor.state!=='error')await this.db.put('monitor',{...monitor,state:status.blockedDeliveries?'delivery-blocked':status.waitingDeliveries?'delivery-waiting':'delivery-pending',lastError:status.blockedDeliveries?'部分新品投递被拒绝，已隔离并停止重复发送；其他商品继续投递。':status.waitingDeliveries?'部分新品投递暂未成功，等待限次重试。':monitor.lastError||null});
    // Only ready messages justify another invocation. Waiting/blocked records
    // remain durable and visible but never cause a tight delivery/publish loop.
    return response({accepted,attempted,failed,failures,morePending:status.readyDeliveries>0,...status});
   }
  }
  return response({error:'Not found'},404);
 }
}
export default {async fetch(req,env,ctx){
 const mirror=await catalogueMirror(req,{getRevision:()=>env.CONTROL.getByName('main').fetch(new Request('https://range-control.internal/public/published-site')).then(r=>r.json())});if(mirror)return mirror;
 const origin=req.headers.get('origin'),target=new URL(req.url),sameOriginForm=origin===target.origin&&['/confirm','/unsubscribe','/subscribe','/unsubscribe-by-email','/admin/schedule'].includes(target.pathname);if(origin&&origin!==SITE&&!sameOriginForm)return response({error:'Origin not allowed'},403);
 const image=await publicImage(req,{waitUntil:p=>ctx.waitUntil(p)});if(image)return image;
 const headers={'access-control-allow-origin':SITE,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type,Authorization','vary':'Origin','cache-control':'no-store','x-content-type-options':'nosniff'};
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 const size=Number(req.headers.get('content-length')||0);if(size>8000000)return response({error:'Request too large'},413);
 const result=await env.CONTROL.getByName('main').fetch(req),out=new Response(result.body,result);for(const[k,v]of Object.entries(headers))out.headers.set(k,v);return out;
},async scheduled(event,env,ctx){
 const request=new Request('https://range-control.internal/internal/clock-tick',{method:'POST',headers:{authorization:'Bearer '+env.CONTROL_TOKEN,'content-type':'application/json'},body:'{}'});
 ctx.waitUntil(env.CONTROL.getByName('main').fetch(request).then(r=>{if(!r.ok)throw Error('Scheduled control request failed HTTP '+r.status)}));
}};
