use crate::{model::*, service::App};
use serde_json::{Value, json};
impl App {
    async fn audit(&self, actor: &str, action: &str, target: &str) -> R<()> {
        self.run(
            "INSERT INTO operator_audit (id,actor,action,target,created_at) VALUES (?,?,?,?,?)",
            json!([self.uuid(), actor, action, target, self.time()]),
        )
        .await?;
        Ok(())
    }
    fn audit_sql(&self, actor: &str, action: &str, target: &str) -> Value {
        Self::statement(
            "INSERT INTO operator_audit (id,actor,action,target,created_at) VALUES (?,?,?,?,?)",
            json!([self.uuid(), actor, action, target, self.time()]),
        )
    }
    async fn stopped(&self) -> R<()> {
        if self.runtime().await?["running"] == true {
            return fail("Stop multiplayer before changing users or RNG data.");
        }
        Ok(())
    }
    pub async fn admin(&self, actor: &Value) -> R<Value> {
        let email = text(actor, "email");
        let hash = self.config("ADMIN_KEY_HASH");
        if !self
            .config("ADMIN_EMAILS")
            .to_lowercase()
            .split(',')
            .any(|s| s.trim() == email)
            || !regex::Regex::new("^[a-f0-9]{64}$").unwrap().is_match(hash)
            || !equal(&digest(self.header("x-atelier-admin")), hash)
        {
            return Err(Fault::new(
                403,
                "Operator access denied. Use an authorised account and the private operator key.",
            ));
        }
        match self.action.as_str() {
            "admin-analytics" => self.analytics(text(actor, "id")).await,
            "admin-status" => Ok(
                json!({"runtime":self.runtime().await?,"users":self.first("SELECT count(*) AS n FROM players",json!([])).await?["n"],"rooms":self.rows("SELECT (seat-1)/6+1 AS roomId,count(*) AS players FROM room_seats WHERE last_seen>? GROUP BY (seat-1)/6 ORDER BY roomId",json!([self.time()-15000])).await?,"seats":self.rows("SELECT (s.seat-1)/6+1 AS roomId,(s.seat-1)%6+1 AS seat,p.username,s.last_seen FROM room_seats s JOIN players p ON p.id=s.player_id WHERE s.last_seen>?",json!([self.time()-15000])).await?,"datasets":self.rows("SELECT * FROM rng_datasets ORDER BY created_at DESC",json!([])).await?,"audit":self.rows("SELECT * FROM operator_audit ORDER BY created_at DESC LIMIT 30",json!([])).await?}),
            ),
            "admin-capacity" => {
                if !integer(&self.body["maxRooms"], 1, self.room_ceiling()) {
                    return fail(
                        "Choose a room limit within this server's configured capacity allowance.",
                    );
                }
                let mut state = self.runtime().await?;
                state["maxRooms"] = self.body["maxRooms"].clone();
                let saved=self.first("INSERT INTO runtime_state (key,value) SELECT 'room',? WHERE NOT EXISTS (SELECT 1 FROM room_seats WHERE seat>? AND (last_seen>? OR EXISTS (SELECT 1 FROM players p WHERE p.id=room_seats.player_id AND json_extract(p.profile,'$.game.wager.settled')=0 AND json_array_length(json_extract(p.profile,'$.game.wager.bets'))>0 AND json_extract(p.profile,'$.game.wager.roundId')*30000+27000>?))) ON CONFLICT(key) DO UPDATE SET value=excluded.value RETURNING key",json!([state.to_string(),num(&state,"maxRooms")*6,self.time()-15000,self.time()])).await?;
                if saved.is_null() {
                    return Err(Fault::new(
                        409,
                        "Rooms above that limit still have players or accepted wagers. Wait for them to empty before lowering the limit.",
                    ));
                }
                self.audit(
                    email,
                    "set-room-limit",
                    &num(&state, "maxRooms").to_string(),
                )
                .await?;
                Ok(json!({"runtime":state}))
            }
            "admin-server" => {
                let command = text(&self.body, "command");
                if !["start", "stop"].contains(&command) {
                    return fail("Choose Start or Stop.");
                }
                let mut state = self.runtime().await?;
                state["running"] = json!(command == "start");
                state["changedAt"] = json!(self.time());
                state["changedBy"] = json!(email);
                self.write_runtime(&state).await?;
                self.audit(email, command, "multiplayer").await?;
                Ok(json!({"runtime":state}))
            }
            "admin-users" => {
                let offset = if integer(&self.body["offset"], 0, 10000000) {
                    num(&self.body, "offset")
                } else {
                    0
                };
                let search: String = text(&self.body, "search").chars().take(100).collect();
                let pattern = format!(
                    "%{}%",
                    search
                        .replace('\\', "\\\\")
                        .replace('%', "\\%")
                        .replace('_', "\\_")
                );
                let rows=self.rows("SELECT id,email,username,balance,profile,revision,created_at FROM players WHERE email LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' ORDER BY created_at,id LIMIT 51 OFFSET ?",json!([pattern,pattern,offset])).await?;
                let mut users = vec![];
                for p in rows.as_array().unwrap().iter().take(50) {
                    let profile = Self::player_profile(p)?;
                    users.push(json!({"id":p["id"],"email":p["email"],"username":p["username"],"balance":p["balance"],"wealth":wealth(&profile,num(p,"balance"))?,"revision":p["revision"],"createdAt":p["created_at"],"resetAt":profile["resetAt"]}));
                }
                Ok(json!({"users":users,"hasMore":rows.as_array().unwrap().len()>50}))
            }
            "admin-user" => self.admin_user(actor).await,
            "admin-rng-read" => {
                let d = self
                    .first(
                        "SELECT * FROM rng_datasets WHERE id=?",
                        json!([text(&self.body, "id")]),
                    )
                    .await?;
                if d.is_null() {
                    return Err(Fault::new(404, "RNG database not found."));
                }
                let index = if integer(
                    &self.body["chunkIndex"],
                    0,
                    (num(&d, "count") + CHUNK - 1) / CHUNK - 1,
                ) {
                    num(&self.body, "chunkIndex")
                } else {
                    0
                };
                let chunk = self
                    .first(
                        "SELECT numbers FROM rng_chunks WHERE dataset_id=? AND chunk_index=?",
                        json!([d["id"], index]),
                    )
                    .await?;
                let numbers: Value = if chunk.is_null() {
                    json!([])
                } else {
                    serde_json::from_str(text(&chunk, "numbers")).unwrap()
                };
                Ok(json!({"dataset":d,"chunkIndex":index,"chunkSize":CHUNK,"numbers":numbers}))
            }
            "admin-rng" => self.admin_rng(email).await,
            _ => Err(Fault::new(404, "Unknown operator action.")),
        }
    }
    async fn admin_user(&self, actor: &Value) -> R<Value> {
        self.stopped().await?;
        let operation = text(&self.body, "operation");
        let actor_email = text(actor, "email");
        if operation == "add" {
            if self.config("ACCOUNT_MODE") != "test" {
                return fail("Developer-created accounts are available only in test mode.");
            }
            let email = email(text(&self.body, "email"))?;
            let username = username(text(&self.body, "username"))?;
            let id = self.uuid();
            let password = self.random(12);
            let invite = self.random(32);
            let profile = profile(self.time(), self.uuid());
            if !self
                .first(
                    "SELECT id FROM players WHERE email=? OR username_key=?",
                    json!([email, username.to_lowercase()]),
                )
                .await?
                .is_null()
            {
                return fail("That email or username already exists.");
            }
            let hash = self.hash_password(&password).await?;
            self.batch(json!([Self::statement("INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)",json!([id,email,username,username.to_lowercase(),hash,self.time(),self.time(),10000,profile.to_string()])),Self::statement("INSERT INTO tester_invites (email,hash) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET hash=excluded.hash",json!([email,digest(&invite)])),self.audit_sql(actor_email,"add-test-player",&id)])).await?;
            return Ok(
                json!({"message":"Test player created. Deliver these private credentials only to this tester. No email was sent.","credentials":{"email":email,"password":password,"invite":invite}}),
            );
        }
        self.settle(text(&self.body, "id")).await?;
        let p = self.player(text(&self.body, "id")).await?;
        if p.is_null() {
            return Err(Fault::new(404, "Player not found."));
        }
        let id = text(&p, "id");
        let mut next = Self::player_profile(&p)?;
        let w = &next["game"]["wager"];
        if !w.is_null()
            && w["settled"] != true
            && w["bets"].as_array().is_some_and(|a| !a.is_empty())
        {
            return fail(
                "This player has an accepted wager. Wait for settlement before changing the account.",
            );
        }
        if operation == "invite" {
            let invite = self.random(32);
            self.batch(json!([Self::statement("INSERT INTO tester_invites (email,hash) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET hash=excluded.hash",json!([p["email"],digest(&invite)])),Self::statement("DELETE FROM frontend_access WHERE email=?",json!([p["email"]])),self.audit_sql(actor_email,"replace-test-invitation",id)])).await?;
            return Ok(
                json!({"message":"Previous invitation connections are revoked. Keep this replacement private.","credentials":{"email":p["email"],"invite":invite}}),
            );
        }
        if operation == "delete" {
            if p["id"] == actor["id"] {
                return fail("You cannot delete the account currently operating this page.");
            }
            if self.body["confirmation"] != p["username"] {
                return fail("Type the exact username to confirm deletion.");
            }
            self.batch(json!([
                Self::statement("DELETE FROM challenges WHERE email=?", json!([p["email"]])),
                Self::statement(
                    "DELETE FROM frontend_access WHERE email=?",
                    json!([p["email"]])
                ),
                Self::statement(
                    "DELETE FROM tester_invites WHERE email=?",
                    json!([p["email"]])
                ),
                Self::statement("DELETE FROM players WHERE id=?", json!([id])),
                self.audit_sql(actor_email, "delete-player", id)
            ]))
            .await?;
            return Ok(json!({"message":"Player and associated records deleted."}));
        }
        let (mut balance, mut name) = (num(&p, "balance"), text(&p, "username").to_string());
        if operation == "edit" {
            if self.body["revision"] != p["revision"] {
                return Err(Fault::new(
                    409,
                    "The player changed. Refresh before saving.",
                ));
            }
            name = username(text(&self.body, "username"))?;
            if !integer(&self.body["balance"], 0, MAX) {
                return fail("Enter a non-negative whole-chip balance.");
            }
            balance = num(&self.body, "balance");
            wealth(&next, balance)?;
        } else if ["reset-records", "reset-player"].contains(&operation) {
            if self.body["confirmation"] != p["username"] {
                return fail("Type the exact username to confirm the reset.");
            }
            if operation == "reset-player" {
                next = profile(self.time(), self.uuid());
                balance = 10000;
            } else {
                next["epoch"] = json!(self.uuid());
                next["resetAt"] = json!(self.time());
                if !next["game"].is_null() {
                    next["game"]["net"] = json!(0);
                    next["game"]["recent"] = json!([]);
                    next["game"]["lastBets"] = json!([]);
                    next["game"]["wager"] = Value::Null;
                }
            }
        } else {
            return fail("Unknown user operation.");
        }
        let updated=self.batch(json!([Self::statement("INSERT INTO operator_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM players WHERE id=? AND revision=?)",json!([self.uuid(),actor_email,operation,id,self.time(),id,p["revision"]])),Self::statement("UPDATE players SET username=?,username_key=?,balance=?,profile=?,revision=revision+1 WHERE id=? AND revision=?",json!([name,name.to_lowercase(),balance,next.to_string(),id,p["revision"]]))])).await?;
        if num(&updated[1]["meta"], "changes") == 0 {
            return Err(Fault::new(
                409,
                "The player changed. Refresh before saving.",
            ));
        }
        Ok(
            json!({"message":if operation=="reset-records"{"Current analysis record restarted; wealth preserved."}else{"Player updated."}}),
        )
    }
    async fn admin_rng(&self, actor: &str) -> R<Value> {
        self.stopped().await?;
        let state = self.runtime().await?;
        let op = text(&self.body, "operation");
        if op == "create" {
            if !integer(&self.body["count"], 1, 2000000) {
                return fail("Import between 1 and 2,000,000 numbers.");
            }
            let name: String = text(&self.body, "name").trim().chars().take(120).collect();
            if name.is_empty() {
                return fail("Give this database a name.");
            }
            let id = self.uuid();
            self.run(
                "INSERT INTO rng_datasets (id,name,count,ready,created_at) VALUES (?,?,?,0,?)",
                json!([id, name, self.body["count"], self.time()]),
            )
            .await?;
            self.audit(actor, "create-rng", &id).await?;
            return Ok(json!({"id":id,"chunkSize":CHUNK}));
        }
        if op == "source" {
            return fail(
                "Multiplayer is pinned to 2m-rng.txt on its weekly calendar. Imported databases cannot replace or rewind this stream.",
            );
        }
        let d = self
            .first(
                "SELECT * FROM rng_datasets WHERE id=?",
                json!([text(&self.body, "id")]),
            )
            .await?;
        if d.is_null() {
            return Err(Fault::new(404, "RNG database not found."));
        }
        let id = text(&d, "id");
        let count = num(&d, "count");
        if op == "chunk" {
            if num(&d, "ready") != 0 {
                return fail("A completed import cannot accept upload chunks.");
            }
            let index = num(&self.body, "chunkIndex");
            let ns = self.body["numbers"].as_array();
            if !integer(&self.body["chunkIndex"], 0, (count + CHUNK - 1) / CHUNK - 1)
                || ns.is_none()
                || ns.unwrap().len() as i64 != (count - index * CHUNK).min(CHUNK)
                || ns.unwrap().iter().any(|v| !integer(v, 0, 36))
            {
                return fail(
                    "Invalid RNG chunk. Every result must be a whole number from 0 to 36.",
                );
            }
            self.run("INSERT INTO rng_chunks (dataset_id,chunk_index,count,numbers) VALUES (?,?,?,?) ON CONFLICT(dataset_id,chunk_index) DO UPDATE SET count=excluded.count,numbers=excluded.numbers",json!([id,index,ns.unwrap().len(),self.body["numbers"].to_string()])).await?;
            return Ok(json!({"uploaded":index*CHUNK+ns.unwrap().len()as i64,"total":count}));
        }
        if op == "finish" {
            let totals=self.first("SELECT count(*) AS chunks,sum(count) AS total FROM rng_chunks WHERE dataset_id=?",json!([id])).await?;
            if num(&totals, "chunks") != (count + CHUNK - 1) / CHUNK
                || num(&totals, "total") != count
            {
                return fail("Upload is incomplete. Remove this draft and import the file again.");
            }
            self.run("UPDATE rng_datasets SET ready=1 WHERE id=?", json!([id]))
                .await?;
            self.audit(actor, "finish-rng", id).await?;
            return Ok(json!({"message":"RNG database imported."}));
        }
        if op == "rename" {
            let name: String = text(&self.body, "name").trim().chars().take(120).collect();
            if name.is_empty() {
                return fail("Enter a name.");
            }
            self.run(
                "UPDATE rng_datasets SET name=? WHERE id=?",
                json!([name, id]),
            )
            .await?;
        } else if op == "edit" {
            if num(&d, "ready") == 0
                || !integer(&self.body["index"], 0, count - 1)
                || !integer(&self.body["number"], 0, 36)
            {
                return fail("Enter a valid record number and roulette result.");
            }
            if state["datasetId"] == d["id"] {
                return fail("Select server RNG before editing this database.");
            }
            let index = num(&self.body, "index");
            let chunk = self
                .first(
                    "SELECT numbers FROM rng_chunks WHERE dataset_id=? AND chunk_index=?",
                    json!([id, index / CHUNK]),
                )
                .await?;
            let mut ns: Value = serde_json::from_str(text(&chunk, "numbers")).unwrap();
            ns[(index % CHUNK) as usize] = self.body["number"].clone();
            self.run(
                "UPDATE rng_chunks SET numbers=? WHERE dataset_id=? AND chunk_index=?",
                json!([ns.to_string(), id, index / CHUNK]),
            )
            .await?;
        } else if op == "delete" {
            if state["datasetId"] == d["id"] {
                return fail("Select server RNG before deleting the active database.");
            }
            if self.body["confirmation"] != d["name"] {
                return fail("Type the database name to confirm deletion.");
            }
            self.run("DELETE FROM rng_datasets WHERE id=?", json!([id]))
                .await?;
        } else {
            return fail("Unknown RNG operation.");
        }
        self.audit(actor, &format!("{op}-rng"), id).await?;
        Ok(json!({"message":"RNG database updated."}))
    }
}
