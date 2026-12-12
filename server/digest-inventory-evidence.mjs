import {retailerBotanicalFile} from '../web/du-botanical-model.mjs';
import {productRetailer} from '../web/product-facts.mjs';

const fresh=(observedAt,cutoff,detected,now)=>{
 const time=Date.parse(observedAt);
 return Number.isFinite(time)&&time>=cutoff&&time>detected&&time<=now;
};
const matchesSku=(product,sku)=>String(product.sku)===sku||
 product.aliasSkus?.some(alias=>String(alias)===sku);
const closedAudit=a=>a?.complete===true&&Number.isInteger(a.expected)&&a.expected===a.unique;
const completeRows=a=>closedAudit(a)&&Array.isArray(a.records)&&a.records.length===a.expected&&
 new Set(a.records.map(String)).size===a.expected;

export async function proveDigestCatalogueAbsence(product,{read,day,now=Date.now()}){
 const id=productRetailer(product),sku=String(product.sku),cutoff=Date.parse(day+'T06:00:00+08:00');
 const detected=Date.parse(product.firstDetectedAt||product.detectedAt||product.firstNewObservedAt);
 if(!sku||!Number.isFinite(detected)||!Number.isFinite(cutoff))return null;
 const isFresh=at=>fresh(at,cutoff,detected,now);
 const contains=document=>JSON.stringify(document).toLowerCase().includes(sku.toLowerCase());
 let observedAt;
 if(id==='the-range'&&product.collectionId!=='spring'){
  const parts=await Promise.all(['catalogue','decorations','lights','themes'].map(name=>read(name+'.json')));
  if(parts.some(part=>!isFresh(part.observedAt)||!part.products||part.products.some(p=>matchesSku(p,sku))))return null;
  const [trees,decorations,lights,themes]=parts;
  if(!decorations.source?.complete||!lights.source?.complete||!themes.source?.complete)return null;
  const groups=[Object.values(trees.sources||{}),[decorations.source],Object.values(lights.sources||{}),Object.values(themes.sources||{})];
  if(groups.some((audits,i)=>audits.length!==[7,1,7,6][i]||audits.some(a=>!completeRows(a)||contains(a.records))))return null;
  observedAt=parts.map(part=>part.observedAt).sort()[0];
 }else if(['asda','ar'].includes(id)&&retailerBotanicalFile(product.department)){
  const [catalogue,directory]=await Promise.all([read(retailerBotanicalFile(product.department)),read(id+'/botanical/source-directory.json')]);
  if(directory.complete!==true||catalogue.collectionComplete!==true||!catalogue.baselineReady||!isFresh(directory.observedAt)||
    directory.observedAt!==catalogue.observedAt||!directory.coverage?.length||directory.coverage.some(x=>x.declared!==x.observed)||
    catalogue.products.some(p=>matchesSku(p,sku))||contains(directory))return null;
  observedAt=directory.observedAt;
 }else if(['asda','hb','mt'].includes(id)){
  const [catalogue,directory]=await Promise.all([read(id+'/catalogue.json'),read(id+'/source-directory.json')]);
  if(!catalogue.baselineReady||!isFresh(catalogue.observedAt)||!isFresh(directory.observedAt)||
     Math.abs(Date.parse(directory.observedAt)-Date.parse(catalogue.observedAt))>5000||
     !catalogue.products?.length||catalogue.products.some(p=>matchesSku(p,sku))||contains(directory))return null;
  if(id==='asda'){
   const search=directory.search;
   if(catalogue.collectionComplete!==true||!Number.isInteger(search?.totalCount)||search.totalCount<=0||
    search.count!==search.totalCount||Object.keys(directory.enriched||{}).length!==search.totalCount) return null;
  }else{
   const audits=catalogue.sourceAudits||[];
   if(directory.complete!==true||audits.length!==(id==='hb'?9:6)||audits.some(a=>!closedAudit(a)))return null;
   if(id==='mt'&&(catalogue.collectionComplete!==true||directory.categories?.length!==6||
    directory.categories.some(c=>c.closingVerified!==true)))return null;
   if(id==='hb'&&(!directory.rows?.length||directory.pagination?.currentPage!==directory.pagination?.totalPages))return null;
  }
  observedAt=catalogue.observedAt;
 }else return null;
 return {key:product.digestProductKey,sourceUrl:product.sourceUrl,observedAt,proof:'complete-official-inventory'};
}
