import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {control} from '../server/cloud-client.mjs';
import {publishedEvidenceRevision} from '../server/isolated-evidence-publication.mjs';

const revision=publishedEvidenceRevision()||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const read=name=>fs.readFile('web/asda/botanical/'+name+'.json','utf8').then(JSON.parse);
const [spring,autumn,state]=await Promise.all(['spring','autumn','state'].map(read));
if(!spring.initialVisualReviewComplete||!autumn.initialVisualReviewComplete){
 console.log('ASDA first visual review is still in progress');
 process.exit(0);
}
if(!state.complete||[spring,autumn].some(s=>s.observedAt!==state.observedAt||s.collectionComplete!==true||!s.automaticArrivalChecks))
 throw Error('ASDA spring and autumn snapshots must share the same complete source');
const products=[...spring.products,...autumn.products].map(p=>Object.fromEntries([
 'retailerId','sku','variantName','sourceUrl','inStock','department','departmentIds','collectionId','arrivalEvidence','firstNewObservedAt'
].filter(k=>p[k]!==undefined).map(k=>[k,p[k]])));
console.log(JSON.stringify(await control('/internal/asda-botanical-sync',{complete:true,observedAt:state.observedAt,committedRevision:revision,products})));
