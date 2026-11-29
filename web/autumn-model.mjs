import {springTrendEvidence} from './spring-photo-policy.mjs';
import {unrelatedProductPhoto} from './sku-source-policy.mjs';

export const AUTUMN_AVAILABLE=true;
export const AUTUMN_ALERTS_AVAILABLE=false;
export const AUTUMN_DEPARTMENTS=[
 {id:'autumn-stems',zh:'花束／单枝',en:'Bouquets / Bushes / Picks / Stems / Sprays'},
 {id:'autumn-potted',zh:'秋色盆栽／树',en:'Potted Plants / Trees'},
 {id:'autumn-garland',zh:'长藤',en:'Garlands'},
 {id:'autumn-wreath',zh:'圈',en:'Wreaths'},
 {id:'autumn-hanging',zh:'壁挂泪滴',en:'Hanging / Swag / Teardrop'},
 {id:'autumn-pumpkin',zh:'南瓜装饰',en:'Pumpkin Decoration'}
];
export const isAutumnScope=id=>AUTUMN_DEPARTMENTS.some(d=>d.id===id);

export const autumnSource=/\b(?:autumn(?:al)?|fall (?:leaves|foliage|decoration|wreath|garland)|harvest (?:wreath|garland|decoration))\b/i;
const plantHead=/\b(?:maple|leaves|leaf|foliage|floral|flower|eucalyptus|branch|fern|pampas|peony|berry|ivy|botanical)\b/i;
const otherProduct=/\b(?:scented|potpourri|wax melts?|mugs?|bowls?|trays?|jugs?|inflatables?|doorstops?|doormats?|gonks?|gnomes?|costume figures?|tea towels?|serviettes?|pillow|cushions?|blankets?|duvets?|costumes?|tablecloths?|soy wax|storage jars?|(?:candle|tea light) holders?|toilet|plush toys?)\b/i;

// Wreaths that hang remain wreaths. A pumpkin used as a floral component
// keeps the category of the item actually being sold.
export function autumnDepartment(product){
 const name=String(product.variantName||product.name||'');
 const path=String(product.variantPath||product.sourceUrl||'');
 if(/\/(?:curtains|voile-curtains|ceiling-lights)\//i.test(path)||
    /\b(?:craft kits?|art print|canvas print|coasters?|placemats?|serving boards?|oil burners?|wax (?:burners?|warmers?)|ceiling pendant|light shade|mushroom ornaments?)\b/i.test(name))return null;
 if(otherProduct.test(name)||/\b(?:wreath|garland) (?:hanger|hook|holder|kit)\b/i.test(name))return null;
 if(/\b(?:swags?|teardrops?|tear[- ]drops?)\b/i.test(name))return 'autumn-hanging';
 const form=name.match(/\b(wreaths?|garlands?)\b/i)?.[0];
 if(form)return /wreath/i.test(form)?'autumn-wreath':'autumn-garland';
 if(/\b(?:potted|pre[- ]potted|table ?top tree|table tree|bonsai|plant in (?:a )?pot|in (?:a |an )?.{0,24}\b(?:vase|planter|pot)\b)\b/i.test(name)||
    /\b(?:artificial|faux|autumn(?:al)?|maple|olive|eucalyptus)\b.{0,40}\btrees?\b/i.test(name))return 'autumn-potted';
 if(plantHead.test(name)&&/\b(?:hanging|trailing|wall mounted|wall[- ]hang(?:ing)?)\b/i.test(name))return 'autumn-hanging';
 if(/\b(?:stems?|sprays?|picks?|branches?|bouquets?|bush(?:es)?|bunch(?:es)?|pos(?:y|ies)|floral arrangement)\b/i.test(name)||
    /\b(?:faux|artificial)\b/i.test(name)&&plantHead.test(name))return 'autumn-stems';
 if(/\bpumpkins?\b/i.test(name)&&!/\b(?:seed|carving|jar|basket|light bulb|soap|sticker|garland)\b/i.test(name))return 'autumn-pumpkin';
 return null;
}

// Season hints from the image alone can mistake a brown stem, a room
// background, or a spring rose for autumn leaves. Require offer-specific
// text support outside the seasonal catalogue, and retain inspected spring
// assignments where an independent editorial autumn placement conflicts.
export function autumnTextSupportsPalette(product){
 const name=String(product.variantName||product.name||'');
 const colour=product.detailsReady&&product.detailEvidence?.verifiedProductSection&&String(product.detailEvidence?.selectedSku)===String(product.sku)?String(product.sourceColour||''):'';
 const offer=name+' '+colour;
 if(/\b(?:wedding|wisteria|cherry blossom|cherry tree|dried-look orchid|winter branch|frosted cypress|glitter)\b/i.test(name))return false;
 const warm=/(?:\b(?:burnt orange|rust|copper|amber|burgundy|maroon|ochre|taupe|tan|rodeo dust|dusty orange|brown|deep red|dark red)\b)/i;
 if(warm.test(offer)&&/\b(?:pampas|dried|foliage|leaves|maple|berry|berries|physalis|eucalyptus|hydrangea|dahlia|carnation|autumn|smokebush|grass|xanthium|marigold|gerbera|fern)\b/i.test(name))return true;
 return /\b(?:orange|burgundy|red|yellow)\b/i.test(offer)&&/\b(?:maple|acer|physalis|pomegranate|chinese lantern|grape ivy|berry spray|amber foliage)\b/i.test(name);
}

const wrongFrame=new Set(['logo','diagram','packaging','banner','watermark-only']);
export function autumnPhotoDecision(product,visual,{officialAutumn=false}={}){
 const department=autumnDepartment(product);
 const title=String(product.variantName||product.name||'');
 if(!department||unrelatedProductPhoto(product)||/\b(?:christmas|xmas|frosted cypress|winter branch|easter|valentine|springtime|spring collection)\b/i.test(title))return {state:'exclude'};
 const explicit=autumnSource.test(title),trend=springTrendEvidence(visual);
 if(product.springAudit?.disposition==='include'&&!explicit)return {state:'exclude',reason:'current-reviewed-spring-sku'};
 const seasonal=explicit||officialAutumn||department==='autumn-pumpkin'||trend?.season==='autumn'&&autumnTextSupportsPalette(product);
 if(!seasonal)return {state:'exclude'};
 const hash=product.originalImageEvidence?.sha256;
 if(!hash||hash!==visual?.imageHash||[...(product.previewAudit?.issues||[]),...(product.previewImage?.issues||[])].some(x=>wrongFrame.has(x)))return {state:'review',department,reason:'exact-product-photo-needs-review'};
 const form={
  'autumn-stems':'spring-stems','autumn-potted':/\btrees?\b/i.test(title)?'spring-tree':'spring-potted',
  'autumn-garland':'spring-wreath-garland','autumn-wreath':'spring-wreath-garland','autumn-hanging':'spring-wreath-garland'
 }[department];
 const other=visual.objects?.find(item=>item.id==='other');
 const shape=visual.objects?.find(item=>item.id===form)?.score||0;
 const warm=visual.season?.autumn||0;
 if((visual.season?.christmas||0)>=.55||department!=='autumn-pumpkin'&&!visual.humanVerified&&(other?.score>=.78&&shape<.15||!explicit&&trend?.season!=='autumn'&&warm<.22))
  return {state:'review',department,reason:'official-text-and-botanical-photo-need-reconciliation'};
 return {state:'include',department,seasonEvidence:explicit?'official-title':officialAutumn?'official-autumn-catalogue-and-photo':trend?.season==='autumn'?'photographed-autumn-palette':'pumpkin-product'};
}
