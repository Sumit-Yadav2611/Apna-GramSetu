// Hosted production uses same-origin, authenticated platform sessions.
export const CURRENT_SITE_URL='/';
export const isLegacyOrigin=()=>false;
export function recoveryMessage(error,lang='en'){
 const hi=lang==='hi';
 if(error.code==='MOVED')return hi?'GramSetu का पता बदल गया है। नया लिंक खोलें और फिर साइन इन करें।':'GramSetu has moved. Open the current GramSetu link and sign in again.';
 if(error.code==='AUTH')return hi?'अपने Google खाते से साइन इन करें।':'Sign in with your Google account to continue.';
 if(error.code==='CONNECTION')return hi?'सर्वर से संपर्क नहीं हो सका। नया लिंक खोलें, अपना साइन इन जाँचें और दोबारा भेजने से पहले जाँचें कि रिकॉर्ड प्रकाशित हुआ या नहीं।':'Could not reach the server. Open the current site, check your sign-in, and check your records before retrying.';
 return error.message|| (hi?'अनुरोध पूरा नहीं हो सका।':'The request could not be completed.');
}
const failure=(code,message)=>Object.assign(new Error(message),{code});
export async function api(path,{method='GET',body}={}){
 
 let response;
 try{
  // Never follow an API redirect to another origin or replay a write automatically.
  response=await fetch('/api'+path,{method,credentials:'same-origin',redirect:'error',cache:'no-store',headers:{...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 }catch{throw failure('CONNECTION','Could not reach GramSetu.');}
 if(response.status===401)throw failure('AUTH','Sign in to continue.');
 let data;
 try{data=await response.json()}catch{throw failure('CONNECTION','Could not reach GramSetu.');}
 if(!response.ok)throw new Error(data.error||'Could not connect to GramSetu.');
 return data;
}
