import fs from 'node:fs/promises';
import {publishedEvidenceRevision} from '../server/isolated-evidence-publication.mjs';
import {control} from '../server/cloud-client.mjs';

const read=name=>fs.readFile('web/ar/botanical/'+name+'.json','utf8').then(JSON.parse);
const [spring,autumn,state]=await Promise.all(['spring','autumn','state'].map(read));
if(!spring.initialVisualReviewComplete||!autumn.initialVisualReviewComplete){
 console.log('Argos baseline visual review is still in progress');
 process.exit(0);
}
if(!state.complete||state.galleryGaps?.length||
 [spring,autumn].some(s=>s.observedAt!==state.observedAt||!s.collectionComplete||!s.automaticArrivalChecks))
 throw Error('Argos seasonal digest requires complete, current and published photo evidence');
if(Object.keys(state.unresolvedNew||{}).length)throw Error('An Argos NEW offer still needs visual classification');
const fields=['retailerId','sku','variantName','sourceUrl','inStock','department','departmentIds','collectionId','arrivalEvidence','firstNewObservedAt'];
const products=[...spring.products,...autumn.products].map(p=>Object.fromEntries(fields.filter(k=>p[k]!==undefined).map(k=>[k,p[k]])));
const body={complete:true,observedAt:state.observedAt,committedRevision:publishedEvidenceRevision(),products};
console.log(JSON.stringify(await control('/internal/ar-botanical-sync',body)));
