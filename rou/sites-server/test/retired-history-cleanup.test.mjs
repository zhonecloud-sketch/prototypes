import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';

test('retired-history cleanup preserves current replay wagers, wallets, profiles and immutable draws',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('PRAGMA foreign_keys=ON');
    const migration='0004_prune-retired-wager-history.sql',directory=new URL('../drizzle/',import.meta.url);
    for(const file of readdirSync(directory).filter(name=>name.endsWith('.sql')&&name!==migration).sort())db.exec(readFileSync(new URL(file,directory),'utf8'));
    for(const id of ['one','two'])db.prepare('INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)').run(id,id+'@example.test',id,id,'test-only',1,1,12345,JSON.stringify({epoch:'current',game:{net:500},items:['owned']}));
    const sources=[undefined,null,'','legacy','server-rng','replay:current','replay:previous'];
    for(const player of ['one','two'])for(const epoch of ['archived','current'])for(const [i,sourceId] of sources.entries())db.prepare('INSERT INTO game_records (id,player_id,epoch,record) VALUES (?,?,?,?)').run(player+epoch+i,player,epoch,JSON.stringify({roundId:i,sourceId,stake:25,returned:0}));
    db.prepare('INSERT INTO room_rounds (id,number,source_id,draw_key) VALUES (1,17,?,?)').run('server-rng','server:1:1');
    const players=db.prepare('SELECT * FROM players ORDER BY id').all(),draws=db.prepare('SELECT * FROM room_rounds').all();
    db.exec(readFileSync(new URL(migration,directory),'utf8'));
    const rows=db.prepare('SELECT record FROM game_records').all();
    assert.equal(rows.length,8);assert.ok(rows.every(row=>JSON.parse(row.record).sourceId.startsWith('replay:')));
    assert.deepEqual(db.prepare('SELECT * FROM players ORDER BY id').all(),players);
    assert.deepEqual(db.prepare('SELECT * FROM room_rounds').all(),draws);
    const audit=JSON.parse(db.prepare("SELECT value FROM runtime_state WHERE key='retired-history-cleanup-20261023'").get().value);
    assert.equal(audit.unknownSourceBefore,16);assert.equal(audit.serverRngBefore,4);assert.equal(audit.retiredRemaining,0);
    assert.equal(audit.currentReplayBefore,audit.currentReplayAfter);assert.equal(audit.balanceBefore,audit.balanceAfter);assert.equal(audit.status,'complete');
    assert.equal(db.prepare("SELECT count(*) AS n FROM operator_audit WHERE action='prune-retired-wager-history'").get().n,1);
  }finally{db.close();}
});
