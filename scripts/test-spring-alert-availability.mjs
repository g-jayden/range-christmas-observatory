import {duBotanicalScope} from '../web/du-botanical-model.mjs';
import {AUTUMN_DEPARTMENTS} from '../web/autumn-model.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {SPRING_DEPARTMENTS} from '../web/spring-model.mjs';
import {DEPARTMENTS} from '../web/catalogue-model.mjs';
import {CATALOGUE_GROUPS} from '../web/catalogue-navigation.mjs';
const code=await fs.readFile(new URL('../web/controls.js',import.meta.url),'utf8'),start=code.indexOf(' const botanical='),end=code.indexOf(' const el=id=>');assert(start>0&&end>start);
for(const alerts of [false,true]){
 const element={innerHTML:''},context={AUTUMN_ALERTS_AVAILABLE:false,AUTUMN_DEPARTMENTS,SPRING_AVAILABLE:true,SPRING_ALERTS_AVAILABLE:alerts,SPRING_DEPARTMENTS,DEPARTMENTS,CATALOGUE_GROUPS,retailerName:id=>id==='du'?'Dunelm':'B&M',botanicalGroups:(id,season)=>id==='du'?[{id:'du-'+season,zh:season,en:season,children:[season==='spring'?'du-spring-wreath':'du-autumn-garland']}]:[],DU_BOTANICAL_LIVE_SCOPES:['du-spring-wreath','du-autumn-garland'],retailerEnabled:()=>true,document:{getElementById:()=>element}};
 for(const id of ['AR','MT','BQ','NX','JL','ASDA','DU','HB','BM','MS'])context[id+'_DEPARTMENTS']=[];
 runInNewContext(code.slice(start,end),context);
 for(const d of SPRING_DEPARTMENTS)assert.equal(element.innerHTML.includes('value="'+d.id+'"'),alerts,'Website availability alone must not add an inactive monitor to a recipient\'s complete daily PDF barrier');
 assert(element.innerHTML.includes('value="du-spring-wreath"'),'Published Dunelm spring scope remains available independently of The Range');
 assert(element.innerHTML.includes('value="du-autumn-garland"'),'Published Dunelm autumn scope remains available independently of The Range');
 assert(!element.innerHTML.includes('value="du-autumn-tree"'),'An absent Dunelm category is not offered as an email scope');
 assert(element.innerHTML.includes('value="tree"'),'Existing Christmas subscriptions remain available');
}
console.log('PASS: verified Spring browsing cannot automatically subscribe a new recipient to an unstarted Spring monitor or block their complete daily Christmas PDF; email scopes have their own readiness flag.');
