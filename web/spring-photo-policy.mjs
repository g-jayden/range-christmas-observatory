const partialIssues=['detail','cropped'];
const unrelatedIssues=['logo','diagram','packaging','banner','watermark-only'];
const sources={
 interiors:'https://www.trendbible.com/international-colour-day-why-tracking-colour-matters/',
 springFlorals:'https://www.floralsilk.co.uk/Artificial-Flowers-Inspiration/Spring-Pastels/',
 autumnFlorals:'https://www.heavenlyhomesandgardens.co.uk/faux-flowers/autumn-faux-flowers.html'
};

export function springPhotoFlags(product){
 return [...new Set([...(product.previewAudit?.issues||[]),...(product.previewImage?.issues||[])])];
}
export function springListingPhotoEvidence(product){
 const proof=product.springAudit?.photoEvidence,hash=product.originalImageEvidence?.sha256;
 return product.sourceDetailMode==='listing-photo-and-price'&&product.springNativePhotoVerified===true&&
  ['identifiable-partial','recognisable-botanical'].includes(proof?.kind)&&
  /^[a-f0-9]{64}$/.test(hash||'')&&proof.imageHash===hash;
}

export function identifiableSpringPhoto(product,visual,{department,sourceText,allowListing=false}={}){
 if(!department||!visual?.imageHash||product.springNativePhotoVerified!==true)return null;
 const flags=springPhotoFlags(product);
 if(flags.some(f=>unrelatedIssues.includes(f)))return null;
 const scores=visual.season||{},fresh=Math.max(scores.freshFlowers||0,scores.greenFoliage||0);
 const seasonal=Math.max(scores.autumn||0,scores.christmas||0,scores.dried||0);
 const objectScore=visual.objects?.find(o=>o.id===department)?.score||0;
 const top=visual.objects?.[0];
 const recognisablePlant=/\b(?:garlands?|wreaths?|stems?|sprays?|picks?|bouquets?|potted|trees?|ivy|ferns?|foliage|flowers?|artificial plants?)\b/i.test(sourceText||'');
 if(!recognisablePlant||top?.id==='other'&&top.score>=.65||fresh<.33||seasonal>=fresh*.85)return null;
 const partial=flags.some(flag=>partialIssues.includes(flag));
 if(allowListing&&(objectScore<.24||visual.imageHash!==(product.originalImageEvidence?.sha256||product.imageCacheEvidence?.sha256)))return null;
 if(!allowListing&&(objectScore<.12||top?.id!==department&&(top?.score||0)-objectScore>.24&&(!partial||fresh<.55)))return null;
 return {kind:partial?'identifiable-partial':'recognisable-botanical',imageHash:visual.imageHash,
  method:'exact-product-photo-with-listed-object-and-visible-botanical-features'};
}

// Trend palettes support a close call only when the photographed subject
// supplies botanical context. Cream, pink and green can appear in both seasons.
export function springTrendEvidence(visual){
 const {season:s={},colours=[]}=visual||{};
 const leading=colours.filter(c=>c.score>=.15&&c.score>=(colours[0]?.score||0)*.6).map(c=>c.zh);
 const faint=['粉色','白色','奶油色','绿色','蓝色','紫色','黄色'];
 const warm=['橙色','褐色','棕色','铜色','古铜色','红色'];
 const fresh=Math.max(s.freshFlowers||0,s.greenFoliage||0),dry=Math.max(s.autumn||0,s.dried||0);
 if(fresh>=.27&&fresh>=dry*.80&&leading.some(c=>faint.includes(c))&&!leading.some(c=>warm.includes(c))&&
    (s.christmas||0)<.22)return {season:'spring',sources:[sources.springFlorals,sources.interiors],colours:leading};
 if(dry>=.33&&dry>fresh*1.12&&leading.some(c=>warm.includes(c))&&(s.christmas||0)<.22)
  return {season:'autumn',sources:[sources.autumnFlorals],colours:leading};
 return null;
}
