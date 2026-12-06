import sharp from 'sharp';
import {localVisualClassifier} from './local-visual-classifier.mjs';

export const BOTANICAL_VISUAL_VERSION='dunelm-palette-and-form-v1';
const groups={
 season:{
  spring:'fresh spring flowers with pink white lavender or lemon yellow blossoms',
  green:'a leafy fresh green houseplant',
  autumn:'a burnt orange rust bronze burgundy or mustard autumnal floral arrangement with fall foliage',
  christmas:'a Christmas decoration with evergreen fir snowy branches baubles holly or red berries',
  other:'a photograph of an empty home decor container'
 },
 form:{
  stems:'a bouquet or loose floral stem, branch or spray without an included vase',
  potted:'a plant in its flower pot or a flower arrangement sold with its vase',
  tree:'a whole artificial indoor tree with a single or multiple woody trunk and foliage',
  garland:'a long flexible linear floral or foliage garland',
  wreath:'a round closed foliage or flower wreath or ring',
  hanging:'a hanging plant basket or open teardrop shaped floral swag with trailing foliage',
  other:'an unrelated product, empty pot, empty vase, diagram or packaging'
 },
 quality:{
  whole:'a photograph of the whole product',
  detail:'a close-up photograph of flowers or leaves',
  document:'a brand logo, product packaging, or a labelled dimensions diagram'
 },
 colour:Object.fromEntries([['绿色','green'],['白色','white'],['粉色','pink'],['紫色','purple'],['黄色','yellow'],['蓝色','blue'],['红色','red'],['橙色','orange'],['褐色','brown']].map(([zh,en])=>[zh,'the main artificial flowers or leafy product is '+en+', ignoring the pot and background']))
};
const labels=Object.values(groups).flatMap(Object.values);

export async function analyseDuBotanical(items){
 const model=await localVisualClassifier(),scores=await model(items.map(item=>item.file),labels);
 return Promise.all(items.map(async(item,i)=>{
  const byLabel=new Map(scores[i].map(({label,score})=>[label,score]));
  const visual=Object.fromEntries(Object.entries(groups).map(([name,group])=>{
   const total=Object.values(group).reduce((sum,label)=>sum+byLabel.get(label),0);
   if(!(total>0))throw Error('Incomplete botanical image analysis');
   return [name,Object.fromEntries(Object.entries(group).map(([id,label])=>[id,byLabel.get(label)/total]))];
  }));
  return {...visual,imageHash:item.hash,palette:await botanicalPalette(item.file)};
 }));
}

function hsl(red,green,blue){
 const r=red/255,g=green/255,b=blue/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
 if(!d)return [0,0,l];
 const h=60*(max===r?(g-b)/d:max===g?(b-r)/d+2:(r-g)/d+4);
 return[(h+360)%360,d/(1-Math.abs(2*l-1)),l];
}

export async function botanicalPalette(file){
 const {data,info}=await sharp(file).resize(112,112,{fit:'contain',background:'#ffffff'}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
 const counts={},totals={green:0,spring:0,warm:0},w=info.width,h=info.height;
 let sum=0;
 for(let y=Math.round(h*.12);y<Math.round(h*.80);y++)for(let x=Math.round(w*.14);x<Math.round(w*.86);x++){
  const i=(y*w+x)*3;
  const [hue,s,l]=hsl(data[i],data[i+1],data[i+2]);
  if(s<.14||l<.11||l>.95)continue;
  const weight=s*(1.15-Math.abs(x/w-.5))*Math.min(1,l*3);
  let group='spring',colour;
  if(hue>=68&&hue<175){group='green';colour='绿色';}
  else if(hue>=175&&hue<252)colour='蓝色';
  else if(hue>=252&&hue<317)colour='紫色';
  else if(hue>=317&&hue<353&&l>=.45)colour='粉色';
  else if(hue>=354||hue<15||hue>=317){group=l<.53?'warm':'spring';colour=l<.53?'红色':'粉色';}
  else if(hue<43){group=l<.66?'warm':'spring';colour=l<.48?'褐色':'橙色';}
  else{group=l<.53?'warm':'spring';colour='黄色';}
  counts[colour]=(counts[colour]||0)+weight;totals[group]+=weight;sum+=weight;
 }
 const normal=Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,sum>0?v/sum:0]));
 return {...normal,colours:Object.entries(counts).filter(([,n])=>n/sum>=.16).sort((a,b)=>b[1]-a[1]).map(([colour])=>colour)};
}
