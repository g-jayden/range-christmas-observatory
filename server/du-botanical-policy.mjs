import {normaliseColors} from './appearance.mjs';
import {springSourceDecision} from '../web/spring-model.mjs';

export const DU_BOTANICAL_POLICY='dunelm-botanical-season-and-offered-form-v1';
export const PALETTE_REFERENCES={
 spring:['https://www.rhs.org.uk/education-learning/school-gardening/resources/curriculum-linked/spring-flowers-identification-guide','https://www.flowerbx.com/seasons-best/spring'],
 autumn:['https://www.interflora.co.uk/blog/flower-guides/autumn-flowers','https://corporate.dunelm.com/media/5oilqegb/dunelm-fy24-prelims.pdf']
};
const christmas=/\b(?:christmas|xmas|festive|no[eë]l|poinsettia|mistletoe|holly|tinsel|baubles?|nutcrackers?|santas?|gingerbread|fir|spruce|winter|frosted|snowy|flocked)\b/i;
const christmasContext=/\b(?:christmas|winter|festive)\s+(?:range|collection|wreath|garland|arrangement|bouquet|decor(?:ation)?s?|tree)\b/i;
const craftOrNonPlant=/\b(?:halloween|skulls?|spiderwebs?|diy|kit|build[- ]your[- ]own|do it yourself|(?:wreath|garland) (?:hook|holder|hanger|base)|flower wall|flower panels?|floral arches?|hedge|ceiling light|air freshener|diffuser|reed diffuser|wax melts?|candle gift set|(?:bowls?|vases?|pots?) (?:only|empty)|(?:metal|gold) round arch frame|live plant|dried wheat and grass bouquet)\b/i;
const autumnCue=/\b(?:autumn(?:al)?|fall foliage|harvest|pumpkins?|acorns?|gourds?|toadstools?|rust|burnt orange|bronze|mustard|copper|burgundy|terracotta|russet|amber|mauve|wine red|dark red|dried(?:[- ]effect| look)?|pampas)\b/i;
const treeStemCount=/\b(?:single|double|triple|black|multi)[ -]stem\b/ig;
const springCue=/\b(?:spring|pans(?:y|ies)|daffodils?|narcissus|tulips?|cherry blossom|apple blossom|lilacs?|hyacinths?|bluebells?|primroses?|crocus(?:es)?|forget-me-nots?|ranunculus|magnolia|anemones?)\b/i;
const cleanContainer=t=>t.replace(/\b(?:in|with)\s+(?:(?!foliage|flower|leaves|berries|pumpkin)\w+[ ,&/-]*){0,9}\b(?:pots?|planters?|vases?|baskets?|jugs?|bottles?|bowls?|terrariums?|teacups?)\b/gi,' ');
const liveDried=/\b(?:real (?:dried|preserved)|naturally dried|dried natural flowers|live (?:flowers?|trees?|plants?))\b/i;
const actualNaturalOffer=/\b(?:real (?:dried|preserved)|naturally dried|dried natural flowers|(?:contains?|includes?|comes with|supplied with)\s+(?:an?\s+)?live (?:flowers?|trees?|plants?))\b/i;

export function botanicalTitleForm(title,groups,details=''){
 if(/\b(?:swags?|tear[ -]?drops?)\b/i.test(title))return 'hanging';
 if(/\b(?:wreaths?|garlands?)\s*(?:&|and)\s*(?:wreaths?|garlands?)\b/i.test(title))return null;
 if(/\bwreaths?\b/i.test(title))return 'wreath';
 if(/\bgarlands?\b/i.test(title))return 'garland';
 if(/\b(?:wall[ -]mounted|wall hanging|hanging (?!wreath)|hanging baskets?)\b/i.test(title))return 'hanging';
 if(/\b(?:trees?|bonsai)\b/i.test(title)&&!/\b(?:stems?|sprays?|picks?|scattered|branches|branch)\b/i.test(title.replace(treeStemCount,'').replace(/\bstem (?=tree\b)/i,'')))return 'tree';
 if(/\b(?:pre[- ]?potted|potted|window box|(?:in|with)\s+.{0,75}\b(?:pots?|planters?|vases?|baskets?|jugs?|bowls?|terrariums?|teacups?))\b/i.test(title))return 'potted';
 if(/\b(?:bouquets?|arrangements?|flowers?|stems?|sprays?|picks?|branches|branch|bush(?:es)?|bunch(?:es)?|pos(?:y|ies))\b/i.test(title))return 'stems';
 if(groups.includes('artificial-trees')&&/\b(?:tree|trunk)\b/i.test(details))return 'tree';
 if(groups.some(g=>['artificial-plants-in-pots','artificial-flowers-in-vases'].includes(g))&&
    /\b(?:potted|arranged|presented|supplied|comes|housed|planted|set)\b.{0,45}\b(?:pot|planter|vase|bowl)\b/i.test(details))return 'potted';
 return null;
}

export function duBotanicalText(product){
 const {variantName:title,sourceDescription:details,sourceColour,sourceGroups:groups,sourceSeason,sourceForm}=product;
 const identity=(product.botanicalClassificationTitle||title).replace(/\bsea[ -]holly\b/gi,'Eryngium');
 const body=cleanContainer(identity);
 const offeredBodyColour=/^black$/i.test(sourceColour)&&/\bblack\s+(?:pots?|vases?|baskets?|planters?)\b/i.test(identity)?'':sourceColour;
 const baseForm=sourceForm||botanicalTitleForm(identity,groups,details);
 const form=baseForm==='stems'&&groups.includes('artificial-flowers-in-vases')&&
  /\b(?:arranged|presented|supplied|comes|housed|set)\b.{0,40}\b(?:pot|vase)\b/i.test(details)&&!/\b(?:bare|standalone|without a vase)\b/i.test(details)?'potted':baseForm;
 if(product.christmasListing||christmas.test(identity)||christmas.test(sourceSeason)||christmasContext.test(details)||/\b(?:pre[- ]?lit|LED|light[- ]up)\b/i.test(body)&&/\b(?:pine|berries|cones?|pinecones?)\b/i.test(body))
  return {disposition:'exclude',reason:'christmas-or-winter-source-evidence'};
 const describedNatural=product.retailerId==='ar'&&/\b(?:artificial|faux|fake|silk(?:-like)?)\b/i.test(identity)?
  actualNaturalOffer.test(details):liveDried.test(details);
 if(craftOrNonPlant.test(identity)||describedNatural||!form)return {disposition:'exclude',reason:'outside-six-artificial-botanical-forms'};
 if(!/\b(?:artificial|faux|silk|fake)\b/i.test(identity+' '+details)&&!groups.some(g=>g.startsWith('artificial-')))
  return {disposition:'exclude',reason:'artificial-botanical-body-unconfirmed'};
 const term=(body+' '+offeredBodyColour).match(autumnCue)?.[0];
 const explicitAutumn=/\b(?:autumn(?:al)?|fall foliage|harvest|pumpkins?|gourds?|acorns?|toadstools?)\b/i.test(body+' '+sourceSeason);
 const springMotif=springCue.test(body+' '+sourceSeason);
 const autumnDescription=/\b(?:autumnal|autumn|harvest)\s+(?:foliage|colou?rs?|leaves|look|tones?|palette|floral|garland|wreath|bouquet)|\b(?:burnt orange|rust|bronze|burgundy)\s+(?:flowers?|foliage|petals?|leaves)\b/i.test(details);
 const shared= springSourceDecision({...product,specifications:{...product.specifications,Season:''}});
 const restrictSpring=Boolean(term)||explicitAutumn||autumnDescription||shared.disposition==='exclude';
 return {disposition:'candidate',form,explicitAutumn,autumnDescription,autumnTerm:term||null,springMotif,restrictSpring,autumnListing:product.autumnListing};
}

export function duBotanicalPhotoDecision(evidence,visual,palette,quality){
 if(evidence.disposition!=='candidate')return evidence;
 if(!visual?.imageHash||!palette||!quality)return {...evidence,disposition:'review',reason:'exact-source-photo-missing'};
 const f=visual.form, s=visual.season;
 const matches=f[evidence.form]||0, other=f.other||0;
 const strongest=Math.max(...Object.values(f));
 if(quality.document>.61||other>.48&&other>matches*1.3||matches<.065&&matches<strongest*.25)
  return {...evidence,disposition:'review',reason:'source-body-and-image-inconclusive'};
 if(s.christmas>.42&&s.christmas>Math.max(s.autumn,s.spring,s.green)*1.26)
  return {...evidence,disposition:'review',reason:'photo-shows-possible-christmas-motifs'};
 const autumnProof=(palette.warm>=.23&&s.autumn>=.16)||(palette.warm>=.12&&s.autumn>=.39)||
  evidence.explicitAutumn&&s.autumn>=.22&&s.christmas<.38;
 const springProof=palette.green+palette.spring>=.28&&Math.max(s.spring,s.green)>=.22&&
  Math.max(s.spring,s.green)>=s.autumn*.9&&s.christmas<.46;
 if(!evidence.springMotif&&(evidence.explicitAutumn||evidence.autumnDescription||evidence.autumnTerm||evidence.autumnListing&&s.autumn>=.40)&&autumnProof)
  return {...evidence,disposition:'include',season:'autumn',reason:'offer-specific-autumn-evidence-and-body-palette'};
 if(!evidence.restrictSpring&&!evidence.autumnListing&&springProof&&!(palette.warm>.41&&s.autumn>.29))
  return {...evidence,disposition:'include',season:'spring',reason:'source-form-and-spring-botanical-body-palette'};
 if(evidence.autumnListing&&!evidence.restrictSpring&&evidence.springMotif&&springProof&&s.autumn<.26)
  return {...evidence,disposition:'include',season:'spring',reason:'spring-flowering-identity-and-photo-over-general-promotion'};
 return {...evidence,disposition:'review',reason:'seasonal-palette-or-source-evidence-insufficient'};
}

export function botanicalColours(source,visual,palette){
 const listing=normaliseColors(source),image=Object.entries(visual.colour||{}).sort((a,b)=>b[1]-a[1]);
 const pixels=new Set(palette.colours);
 const supported=image.filter(([id,score])=>score>=.18&&(pixels.has(id)||listing.includes(id))).map(([id])=>id);
 return supported.length?supported:image[0]?.[1]>.36?[image[0][0]]:listing.filter(c=>pixels.has(c));
}
