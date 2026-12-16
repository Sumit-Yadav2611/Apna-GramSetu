import {readFile,readdir} from 'node:fs/promises';
import { makePool } from './db.js';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export async function migrate(pool){
 const db=await pool.connect();try{
  await db.query('BEGIN');
  // Transaction-scoped lock works with a transaction-pooling connection as well.
  await db.query('SELECT pg_advisory_xact_lock(513034571)');
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const dir=fileURLToPath(new URL('./migrations/',import.meta.url));
  for(const name of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort()){
   if((await db.query('SELECT 1 FROM schema_migrations WHERE name=$1',[name])).rowCount)continue;
   await db.query(await readFile(path.join(dir,name),'utf8'));await db.query('INSERT INTO schema_migrations(name) VALUES($1)',[name]);console.log('Applied migration:',name);
  }
  await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');throw e}finally{db.release();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const p=makePool(process.env.DATABASE_URL_UNPOOLED||process.env.DATABASE_URL);try{await migrate(p)}finally{await p.end()}}
