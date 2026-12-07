import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

export function prepareBotanicalSource(source){
 if(!source||source.complete!==true)throw Error('B&M botanical source coverage is incomplete');
 const run=spawnSync(process.execPath,['scripts/update-du-botanicals.mjs','--bm','--scheduled'],{stdio:'inherit',env:process.env});
 if(run.error)throw run.error;
 if(run.status!==0)throw Error('B&M official botanical snapshot could not be verified');
}

export async function readBmBotanicalSource(){
 for(const file of ['web/bm/botanical/source-directory.json','web/bm/botanical/source-directory.json.gz']){
  const bytes=await fs.readFile(file).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
  if(bytes)return JSON.parse(file.endsWith('.gz')?gunzipSync(bytes):bytes);
 }
 return null;
}
