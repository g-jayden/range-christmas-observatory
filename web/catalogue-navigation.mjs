import {RETAILER_BOTANICAL_DEPARTMENTS,retailerBotanicalScope} from './du-botanical-model.mjs';
import {DU_BOTANICAL_LIVE_SCOPES} from './du-botanical-live.mjs';
import {BM_BOTANICAL_LIVE_SCOPES} from './bm-botanical-live.mjs';
import {ASDA_BOTANICAL_LIVE_SCOPES} from './asda-botanical-live.mjs';
import {AR_BOTANICAL_LIVE_SCOPES} from './ar-botanical-live.mjs';
import {AUTUMN_AVAILABLE,AUTUMN_DEPARTMENTS,isAutumnScope} from './autumn-model.mjs';
import {SPRING_AVAILABLE,SPRING_DEPARTMENTS,isSpringScope,collectionForScope} from './spring-model.mjs';
import {AR_DEPARTMENTS,isArScope} from './ar-model.mjs';
import {MT_DEPARTMENTS,isMtScope} from './mt-model.mjs';
import {BQ_DEPARTMENTS,isBqScope} from './bq-model.mjs';
import {retailerEnabled} from './retailer-activation.mjs';
import {NX_DEPARTMENTS,isNxScope} from './nx-model.mjs';
import {JL_DEPARTMENTS,isJlScope} from './jl-model.mjs';
import {DU_DEPARTMENTS,isDuScope} from './du-model.mjs';
import {HB_DEPARTMENTS,isHbScope} from './hb-model.mjs';
import {BM_DEPARTMENTS,isBmScope} from './bm-model.mjs';
import {MS_DEPARTMENTS,isMsScope} from './ms-model.mjs';
import {RETAILER_INFO,retailerForScope,retailerName} from './retailers.mjs';
import {ASDA_DEPARTMENTS,isAsdaScope} from './asda-model.mjs';
import {DEPARTMENTS,DEPARTMENT_MAP,THEME_DEFINITIONS} from './catalogue-model.mjs';

// Navigation groups organise existing departments; they never reclassify SKUs.
export const CATALOGUE_GROUPS=[
 {id:'trees',zh:'树与树裙',en:'Trees & tree skirts',icon:'tree',children:['tree','skirt']},
 {id:'decorations',zh:'圣诞装饰',en:'Christmas decorations',icon:'ornament',children:['ornaments','standing','wreath','garland','spray','candle-holder','swag','scenes','tree-decorations','inflatable','outdoor','wall','presents']},
 {id:'lighting',zh:'圣诞灯饰',en:'Christmas lights',icon:'light',children:['lights',...DEPARTMENTS.filter(d=>d.parentId==='lights').map(d=>d.id)]},
 {id:'themes',zh:'主题系列',en:'Christmas themes',icon:'palette',children:THEME_DEFINITIONS.map(d=>d.id)}
];
export const ASDA_GROUPS=[{id:'asda-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['asda-tree','asda-tree-decorations']},{id:'asda-decorations',zh:'圣诞装饰',en:'Christmas decorations',icon:'ornament',children:['asda-room','asda-wreath','asda-garland','asda-outdoor']},{id:'asda-lighting',zh:'圣诞灯',en:'Christmas Lights',icon:'light',children:['asda-lights']}];
export const MS_GROUPS=[{id:'ms-trees',zh:'圣诞树',en:'Christmas Trees',icon:'tree',children:['ms-tree']},{id:'ms-decorations',zh:'圣诞装饰',en:'Christmas Decorations',icon:'ornament',children:['ms-baubles','ms-wreath','ms-garland','ms-stockings']},{id:'ms-lighting',zh:'圣诞彩灯',en:'Christmas Lights',icon:'light',children:['ms-lights']}];
export const BM_GROUPS=[{id:'bm-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['bm-tree','bm-baubles']},{id:'bm-decorations',zh:'圣诞装饰',en:'Christmas decorations',icon:'ornament',children:['bm-wreath','bm-garland','bm-outdoor']},{id:'bm-lighting',zh:'圣诞灯',en:'Christmas Lights',icon:'light',children:['bm-lights']}];
export const HB_GROUPS=[{id:'hb-tree-decorations',zh:'圣诞树饰',en:'Tree decorations',icon:'tree',children:['hb-baubles','hb-tree-decorations']},{id:'hb-decorations',zh:'圣诞装饰',en:'Christmas decorations',icon:'ornament',children:['hb-hanging','hb-standing','hb-wreath','hb-garland','hb-inflatables','hb-outdoor']},{id:'hb-lighting',zh:'圣诞彩灯',en:'Christmas Lights',icon:'light',children:['hb-lights']}];
export const DU_GROUPS=[{id:'du-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['du-tree','du-skirt','du-baubles']},{id:'du-decorations',zh:'圣诞花环与长藤',en:'Wreaths & garlands',icon:'ornament',children:['du-wreath','du-garland']},{id:'du-lighting',zh:'圣诞彩灯',en:'Christmas Lights',icon:'light',children:['du-lights']}];
export const NX_GROUPS=[{id:'nx-trees',zh:'圣诞树与树饰',en:'Trees & baubles',icon:'tree',children:['nx-tree','nx-baubles']},{id:'nx-decorations',zh:'圣诞装饰',en:'Christmas decorations',icon:'ornament',children:['nx-wreath','nx-garland','nx-ornaments']}];
export const JL_GROUPS=[{id:'jl-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['jl-tree','jl-skirt','jl-baubles','jl-topper']},{id:'jl-decorations',zh:'圣诞花环与长藤',en:'Wreaths & garlands',icon:'ornament',children:['jl-wreath','jl-garland']},{id:'jl-lighting',zh:'圣诞彩灯',en:'Christmas Lights',icon:'light',children:['jl-lights']}];
export const MT_GROUPS=[{id:'mt-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['mt-tree','mt-skirt','mt-baubles']},{id:'mt-foliage',zh:'圣诞圈与长藤',en:'Wreaths & garlands',icon:'ornament',children:['mt-wreath','mt-garland']},{id:'mt-outdoor',zh:'户外与充气装饰',en:'Outdoor & inflatable decorations',icon:'light',children:['mt-inflatables','mt-outdoor']}];
export const BQ_GROUPS=[{id:'bq-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['bq-tree','bq-skirt','bq-baubles','bq-tree-decorations','bq-topper']},{id:'bq-foliage',zh:'圣诞圈与长藤',en:'Wreaths & garlands',icon:'ornament',children:['bq-wreath','bq-garland']},{id:'bq-decorations',zh:'立式与悬挂装饰',en:'Standing & hanging decorations',icon:'ornament',children:['bq-standing','bq-hanging','bq-inflatables']}];
export const AR_GROUPS=[{id:'ar-trees',zh:'圣诞树与树饰',en:'Trees & tree decorations',icon:'tree',children:['ar-tree','ar-skirt-stand','ar-baubles','ar-tree-decorations']},{id:'ar-foliage',zh:'圣诞圈与长藤',en:'Wreaths & garlands',icon:'ornament',children:['ar-wreath','ar-garland']},{id:'ar-outdoor',zh:'充气圣诞装饰',en:'Christmas inflatables',icon:'light',children:['ar-inflatables']}];
export const SPRING_GROUPS=[{id:'spring-botanicals',zh:'春色仿真花与植物',en:'Spring Artificial Flowers & Plants',icon:'tree',children:SPRING_DEPARTMENTS.map(d=>d.id)}];
export const AUTUMN_GROUPS=[{id:'autumn-botanicals',zh:'秋色仿真花与植物',en:'Autumn Artificial Flowers & Plants',icon:'tree',children:AUTUMN_DEPARTMENTS.map(d=>d.id)}];
const botanicalLive=new Set([...DU_BOTANICAL_LIVE_SCOPES,...BM_BOTANICAL_LIVE_SCOPES,...ASDA_BOTANICAL_LIVE_SCOPES,...AR_BOTANICAL_LIVE_SCOPES]);
export const botanicalGroups=(retailerId,season)=>{
 const children=RETAILER_BOTANICAL_DEPARTMENTS.filter(d=>d.retailerId===retailerId&&d.season===season&&botanicalLive.has(d.id)).map(d=>d.id);
 return children.length?[{id:retailerId+'-'+season+'-botanicals',zh:(season==='spring'?'春色':'秋色')+'仿真花与植物',en:(season==='spring'?'Spring':'Autumn')+' Artificial Flowers & Plants',icon:'tree',children}]:[];
};
export const groupsForScope=id=>{const botanical=retailerBotanicalScope(id);return botanical?botanicalGroups(botanical.retailerId,botanical.season):isAutumnScope(id)?AUTUMN_GROUPS:isSpringScope(id)?SPRING_GROUPS:isArScope(id)?AR_GROUPS:isMtScope(id)?MT_GROUPS:isBqScope(id)?BQ_GROUPS:isNxScope(id)?NX_GROUPS:isJlScope(id)?JL_GROUPS:isDuScope(id)?DU_GROUPS:isHbScope(id)?HB_GROUPS:isBmScope(id)?BM_GROUPS:isMsScope(id)?MS_GROUPS:isAsdaScope(id)?ASDA_GROUPS:CATALOGUE_GROUPS;};
export const RETAILERS=[{id:'the-range',name:'The Range',country:'英国 · United Kingdom',collections:[
 {id:'christmas',zh:'圣诞产品',en:'Christmas',available:true,groups:CATALOGUE_GROUPS},
 {id:'autumn',zh:'秋季产品',en:'Autumn',available:AUTUMN_AVAILABLE,groups:AUTUMN_GROUPS},
 {id:'spring',zh:'春季产品',en:'Spring',available:SPRING_AVAILABLE,groups:SPRING_GROUPS}
]}];
RETAILERS.push(...[{id:'ar',name:'Argos',groups:AR_GROUPS},{id:'mt',name:'Matalan',groups:MT_GROUPS},{id:'bq',name:'B&Q',groups:BQ_GROUPS},{id:'nx',name:'Next',groups:NX_GROUPS},{id:'jl',name:'John Lewis & Partners',groups:JL_GROUPS},{id:'du',name:'Dunelm',groups:DU_GROUPS},{id:'hb',name:'Home Bargains',groups:HB_GROUPS},{id:'bm',name:'B&M',groups:BM_GROUPS},{id:'asda',name:'ASDA · George',groups:ASDA_GROUPS},{id:'ms',name:'M&S · Marks & Spencer',groups:MS_GROUPS}].filter(r=>retailerEnabled(r.id)).map(r=>({id:r.id,name:r.name,country:'英国 · United Kingdom',collections:[{id:'christmas',zh:'圣诞产品',en:'Christmas',available:true,groups:r.groups},...['autumn','spring'].map(season=>({id:season,zh:season==='spring'?'春季产品':'秋季产品',en:season==='spring'?'Spring':'Autumn',available:botanicalGroups(r.id,season).length>0,groups:botanicalGroups(r.id,season)}))]})));
export const collectionOption=(retailer,collection)=>RETAILERS.find(r=>r.id===retailer)?.collections.find(c=>c.id===collection);
export const defaultCollectionScope=(retailer,collection)=>{const option=collectionOption(retailer,collection);return option?.available&&collection!=='christmas'?option.groups?.[0]?.children?.[0]:RETAILER_INFO[retailer]?.defaultScope||'tree';};
export const normaliseScope=id=>{const botanical=retailerBotanicalScope(id);return botanical&&!botanicalLive.has(id)?defaultCollectionScope(botanical.retailerId,botanical.season):id==='themes'?THEME_DEFINITIONS[0].id:Object.hasOwn(DEPARTMENT_MAP,id)?id:'tree';};
export const groupForScope=id=>groupsForScope(id).find(g=>g.children.includes(normaliseScope(id)));
export function cataloguePath(id){const scope=normaliseScope(id),d=DEPARTMENT_MAP[scope],g=groupForScope(scope),retailer=retailerForScope(scope),collection=collectionOption(retailer,collectionForScope(scope));return [{id:retailer,zh:retailerName(retailer),en:''},{id:collection.id,zh:collection.zh,en:collection.en},{id:g.id,zh:g.zh,en:g.en},{id:d.id,zh:d.zh,en:d.en}];}
export function readCatalogueLocation(value){
 const p=new URL(value,'https://catalogue.invalid').searchParams,explicit=p.get('retailer'),scope=p.get('scope');
 const candidate=scope?normaliseScope(scope):null;
 const retailer=Object.hasOwn(RETAILER_INFO,explicit)?explicit:retailerForScope(candidate);
 const requested=p.get('collection')||collectionForScope(candidate);
 const selected=candidate&&retailerForScope(candidate)===retailer?candidate:defaultCollectionScope(retailer,requested);
 return {retailer,collection:collectionForScope(selected),scope:selected,mode:['all','new','today'].includes(p.get('mode'))?p.get('mode'):'all'};
}
export function catalogueLocation(value,scope,mode='all'){const u=new URL(value,'https://catalogue.invalid');u.searchParams.set('retailer',retailerForScope(scope));u.searchParams.set('collection',collectionForScope(scope));u.searchParams.set('scope',normaliseScope(scope));u.searchParams.set('mode',['all','new','today'].includes(mode)?mode:'all');return u.pathname+u.search+u.hash;}
