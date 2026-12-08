import {bmGallery,bmSpecs,plainBm} from './bm-products.mjs';
import {botanicalHash} from './du-botanical-products.mjs';
import {botanicalTitleForm} from './du-botanical-policy.mjs';
import {descriptionFacts,materialFacts} from './appearance.mjs';
import {productDimensions} from '../web/catalogue-model.mjs';

const livingOrNonBotanical=/\b(?:real|living|fresh) (?:flowers?|plants?|trees?)\b|\b(?:lego|building set|room spray|disinfectant|diffuser|wax melt|paint|emulsion|scent booster|washing gel|laundry detergent|flower seeds?|planter liner|garden screening|wall panel|hanging basket bracket|wreath hanger)\b/i;
const plant=/\b(?:foliage|flowers?|plant|tree|bonsai|succulents?|cact(?:us|i)|ferns?|ivy|eucalyptus|floral|topiary|garlands?|wreaths?|stems?|sprays?|picks?|orchids?|lilies|tulips?|dais(?:y|ies)|ferns?|pampas)\b/i;
const suspended=/\b(?:hang(?:s|ing)? [^.!?]{0,52}(?:wall|ceilings?|hook|suspended)|(?:walls? and ceilings?)|suspended from)\b/i;
const containers=/\b(?:jars?|vessels?|vases?|pot(?:ted|s)?|planters?|bowls?|terrariums?|jute (?:wrap|base))\b/i;
const plantBody=/\b(?:foliage|eucalyptus|orchids?|plant|flowers?|pampas|succulents?|ferns?|ivy|floral)\b/i;
const setComponent=/\b(?:artificial|faux|silk) (?:potted )?(?:plants?|succulents?|flowers?)\b/i;
const mixedPlantSet=/\b(?:plant|succulent|flowers?)\b/i;
const setTitle=/\b(?:set|bundle)\b/i;
const christmasPath=/^Christmas(?:$| > )/i;
const christmasGiftPath=/^Christmas > Christmas Gifts(?:$| > )/i;
const decorationMaterial=/\b(?:PE plastic|polyfoam|polyethylene)\b/i;

function offeredForm(title,description,groups){
 const byTitle=botanicalTitleForm(title,groups,description);
 if(byTitle&&byTitle!=='stems')return byTitle;
 const bodyOffered=plantBody.test(title);
 if(bodyOffered&&suspended.test(description))return 'hanging';
 if(byTitle==='stems'&&/\b(?:single|stems?|sprays?|picks?|branches|branch|bunch)\b/i.test(title))return byTitle;
 if(bodyOffered&&(containers.test(title)||/\b(?:succulent|trailing plant)\b/i.test(title)))return 'potted';
 return byTitle;
}

function botanicalSpecs(h){
 const specs=bmSpecs(h);
 for(const row of String(h.specification||'').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const cells=[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>plainBm(cell[1]));
  const key=cells[0]?.replace(/:$/, '');
  if(cells.length===2&&/^(?:height|width|length|depth|diameter|dimensions|size|colou?r|materials?|composition)$/i.test(key)&&cells[1]){
   const label=key[0].toUpperCase()+key.slice(1).toLowerCase();
   specs[label==='Color'?'Colour':label==='Materials'?'Material':label]??=cells[1];
  }
 }
 return specs;
}

export function bmBotanicalProducts(directory){
 if(directory.complete!==true||!Array.isArray(directory.rows)||!directory.coverage?.length||
    directory.coverage.some(g=>g.declared!==g.observed))throw Error('B&M official botanical coverage has gaps');
 const products=new Map(),identities=new Set();
 for(const h of directory.rows){
  const variantName=plainBm(h.title),sourceDescription=plainBm(h.longdescription),sku=String(h.productcode);
  const raw=h.acategoryhierarchical||{},groups=Array.isArray(raw)?raw.flat(Infinity):Object.values(raw).flat(Infinity);
  const paths=groups.filter(g=>typeof g==='string'),floralPath=paths.some(g=>/vases.*artificial flowers|garden decor > foliage/i.test(g));
  const offered=variantName+' '+sourceDescription+' '+plainBm(h.globaldisclaimer);
  const plantInSet=mixedPlantSet.test(variantName)&&setTitle.test(variantName)&&
   /\b(?:diffuser|candle|room spray)\b/i.test(variantName)&&setComponent.test(sourceDescription);
  if(!plant.test(offered)||livingOrNonBotanical.test(variantName)&&!plantInSet||
     !floralPath&&!decorationMaterial.test(offered)&&!/\b(?:artificial|faux|silk|fake|no watering|no maintenance|realistic|lifelike)\b/i.test(offered))continue;
  if(!/^\d{6,9}$/.test(sku)||!h.objectID||identities.has(sku))throw Error('B&M ambiguous botanical SKU: '+sku);
  identities.add(sku);
  if(!/^(?:in stock|(?:hurry[! ]*)?low stock)$/i.test(String(h.productstockstatus).trim()))continue;
  const source=new URL(h.url,'https://www.bmstores.co.uk');
  if(source.origin!=='https://www.bmstores.co.uk'||!source.pathname.startsWith('/products/')||!source.pathname.endsWith('-'+sku))throw Error('B&M botanical URL or SKU mismatch: '+sku);
  if(!Number.isFinite(h.productsellprice)||h.productsellprice<0)throw Error('Missing B&M botanical offered price: '+sku);
  const specifications=sourceDescription||h.specification?botanicalSpecs(h):{},detailsReady=Boolean(sourceDescription||h.specification);
  const grouped=floralPath||decorationMaterial.test(offered)||/\b(?:artificial|faux|silk|fake)\b/i.test(offered)?['artificial-bm-official-floral']:[],title=variantName;
  const titleHasPlant=plant.test(title)&&!(/\bplant pot\b|\b(?:empty|ceramic|glass|stoneware|decorative|bubble|ribbed) vase\b/i.test(title)&&!(/\b(?:foliage|flower|in |orchid|succulent|bonsai|potted)\b/i.test(title)));
  let form=plantInSet?'potted':offeredForm(title,sourceDescription,grouped);
  if(!form&&titleHasPlant&&/\b(?:plant|foliage|fern|succulent|cactus|orchid)\b/i.test(title)){
   if(/\b(?:comes in|housed in|complete with|supplied in|potted|pots?|planters?|vases?)\b/i.test(sourceDescription))form='potted';
  }
  const gallery=bmGallery(h),images=gallery.images.map(g=>g.url),priceGBP=h.productsellprice;
  const last=!h.productlastpricehideview&&Number.isFinite(h.productlastprice)&&h.productlastprice>priceGBP;
  const rrp=!h.productrrphideview&&Number.isFinite(h.productrrp)&&h.productrrp>priceGBP;
  const observedAt=directory.observedAt,sourceColour=plainBm(h.productcolour||specifications.Colour);
  const sourceSeason=/\b(?:christmas|harvest|autumn|easter|spring)\b/i.test(h.producttheme||'')?plainBm(h.producttheme):'';
  const material=materialFacts(specifications,sourceDescription);
  const christmasPaths=paths.filter(path=>christmasPath.test(path));
  const distinctChristmas=christmasPaths.some(path=>path.includes(' > ')&&!christmasGiftPath.test(path));
  const christmasListing=distinctChristmas||christmasPaths.length>0&&!floralPath&&!plantInSet;
  const record={sku,variantId:String(h.objectID),productCode:String(h.productcodebm),parentGroupId:String(h.productcodebm),recordType:'sku',
   baseName:variantName,variantName,brand:h.brand||h.brands?.[0]||'B&M',retailerId:'bm',retailerName:'B&M',kind:'decoration',inStock:true,
   sourceUrl:source.href,observedAt,attributeObservedAt:observedAt,sourceDescription,productSummary:sourceDescription,
   detailsReady,sourceDetailMode:detailsReady?'exact-sku':'listing-photo-and-price',
   priceGBP,price:Math.round(priceGBP*100),originalPrice:last?Math.round(h.productlastprice*100):rrp?Math.round(h.productrrp*100):null,
   originalPriceKind:last?'WAS':rrp?'RRP':null,sourcePriceBadge:plainBm(h.productflashlabelv2||h.productflashlabel),
   promoText:!h.promotionhideview?plainBm(h.promotion):'',availabilityNote:'官网在售状态 · Source listed availability; individual store inventory is not guaranteed',
   sourceGroups:grouped,sourceColour,sourceSeason,sourceForm:form,storefrontCategories:paths,
   christmasListing,...(plantInSet?{botanicalClassificationTitle:'Artificial Potted Plant Set'}:{}),
   autumnListing:paths.some(g=>/\b(?:autumn|harvest)\b/i.test(g)),sourceNew:h.isnewarrival===true,
   specifications,dimensions:productDimensions(specifications,sourceDescription),material:detailsReady?material.label:'',images,originalImages:gallery.images};
  record.detailEvidence={selectedSku:sku,verifiedProductSection:true,observedAt,sourceUrl:record.sourceUrl,sourceRecordId:h.objectID,
   sourceTransport:'B&M official exact-SKU catalogue',
   sourceContentHash:botanicalHash([variantName,sourceDescription,specifications,sourceColour,sourceSeason,record.christmasListing,record.autumnListing,record.sourceGroups])};
  if(detailsReady)record.appearanceSource={...descriptionFacts(record,specifications,sourceDescription),materials:material};
  products.set(sku,record);
 }
 return [...products.values()];
}
