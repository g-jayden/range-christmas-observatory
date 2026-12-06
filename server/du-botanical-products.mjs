import {createHash} from 'node:crypto';
import {descriptionFacts} from './appearance.mjs';
import {duMaterialFacts} from './du-materials.mjs';
import {duGallery,duSpecs,plainDu} from './du-products.mjs';
import {productDimensions,toCentimetres} from '../web/catalogue-model.mjs';

export const botanicalHash=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
export function duBotanicalProducts(directory){
 const byFamily=new Map(directory.families),autumn=new Set(directory.autumnFamilies||[]),products=new Map();
 for(const family of directory.products){
  const context=byFamily.get(family.productId);
  if(!context||!family.productUrl.endsWith('-'+family.productId))throw Error('Dunelm botanical family identity mismatch');
  for(const item of family.skus){
   const sku=String(item.id);
   if(!/^\d{8}$/.test(sku)||products.has(sku))throw Error('Dunelm botanical SKU duplicate or malformed');
   if(item.inStock!==true||!Number.isFinite(item.price?.now)||item.price.now<0)continue;
   const baseName=plainDu(family.productName),attrs=item.definingAttributes||{};
   const suffix=Object.values(attrs).filter(x=>typeof x==='string'&&!baseName.toLowerCase().includes(x.toLowerCase())).join(' / ');
   const variantName=baseName+(suffix?' · '+suffix:'');
   const gallery=duGallery(family,item);
   const sourceUrl='https://www.dunelm.com/product/'+family.productUrl+'?defaultSkuId='+sku;
   const sourceDescription=plainDu(family.description?.formatted||family.description?.html||family.description?.text);
   const specifications=duSpecs(family,item);
   const material=duMaterialFacts(specifications,sourceDescription);
   // API descriptions can be family-wide. Size labels and axes come from the
   // selected variant, so family copy never fills a missing SKU measurement.
   const exactSpecs={...specifications};
   if(attrs.size&&!specifications.Dimensions?.includes(attrs.size)&&String(specifications['Product Dimensions']).split('\n').filter(l=>/\d/.test(l)).length>1){
    for(const key of ['Height','Width','Depth','Length','Diameter','Product Dimensions'])delete exactSpecs[key];
    exactSpecs.Dimensions=attrs.size;
   }
   const observedAt=directory.observedAt,priceGBP=item.price.now;
   const originalPrice=item.hideWws!=='Y'&&family.hideWws!=='Y'&&Number.isFinite(item.price.was)&&item.price.was>priceGBP?Math.round(item.price.was*100):null;
   const record={sku,variantId:sku,parentGroupId:family.productId,baseName,variantName,retailerId:'du',retailerName:'Dunelm',recordType:'sku',
    inStock:true,kind:'decoration',sourceUrl,brand:family.brand||'Dunelm',sourceDescription,productSummary:sourceDescription,
    observedAt,attributeObservedAt:observedAt,detailsReady:Boolean(sourceDescription),sourceDetailMode:sourceDescription?'exact-sku':'listing-photo-and-price',
    priceGBP,price:Math.round(priceGBP*100),originalPrice,originalPriceKind:originalPrice?'WAS':null,sourcePriceBadge:item.badge||'',
    specifications:exactSpecs,dimensions:productDimensions(exactSpecs,''),material:material.label,
    sourceVariantName:plainDu(item.name),sourceColour:attrs.colour||item.colourGroup||'',sourceSeason:specifications.Season||'',sourceGroups:context.groups,
    autumnListing:autumn.has(family.productId),originalImages:gallery,images:gallery.map(g=>g.url),sourceNew:item.sourceNew===true||/^new(?: in)?$/i.test(item.badge||'')};
   record.detailEvidence={selectedSku:sku,verifiedProductSection:true,sourceParentId:family.productId,sourceUrl,observedAt,
    sourceTransport:'Dunelm official exact-SKU storefront API and catalogue',sourceContentHash:botanicalHash([variantName,sourceDescription,exactSpecs,record.sourceGroups])};
   record.appearanceSource={...descriptionFacts(record,exactSpecs,sourceDescription),materials:material};
   if(!record.detailsReady){record.specifications={};record.dimensions=productDimensions({},'');record.material='';delete record.appearanceSource;}
   products.set(sku,record);
  }
 }
 return [...products.values()];
}

export function useBotanicalTitleMeasurement(product,form){
 if(!product.detailsReady)return;
 const key=form==='tree'?'Height':form==='garland'?'Length':null;
 if(!key)return;
 const match=product.variantName.match(/^\s*(?:set of \d+ )?(\d+(?:\.\d+)?)\s*(cm|mm|m|ft)\b/i);
 const dimension=match&&toCentimetres(match[0].match(/\d+(?:\.\d+)?\s*(?:cm|mm|m|ft)$/i)?.[0]);
 const prior=product.dimensions.values[key];
 if(!(dimension>0)||!(prior>0)||Math.abs(prior-dimension)<=Math.max(3,dimension*.05))return;
 product.titleResolvedConflict={source:'official-listing-title',size:true,sourceValue:product.specifications[key],titleValue:match[1]+match[2]};
 product.specifications[key]=match[1]+match[2];
 product.dimensions=productDimensions(product.specifications,'');
}
