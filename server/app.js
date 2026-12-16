import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import {rateLimit} from 'express-rate-limit';
import {dbAdapter} from './db.js';
import {dispatch} from './domain.js';
import {makeAuth} from './auth.js';
import {Readable} from 'node:stream';
export function createApp({pool,store,origin,adminEmail,googleClientId,googleClientSecret,oauthClient,production=false}){
 if(!origin||!adminEmail)throw Error('PUBLIC_ORIGIN and GRAMSETU_ADMIN_EMAIL are required.');
 const canonical=new URL(origin);if(canonical.origin!==origin||canonical.pathname!=='/'||canonical.username||canonical.password||(production&&canonical.protocol!=='https:'))throw Error('PUBLIC_ORIGIN must be an exact HTTPS origin without a trailing slash in production.');
 const app=express();app.disable('x-powered-by');if(production)app.set('trust proxy',1);
 app.use(helmet({contentSecurityPolicy:false,crossOriginResourcePolicy:{policy:'same-origin'}}));
 app.use(cookieParser());app.use('/api', (req,res,next)=>{res.set('Cache-Control','private, no-store');res.set('CDN-Cache-Control','no-store');res.set('Vercel-CDN-Cache-Control','no-store');next()});
 app.use('/api',rateLimit({windowMs:60_000,limit:180,standardHeaders:'draft-8',legacyHeaders:false}));
 const auth=makeAuth({pool,origin,clientId:googleClientId,clientSecret:googleClientSecret,oauthClient});
 const authLimit=rateLimit({windowMs:15*60_000,limit:30,standardHeaders:'draft-8',legacyHeaders:false});
 app.get('/api/auth/google',authLimit,auth.start);app.get('/api/auth/google/callback',authLimit,auth.callback);
 // No CORS is enabled. Browser writes require an exact trusted origin, including logout.
 app.use('/api',(req,res,next)=>{if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==origin)return res.status(403).json({error:'Request origin not allowed.'});next()});
 app.use('/api',express.json({limit:'4mb',strict:true}));
 app.post('/api/auth/logout',auth.logout);
 const env={DB:dbAdapter(pool),BUCKET:store,GRAMSETU_ADMIN_EMAIL:adminEmail};
 app.get('/api/health',async(req,res)=>{await pool.query('SELECT 1 FROM schema_migrations LIMIT 1').catch(async()=>{await pool.query('SELECT 1 FROM users LIMIT 1')});res.json({ok:true})});
 app.use('/api',async(req,res)=>{
  const method=req.method, headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value!==undefined&&!key.toLowerCase().startsWith('oai-'))headers.set(key,Array.isArray(value)?value.join(','):value);
  const request=new Request(origin+req.originalUrl,{method,headers,...(!['GET','HEAD'].includes(method)&&req.body!==undefined?{body:JSON.stringify(req.body)}:{})});
  const response=await dispatch(request,env,await auth.currentUser(req));
  res.status(response.status);response.headers.forEach((value,key)=>res.set(key,value));if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
 });
 app.get('/',(req,res)=>res.type('text').send('GramSetu API. Use the public frontend.'));
 app.use((error,req,res,next)=>{if(res.headersSent)return next(error);const status=error.type==='entity.too.large'?413:error.type==='entity.parse.failed'?400:500;if(status===500)console.error('Server error:',error.code||error.name);res.status(status).json({error:status===413?'Request too large.':status===400?'Invalid request.':'Service temporarily unavailable.'})});
 return app;
}
