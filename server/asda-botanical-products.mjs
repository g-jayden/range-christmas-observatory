import {normaliseAsdaProduct} from './asda-products.mjs';
import {asdaAsset} from './asda-native-tiles.mjs';
import {botanicalHash} from './du-botanical-products.mjs';
import {botanicalTitleForm} from './du-botanical-policy.mjs';
import {asdaGroceryProduct} from './asda-grocery-botanicals.mjs';

const botanical=/\b(?:artificial|faux|floral|foliage|flowers?|stems?|branch(?:es)?|wreaths?|garlands?|bouquets?|arrangements?|plants?|palm|pampas|eucalyptus|bamboo|bonsai|acer|ferns?|topiary|succulents?|orchids?|tulips?|trees?|swag|teardrop)\b/i;
const nonBotanical=/\b(?:christmas|xmas|halloween|bats?|ghost|skeleton|egg garland|bunny and chick|satin bow|tinsel|bauble|flower candle|flower diffuser|lego|building set|wine glass|champagne glass|cushions?|curtains?|rugs?|hiball|playset|bunny holding flowers|hanging egg decorations?|soft throw)\b/i;
const fresh=/\b(?:natural dried|naturally dried|real dried|real plant|fresh flowers?|living plant|preserved natural)\b/i;
const containerOnly=/^(?:[\w ,&.'-]*?\b)?(?:plant pots?|planter|vase)\b(?:\s*(?:on (?:a |black |metal )?stand|[-–].+|[\d.]+\s*cm))?\s*$/i;

export function asdaBotanicalOffer(row){
 const name=String(row?.name||'');
 return /^\d{8,12}$/.test(String(row?.id))&&row.productAvailable===true&&
  !row.badgesInformation?.availableSoonBadgeInformation?.displayAvailableSoonBadge&&
  !/^D18/i.test(String(row.primaryCategoryID))&&!/\/christmas\//i.test(String(row.URL))&&
  !nonBotanical.test(name)&&!fresh.test(name)&&botanical.test(name)&&
  !(containerOnly.test(name)&&!/\b(?:in|with)\b.+\b(?:plants?|flowers?|vases?|pots?|planters?)\b/i.test(name));
}

export function asdaPreviouslyExcludedOffer(product,review){
 if(review?.exclude!==true||!review.reason||!/^[a-f0-9]{64}$/.test(review.imageHash||'')||
  !review.sourceListingHash||review.sourceListingHash!==product.detailEvidence?.sourceListingHash)return false;
 try{
  const reviewedAsset=asdaAsset(review.imageUrl);
  return !product.images.includes(review.imageUrl)&&product.images.some(url=>asdaAsset(url)===reviewedAsset);
 }catch{return false;}
}

export function asdaBotanicalProducts(directory){
 if(directory.complete!==true||!directory.coverage?.length||directory.coverage.some(x=>x.declared!==x.observed))
  throw Error('ASDA official botanical directory has unreconciled pages');
 const products=new Map(),barcodes=new Set();
 for(const entry of directory.rows){
  const listing=entry.listing||entry;
  if(!asdaBotanicalOffer(listing))continue;
  const detail=entry.detail||null;
  if(detail?.productAvailable===false||detail?.badgesInformation?.availableSoonBadgeInformation?.displayAvailableSoonBadge)continue;
  const detailPrice=detail?.price?.sales?.value??detail?.price?.sale?.value??detail?.price?.list?.value;
  const detailIsCurrent=Math.abs(Date.parse(entry.detailObservedAt)-Date.parse(directory.observedAt))<3600000;
  const offered=Number.isFinite(detailPrice)&&detailIsCurrent?{...listing,price:detail.price,savingsBadge:detail.savingsBadge||listing.savingsBadge}:listing;
  const p=normaliseAsdaProduct(offered,detail,{observedAt:directory.observedAt,baseline:true});
  if(products.has(p.sku))throw Error('ASDA botanical directory has a duplicate: '+p.sku);
  const sourceDescription=p.sourceDescription||'';
  if(fresh.test(sourceDescription)||/\b(?:contains|includes)\b.{0,45}\b(?:live plant|natural dried flowers)\b/i.test(sourceDescription))continue;
  const title=p.variantName,groups=[];
  if(/^D26M18G01C07/i.test(String(listing.primaryCategoryID))||/\b(?:artificial|faux|real touch|silk|wood shave)\b/i.test(title+' '+sourceDescription)||
   /\b(?:wreath|garland)\b/i.test(title)&&(/^(?:D26M11G01C90|D23M6G2C1)$/.test(String(listing.primaryCategoryID))||
   /\b(?:plastic|polyester|artificial|wood shavings|velvet|faux)\b/i.test(sourceDescription)))groups.push('artificial-asda-merchant');
  let form=botanicalTitleForm(title,groups,sourceDescription);
  if(/\b(?:ball|basket)\b/i.test(title)&&/\b(?:topiary|artificial|faux)\b/i.test(title)&&/\b(?:hanging|chain|hang from)\b/i.test(sourceDescription))form='hanging';
  if(!form&&/\b(?:artificial|faux|topiary)\b.*\b(?:rose|flower|foliage) ball\b/i.test(title))form='hanging';
  if(/\b(?:tulips?|blossoms?|flowers?|pampas|rose|willow|foliage)\b.*\b(?:in|with)\b.*\b(?:jug|glass|vase|pot|bottle)\b/i.test(title)||
   /\b(?:arrangement|floral|foliage)\b/i.test(title)&&/\b(?:arranged|presented|set|comes|supplied|displayed|nestled)\b.{0,35}\b(?:vase|pot|planter)\b/i.test(sourceDescription))form='potted';
  if(!form&&/\b(?:foliage|branches?|pampas|leaves|stems?|floral|pom poms)\b/i.test(title))form='stems';
  if(!form&&/\b(?:palm|yucca|ficus|bamboo|monstera|dieffenbachia)\b/i.test(title)&&/\b(?:90|100|1[1-9]\d)\s*cm\b/i.test(title))form='tree';
  if(!form&&/\b(?:plant|succulent|orchid|aloe|potted|rubber|eucalyptus|palm|peace lily)\b/i.test(title))form='potted';
  const frames=new Map();
  for(const {image,zoomImage} of (detail?.media?.images||listing.media?.images||[])){
   if(!image?.url)continue;
   let origin;
   try{origin=asdaAsset(image.url);}catch{continue;}
   if(/\/default[_-]/i.test(origin))continue;
   let url=origin+'?scl=1';
   try{if(zoomImage?.url&&asdaAsset(zoomImage.url)===origin)url=zoomImage.url;}catch{}
   frames.set(url,{url,thumbnail:image.url,selectedSku:p.sku,verifiedBy:'ASDA exact-SKU official gallery asset',
    ...(zoomImage?.url?{sourceZoomUrl:zoomImage.url}:{} )});
  }
  if(!frames.size)continue;
  const retailBarcode=/\/(\d{13})(?:_[\w]+)?\?/.exec(frames.keys().next().value)?.[1];
  if(retailBarcode)barcodes.add(retailBarcode);
  p.retailBarcode=retailBarcode;
  p.images=[...frames.keys()];p.originalImages=[...frames.values()];
  p.productCode=p.sku;p.kind='decoration';p.sourceGroups=groups;p.sourceForm=form;p.sourceDescription=sourceDescription;
  p.sourceSeason=/\b(?:autumn|harvest|spring|Easter)\b/i.exec(title)?.[0]||
   /\b(?:autumn(?:al)?|harvest)\s+(?:decoration|d[eé]cor|design|palette|foliage)\b/i.exec(sourceDescription)?.[0]||'';
  p.sourceNew=p.newStatus;p.detailsReady=Boolean(detail);p.sourceDetailMode=detail?'exact-sku':'listing-photo-and-price';
  p.detailEvidence={...p.detailEvidence,selectedSku:p.sku,observedAt:entry.detailObservedAt||directory.observedAt,sourceUrl:p.sourceUrl,
   verifiedProductSection:Boolean(detail),sourceContentHash:botanicalHash([title,sourceDescription,p.specifications,p.sourceColour,form,groups]),
   sourceListingHash:botanicalHash([p.sku,title,listing.primaryCategoryID,asdaAsset(p.images[0])])};
  p.listingPhotoVerified=true;
  products.set(p.sku,p);
 }
 for(const row of directory.groceries||[]){
  const p=asdaGroceryProduct(row,directory.observedAt);
  if(!p||barcodes.has(p.retailBarcode))continue;
  if(products.has(p.sku))throw Error('ASDA Groceries identity overlaps a George SKU');
  barcodes.add(p.retailBarcode);
  products.set(p.sku,p);
 }
 return [...products.values()];
}
