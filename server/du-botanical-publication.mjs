import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {RETAILER_BOTANICAL_DEPARTMENTS,retailerBotanicalRoot} from '../web/du-botanical-model.mjs';
import {exactNativeGalleryMember} from './native-gallery-identity.mjs';

export async function publishRetailerBotanicals(retailerId,sourceRoot='web',destination='public',{copyNative=true}={}){
 if(!['du','bm','asda','ar'].includes(retailerId))throw Error('Unknown botanical retailer');
 const root=retailerBotanicalRoot(retailerId);
 const live=[],skus=new Set(),copied=new Set(),seasons={};
 for(const season of ['spring','autumn']){
  const file=root+'/'+season+'.json';
  const raw=await fs.readFile(path.join(sourceRoot,file),'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(!raw)continue;
  const catalogue=JSON.parse(raw),counts={};
  if(['asda','ar'].includes(retailerId)&&catalogue.initialVisualReviewComplete!==true)continue;
  if(catalogue.retailerId!==retailerId||catalogue.collectionId!==season||!Array.isArray(catalogue.products))throw Error('Invalid retailer seasonal source');
  for(const p of catalogue.products){
   const department=RETAILER_BOTANICAL_DEPARTMENTS.find(d=>d.retailerId===retailerId&&d.id===p.department&&d.season===season);
   const photo=p.originalImages?.find(g=>g.url===p.originalImageUrl&&exactNativeGalleryMember(p,g));
   if(!department||p.collectionId!==season||p.retailerId!==retailerId||p.inStock!==true||p.recordType!=='sku'||!Number.isFinite(p.priceGBP)||
      skus.has(p.sku)||p.botanicalAudit?.disposition!=='include'||!photo||
      !/^[a-f0-9]{64}$/.test(p.originalImageEvidence?.sha256||'')||
      p.originalImageEvidence.sha256!==p.botanicalAudit.imageHash)throw Error('Incomplete or overlapping retailer seasonal SKU evidence: '+p.sku);
   if(['bm','asda','ar'].includes(retailerId))for(const frame of p.originalImages){
    if(!frame.nativeCachePath||copied.has(frame.nativeCachePath))continue;
    if(!exactNativeGalleryMember(p,frame)||!new RegExp('^images/'+retailerId+'/[a-f0-9]{64}\\.(?:jpg|png|webp|avif)$').test(frame.nativeCachePath))
     throw Error('Original gallery points outside the verified retailer image archive: '+p.sku);
    const body=await fs.readFile(path.join(sourceRoot,frame.nativeCachePath));
    if(createHash('sha256').update(body).digest('hex')!==frame.nativeSha256)throw Error('Original gallery digest mismatch: '+p.sku);
    if(copyNative){
     await fs.mkdir(path.dirname(path.join(destination,frame.nativeCachePath)),{recursive:true});
     await fs.writeFile(path.join(destination,frame.nativeCachePath),body);
    }
    copied.add(frame.nativeCachePath);
   }
   skus.add(p.sku);
   counts[p.department]=(counts[p.department]||0)+1;
  }
  for(const [id,count] of Object.entries(counts)){
   if(catalogue.categoryCounts?.[id]!==count)throw Error('retailer seasonal category count does not match: '+id);
   live.push(id);
  }
  await fs.mkdir(path.join(destination,root),{recursive:true});
  await fs.writeFile(path.join(destination,file),raw);
  seasons[season]=catalogue.products.length;
 }
 await fs.writeFile(path.join(destination,retailerId+'-botanical-live.mjs'),'export const '+retailerId.toUpperCase()+'_BOTANICAL_LIVE_SCOPES='+''+JSON.stringify(live)+';\n');
 return {seasons,scopes:live};
}

export const publishDuBotanicals=(sourceRoot,destination)=>publishRetailerBotanicals('du',sourceRoot,destination);
