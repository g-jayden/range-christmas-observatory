import {fetchArFreeMedia} from './ar-free-media.mjs';

export async function readArBotanicalImage(raw,options={}, {fetcher=fetch,sharp}={}){
 const source=new URL(raw);
 const listing=source.pathname.match(/^\/s\/Argos\/(\d{7}|[a-z0-9]{8})_R_SET\/1$/);
 if(source.origin!=='https://media.4rgos.it')throw Error('Expected an official Argos image');
 const canonical=listing?new URL('/i/Argos/'+listing[1]+'_R_Z001A',source):new URL(source);
 canonical.search='';
 const get=(url,opts)=>fetchArFreeMedia(url,opts,{fetcher});
 const metadata=new URL(canonical);
 metadata.pathname+='.json';
 const facts=await get(metadata);
 if(!facts.ok)throw Object.assign(Error('Argos native image metadata HTTP '+facts.status),{status:facts.status});
 const {isImage,width,height}=await facts.json();
 if(isImage!==true||!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||
  width<100||height<100||width*height>40000000)throw Error('Missing or invalid Argos original dimensions');
 if(listing){
  // Match the displayed exact-SKU gallery slot to its full-size image asset.
  // Some retailers lead with a different frame, which must stay pending.
  const [left,right]=await Promise.all([source,canonical].map(async input=>{
   const url=new URL(input);
   url.search=new URLSearchParams({maxW:'220',maxH:'220',upscale:'false'});
   const response=input===source?await fetcher(url.href,{signal:AbortSignal.timeout(20000)}):await get(url);
   if(!response.ok)throw Object.assign(Error('Argos exact listing image HTTP '+response.status),{status:response.status});
   return sharp(Buffer.from(await response.arrayBuffer())).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer();
  }));
  if(!left.equals(right))throw Error('Argos listing image does not match this original gallery asset');
 }
 let response=await get(canonical,options);
 if(!response.ok)return {response,bytes:null};
 let bytes=Buffer.from(await response.arrayBuffer()),image=await sharp(bytes).metadata();
 if(image.width!==width||image.height!==height){
  canonical.search=new URLSearchParams({maxW:String(width),maxH:String(height),upscale:'false'});
  response=await get(canonical,options);
  if(!response.ok)return {response,bytes:null};
  bytes=Buffer.from(await response.arrayBuffer());
  image=await sharp(bytes).metadata();
 }
 if(image.width!==width||image.height!==height)throw Error('Argos image response differs from official native dimensions');
 return {response,bytes};
}
