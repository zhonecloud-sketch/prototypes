import pg from 'pg';

// Keep the Rust/SQLite contract used by Sites. This adapter owns the VPS SQL
// dialect; game rules, wallet revision checks and API formats stay in Rust.
const replacements = new Map([
  ["json_extract(p.profile,'$.game.wager.settled')", "((p.profile::jsonb #>> '{game,wager,settled}')::boolean)::integer"],
  ["json_extract(p.profile,'$.game.wager.roundId')", "(p.profile::jsonb #>> '{game,wager,roundId}')::bigint"],
  ["json_array_length(json_extract(p.profile,'$.game.wager.bets'))", "jsonb_array_length(p.profile::jsonb #> '{game,wager,bets}')"],
  ["json_extract(value,'$.maxRooms')", "(value::jsonb ->> 'maxRooms')::bigint"],
  ["json_set(runtime_state.value,'$.maxRooms',json(?))", "jsonb_set(runtime_state.value::jsonb,'{maxRooms}',?::jsonb)::text"],
  ["json_extract(g.record,'$.settledAt')", "(g.record::jsonb ->> 'settledAt')::bigint"],
  ["json_extract(g.record,'$.roomId')", "(g.record::jsonb ->> 'roomId')::bigint"],
  ["json_extract(g.record,'$.net')", "(g.record::jsonb ->> 'net')::bigint"],
]);

export function postgresSql(source) {
  let sql=source;
  // Replace the array expression before its nested scalar expressions.
  for(const [from,to] of [...replacements].sort((a,b)=>b[0].length-a[0].length))sql=sql.replaceAll(from,to);
  sql=sql.replace(/\browid\b/g,'record_seq').replace(/\bAS roomId\b/g,'AS "roomId"').replace(/\bORDER BY roomId\b/g,'ORDER BY "roomId"')
    .replace('6*min(','6*least(').replace('SET count=count+1','SET count=limits.count+1');
  const ignore=sql.includes('INSERT OR IGNORE INTO ');
  sql=sql.replace('INSERT OR IGNORE INTO ','INSERT INTO ');
  if(ignore)sql+=' ON CONFLICT DO NOTHING';
  if(/\bjson_extract\s*\(|\bjson_array_length\s*\(|\bINSERT OR\b/i.test(sql))throw Error('Add an explicit PostgreSQL translation for this new SQLite query.');
  // Bind values separately. Question marks inside SQL string literals are text.
  let parameter=0,quote='',result='';
  for(let i=0;i<sql.length;i++){
    const ch=sql[i];
    if(quote){result+=ch;if(ch===quote){if(sql[i+1]===quote)result+=sql[++i];else quote='';}}
    else if(ch==="'"||ch==='"'){quote=ch;result+=ch;}
    else result+=ch==='?'?'$'+(++parameter):ch;
  }
  return result;
}

const integer=value=>{
  const n=Number(value);
  if(!Number.isSafeInteger(n))throw Error('Database integer exceeds the supported safe range.');
  return n;
};
export function createPool(env=process.env) {
  return new pg.Pool({
    ...(env.DATABASE_URL?{connectionString:env.DATABASE_URL}:{}),
    max:Number(env.DB_POOL_SIZE||20),connectionTimeoutMillis:15000,
    idleTimeoutMillis:30000,statement_timeout:15000,
    types:{getTypeParser(oid,format){return oid===20?integer:pg.types.getTypeParser(oid,format);}},
  });
}

export function database(client) {
  function prepare(source){return {bind(...values){return statement(source,values);}};}
  function statement(source,values){
    const query=()=>client.query(postgresSql(source),values);
    return {source,values,
      async first(){return (await query()).rows[0]??null;},
      async all(){return {results:(await query()).rows};},
      async run(){return {meta:{changes:(await query()).rowCount}};},
    };
  }
  return {prepare,async batch(statements){
    // Lock the affected wallet before evaluating revision-guarded inserts.
    // READ COMMITTED then sees the latest revision after a lock wait, without
    // unrelated players causing PostgreSQL predicate-lock serialization errors.
    for(let attempt=0;attempt<5;attempt++){
      await client.query('BEGIN');
      try{
        const wallets=[...new Set(statements.filter(s=>/^UPDATE players .*WHERE id=\? AND revision=\?$/.test(s.source)).map(s=>s.values.at(-2)))].sort();
        if(wallets.length)await client.query('SELECT id FROM players WHERE id=ANY($1::text[]) ORDER BY id FOR UPDATE',[wallets]);
        const results=[];
        for(const s of statements)results.push(await s.run());
        await client.query('COMMIT');return results;
      }catch(error){
        await client.query('ROLLBACK');
        if(!['40001','40P01'].includes(error.code)||attempt===4)throw error;
      }
    }
  }};
}

export async function withDatabase(pool,action,callback) {
  const client=await pool.connect();
  const admission=['room-join','room-leave','admin-capacity'].includes(action);
  let locked=false,broken=false;
  try{
    // A shared database lock makes simultaneous joins claim different free
    // seats across multiple API processes, as SQLite's single writer did.
    if(admission){await client.query('SELECT pg_advisory_lock(73102026)');locked=true;}
    return await callback(database(client));
  }finally{
    if(locked)try{await client.query('SELECT pg_advisory_unlock(73102026)');}catch{broken=true;}
    client.release(broken);
  }
}
