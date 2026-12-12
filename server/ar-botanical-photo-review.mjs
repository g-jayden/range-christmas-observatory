import {createHash} from 'node:crypto';
import {arValidSku} from './ar-products.mjs';

const normaliseName=value=>String(value||'').replace(/\s+/g,' ').trim();

async function comparablePixels(bytes,sharp){
 return sharp(bytes).rotate().flatten({background:'white'}).toColourspace('srgb')
  .resize(48,48,{fit:'contain',background:'white'}).removeAlpha().raw().toBuffer();
}

export const arReviewPixels=async(bytes,sharp)=>sharp(bytes).rotate().flatten({background:'white'})
 .toColourspace('srgb').resize(24,24,{fit:'contain',background:'white'}).removeAlpha().raw().toBuffer();

function sameSubject(left,right,threshold,minPixels){
 if(left.length!==right.length)return false;
 let difference=0,subject=0;
 for(let at=0;at<left.length;at+=3){
  if(Math.min(left[at],left[at+1],left[at+2],right[at],right[at+1],right[at+2])>245)continue;
  difference+=Math.abs(left[at]-right[at])+Math.abs(left[at+1]-right[at+1])+Math.abs(left[at+2]-right[at+2]);
  subject++;
 }
 return subject>=minPixels&&difference/(subject*3*255)<=threshold;
}

export async function bindArListingPhotoReview(product,review,{nativeImage,readNative,sharp,fetcher=fetch}){
 if(!arValidSku(product.sku)||normaliseName(product.variantName)!==normaliseName(review.name)||
  !/^[a-f0-9]{64}$/.test(review.listingPhotoSha256||''))return {issue:'changed-official-offer'};
 const url=new URL('https://media.4rgos.it/s/Argos/'+product.sku+'_R_SET/1');
 url.search=new URLSearchParams({maxW:'196',maxH:'196',upscale:'false'});
 const response=await fetcher(url,{signal:AbortSignal.timeout(16000)});
 if(!response.ok||new URL(response.url||url).origin!==url.origin)return {issue:'official-listing-photo-unavailable'};
 const preview=Buffer.from(await response.arrayBuffer());
 if(preview.length>512000)return {issue:'invalid-official-listing-photo'};
 if(createHash('sha256').update(preview).digest('hex')!==review.listingPhotoSha256){
  const expected=Buffer.from(review.listingPhotoPixels||'','base64');
  if(expected.length!==24*24*3||!sameSubject(expected,await arReviewPixels(preview,sharp),0.035,20))
   return {issue:'changed-official-listing-photo'};
 }
 const left=await comparablePixels(preview,sharp);
 for(const asset of product.images){
  const photo=await nativeImage(asset);
  if(!photo)continue;
  const right=await comparablePixels(await readNative(photo),sharp);
  if(sameSubject(left,right,0.055,48))return {photo};
 }
 return {issue:'listing-image-did-not-match-an-original'};
}
