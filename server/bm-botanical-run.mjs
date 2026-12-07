import {spawnSync} from 'node:child_process';

export function prepareBotanicalSource(source){
 if(!source||source.complete!==true)throw Error('B&M botanical source coverage is incomplete');
 const run=spawnSync(process.execPath,['scripts/update-du-botanicals.mjs','--bm','--scheduled'],{stdio:'inherit',env:process.env});
 if(run.error)throw run.error;
 if(run.status!==0)throw Error('B&M official botanical snapshot could not be verified');
}
