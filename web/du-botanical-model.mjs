const forms=[
 ['stems','花束／单枝','Bouquets / Bushes / Picks / Stems / Sprays'],
 ['potted','绿植盆栽／花盆栽','Potted Plants / Flowers'],
 ['tree','仿真树','Artificial Trees'],
 ['garland','长藤','Garlands'],
 ['wreath','圈','Wreaths'],
 ['hanging','壁挂泪滴','Teardrop / Swag / Hanging']
];

export const DU_BOTANICAL_DEPARTMENTS=['spring','autumn'].flatMap(season=>forms.map(([form,zh,en])=>({
 id:'du-'+season+'-'+form,form,season,zh:form==='potted'?(season==='spring'?'春色':'秋色')+zh:form==='tree'&&season==='autumn'?'秋色'+zh:zh,en
})));
export const duBotanicalScope=id=>DU_BOTANICAL_DEPARTMENTS.find(d=>d.id===id);
export const DU_BOTANICAL_ROOT='du/botanical';
export const duBotanicalFile=id=>duBotanicalScope(id)?DU_BOTANICAL_ROOT+'/'+duBotanicalScope(id).season+'.json':null;
