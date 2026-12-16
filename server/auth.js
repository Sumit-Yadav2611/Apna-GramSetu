import {OAuth2Client} from 'google-auth-library';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
export const hash=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(32).toString('base64url');
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
export function makeAuth({pool,origin,clientId,clientSecret,secure=origin.startsWith('https:'),oauthClient}){
 const redirectUri=origin+'/api/auth/google/callback';
 if(!oauthClient&&(!clientId||!clientSecret))throw Error('Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
 const google=oauthClient||new OAuth2Client({clientId,clientSecret,redirectUri});
 const sessionCookie=secure?'__Host-gs_session':'gs_session',stateCookie=secure?'__Host-gs_oauth':'gs_oauth';
 const cookie={httpOnly:true,secure,sameSite:'lax',path:'/'};
 async function currentUser(req){
  const token=req.cookies[sessionCookie];if(typeof token!=='string'||!tokenPattern.test(token))return null;
  const {rows}=await pool.query('SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()',[hash(token)]);return rows[0]??null;
 }
 async function start(req,res){
  const state=random(),nonce=random(),verifier=randomBytes(48).toString('base64url'),challenge=createHash('sha256').update(verifier).digest('base64url');
  await pool.query('DELETE FROM oauth_states WHERE expires_at<=now()');
  await pool.query("INSERT INTO oauth_states(state_hash,verifier,nonce,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",[hash(state),verifier,nonce]);
  res.cookie(stateCookie,state,{...cookie,maxAge:600000});res.set('Cache-Control','no-store');
  // Google OpenID Connect authorization code flow, including PKCE and nonce.
  const authorization=new URL(google.generateAuthUrl({access_type:'online',scope:['openid','email','profile'],state,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'}));
  authorization.searchParams.set('nonce',nonce);res.redirect(303,authorization.toString());
 }
 async function callback(req,res){
  res.set('Cache-Control','no-store');res.clearCookie(stateCookie,cookie);
  try{
   const params=new URL(req.originalUrl,origin).searchParams;const state=params.get('state'),code=params.get('code');if(params.getAll('state').length!==1||params.getAll('code').length!==1)throw Error('invalid OAuth callback');
   if(typeof state!=='string'||!tokenPattern.test(state)||!safeEqual(state,req.cookies[stateCookie])||typeof code!=='string'||code.length>2048)throw Error('invalid OAuth callback');
   const {rows:[flow]}=await pool.query('DELETE FROM oauth_states WHERE state_hash=$1 AND expires_at>now() RETURNING verifier,nonce',[hash(state)]);
   if(!flow)throw Error('expired OAuth state');
   const {tokens}=await google.getToken({code,codeVerifier:flow.verifier,redirect_uri:redirectUri});
   if(!tokens.id_token)throw Error('ID token missing');
   const ticket=await google.verifyIdToken({idToken:tokens.id_token,audience:clientId});const claims=ticket.getPayload();
   if(!claims?.sub||typeof claims.email!=='string'||claims.email_verified!==true||!safeEqual(claims.nonce,flow.nonce))throw Error('identity not verified');
   // Google subject is stable; never trust client-supplied role or identity headers.
   const uid='google:'+claims.sub, email=claims.email.toLowerCase();
   const token=random(),db=await pool.connect();try{
    await db.query('BEGIN');
    await db.query('INSERT INTO users(id,email,name) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,last_login_at=now()',[uid,email,claims.name??null]);
    await db.query('DELETE FROM sessions WHERE expires_at<=now()');
    const prior=req.cookies[sessionCookie];if(typeof prior==='string'&&tokenPattern.test(prior))await db.query('DELETE FROM sessions WHERE token_hash=$1',[hash(prior)]);
    await db.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '7 days')",[hash(token),uid]);
    await db.query('COMMIT');
   }catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
   res.cookie(sessionCookie,token,{...cookie,maxAge:7*86400000});res.redirect(303,origin+'/');
  }catch(e){console.warn('Google sign-in not completed:',e.code||e.name);res.redirect(303,origin+'/?auth=failed');}
 }
 async function logout(req,res){const token=req.cookies[sessionCookie];if(typeof token==='string'&&tokenPattern.test(token))await pool.query('DELETE FROM sessions WHERE token_hash=$1',[hash(token)]);res.clearCookie(sessionCookie,cookie);res.set('Cache-Control','no-store');res.json({ok:true});}
 return {currentUser,start,callback,logout};
}
