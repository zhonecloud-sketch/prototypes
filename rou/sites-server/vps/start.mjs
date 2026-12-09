import {createPool} from './postgres.mjs';
import {migrate} from './migrate.mjs';
import {httpServer} from './app.mjs';

const port=Number(process.env.PORT||8787),host=process.env.HOST||'127.0.0.1';
if(!process.env.FRONTEND_ORIGIN)throw Error('Set FRONTEND_ORIGIN to the frontend origin.');
if(!process.env.DATABASE_URL&&!process.env.PGPASSWORD)throw Error('Set DATABASE_URL or the PostgreSQL connection settings.');
const pool=createPool();pool.on('error',error=>console.error('PostgreSQL pool error:',error.message));
await migrate(pool);
const server=httpServer(pool);
server.listen(port,host,()=>console.log(`Atelier Rust/PostgreSQL API listening on ${host}:${port}`));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  server.close(async()=>{await pool.end();process.exit(0);});
  setTimeout(()=>process.exit(1),15000).unref();
});
