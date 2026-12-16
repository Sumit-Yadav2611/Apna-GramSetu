import pg from 'pg';
// All SQL templates are developer-authored; parameters remain bound to PostgreSQL.
export function dbAdapter(client, pool=client){
 const api={prepare(sql){let params=[];let i=0;const query=sql.replace(/\?/g,()=>'$'+(++i));return {bind(...v){params=v;return this},async first(){return (await client.query(query,params)).rows[0]??null},async all(){return {results:(await client.query(query,params)).rows}},async run(){const r=await client.query(query,params);return {meta:{changes:r.rowCount}}}}},async transaction(fn){const conn=await pool.connect();try{await conn.query('BEGIN');const result=await fn(dbAdapter(conn,pool));await conn.query('COMMIT');return result}catch(e){await conn.query('ROLLBACK');throw e}finally{conn.release()}}};return api;
}
export function makePool(connectionString=process.env.DATABASE_URL){if(!connectionString)throw Error('DATABASE_URL is required');const pool=new pg.Pool({connectionString,max:3,connectionTimeoutMillis:10000,idleTimeoutMillis:5000,allowExitOnIdle:true});pool.on('error',e=>console.warn('Idle DB connection closed:',e.code||e.name));return pool;}
