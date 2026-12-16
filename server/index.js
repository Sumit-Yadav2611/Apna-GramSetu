import {makePool} from './db.js';
import {migrate} from './migrate.js';
import {makeStore} from './cloudinary-store.js';
import {createApp} from './app.js';
const pool=makePool();
try{
 const app=createApp({pool,store:makeStore(),origin:process.env.PUBLIC_ORIGIN,adminEmail:process.env.GRAMSETU_ADMIN_EMAIL,googleClientId:process.env.GOOGLE_CLIENT_ID,googleClientSecret:process.env.GOOGLE_CLIENT_SECRET,production:process.env.NODE_ENV==='production'});
 await migrate(pool);
 const server=app.listen(Number(process.env.PORT||4000),'0.0.0.0',()=>console.log('GramSetu API is ready'));
 const stop=()=>server.close(()=>pool.end().finally(()=>process.exit(0)));process.on('SIGTERM',stop);process.on('SIGINT',stop);
}catch(e){console.error('Startup failed:',e.message);await pool.end();process.exit(1);}
