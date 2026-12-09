import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createPool} from './postgres.mjs';

export async function migrate(pool){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(73102027)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for(const name of (await readdir(new URL('./migrations/',import.meta.url))).filter(n=>n.endsWith('.sql')).sort()){
      const sql=await readFile(new URL('./migrations/'+name,import.meta.url),'utf8');
      const sha256=createHash('sha256').update(sql).digest('hex');
      const previous=(await client.query('SELECT sha256 FROM schema_migrations WHERE name=$1',[name])).rows[0];
      if(previous){if(previous.sha256!==sha256)throw Error('Applied migration changed: '+name+'. Add a new migration instead.');continue;}
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name,sha256) VALUES ($1,$2)',[name,sha256]);
    }
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const pool=createPool();try{await migrate(pool);console.log('PostgreSQL migrations are current.');}finally{await pool.end();}
}
