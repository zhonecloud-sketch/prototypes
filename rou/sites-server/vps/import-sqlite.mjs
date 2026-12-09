import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createPool} from './postgres.mjs';
import {migrate} from './migrate.mjs';

const tables=['players','challenges','limits','sessions','frontend_access','game_records','room_rounds','room_seats','operator_audit','rng_datasets','rng_chunks','runtime_state','tester_invites'];
export async function importSqlite(pool,sqlite){
  await migrate(pool);
  const client=await pool.connect(),counts={};
  try{
    await client.query('BEGIN');
    // The write lock also prevents a concurrent API from inserting a player
    // between the empty-database check and the imported rows.
    await client.query('LOCK TABLE '+tables.join(',')+' IN ACCESS EXCLUSIVE MODE');
    for(const table of tables)if(Number((await client.query('SELECT count(*) AS n FROM '+table)).rows[0].n))throw Error('Import requires an empty application database: '+table);
    for(const table of tables){
      const exists=sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if(!exists){counts[table]=0;continue;}
      const rows=sqlite.prepare('SELECT '+(table==='game_records'?'rowid AS record_seq,':'')+'* FROM '+table).all();
      for(const row of rows){
        const columns=Object.keys(row);
        await client.query('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map((_,i)=>'$'+(i+1)).join(',')+')',Object.values(row));
      }
      counts[table]=rows.length;
    }
    await client.query("SELECT setval(pg_get_serial_sequence('game_records','record_seq'), greatest(coalesce((SELECT max(record_seq) FROM game_records),0),1), EXISTS(SELECT 1 FROM game_records))");
    await client.query('COMMIT');return counts;
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const input=process.argv[2];if(!input)throw Error('Usage: node import-sqlite.mjs exported.sqlite | exported.sql');
  const sql=input.endsWith('.sql'),sqlite=new DatabaseSync(sql?':memory:':input,{readOnly:!sql});
  const pool=createPool();
  try{if(sql)sqlite.exec(readFileSync(input,'utf8'));console.log(JSON.stringify(await importSqlite(pool,sqlite),null,2));}finally{sqlite.close();await pool.end();}
}
