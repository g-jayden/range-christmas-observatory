import {asdaDimensionFacts} from './asda-products.mjs';
import {botanicalHash} from './du-botanical-products.mjs';
import {botanicalTitleForm} from './du-botanical-policy.mjs';
import {descriptionFacts,materialFacts} from './appearance.mjs';

const origin='https://www.asda.com',photos='https://asdagroceries.scene7.com/is/image/asdagroceries/';
const shelf='1215685921565';
export const ASDA_GROCERY_SEARCHES=['faux plant','artificial flowers'].map(query=>origin+'/groceries/search/'+encodeURIComponent(query));

export function asdaGroceryPageData(html){
 const embedded=String(html).match(/<script\b[^>]*id="mobify-data"[^>]*>([\s\S]*?)<\/script>/i)?.[1];
 const page=embedded&&JSON.parse(embedded).__PRELOADED_STATE__?.pageProps?.pageData;
 if(!page)throw Error('ASDA Groceries official storefront data missing');
 return page;
}

const plain=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#x27;|&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
export function asdaGroceryResults(html,url){
 const number=html.match(/data-locator="txt_search_results_number">\s*\(([\d,]+) search results?\)/i)?.[1];
 const declared=number===undefined?NaN:Number(number.replaceAll(',',''));
 const start=html.indexOf('data-testid="search-pagination"');
 if(!Number.isInteger(declared)||declared>0&&start<0)throw Error('ASDA Groceries official search count missing');
 const section=start<0?'':html.slice(start),cards=[...section.matchAll(/<div id="(\d+)"[^>]*class="product-module\b[^>]*>/g)];
 if(cards.length<declared||new Set(cards.slice(0,declared).map(m=>m[1])).size!==declared)throw Error('ASDA Groceries search results did not reconcile');
 const offers=[];
 for(let i=0;i<declared;i++){
  const card=section.slice(cards[i].index,cards[i+1]?.index),sku=cards[i][1];
  const link=card.match(/<a\b[^>]*data-locator="txt-product-name"[^>]*href="(https:\/\/www\.asda\.com\/groceries\/product\/faux-plants-flowers\/[^"/]+\/\d{7})"[^>]*>([\s\S]*?)<\/a>/i);
  const barcode=card.match(/\/asdagroceries\/T_(\d{13})(?:\?|_)/)?.[1];
  const price=Number(card.match(/data-locator="txt-product-price"[^>]*>\s*£([\d.]+)/i)?.[1]);
  if(!link||!link[1].endsWith('/'+sku)||!barcode||!Number.isFinite(price))continue;
  const title=plain(link[2]),available=/data-locator="btn-module-add"[^>]*>\s*Add\s*<\/button>/i.test(card);
  if(!available||/\b(?:christmas|winter|festive|santa|halloween)\b/i.test(title))continue;
  offers.push({sku,url:link[1],title,price,barcode});
 }
 return {coverage:{id:'groceries:'+decodeURIComponent(new URL(url).pathname.split('/').at(-1)),url,declared,observed:declared},offers};
}

export function asdaGroceryDetail(html,url){
 const u=new URL(url),id=u.pathname.split('/').at(-1),p=asdaGroceryPageData(html).initialProduct;
 if(u.origin!==origin||!u.pathname.startsWith('/groceries/product/')||!/^\d{7}$/.test(id)||p?.id!==id||!/^T_\d{13}$/.test(p?.c_SCENE7_IMAGE_ID||''))
  throw Error('ASDA Groceries exact product evidence missing');
 const barcode=p.c_SCENE7_IMAGE_ID.slice(2),images=new Set([photos+'T_'+barcode]);
 for(const match of html.matchAll(new RegExp('https://asdagroceries\\.scene7\\.com/is/image/asdagroceries/T_'+barcode+'_T[0-9]+','g')))images.add(match[0]);
 return {sku:id,url:u.origin+u.pathname,title:p.name,price:p.price,available:p.inventory?.orderable===true,barcode,retailerGtin:p.c_EAN_GTIN,
  category:p.primaryCategoryId,brand:p.brand||'George Home',colour:p.c_COLOUR||'',size:p.c_SIZE||'',description:p.longDescription||'',
  sourceNew:p.c_IS_NEW===true||/^new$/i.test(p.c_LABEL_NAME||''),
  images:[...images].map(asset=>asset+'?scl=1'),detailObservedAt:new Date().toISOString()};
}

export function asdaGroceryProduct(row,observedAt){
 if(!row.available||row.category!==shelf||!Number.isFinite(row.price)||!/^\d{13}$/.test(row.barcode)||!/^(?:https:\/\/www\.asda\.com\/groceries\/product\/faux-plants-flowers\/[^/]+\/)\d{7}$/.test(row.url)||
  /\b(?:christmas|winter|festive|santa|halloween|empty|real dried)\b/i.test(row.title)||
  !/\b(?:artificial|artifical|faux|not a real plant|plastic)\b/i.test(row.title+' '+row.description))return null;
 const frames=row.images.filter(url=>url.startsWith(photos+'T_'+row.barcode)).map(url=>({url,thumbnail:url.split('?')[0]+'?$PDPImageProd$',selectedSku:row.sku,verifiedBy:'ASDA Groceries exact product and retail barcode'}));
 if(!frames.length)return null;
 const groups=['artificial-asda-grocery-shelf'],title=row.title;
 const form=botanicalTitleForm(title,groups,row.description)||(/\b(?:succulent|plant|orchid|planter|pot|bottle|in bowl)\b/i.test(title+' '+row.description)?'potted':null);
 if(!form)return null;
 const lines=row.description.split(/\r?\n/).map(line=>line.replace(/^\s*[•–-]\s*/,'').trim()).filter(Boolean);
 const rawSize=lines.find(s=>/(?:\d\s*[x×]\s*\d|^H\s*\d).*\bcm\b/i.test(s));
 const material=lines.find(s=>/^(?:glass|plastic|resin|ceramic|fabric|grass|polyester|metal|wood)\b/i.test(s));
 const specs={...(rawSize?{Dimensions:rawSize}:{}),...(material?{Material:material}:{})};
 const {dimensions}=asdaDimensionFacts(specs,row.description,title);
 const images=frames.map(g=>g.url),sku=row.sku;
 const p={sku,productCode:sku,retailerId:'asda',retailerName:'ASDA · George',retailBarcode:row.barcode,
  recordType:'sku',kind:'decoration',variantName:title,brand:row.brand,sourceUrl:row.url,inStock:true,
  priceGBP:row.price,price:Math.round(row.price*100),originalPrice:null,observedAt,attributeObservedAt:row.detailObservedAt,sourceNew:row.sourceNew===true,
  detailsReady:true,sourceDetailMode:'exact-sku',specifications:specs,dimensions,material:materialFacts(specs,row.description).label,
  sourceDescription:row.description,productSummary:row.description,sourceColour:row.colour,sourceGroups:groups,sourceSeason:'',sourceForm:form,
  images,originalImages:frames,availabilityNote:'ASDA Groceries 显示可订购，地区库存可能有差异 · Regional availability may vary'};
 p.appearanceSource=descriptionFacts(p,specs,row.description);
 p.detailEvidence={selectedSku:sku,verifiedProductSection:true,observedAt:row.detailObservedAt,sourceUrl:row.url,sourceTransport:'ASDA Groceries exact product',
  sourceContentHash:botanicalHash([title,row.barcode,row.description,form]),sourceListingHash:botanicalHash([sku,title,row.barcode])};
 return p;
}
