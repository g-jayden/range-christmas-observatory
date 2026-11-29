import {applyAutumnPhysicalReviews,promoteAutumnReview} from './autumn-reviewed-evidence.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {AUTUMN_DEPARTMENTS,autumnDepartment,autumnSource,autumnTextSupportsPalette} from '../web/autumn-model.mjs';
import {atomicJson} from './sync.mjs';

const read=name=>fs.readFile('web/'+name+'.json','utf8').then(JSON.parse);
const [catalogue,status,review,spring]=await Promise.all(['autumn/catalogue','autumn/status','autumn/review','spring/candidate-catalogue'].map(read));
if(catalogue.revision!==status.revision||catalogue.observedAt!==review.observedAt)throw Error('Cannot reclassify a mixed catalogue revision');
const springSkus=new Set(spring.products.map(p=>String(p.sku))),excluded=[];
function revisedDepartment(p){
 const department=autumnDepartment(p),title=String(p.variantName||p.name||'');
 if(!department||/\b(?:winter branch|frosted cypress|mushroom ornaments?)\b/i.test(title))return null;
 if(springSkus.has(String(p.sku))&&!autumnSource.test(title))return null;
 if(p.autumnEvidence?.seasonEvidence==='photographed-autumn-palette'&&!autumnTextSupportsPalette(p))return null;
 return department;
}
let products=[];
for(const p of catalogue.products){
 const department=revisedDepartment(p);
 if(!department){excluded.push({sku:p.sku,reason:springSkus.has(String(p.sku))?'already-reviewed-in-spring':'title-and-source-do-not-corroborate-autumn-season-or-form'});continue;}
 const {springAudit,...product}=p;
 products.push({...product,department,departmentIds:[department],autumnEvidence:{...p.autumnEvidence,department}});
}
const reviewed=await read('autumn/verified-reviews').catch(e=>{if(e.code==='ENOENT')return {};throw e;});
const imageIndex=reviewed.observedAt===catalogue.observedAt?(await read('autumn/native-index')).entries:{};
const displayed=new Set(products.map(p=>p.sku)),pending=[];let restored=0;
for(const row of review.pending){
 if(!revisedDepartment({...row,variantName:row.name}))continue;
 const p=!displayed.has(row.sku)&&promoteAutumnReview(row,reviewed.products?.[row.sku],imageIndex,{observedAt:catalogue.observedAt,history:catalogue.history?.[row.sku]});
 if(p){products.push(p);displayed.add(p.sku);restored++;}
 else pending.push(row);
}
const physicalReview=await read('autumn/physical-product-review').catch(e=>{if(e.code==='ENOENT')return {};throw e;});
const physical=applyAutumnPhysicalReviews(products,physicalReview);
products=physical.products;
const revision=createHash('sha256').update(JSON.stringify(products)).digest('hex');
const identical=revision===catalogue.revision&&pending.length===review.pending.length;
if(identical){console.log(JSON.stringify({phase:'saved-autumn-classification-already-current',products:products.length,reviewPending:pending.length,firecrawlCredits:0}));process.exit(0);}
if(!products.length)throw Error('No exact product survived saved autumn reconciliation');
const counts={revision,reviewPending:pending.length,
 totals:Object.fromEntries(AUTUMN_DEPARTMENTS.map(d=>[d.id,products.filter(p=>p.department===d.id).length]))};
await atomicJson('web/autumn/catalogue.json',{...catalogue,...counts,products});
await atomicJson('web/autumn/status.json',{...status,...counts,products:products.length,seasonalReclassification:{retained:products.length,restored,mergedListings:Object.keys(physical.aliases).length,excluded:excluded.length,sourceRequests:0,firecrawlCredits:0}});
await atomicJson('web/autumn/review.json',{...review,pending,aliases:{...review.aliases,...physical.aliases},seasonalExcluded:[...review.seasonalExcluded||[],...excluded]});
console.log(JSON.stringify({phase:'reconcile-committed-autumn-and-spring',...counts,products:products.length,restored,mergedListings:Object.keys(physical.aliases).length,excluded:excluded.length,sourceRequests:0,firecrawlCredits:0}));
