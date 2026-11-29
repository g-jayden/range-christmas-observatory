import {productDimensions,toCentimetres,fieldLabel} from '../web/catalogue-model.mjs';
import {springSourceText,springExactVariantSource} from '../web/spring-source-facts.mjs';
import {exactNativeGalleryMember} from './native-gallery-identity.mjs';
const unit='(?:cm|mm|metres?|meters?|ft|feet|inches?|in|m)',close=(a,b)=>a>0&&b>0&&Math.abs(a-b)<=Math.max(2,b*.025);
export function springDimensionFacts(p,department,{products=[],review}={}){
 const dimensions=productDimensions(p.specifications||{},springSourceText(p));if(department!=='spring-tree')return{dimensions,status:'source-specifications'};
 const proof=review?.reviewedHeight;
 if(proof){
  const exact=springExactVariantSource(p),native=p.originalImageEvidence;
  const diagram=p.originalImages?.find(frame=>frame.url===proof.diagramUrl&&frame.nativeSha256===proof.diagramSha256&&exactNativeGalleryMember(p,frame));
  const listing=p.originalImages?.find(frame=>frame.url===native?.sourceUrl&&frame.thumbnail===p.listingVariantImageUrl&&exactNativeGalleryMember(p,frame));
  const declared=exact?.features?.some(feature=>new RegExp('^'+proof.heightCm+'\\s*cm\\s+(?:tall|high)\\b','i').test(String(feature)));
  if(!declared||!listing||!diagram||review.sourceContentHash!==p.detailEvidence?.sourceContentHash||
   review.imageHash!==native?.sha256||p.specifications?.Length!==proof.rawSourceLength||
   !Number.isFinite(proof.heightCm)||proof.heightCm<=0)return{dimensions,status:'unresolved'};
  const reviewed=productDimensions({Height:proof.heightCm+'cm'},'');
  const audit={selectedSku:p.sku,sourceContentHash:review.sourceContentHash,rawSourceLength:proof.rawSourceLength,
   heightCm:proof.heightCm,diagramUrl:diagram.url,method:'exact-variant-height-and-matching-native-dimension-diagram'};
  reviewed.sourceDisagreement=audit;
  return {dimensions:reviewed,status:'corroborated-source-height',audit};
 }
 const title=String(p.variantName||p.name||'').split(/\s+-\s+/)[0],readings=[...title.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*('+unit+')(?![a-z])','ig'))];
 if(readings.length!==1)return{dimensions,status:'source-specifications'};
 const m=readings[0],after=title.slice(m.index+m[0].length),before=title.slice(0,m.index),explicit=/\b(?:high|tall|height)\b/i.test(after.slice(0,14))||/\b(?:tree|plant|palm|ficus|topiary|potted|dracaena|monstera|cypress|olive|fiddle)\b/i.test(after)&&!/\d\s*[x×*]\s*\d/.test(before+after);
 if(!explicit)return{dimensions,status:'source-specifications'};
 const titleCm=toCentimetres(m[0]),raw=dimensions.values?.Height;if(!(raw>0)||close(raw,titleCm))return{dimensions,status:'source-specifications'};
 const exact=p.detailsReady&&p.detailEvidence?.verifiedProductSection&&String(p.detailEvidence.selectedSku)===String(p.sku),variant=springExactVariantSource(p),statements=springSourceText(p).split(/\n|(?<=[.!?])\s+/),described=[];
 if(variant){
  const text=springSourceText(p),pair=text.match(new RegExp('Plant height:\\s*(\\d+(?:\\.\\d+)?\\s*'+unit+')\\s*(?:,?\\s*or\\s*(?:approximately\\s*)?|;?\\s*total height when arranged:\\s*)(\\d+(?:\\.\\d+)?\\s*'+unit+')\\s*(?:when arranged)?','i'));
  if(pair&&close(toCentimetres(pair[1]),raw)&&close(toCentimetres(pair[2]),titleCm)){
   const audit={titleHeightCm:titleCm,sourceHeightCm:raw,arrangedHeightCm:titleCm,selectedSku:p.sku,sourceContentHash:p.detailEvidence.sourceContentHash,method:'exact-SKU-plant-and-arranged-heights',descriptionEvidence:pair[0]};
   dimensions.arrangedHeightCm=titleCm;dimensions.label+='；展开展示高度 · Height when arranged '+titleCm+'cm';dimensions.heightContext=audit;
   return{dimensions,status:'distinct-plant-and-arranged-heights',audit};
  }
  const arrangedPair=(variant.features||[]).map(feature=>({feature,match:String(feature).match(new RegExp('^\\s*(\\d+(?:\\.\\d+)?\\s*'+unit+')\\s+artificial\\s+[a-z -]{0,45}\\bplant\\b[^.!?]{0,110}\\bmeasur(?:es|ing)\\s+(?:approximately\\s*)?(\\d+(?:\\.\\d+)?\\s*'+unit+')\\s+high[^.!?]{0,70}\\bwhen arranged(?: as shown)?','i'))})).find(r=>r.match&&close(toCentimetres(r.match[1]),raw)&&close(toCentimetres(r.match[2]),titleCm));
  const otherHeightConflict=arrangedPair&&(variant.features||[]).some(feature=>feature!==arrangedPair.feature&&/\b(?:plant|tree|overall|arranged|height)\b/i.test(feature)&&[...String(feature).matchAll(new RegExp('(\\d+(?:\\.\\d+)?\\s*'+unit+')\\s*(?:high|tall)\\b','ig'))].some(m=>!close(toCentimetres(m[1]),raw)&&!close(toCentimetres(m[1]),titleCm)));
  if(arrangedPair&&!otherHeightConflict){const audit={titleHeightCm:titleCm,sourceHeightCm:raw,arrangedHeightCm:titleCm,selectedSku:p.sku,sourceContentHash:p.detailEvidence.sourceContentHash,method:'exact-SKU-plant-and-arranged-heights',descriptionEvidence:arrangedPair.feature};dimensions.arrangedHeightCm=titleCm;dimensions.label+='；展开展示高度 · Height when arranged '+titleCm+'cm';dimensions.heightContext=audit;return{dimensions,status:'distinct-plant-and-arranged-heights',audit};}
  for(const feature of variant.features||[]){const lead=String(feature).match(new RegExp('^\\s*(\\d+(?:\\.\\d+)?)\\s*('+unit+')\\s+(?:artificial\\s+)?[a-z -]{0,45}\\b(?:plant|tree|palm)\\b','i'));if(lead)described.push({cm:toCentimetres(lead[1]+lead[2]),excerpt:feature});}
 }
 for(const sentence of statements){if(/\b(?:pot|planter|container|base|basket)\b/i.test(sentence)&&!/\b(?:tree|plant(?!\s+pot\b)|arrangement|arranged as shown)\b/i.test(sentence))continue;if(!/\b(?:tree|plant|arrangement|arranged as shown)\b/i.test(sentence)&&!variant||! /\b(?:measur\w*|approximately|height|high|tall)\b/i.test(sentence))continue;for(const hit of sentence.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*('+unit+')\\s*(?:high|tall)\\b','ig'))){const prefix=sentence.slice(Math.max(0,hit.index-65),hit.index),suffix=sentence.slice(hit.index+hit[0].length,hit.index+hit[0].length+25);if(/\b(?:pot|planter|container|base|basket)\s+(?:measures?|measuring|is|height|size)[^.!?]*$/i.test(prefix)||/^\s*(?:pot|planter|container|base|basket)\b/i.test(suffix))continue;described.push({cm:toCentimetres(hit[0].replace(/\s*(?:high|tall)\s*$/i,'')),excerpt:sentence});}}
 const relatives=products.filter(r=>r.id===p.id&&r.detailsReady&&r.detailEvidence?.verifiedProductSection&&String(r.detailEvidence.selectedSku)===String(r.sku)&&String(r.variantName||r.name||'').split(/\s+-\s+/)[0]===title&&r.sourceUrl?.split('#')[0]===p.sourceUrl?.split('#')[0]),heights=[...new Set(relatives.map(r=>toCentimetres(r.specifications?.Height)).filter(n=>n>0))];
 if(exact&&heights.length>1&&heights.some(h=>close(h,titleCm))){const audit={titleHeightCm:titleCm,sourceHeightCm:raw,sourceHeight:p.specifications?.Height,selectedSku:p.sku,sourceContentHash:p.detailEvidence.sourceContentHash,method:'exact-SKU-specifications-and-shared-multisize-family',variantHeights:relatives.map(r=>({sku:r.sku,variantId:r.variantId,heightCm:toCentimetres(r.specifications?.Height)}))};dimensions.seriesTitleHeightCm=titleCm;dimensions.label+='；官网系列名尺寸 · Source series-name size '+titleCm+'cm';return{dimensions,status:'selected-SKU-over-family-title',audit};}
 const matching=exact&&described.length&&described.every(v=>close(v.cm,titleCm)),length=exact&&close(dimensions.values.Length,titleCm),depth=exact&&close(dimensions.values.Depth,titleCm);
 const method=matching?'title-and-exact-SKU-description':length?'title-and-exact-SKU-length':depth?'title-and-exact-SKU-depth':null;
 const audit={titleHeightCm:titleCm,sourceHeightCm:raw,sourceHeight:p.specifications?.Height,sourceContentHash:p.detailEvidence?.sourceContentHash,selectedSku:p.sku,method,descriptionEvidence:matching?described[0].excerpt:null};
 if(!method)return{dimensions,status:'unresolved',audit};
 dimensions.values.Height=titleCm;dimensions.axes=Object.entries(dimensions.values).map(([key,cm])=>({key,cm,label:fieldLabel(key)}));dimensions.maxCm=Math.max(...dimensions.axes.map(x=>x.cm));dimensions.evidence.Height={value:titleCm+'cm',source:method,rawSourceHeight:p.specifications?.Height,...(matching?{excerpt:described[0].excerpt}:{})};dimensions.label=dimensions.axes.map(x=>x.label+' '+x.cm+'cm').join(' × ');dimensions.sourceDisagreement=audit;
 return{dimensions,status:'corroborated-source-height',audit};
}
