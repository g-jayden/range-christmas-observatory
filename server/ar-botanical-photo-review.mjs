import {createHash} from 'node:crypto';
import {arValidSku} from './ar-products.mjs';

const normaliseName=value=>String(value||'').replace(/\s+/g,' ').trim();

async function comparablePixels(bytes,sharp){
 return sharp(bytes).rotate().flatten({background:'white'}).toColourspace('srgb')
  .resize(48,48,{fit:'contain',background:'white'}).removeAlpha().raw().toBuffer();
}

export async function bindArListingPhotoReview(product,review,{nativeImage,readNative,sharp,fetcher=fetch}){
 if(!arValidSku(product.sku)||normaliseName(product.variantName)!==normaliseName(review.name)||
  !/^[a-f0-9]{64}$/.test(review.listingPhotoSha256||''))return {issue:'changed-official-offer'};
 const url=new URL('https://media.4rgos.it/s/Argos/'+product.sku+'_R_SET/1');
 url.search=new URLSearchParams({maxW:'196',maxH:'196',upscale:'false'});
 const response=await fetcher(url,{signal:AbortSignal.timeout(16000)});
 if(!response.ok||new URL(response.url||url).origin!==url.origin)return {issue:'official-listing-photo-unavailable'};
 const preview=Buffer.from(await response.arrayBuffer());
 if(preview.length>512000||createHash('sha256').update(preview).digest('hex')!==review.listingPhotoSha256)
  return {issue:'changed-official-listing-photo'};
 const left=await comparablePixels(preview,sharp);
 for(const asset of product.images){
  const photo=await nativeImage(asset);
  if(!photo)continue;
  const right=await comparablePixels(await readNative(photo),sharp);
  let difference=0,subject=0;
  for(let at=0;at<left.length;at+=3){
   if(Math.min(left[at],left[at+1],left[at+2],right[at],right[at+1],right[at+2])>245)continue;
   difference+=Math.abs(left[at]-right[at])+Math.abs(left[at+1]-right[at+1])+Math.abs(left[at+2]-right[at+2]);
   subject++;
  }
  if(subject>=48&&difference/(subject*3*255)<=0.055)return {photo};
 }
 return {issue:'listing-image-did-not-match-an-original'};
}
