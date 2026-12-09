// Owner-enabled, expiring controls for labelled production simulations.
// Ordinary game requests still use their normal sessions and wallet guards.
use crate::{model::*, service::App};
use serde_json::{Value, json};

impl App {
    async fn performance_capacity(&self, rooms: i64) -> R<()> {
        let mut state = self.runtime().await?;
        state["maxRooms"] = json!(rooms);
        // D1 binds JS numbers as REAL. Parse JSON text so an integer room
        // allowance cannot become 100.0 and fail Rust's integer validation.
        self.run("INSERT INTO runtime_state (key,value) VALUES ('room',?) ON CONFLICT(key) DO UPDATE SET value=json_set(runtime_state.value,'$.maxRooms',json(?))",json!([state.to_string(),rooms.to_string()])).await?;
        Ok(())
    }
    pub async fn performance_control(&self) -> R<Value> {
        let hash = self.config("PERF_TEST_KEY_HASH");
        let until = self.config("PERF_TEST_UNTIL").parse::<i64>().unwrap_or(0);
        let key = self.header("authorization").strip_prefix("Bearer ").unwrap_or("");
        if hash.len()!=64 || key.len()!=64 || until<=self.now()
            || until>self.now()+DAY || !equal(&digest(key),hash) {
            return Err(Fault::new(403,"Performance controls are disabled or access has expired."));
        }
        let run = text(&self.body,"run");
        if !regex::Regex::new("^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$").unwrap().is_match(run) {
            return fail("Use a new UUID for the performance run.");
        }
        let prefix = format!("perf-{run}-");
        let operation = text(&self.body,"operation");
        let existing = self.first("SELECT value FROM runtime_state WHERE key='performance'",json!([])).await?;
        let saved: Value = if existing.is_null(){Value::Null}else{
            serde_json::from_str(text(&existing,"value")).map_err(|_|Fault::new(500,"Invalid performance run."))?
        };
        if operation=="start" {
            if !saved.is_null() {
                return if saved["run"]==run {Ok(saved)}else{Err(Fault::new(409,"Another simulation needs to finish or be cleaned up first."))};
            }
            let runtime = self.runtime().await?;
            if runtime["running"]!=true {return fail("Multiplayer must already be running before a simulation.");}
            if !integer(&self.body["maxRooms"],1,self.room_ceiling()) {return fail("Simulation room count exceeds this server's allowance.");}
            let state = json!({"run":run,"previousRooms":runtime["maxRooms"],"maxRooms":self.body["maxRooms"],"createdAt":self.now(),"until":until});
            if self.first("INSERT INTO runtime_state (key,value) VALUES ('performance',?) ON CONFLICT(key) DO NOTHING RETURNING key",json!([state.to_string()])).await?.is_null() {
                return Err(Fault::new(409,"Another simulation started at the same time."));
            }
            self.performance_capacity(num(&state,"maxRooms")).await?;
            return Ok(state);
        }
        if saved["run"]!=run {return Err(Fault::new(404,"Performance run not found."));}
        if operation=="finish" {
            let remaining = num(&self.first("SELECT count(*) AS n FROM players WHERE id LIKE ?",json!([format!("{prefix}%")])).await?,"n");
            if remaining!=0 {return fail("Remove this run's simulation accounts before finishing.");}
            let runtime = self.runtime().await?;
            let occupied = num(&self.first("SELECT count(*) AS n FROM room_seats WHERE seat>? AND last_seen>?",json!([num(&saved,"previousRooms")*6,self.time()-15000])).await?,"n");
            let restore = runtime["maxRooms"]==saved["maxRooms"] && occupied==0;
            if restore {self.performance_capacity(num(&saved,"previousRooms")).await?;}
            self.run("DELETE FROM runtime_state WHERE key='performance'",json!([])).await?;
            return Ok(json!({"finished":true,"capacityRestored":restore,"previousRooms":saved["previousRooms"]}));
        }
        let offset=num(&self.body,"offset");
        let count=num(&self.body,"count");
        if !integer(&self.body["offset"],0,599) || !integer(&self.body["count"],1,10) || offset+count>600 {
            return fail("Use batches of at most ten simulation players, within 600 players.");
        }
        let lower=format!("{prefix}{offset:04}");
        let upper=format!("{prefix}{:04}",offset+count);
        if operation=="seed" {
            let mut statements=vec![];
            let mut clients=vec![];
            for i in offset..offset+count {
                let id=format!("{prefix}{i:04}");
                let email=format!("{id}@example.test");
                let name=format!("Perf_{}_{i}",&run[..8]);
                let token=self.random(32);
                let client=self.uuid();
                let mut p=profile(self.time(),self.uuid());
                p["simulationRun"]=json!(run);
                statements.push(Self::statement("INSERT OR IGNORE INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)",json!([id,email,name,name.to_lowercase(),"simulation-login-disabled",self.now(),self.now(),10000,p.to_string()])));
                statements.push(Self::statement("INSERT INTO sessions (hash,player_id,visitor,created_at,expires_at) VALUES (?,?,?,?,?)",json!([digest(&token),id,format!("browser:{client}"),self.now(),until])));
                clients.push(json!({"id":id,"clientId":client,"token":token,"balance":10000}));
            }
            self.batch(json!(statements)).await?;
            return Ok(json!({"clients":clients}));
        }
        let players=self.rows("SELECT id,balance,profile FROM players WHERE id>=? AND id<? ORDER BY id",json!([lower,upper])).await?;
        if players.as_array().unwrap().iter().any(|p| Self::player_profile(p).map(|p|p["simulationRun"]!=run).unwrap_or(true)) {
            return Err(Fault::new(409,"Only this run's labelled simulation accounts may be accessed."));
        }
        if operation=="inspect" {
            let records=self.rows("SELECT player_id,record FROM game_records WHERE player_id>=? AND player_id<? ORDER BY player_id,id",json!([lower,upper])).await?;
            return Ok(json!({"players":players,"records":records}));
        }
        if operation=="recover" {
            if count>3 {return fail("Recover at most three simulation players per request.");}
            let mut pending=0;
            for p in players.as_array().unwrap() {
                self.settle(text(p,"id")).await?;
                let p=Self::player_profile(&self.player(text(p,"id")).await?)?;
                if p["game"]["wager"]["settled"]==false {pending+=1;}
            }
            return Ok(json!({"pending":pending}));
        }
        if operation=="purge" {
            for p in players.as_array().unwrap() {
                let p=Self::player_profile(p)?;
                let w=&p["game"]["wager"];
                if !w.is_null() && w["settled"]!=true && w["bets"].as_array().is_some_and(|b|!b.is_empty()) {
                    return Err(Fault::new(409,"A simulation wager still needs normal settlement before cleanup."));
                }
            }
            self.run("DELETE FROM players WHERE id>=? AND id<?",json!([lower,upper])).await?;
            return Ok(json!({"removed":players.as_array().unwrap().len()}));
        }
        fail("Unknown performance operation.")
    }
}
