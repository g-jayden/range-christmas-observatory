import {arGallery,arPlainText,arSpecifications,arValidSku} from './ar-products.mjs';
import {duMaterialFacts} from './du-materials.mjs';
import {productDimensions} from '../web/catalogue-model.mjs';
import {botanicalTitleForm} from './du-botanical-policy.mjs';
import {botanicalHash} from './du-botanical-products.mjs';

const unrelated=/\b(?:lego|block mania|christmas|xmas|winter|summer wreath|baubles?|fibre optic|trellis|panels?|wall art|flower wall|garden stake|floral arch|reed diffuser|water fountain)\b/i;
const fresh=/\b(?:real (?:dried|preserved)|naturally dried|natural dried|live indoor plants?|preserved natural|cut fresh flowers)\b/i;

export function arBotanicalOffer(row){
 return arValidSku(row?.sku)&&typeof row?.name==='string'&&!unrelated.test(row.name)&&!fresh.test(row.name)&&
  (row.deliverable===true||row.reservable===true||row.orderable===true)&&Number.isFinite(row.price)&&row.price>=0;
}

export function arBotanicalProduct(row,detail){
 if(!arBotanicalOffer(row))return null;
 const sku=row.sku,sourceUrl='https://www.argos.co.uk/product/'+sku;
 const listedTitle=arPlainText(row.name),detailTitle=arPlainText(detail?.structuredProduct?.name);
 const continuation=detailTitle.slice(listedTitle.length);
 const offer=detail?.structuredProduct,exact=offer?.sku===sku&&detail.sourceUrl===sourceUrl&&offer.offers?.priceCurrency==='GBP'&&
  (detailTitle.toLowerCase()===listedTitle.toLowerCase()||detailTitle.startsWith(listedTitle)&&/^\s*['’"]/.test(continuation));
 const title=exact?detailTitle:listedTitle,sourceDescription=exact?arPlainText(offer.description):'';
 if(/\b(?:skeleton|skull|ghost|spiderweb|witch)\b/i.test(title)||
  /^NETTA\b.*\bLED\b.*\bCherry Blossom Tree\b/i.test(title))return null;
 const botanicalClassificationTitle=title.replace(/\bhedge rose\b/ig,'rose')
  .replace(/\b(autumn(?:al)?)\s+(?:and|&)\s+halloween(?=.*\b(?:garland|wreath|swag)\b)/i,'$1');
 if(fresh.test(sourceDescription)||/\b(?:lego|building blocks|living plant|grow from seed)\b/i.test(title))return null;
 const sourceGroups=['artificial-argos-directory'];
 let sourceForm=botanicalTitleForm(title,sourceGroups,sourceDescription);
 if(/\b(?:hanging|suspended)\b/i.test(title)&&/\b(?:floral|flowers?|baskets?|topiary|plants?)\b/i.test(title)&&
  !/\bwreaths?\b/i.test(title))sourceForm='hanging';
 if(!sourceForm&&/\b(?:gravepots?|planters?|terrariums?|terraniums?|troughs)\b/i.test(title)&&
  /\b(?:faux|artificial|flowers?|faux succulents)\b/i.test(title+' '+sourceDescription))sourceForm='potted';
 if(!sourceForm&&/\b(?:single[ -]stem|long bare stem|leaf stem|rubber leaf spray)\b/i.test(sourceDescription))sourceForm='stems';
 if(!sourceForm&&/\b(?:ferns?|orchids?|succulents?|grass|aloe|distressed leaves|plant|topiary)\b/i.test(title))sourceForm='potted';
 if(sourceForm==='stems'&&/\b(?:arrangement|flowers|floral)\b/i.test(title)&&
  /\b(?:in|with)\s+(?:[^.]{0,44})\b(?:vase|jug|pot|planter|bowl|ceramic)\b/i.test(title+' '+sourceDescription))sourceForm='potted';
 let gallery=[];
 if(exact){try{gallery=arGallery(detail,sku);}catch{}}
 // A listing preview is visual evidence. Only an independently verified official
 // native response may become a downloadable photo or publishable cover.
 if(!gallery.length&&row.imageUrl)gallery=[{url:row.imageUrl,selectedSku:sku,variantId:sku,sourceUrl,verification:'exact-Argos-listing-gallery'}];
 const specifications=exact?arSpecifications(detail):{},dimensions=productDimensions(specifications);
 const materials=duMaterialFacts(specifications,sourceDescription);
 const observedAt=row.listedAt,variantName=title;
 const p={sku,sourceSku:sku,productCode:sku,retailerId:'ar',retailerName:'Argos',recordType:'sku',kind:'decoration',variantId:sku,parentGroupId:sku,
  baseName:title,variantName,brand:offer?.brand?.name||row.brand||'Argos',sourceUrl,inStock:true,priceGBP:row.price,price:Math.round(row.price*100),
  originalPrice:Number.isFinite(row.wasPrice)&&row.wasPrice>row.price?Math.round(row.wasPrice*100):null,
  originalPriceKind:row.wasPrice>row.price?'WAS':null,sourcePriceBadge:row.specialOfferText||'',sourceNew:row.sourceNew===true,
  observedAt,attributeObservedAt:exact?detail.observedAt:null,sourceDescription,productSummary:sourceDescription,detailsReady:exact,
  priceEvidence:{sourceUrl:row.listedUrl||sourceUrl,selectedSku:sku,observedAt,method:'exact-current-official-directory-SKU'},
  sourceDetailMode:exact?'exact-sku':'listing-photo-and-price',specifications,dimensions,material:materials.label,appearanceSource:{materials},
  sourceGroups,sourceForm,botanicalClassificationTitle,sourceColour:specifications.Colour||row.listedColour||'',autumnListing:row.autumnListing===true,
  sourceSeason:/\b(?:autumn(?:al)?|spring|Easter)\b/i.exec(title)?.[0]||'',
  images:gallery.map(g=>g.url),originalImages:gallery,listingPhotoVerified:Boolean(row.imageUrl)};
 p.detailEvidence={selectedSku:sku,sourceUrl,verifiedProductSection:exact,observedAt:exact?detail.observedAt:observedAt,
  sourceContentHash:botanicalHash([title,sourceDescription,specifications,p.sourceColour,sourceForm]),
  sourceListingHash:botanicalHash([sku,title,row.imageUrl])};
 return p;
}
