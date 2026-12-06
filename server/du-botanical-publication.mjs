import fs from 'node:fs/promises';
import path from 'node:path';
import {DU_BOTANICAL_DEPARTMENTS,DU_BOTANICAL_ROOT} from '../web/du-botanical-model.mjs';
import {exactNativeGalleryMember} from './native-gallery-identity.mjs';

export async function publishDuBotanicals(sourceRoot='web',destination='public'){
 const live=[],skus=new Set(),seasons={};
 for(const season of ['spring','autumn']){
  const file=DU_BOTANICAL_ROOT+'/'+season+'.json';
  const raw=await fs.readFile(path.join(sourceRoot,file),'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(!raw)continue;
  const catalogue=JSON.parse(raw),counts={};
  if(catalogue.retailerId!=='du'||catalogue.collectionId!==season||!Array.isArray(catalogue.products))throw Error('Invalid Dunelm seasonal source');
  for(const p of catalogue.products){
   const department=DU_BOTANICAL_DEPARTMENTS.find(d=>d.id===p.department&&d.season===season);
   const photo=p.originalImages?.find(g=>g.url===p.originalImageUrl&&exactNativeGalleryMember(p,g));
   if(!department||p.collectionId!==season||p.retailerId!=='du'||p.inStock!==true||p.recordType!=='sku'||!Number.isFinite(p.priceGBP)||
      skus.has(p.sku)||p.botanicalAudit?.disposition!=='include'||!photo||
      !/^[a-f0-9]{64}$/.test(p.originalImageEvidence?.sha256||'')||
      p.originalImageEvidence.sha256!==p.botanicalAudit.imageHash)throw Error('Incomplete or overlapping Dunelm seasonal SKU evidence: '+p.sku);
   skus.add(p.sku);
   counts[p.department]=(counts[p.department]||0)+1;
  }
  for(const [id,count] of Object.entries(counts)){
   if(catalogue.categoryCounts?.[id]!==count)throw Error('Dunelm seasonal category count does not match: '+id);
   live.push(id);
  }
  await fs.mkdir(path.join(destination,DU_BOTANICAL_ROOT),{recursive:true});
  await fs.writeFile(path.join(destination,file),raw);
  seasons[season]=catalogue.products.length;
 }
 await fs.writeFile(path.join(destination,'du-botanical-live.mjs'),'export const DU_BOTANICAL_LIVE_SCOPES='+JSON.stringify(live)+';\n');
 return {seasons,scopes:live};
}
