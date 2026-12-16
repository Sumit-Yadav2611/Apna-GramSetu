import {spawnSync} from 'node:child_process';
import {makePool} from '../server/db.js';
import {migrate} from '../server/migrate.js';
// Avoid initializing production data from a PR/preview. A new project may first deploy
// the frontend; configure its production environment and redeploy to initialize the DB.
if(process.env.VERCEL_ENV==='production'&&process.env.DATABASE_URL){
 const connectionString=process.env.DATABASE_URL_UNPOOLED||process.env.POSTGRES_URL_NON_POOLING||process.env.DATABASE_URL;
 const pool=makePool(connectionString);try{await migrate(pool)}finally{await pool.end()}
}else{console.log('Skipping DB migrations: configure the production DATABASE_URL and redeploy.');}
const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run','build'],{stdio:'inherit'});process.exit(result.status??1);
