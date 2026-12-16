import {createApp} from '../server/app.js';
import {makePool} from '../server/db.js';
import {makeStore} from '../server/cloudinary-store.js';
import {restoreApiUrl} from '../server/vercel-route.js';
let app;
// Lazily initialize once per warm function instance. No secrets are bundled in the frontend.
function getApp(){
 if(!app){
  const pool=makePool();
  try{
   app=createApp({pool,store:makeStore(),origin:process.env.PUBLIC_ORIGIN,adminEmail:process.env.GRAMSETU_ADMIN_EMAIL,googleClientId:process.env.GOOGLE_CLIENT_ID,googleClientSecret:process.env.GOOGLE_CLIENT_SECRET,production:true});
  }catch(e){void pool.end();throw e;}
 }
 return app;
}
export default function handler(req,res){
 try{req.url=restoreApiUrl(req.url);}
 catch{res.statusCode=404;res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({error:'Not found.'}));}
 let instance;
 try{instance=getApp();}
 catch(e){console.error('GramSetu setup incomplete:',e.name);res.statusCode=503;res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({error:'GramSetu is not configured yet. Contact the Panchayat administrator.'}));}
 return instance(req,res);
}
