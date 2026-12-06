import {browseIndexProduct} from '../web/catalogue-loader.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {inDepartment,isToday,isNew} from '../web/catalogue-model.mjs';
import {duBotanicalScope} from '../web/du-botanical-model.mjs';
import {duBotanicalText,duBotanicalPhotoDecision} from '../server/du-botanical-policy.mjs';
import {publishDuBotanicals} from '../server/du-botanical-publication.mjs';

const product=(variantName,options={})=>({variantName,sourceDescription:'Realistic artificial botanical decoration',sourceColour:'',sourceSeason:'',sourceGroups:['artificial-flowers'],...options});
const visual={imageHash:'a'.repeat(64),form:{stems:.10,potted:.1,tree:.08,wreath:.57,garland:.05,hanging:.08,other:.02},season:{spring:.63,green:.23,autumn:.08,christmas:.05,other:.01}};
const spring={green:.50,spring:.48,warm:.02},autumn={green:.10,spring:.07,warm:.83},quality={document:.01};
const classify=(p,image=visual,palette=spring)=>duBotanicalPhotoDecision(duBotanicalText(p),image,palette,quality);
assert.equal(classify(product('Artificial Spring Pansy Wreath')).season,'spring');
assert.equal(classify(product('Artificial Christmas Rose Wreath')).disposition,'exclude');
assert.equal(classify(product('Artificial Christmas Rose Wreath',{christmasListing:true})).disposition,'exclude');
assert.equal(classify(product('Artificial Autumn Pumpkin Wreath')).reason,'seasonal-palette-or-source-evidence-insufficient');
assert.equal(classify(product('Artificial Autumn Pumpkin Wreath'),{...visual,season:{autumn:.76,spring:.09,green:.08,christmas:.05,other:.02}},autumn).season,'autumn');
assert.equal(classify(product('Artificial Yellow Spring Tulip Wreath',{sourceSeason:'Spring / Summer'}),{...visual,season:{autumn:.82,spring:.12,green:.02,christmas:.03,other:.01}},autumn).disposition,'review');
assert.equal(duBotanicalText(product('Artificial White Swag in Black Pot')).form,'hanging');
assert.equal(duBotanicalText(product('Artificial Hanging Strawberry Wreath')).form,'wreath');
assert.equal(duBotanicalText(product('Artificial Bamboo Stem Tree in Black Plant Pot')).form,'tree');
assert.equal(duBotanicalText(product('Artificial Olive Tree Stem')).form,'stems');
assert.equal(duBotanicalText(product('Artificial Rose Bouquet in Glass Vase')).form,'potted');
assert.equal(duBotanicalText(product('Artificial Flower Wall Panels')).disposition,'exclude');
assert.equal(duBotanicalText(product('DIY Artificial Wreath Kit')).disposition,'exclude');
assert.equal(duBotanicalText(product('Artificial Christmas Garland')).disposition,'exclude');
assert.equal(duBotanicalText(product('Artificial Halloween Garland')).disposition,'exclude');
assert.equal(duBotanicalScope('du-wreath'),undefined);
const sku='31000000',url='https://images.dunelm.com/31000000.jpg?$standardplayerzoom$&img404=noimagedefault';
const springRow={sku,retailerId:'du',collectionId:'spring',department:'du-spring-wreath',inStock:true,recordType:'sku',priceGBP:25,
 originalImageUrl:url,originalImages:[{selectedSku:sku,url}],originalImageEvidence:{sha256:visual.imageHash},
 botanicalAudit:{disposition:'include',imageHash:visual.imageHash},arrivalEvidence:'observed-after-baseline',firstNewObservedAt:'2026-12-07T15:59:59Z'};
assert.equal(inDepartment(springRow,'du-spring-wreath'),true);
assert.equal(inDepartment(springRow,'du-autumn-wreath'),false);
assert.equal(inDepartment(browseIndexProduct(springRow,{scope:springRow.department}),'du-spring-wreath'),true);
assert.equal(inDepartment(springRow,'du-wreath'),false);
assert.equal(isToday(springRow,'2026-12-07T16:00:00Z'),false);
assert.equal(isNew(springRow),true);
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'dunelm-botanical-test-'));
try{
 const root=path.join(dir,'web/du/botanical'),out=path.join(dir,'public');
 await fs.mkdir(root,{recursive:true});await fs.mkdir(out);
 const write=(season,row)=>fs.writeFile(path.join(root,season+'.json'),JSON.stringify({retailerId:'du',collectionId:season,categoryCounts:{[row.department]:1},products:[row]}));
 await write('spring',springRow);
 assert.deepEqual((await publishDuBotanicals(path.join(dir,'web'),out)).scopes,['du-spring-wreath']);
 await write('autumn',{...springRow,collectionId:'autumn',department:'du-autumn-wreath'});
 await assert.rejects(publishDuBotanicals(path.join(dir,'web'),out),/overlapping/);
}finally{await fs.rm(dir,{recursive:true,force:true});}
console.log('Dunelm botanical spring/autumn exclusions, visual evidence, offered form, unique seasonal SKU, absent category and Beijing rollover passed.');
