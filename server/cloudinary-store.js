import {v2 as cloudinary} from 'cloudinary';
export function makeStore(){
 const {CLOUDINARY_CLOUD_NAME:cloud_name,CLOUDINARY_API_KEY:api_key,CLOUDINARY_API_SECRET:api_secret}=process.env;
 if(!cloud_name||!api_key||!api_secret)throw Error('Configure all Cloudinary credentials.');
 cloudinary.config({cloud_name,api_key,api_secret,secure:true});
 const id=key=>'gramsetu/'+key.replace(/\.(jpeg|png|webp)$/,'');
 const format=key=>key.endsWith('.jpeg')?'jpg':key.split('.').at(-1);
 return {
  async put(key,bytes,{httpMetadata}){const mime=httpMetadata.contentType;await cloudinary.uploader.upload(`data:${mime};base64,${Buffer.from(bytes).toString('base64')}`,{public_id:id(key),resource_type:'image',type:'authenticated',format:format(key),overwrite:false,unique_filename:false,transformation:{width:1600,height:1600,crop:'limit',quality:'auto'}})},
  async get(key){const url=cloudinary.url(id(key),{resource_type:'image',type:'authenticated',format:format(key),sign_url:true,secure:true});const result=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});if(result.status===404)return null;if(!result.ok)throw Error('Image service temporarily unavailable');return {body:result.body,httpMetadata:{contentType:format(key)==='jpg'?'image/jpeg':'image/'+format(key)}}},
  async delete(key){await cloudinary.uploader.destroy(id(key),{resource_type:'image',type:'authenticated',invalidate:true});}
 };
}
