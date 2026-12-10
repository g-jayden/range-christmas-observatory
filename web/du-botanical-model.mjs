const forms=[
 ['stems','花束／单枝','Bouquets / Bushes / Picks / Stems / Sprays'],
 ['potted','绿植盆栽／花盆栽','Potted Plants / Flowers'],
 ['tree','仿真树','Artificial Trees'],
 ['garland','长藤','Garlands'],
 ['wreath','圈','Wreaths'],
 ['hanging','壁挂泪滴','Teardrop / Swag / Hanging']
];

const makeDepartments=retailerId=>['spring','autumn'].flatMap(season=>forms.map(([form,zh,en])=>({
 id:retailerId+'-'+season+'-'+form,retailerId,form,season,zh:form==='potted'?(season==='spring'?'春色':'秋色')+zh:form==='tree'&&season==='autumn'?'秋色'+zh:zh,en
})));
export const DU_BOTANICAL_DEPARTMENTS=makeDepartments('du');
export const BM_BOTANICAL_DEPARTMENTS=makeDepartments('bm');
export const ASDA_BOTANICAL_DEPARTMENTS=makeDepartments('asda');
export const AR_BOTANICAL_DEPARTMENTS=makeDepartments('ar');
export const RETAILER_BOTANICAL_DEPARTMENTS=[...DU_BOTANICAL_DEPARTMENTS,...BM_BOTANICAL_DEPARTMENTS,...ASDA_BOTANICAL_DEPARTMENTS,...AR_BOTANICAL_DEPARTMENTS];
const scopes=new Map(RETAILER_BOTANICAL_DEPARTMENTS.map(d=>[d.id,d]));
export const retailerBotanicalScope=id=>scopes.get(id);
export const retailerBotanicalRoot=retailerId=>retailerId+'/botanical';
export function retailerBotanicalFile(id){
 const scope=retailerBotanicalScope(id);
 return scope?retailerBotanicalRoot(scope.retailerId)+'/'+scope.season+'.json':null;
}
export const DU_BOTANICAL_ROOT=retailerBotanicalRoot('du');
export const duBotanicalScope=id=>scopes.get(id)?.retailerId==='du'?scopes.get(id):undefined;
export const duBotanicalFile=id=>duBotanicalScope(id)?retailerBotanicalFile(id):null;
