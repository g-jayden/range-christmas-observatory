import {arDirectoryPageProps,arPublicState} from './ar-state-parser.mjs';
import {arValidSku} from './ar-products.mjs';

export const AR_BOTANICAL_SOURCE='https://www.argos.co.uk/browse/home-and-furniture/home-furnishings/artificial-flowers-plants-and-trees/c:29556/';
export const AR_BOTANICAL_CLEARANCE=AR_BOTANICAL_SOURCE.replace('/browse/','/clearance/');
export const AR_BOTANICAL_OUTDOOR='https://www.argos.co.uk/sd/artificial-outdoor-plants/';
export const AR_BOTANICAL_AUTUMN='https://www.argos.co.uk/sd/shop-autumnal-decorations/';
export const AR_BOTANICAL_LIGHTING_OFFERS=['1480241','3342174'];

export function arBotanicalPageStock(html,sku){
 let data;
 try{data=arPublicState(html).productStore?.data;}catch{return null;}
 if(String(data?.productId)!==sku||typeof data.attributes?.globallyOutOfStock!=='boolean')return null;
 const button=[...String(html).matchAll(/<button\b[^>]*>/gi)].find(([tag])=>
  /\bdata-test=["']add-to-trolley-button-button["']/i.test(tag))?.[0];
 const attributes=Object.fromEntries(['globallyOutOfStock','endOfLineOutOfStock','preorderUnavailable','deliverable','collectable']
  .filter(key=>typeof data.attributes[key]==='boolean').map(key=>[key,data.attributes[key]]));
 return {attributes,orderButton:!!button&&!/\s(?:disabled\b|aria-disabled=["']true["'])/i.test(button)};
}

export function arBotanicalOfferFromDetail(detail){
 const offer=detail.structuredProduct,stock=detail.flight?.availability||detail.pageStock?.attributes||{},pricing=detail.flight?.pricing;
 const price=pricing?.now??Number(offer.offers?.price);
 const inStock=stock.globallyOutOfStock!==true&&stock.endOfLineOutOfStock!==true&&
  stock.preorderUnavailable!==true&&(stock.deliverable===true||stock.collectable===true||
  offer.offers?.availability==='https://schema.org/InStock'||stock.globallyOutOfStock===false&&detail.pageStock?.orderButton===true);
 return {sku:detail.sku,name:offer.name,brand:offer.brand?.name,price,wasPrice:pricing?.was,
  deliverable:inStock&&stock.deliverable===true,reservable:inStock&&stock.collectable===true,orderable:inStock,
  listedAt:detail.observedAt,listedUrl:detail.sourceUrl,specialOfferText:pricing?.flashText};
}

const products=(html,url,observedAt)=>{
 const {productData,productMetadata}=arDirectoryPageProps(html);
 const {numberOfResults:total,currentPage,pageSize}=productMetadata;
 const totalPages=productMetadata.totalPages??(Number.isInteger(pageSize)&&pageSize>0?Math.max(1,Math.ceil(total/pageSize)):null);
 if(!Number.isInteger(total)||total<0||!Number.isInteger(currentPage)||currentPage<1||
  !Number.isInteger(totalPages)||totalPages<currentPage||!Array.isArray(productData))throw Error('Argos botanical page count unavailable: '+url);
 return {url,observedAt,currentPage,totalPages,pageSize:pageSize||60,total,rows:productData.map(row=>{
  const a=row.attributes||{},sku=String(row.id);
  if(!arValidSku(sku)||typeof a.name!=='string'||!a.name.trim())throw Error('Argos botanical listing lacks exact SKU or title');
  const badge=a.badge?.BADGE_PRODUCT||[];
  const listingImage=String(a.image||'');
  const imageUrl=listingImage.startsWith('https://media.4rgos.it/s/Argos/'+sku+'_R_SET/')?listingImage.split('?')[0]:null;
  return {sku,name:a.name,brand:a.brand,price:a.price,wasPrice:a.wasPrice,deliverable:a.deliverable,
   reservable:a.reservable,imageUrl,sourceNew:badge.includes('new_badge'),
   listedColour:a.colorAttributes?.find(v=>String(v.productId)===sku)?.variantLabel,
   specialOfferText:a.specialOfferText,listedAt:observedAt,listedUrl:url};
 })};
};

export async function readArBotanicalShelf(url,readPage){
 const path=new URL(url).pathname;
 const read=async(pageUrl,options)=>{
  const page=await readPage(pageUrl,options);
  return products(page.html,pageUrl,page.observedAt);
 };
 const first=await read(url);
 if(first.currentPage!==1)throw Error('Unexpected Argos botanical opening page');
 const rows=new Map();
 for(let page=1;page<=first.totalPages;page++){
  const target=page===1?first:await read(new URL(path.replace(/\/?$/,'/')+'opt/page:'+page+'/',url).href);
  if(target.currentPage!==page||target.total!==first.total||target.totalPages!==first.totalPages||
   target.rows.length!==Math.min(first.pageSize,first.total-(page-1)*first.pageSize))
   throw Error('Argos botanical pagination changed at '+page);
  for(const row of target.rows){
   if(rows.has(row.sku))throw Error('Argos botanical duplicate between pages: '+row.sku);
   rows.set(row.sku,row);
  }
 }
 const closing=first.totalPages>1?await read(url,{fresh:true}):first;
 const head=new Set(first.rows.map(row=>row.sku));
 if(rows.size!==first.total||closing.total!==first.total||closing.currentPage!==1||
  closing.rows.length!==first.rows.length||closing.rows.some(row=>!head.has(row.sku)))
  throw Error('Argos botanical pagination did not reconcile: '+url);
 return {url,observedAt:first.observedAt,declared:first.total,observed:rows.size,pages:first.totalPages,rows:[...rows.values()]};
}
