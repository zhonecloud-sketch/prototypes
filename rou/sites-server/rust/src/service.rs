use crate::model::*;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(typescript_type = "Object")]
    pub type Host;
    #[wasm_bindgen(method)]
    fn now(this: &Host) -> f64;
    #[wasm_bindgen(method)]
    fn clock(this: &Host) -> f64;
    #[wasm_bindgen(method)]
    fn random(this: &Host, n: u32) -> String;
    #[wasm_bindgen(method,catch,js_name=query)]
    async fn query_js(this: &Host, sql: &str, args: &str, kind: &str) -> Result<JsValue, JsValue>;
    #[wasm_bindgen(method,catch,js_name=batch)]
    async fn batch_js(this: &Host, entries: &str) -> Result<JsValue, JsValue>;
    #[wasm_bindgen(method,catch,js_name=derive)]
    async fn derive_js(this: &Host, password: &str, salt: &str) -> Result<JsValue, JsValue>;
    #[wasm_bindgen(method)]
    fn log(this: &Host, message: &str);
}
fn exception(v: JsValue) -> Fault {
    let msg = v
        .as_string()
        .or_else(|| {
            js_sys::Reflect::get(&v, &JsValue::from_str("message"))
                .ok()
                .and_then(|v| v.as_string())
        })
        .unwrap_or_else(|| "Database request failed.".into());
    Fault::new(500, msg)
}
fn parsed(v: JsValue) -> R<Value> {
    serde_json::from_str(&v.as_string().unwrap_or_default())
        .map_err(|_| Fault::new(500, "Invalid database response."))
}
pub struct App {
    pub host: Host,
    pub input: Value,
    pub body: Value,
    pub who: String,
    pub action: String,
    pub response_headers: BTreeMap<String, String>,
}
impl App {
    pub fn now(&self) -> i64 {
        self.host.now() as i64
    }
    pub fn time(&self) -> i64 {
        self.host.clock() as i64
    }
    pub fn config(&self, k: &str) -> &str {
        text(&self.input["config"], k)
    }
    pub fn header(&self, k: &str) -> &str {
        text(&self.input["headers"], k)
    }
    pub fn random(&self, n: u32) -> String {
        self.host.random(n)
    }
    pub fn uuid(&self) -> String {
        let mut s = self.random(16);
        s.replace_range(12..13, "4");
        let x = u8::from_str_radix(&s[16..17], 16).unwrap();
        s.replace_range(16..17, &format!("{:x}", (x & 3) | 8));
        format!(
            "{}-{}-{}-{}-{}",
            &s[..8],
            &s[8..12],
            &s[12..16],
            &s[16..20],
            &s[20..]
        )
    }
    pub fn statement(sql: &str, args: Value) -> Value {
        json!([sql, args])
    }
    pub async fn query(&self, sql: &str, args: Value, kind: &str) -> R<Value> {
        parsed(
            self.host
                .query_js(sql, &args.to_string(), kind)
                .await
                .map_err(exception)?,
        )
    }
    pub async fn first(&self, sql: &str, args: Value) -> R<Value> {
        self.query(sql, args, "first").await
    }
    pub async fn run(&self, sql: &str, args: Value) -> R<Value> {
        self.query(sql, args, "run").await
    }
    pub async fn rows(&self, sql: &str, args: Value) -> R<Value> {
        Ok(self.query(sql, args, "all").await?["results"].take())
    }
    pub async fn batch(&self, entries: Value) -> R<Value> {
        parsed(
            self.host
                .batch_js(&entries.to_string())
                .await
                .map_err(exception)?,
        )
    }
    pub async fn player(&self, id: &str) -> R<Value> {
        self.first("SELECT * FROM players WHERE id=?", json!([id]))
            .await
    }
    pub fn player_profile(p: &Value) -> R<Value> {
        serde_json::from_str(text(p, "profile"))
            .map_err(|_| Fault::new(500, "Invalid saved player profile."))
    }
    pub fn public_player(p: &Value) -> R<Value> {
        let profile = Self::player_profile(p)?;
        Ok(
            json!({"id":p["id"],"email":p["email"],"username":p["username"],"verifiedAt":p["verified_at"],"balance":p["balance"],"wealth":wealth(&profile,num(p,"balance"))?,"profile":profile}),
        )
    }
    pub async fn limit(&self, key: &str, max: i64, duration: i64) -> R<i64> {
        let now = self.now();
        let k = digest(&format!("{key}:{}", now / duration));
        let r=self.first("INSERT INTO limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count",json!([k,now+duration])).await?;
        if num(&r, "count") > max {
            return Err(Fault::new(
                429,
                "Too many attempts. Please wait and try again.",
            ));
        }
        Ok(num(&r, "count"))
    }
    pub async fn clean(&self) -> R<()> {
        let now = self.now();
        let minute = now / 60000;
        // Claim cleanup across all Workers, rather than once per player.
        if self.first("INSERT INTO runtime_state (key,value) VALUES ('cleanup',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE CAST(runtime_state.value AS BIGINT)<? RETURNING key",json!([minute.to_string(),minute])).await?.is_null() {
            return Ok(());
        }
        self.batch(json!([
            Self::statement("DELETE FROM limits WHERE expires_at < ?", json!([now])),
            Self::statement("DELETE FROM sessions WHERE expires_at < ?", json!([now])),
            Self::statement("DELETE FROM challenges WHERE expires_at < ?", json!([now])),
            Self::statement(
                "DELETE FROM frontend_access WHERE expires_at < ?",
                json!([now])
            )
        ]))
        .await?;
        Ok(())
    }
    pub fn own_origin(&self) -> String {
        let url = text(&self.input, "url");
        let i = url.find("://").unwrap_or(0) + 3;
        url[..url[i..].find('/').map(|n| n + i).unwrap_or(url.len())].to_string()
    }
    pub fn allowed_origin(&self) -> bool {
        let h = self.header("origin");
        !h.is_empty() && (h == self.own_origin() || h == self.config("FRONTEND_ORIGIN"))
    }
    fn same_origin(&self) -> R<()> {
        if !self.allowed_origin()
            || self.header("x-atelier-request") != "1"
            || !self.header("content-type").starts_with("application/json")
        {
            return Err(Fault::new(403, "Reload this page before trying again."));
        }
        Ok(())
    }
    pub async fn session(&self) -> R<Value> {
        let bearer = self
            .header("authorization")
            .strip_prefix("Bearer ")
            .filter(|s| regex::Regex::new("^[a-f0-9]{64}$").unwrap().is_match(s));
        let cookie = self
            .header("cookie")
            .split(';')
            .find_map(|s| s.trim().strip_prefix("atelier_session="))
            .filter(|s| regex::Regex::new("^[a-f0-9]{64}$").unwrap().is_match(s));
        let Some(raw) = bearer.or(cookie) else {
            return Ok(Value::Null);
        };
        if bearer.is_some() {
            self.first("SELECT p.*,s.hash AS session_hash FROM players p JOIN sessions s ON s.player_id=p.id WHERE s.hash=? AND s.expires_at>?",json!([digest(raw),self.now()])).await
        } else {
            self.first("SELECT p.*,s.hash AS session_hash FROM players p JOIN sessions s ON s.player_id=p.id WHERE s.hash=? AND s.visitor=? AND s.expires_at>?",json!([digest(raw),self.who,self.now()])).await
        }
    }
    fn cookie(&mut self, raw: &str, remember: bool) {
        let secure = if text(&self.input, "url").starts_with("https:") {
            "; Secure"
        } else {
            ""
        };
        let age = if raw.is_empty() {
            "; Max-Age=0"
        } else if remember {
            "; Max-Age=2592000"
        } else {
            ""
        };
        self.response_headers.insert(
            "Set-Cookie".into(),
            format!("atelier_session={raw}; Path=/; HttpOnly; SameSite=Strict{secure}{age}"),
        );
    }
    async fn login_session(&mut self, p: Value) -> R<Value> {
        // Recover overdue wagers before returning a fresh login's wallet.
        // Failures never refund; saved settlement state makes login safe to retry.
        self.settle(text(&p, "id")).await?;
        let p = self.player(text(&p, "id")).await?;
        let raw = self.random(32);
        let remember = self.body["remember"].as_bool().unwrap_or(false);
        self.run("INSERT INTO sessions (hash,player_id,visitor,created_at,expires_at) VALUES (?,?,?,?,?)",json!([digest(&raw),p["id"],self.who,self.now(),self.now()+if remember{30*DAY}else{DAY}])).await?;
        self.cookie(&raw, remember);
        Ok(json!({"player":Self::public_player(&p)?,"sessionToken":raw}))
    }
    pub async fn hash_password(&self, password: &str) -> R<String> {
        check_password(password)?;
        let salt = self.random(16);
        let hash = self
            .host
            .derive_js(password, &salt)
            .await
            .map_err(exception)?
            .as_string()
            .ok_or_else(|| Fault::new(500, "Password hashing failed."))?;
        Ok(format!("scrypt-v1:{salt}:{hash}"))
    }
    async fn password_matches(&self, password: &str, stored: &str) -> R<bool> {
        if password.encode_utf16().count() > 128 {
            return Ok(false);
        }
        let parts: Vec<_> = stored.split(':').collect();
        if parts.len() != 3
            || parts[0] != "scrypt-v1"
            || parts[1].is_empty()
            || !regex::Regex::new("^[a-f0-9]{64}$")
                .unwrap()
                .is_match(parts[2])
        {
            return Ok(false);
        }
        let derived = self
            .host
            .derive_js(password, parts[1])
            .await
            .map_err(exception)?
            .as_string()
            .unwrap_or_default();
        Ok(equal(&derived, parts[2]))
    }
    async fn available(&self, email: &str, name: &str) -> R<()> {
        if !self
            .first("SELECT id FROM players WHERE email=?", json!([email]))
            .await?
            .is_null()
        {
            return fail("This email is already registered. Sign in to your account.");
        }
        if !self
            .first(
                "SELECT id FROM players WHERE username_key=?",
                json!([name.to_lowercase()]),
            )
            .await?
            .is_null()
        {
            return fail("This username is already taken. Choose a different username.");
        }
        Ok(())
    }
    async fn send_code(&self, email: &str, purpose: &str, payload: Value) -> R<Value> {
        self.limit(&format!("email:{email}"), 5, 3600000).await?;
        let prior=self.first("SELECT created_at FROM challenges WHERE email=? AND purpose=? ORDER BY created_at DESC LIMIT 1",json!([email,purpose])).await?;
        if !prior.is_null() && self.now() - num(&prior, "created_at") < 60000 {
            return Err(Fault::new(
                429,
                "Wait 60 seconds before requesting another code.",
            ));
        }
        let id = self.uuid();
        let pin = format!("{:06}", self.random_int(1_000_000));
        let now = self.now();
        self.run("INSERT INTO challenges (id,email,visitor,purpose,hash,payload,created_at,expires_at,attempts) VALUES (?,?,?,?,?,?,?,?,0)",json!([id,email,self.who,purpose,digest(&format!("{id}:{pin}")),payload.to_string(),now,now+600000])).await?;
        self.run(
            "UPDATE challenges SET consumed_at=? WHERE email=? AND purpose=? AND id<>?",
            json!([now, email, purpose, id]),
        )
        .await?;
        Ok(json!({"challengeId":id,"testCode":pin,"message":"Enter the security code shown below to finish creating your account."}))
    }

    async fn consume(&self, purpose: &str) -> R<Value> {
        let id = text(&self.body, "challengeId");
        let c=self.first("UPDATE challenges SET attempts=attempts+1 WHERE id=? AND visitor=? AND purpose=? AND consumed_at IS NULL AND expires_at>? AND attempts<5 RETURNING *",json!([id,self.who,purpose,self.now()])).await?;
        let code = text(&self.body, "code");
        if c.is_null()
            || !regex::Regex::new(r"^\d{6}$").unwrap().is_match(code)
            || !equal(
                &digest(&format!("{}:{code}", text(&c, "id"))),
                text(&c, "hash"),
            )
        {
            return fail(
                "The code is invalid, expired or has too many attempts. Request a new code.",
            );
        }
        if self.first("UPDATE challenges SET consumed_at=? WHERE id=? AND consumed_at IS NULL RETURNING id",json!([self.now(),id])).await?.is_null(){return fail("This code was already used.");}
        Ok(c)
    }
    pub async fn mutate<F>(&self, id: &str, operation: F) -> R<Value>
    where
        F: Fn(Value, i64) -> R<(Value, i64, Option<Value>)>,
    {
        for _ in 0..5 {
            let p = self.player(id).await?;
            if p.is_null() {
                return Err(Fault::new(401, "Please log in again."));
            }
            let previous = Self::player_profile(&p)?;
            let (next, balance, record) = operation(previous.clone(), num(&p, "balance"))?;
            // A racing settlement or repeated request can already be complete.
            // Returning that saved state must not create another wallet write.
            if record.is_none() && balance == num(&p,"balance") && next == previous {
                return Self::public_player(&p);
            }
            if let Some(r) = record {
                let result=self.batch(json!([Self::statement("INSERT OR IGNORE INTO game_records (id,player_id,epoch,record) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM players WHERE id=? AND revision=?)",json!([format!("{id}:{}:{}",r["roomId"].as_i64().unwrap_or(1),num(&r,"roundId")),id,next["epoch"],r.to_string(),id,p["revision"]])),Self::statement("UPDATE players SET profile=?,balance=?,revision=revision+1 WHERE id=? AND revision=?",json!([next.to_string(),balance,id,p["revision"]]))])).await?;
                if num(&result[1]["meta"], "changes") > 0 {
                    // The revision check proves this exact wallet/profile was saved.
                    let mut saved = p;
                    saved["profile"] = json!(next.to_string());
                    saved["balance"] = json!(balance);
                    return Self::public_player(&saved);
                }
                continue;
            }
            let saved=self.first("UPDATE players SET profile=?,balance=?,revision=revision+1 WHERE id=? AND revision=? RETURNING *",json!([next.to_string(),balance,id,p["revision"]])).await?;
            if !saved.is_null() {
                return Self::public_player(&saved);
            }
        }
        Err(Fault::new(
            409,
            "Your wallet changed in another tab. Please retry the same purchase.",
        ))
    }
    async fn dispatch(&mut self) -> R<(u16, Value)> {
        let method = text(&self.input, "method");
        if method == "OPTIONS" {
            return if self.allowed_origin() {
                Ok((204, Value::Null))
            } else {
                Err(Fault::new(403, "Origin not allowed."))
            };
        }
        if method == "GET" && self.action == "session" {
            let mut p = self.session().await?;
            if !p.is_null() {
                self.settle(text(&p, "id")).await?;
                p = self.session().await?;
            }
            return Ok((
                200,
                json!({"player":if p.is_null(){Value::Null}else{Self::public_player(&p)?},"verificationMode":"screen","paymentMode":"simulated","backend":"rust"}),
            ));
        }
        if method != "POST" {
            return Err(Fault::new(404, "Not found."));
        }
        self.same_origin()?;
        if self.who.is_empty() {
            return fail("Reload the game before trying again.");
        }
        let raw = text(&self.input, "body");
        if raw.encode_utf16().count() > 16384 {
            return Err(Fault::new(413, "Request too large."));
        }
        self.body = serde_json::from_str(raw).map_err(|_| Fault::new(400, "Invalid request."))?;
        if !self.body.is_object() {
            return fail("Invalid request.");
        }
        let action = self.action.clone();
        if action == "perf-control" {
            return Ok((200, self.performance_control().await?));
        }
        let ip = if self.header("cf-connecting-ip").is_empty() {
            "local"
        } else {
            self.header("cf-connecting-ip")
        };
        if [
            "register",
            "login",
            "recover",
            "resend",
            "verify",
            "reset-password",
            "change-password",
        ]
        .contains(&action.as_str())
        {
            self.limit(&format!("auth-ip:{ip}"), 60, 900000).await?;
        }
        let request_count = self
            .limit(
                &format!("visitor:{}:{ip}", self.who),
                if action.starts_with("admin-") {
                    1200
                } else {
                    120
                },
                60000,
            )
            .await?;
        // Expiry is checked on reads. Only one visitor wins the global cleanup.
        if request_count == 1 {
            self.clean().await?;
        }
        let result = match action.as_str() {
            "analytics-visit" => self.analytics_visit().await?,
            "register" => {
                let email = email(text(&self.body, "email"))?;
                let name = username(text(&self.body, "username"))?;
                self.available(&email, &name).await?;
                let hash = self.hash_password(text(&self.body, "password")).await?;
                self.send_code(&email, "register", json!({"username":name,"password":hash}))
                    .await?
            }
            "resend" => {
                let c = self
                    .first(
                        "SELECT * FROM challenges WHERE id=? AND visitor=? AND consumed_at IS NULL",
                        json!([text(&self.body, "challengeId"), self.who]),
                    )
                    .await?;
                if c.is_null() || text(&c, "purpose") != "register" {
                    return fail("Start registration again.");
                }
                self.send_code(
                    text(&c, "email"),
                    text(&c, "purpose"),
                    serde_json::from_str(text(&c, "payload")).unwrap(),
                )
                .await?
            }
            "verify" => {
                let c = self.consume("register").await?;
                let payload: Value = serde_json::from_str(text(&c, "payload")).unwrap();
                let name = text(&payload, "username");
                self.available(text(&c, "email"), name).await?;
                let id = self.uuid();
                let inserted=self.run("INSERT INTO players (id,email,username,username_key,password,verified_at,created_at,balance,profile,revision) VALUES (?,?,?,?,?,?,?,?,?,0)",json!([id,c["email"],name,name.to_lowercase(),payload["password"],self.now(),self.now(),10000,profile(self.now(),self.uuid()).to_string()])).await;
                if let Err(e) = inserted {
                    if e.message.contains("UNIQUE") {
                        self.available(text(&c, "email"), name).await?;
                    }
                    return Err(e);
                }
                let p = self.player(&id).await?;
                self.login_session(p).await?
            }
            "login" => {
                let email = email(text(&self.body, "email"))?;
                self.limit(&format!("login:{email}"), 10, 900000).await?;
                let p = self
                    .first("SELECT * FROM players WHERE email=?", json!([email]))
                    .await?;
                let dummy = "scrypt-v1:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
                let hash = if p.is_null() {
                    dummy
                } else {
                    text(&p, "password")
                };
                if !self
                    .password_matches(text(&self.body, "password"), hash)
                    .await?
                    || p.is_null()
                {
                    return Err(Fault::new(401, "Email or password is incorrect."));
                }
                self.login_session(p).await?
            }
            "recover" | "reset-password" => {
                return Err(Fault::new(503, "Password recovery is unavailable. If you are signed in, change your password in Account. Otherwise, contact the developer for help."));
            }
            "change-password" => {
                let p = self.session().await?;
                if p.is_null() { return Err(Fault::new(401, "Log in to your verified account first.")); }
                self.limit(&format!("change-password:{}",text(&p,"id")),10,900000).await?;
                if !self.password_matches(text(&self.body,"currentPassword"),text(&p,"password")).await? {
                    return fail("Your current password is incorrect.");
                }
                let password = self.hash_password(text(&self.body, "password")).await?;
                let result=self.batch(json!([
                    Self::statement("UPDATE players SET password=? WHERE id=? AND password=? AND EXISTS (SELECT 1 FROM sessions WHERE hash=? AND player_id=? AND expires_at>?)", json!([password,p["id"],p["password"],p["session_hash"],p["id"],self.now()])),
                    Self::statement("DELETE FROM sessions WHERE player_id=? AND hash<>? AND EXISTS (SELECT 1 FROM players WHERE id=? AND password=?)", json!([p["id"],p["session_hash"],p["id"],password]))
                ])).await?;
                if num(&result[0]["meta"],"changes") != 1 {
                    return Err(Fault::new(409,"Your account changed during this request. Sign in again and retry."));
                }
                json!({"player":Self::public_player(&self.player(text(&p,"id")).await?)?,"message":"Password changed. Your other devices have been signed out."})
            }
            "connect" => {
                let email = email(text(&self.body, "email"))?;
                self.limit(&format!("invite:{email}"), 10, 900000).await?;
                let saved = self
                    .first(
                        "SELECT hash FROM tester_invites WHERE email=?",
                        json!([email]),
                    )
                    .await?;
                let invites: Value =
                    serde_json::from_str(self.config("TEST_INVITES")).unwrap_or(json!({}));
                let hash = if saved.is_null() {
                    invites[&email].as_str().unwrap_or("")
                } else {
                    text(&saved, "hash")
                };
                if hash.is_empty() || !equal(&digest(text(&self.body, "invite").trim()), hash) {
                    return Err(Fault::new(
                        403,
                        "The email and tester invitation code do not match.",
                    ));
                }
                let raw = self.random(32);
                let expires = self.now() + 30 * DAY;
                self.run(
                    "INSERT INTO frontend_access (hash,email,expires_at) VALUES (?,?,?)",
                    json!([digest(&raw), email, expires]),
                )
                .await?;
                json!({"accessToken":raw,"email":email,"expiresAt":expires})
            }
            _ => {
                let p = self.session().await?;
                if p.is_null() {
                    return Err(Fault::new(401, "Log in to your verified account first."));
                }
                let id = text(&p, "id");
                if action.starts_with("admin-") {
                    self.admin(&p).await?
                } else if action == "analytics-solo" {
                    self.analytics_solo(id).await?
                } else if action.starts_with("room-") {
                    self.room(&p).await?
                } else if action == "insights-records" || action == "reset-insights" {
                    self.insights(id).await?
                } else if action == "change-nickname" {
                    let name = username(text(&self.body, "username"))?;
                    self.limit(&format!("change-nickname:{id}"), 10, 900000).await?;
                    let saved = match self.first(
                        "UPDATE players SET username=?,username_key=?,revision=revision+1 WHERE id=? AND EXISTS (SELECT 1 FROM sessions WHERE hash=? AND player_id=? AND expires_at>?) RETURNING *",
                        json!([name, name.to_lowercase(), id, p["session_hash"], id, self.now()]),
                    ).await {
                        Err(error) if error.message.contains("players.username_key") || error.message.contains("players_username_key") => {
                            return Err(Fault::new(409, "This nickname is already taken. Choose a different nickname."));
                        }
                        result => result?,
                    };
                    if saved.is_null() {
                        return Err(Fault::new(401, "Log in to your verified account first."));
                    }
                    json!({"player":Self::public_player(&saved)?,"message":"Nickname updated."})
                } else if ["logout", "logout-all"].contains(&action.as_str()) {
                    self.run(
                        if action == "logout-all" {
                            "DELETE FROM sessions WHERE player_id=?"
                        } else {
                            "DELETE FROM sessions WHERE hash=?"
                        },
                        json!([if action == "logout-all" {
                            id
                        } else {
                            text(&p, "session_hash")
                        }]),
                    )
                    .await?;
                    self.cookie("", false);
                    json!({"message":"Logged out."})
                } else if action == "delete-account" {
                    self.limit(&format!("delete:{id}"), 5, 900000).await?;
                    if text(&self.body, "confirmation") != "DELETE"
                        || !self
                            .password_matches(text(&self.body, "password"), text(&p, "password"))
                            .await?
                    {
                        return fail("Enter your current password and type DELETE to confirm.");
                    }
                    self.batch(json!([
                        Self::statement(
                            "DELETE FROM challenges WHERE email=?",
                            json!([p["email"]])
                        ),
                        Self::statement("DELETE FROM sessions WHERE player_id=?", json!([id])),
                        Self::statement("DELETE FROM players WHERE id=?", json!([id]))
                    ]))
                    .await?;
                    self.cookie("", false);
                    json!({"message":"Your test account, wallet, items and orders have been deleted."})
                } else if ["purchase", "collectible", "complete-order", "showcase"]
                    .contains(&action.as_str())
                {
                    self.settle(id).await?;
                    let reference = text(&self.body, "requestId");
                    if action != "showcase"
                        && !regex::Regex::new("^[a-zA-Z0-9-]{16,80}$")
                            .unwrap()
                            .is_match(reference)
                    {
                        return fail("A valid purchase reference is required.");
                    }
                    let item = text(&self.body, "itemId");
                    let player=self.mutate(id,|mut profile,balance|{
     if action=="purchase"||action=="complete-order"{let product=if action=="complete-order"{profile["orders"].as_array().unwrap().iter().find(|o|text(o,"id")==reference).map(|o|text(o,"productId").to_string()).ok_or_else(||Fault::new(404,"Order not found."))?}else{text(&self.body,"productId").to_string()};let(p,b)=purchase(profile,balance,&product,reference,text(&self.body,"result"),self.now())?;return Ok((p,b,None));}
     if action=="showcase"{if !profile["items"].as_array().unwrap().iter().any(|i|text(i,"id")==item){return fail("You do not own that collectible.");}profile["showcase"]=json!(item);return Ok((profile,balance,None));}
     if let Some(prior)=profile["items"].as_array().unwrap().iter().find(|i|text(i,"purchaseId")==reference){if text(prior,"id")!=item{return fail("This purchase reference belongs to another item.");}return Ok((profile,balance,None));}
     let price=item_price(item).ok_or_else(||Fault::new(400,"This collectible is not in the catalogue."))?;if balance<price{return fail("You need more play chips for this collectible.");}profile["items"].as_array_mut().unwrap().push(json!({"id":item,"paid":price,"acquiredAt":self.now(),"purchaseId":reference}));profile["showcase"]=json!(item);Ok((profile,balance-price,None))
    }).await?;
                    json!({"player":player})
                } else {
                    return Err(Fault::new(404, "Not found."));
                }
            }
        };
        Ok((200, result))
    }
}
#[wasm_bindgen]
pub async fn handle(input: &str, host: Host) -> Result<String, JsValue> {
    let input: Value =
        serde_json::from_str(input).map_err(|e| JsValue::from_str(&e.to_string()))?;
    let url = text(&input, "url");
    let action = url
        .split('?')
        .next()
        .unwrap_or(url)
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_string();
    let client = text(&input["headers"], "x-atelier-client");
    let who = if regex::Regex::new("^[a-fA-F0-9-]{36}$")
        .unwrap()
        .is_match(client)
    {
        format!("browser:{client}")
    } else if url.starts_with("http://localhost/") || url.starts_with("http://127.0.0.1:") {
        let v = text(&input["headers"], "oai-authenticated-user-id");
        if v.is_empty() {
            "local-preview".into()
        } else {
            v.into()
        }
    } else {
        String::new()
    };
    let mut app = App {
        host,
        input,
        body: Value::Null,
        who,
        action,
        response_headers: BTreeMap::new(),
    };
    let (status, body) = match app.dispatch().await {
        Ok(v) => v,
        Err(e) => {
            let message = if e.status >= 500 && e.status != 503 {
                app.host.log(&format!("{}: {}", app.action, e.message));
                "The server could not complete this request. Please retry.".to_string()
            } else {
                e.message
            };
            (e.status, json!({"error":message}))
        }
    };
    app.response_headers
        .insert("Content-Type".into(), "application/json".into());
    app.response_headers
        .insert("Cache-Control".into(), "no-store".into());
    app.response_headers
        .insert("X-Content-Type-Options".into(), "nosniff".into());
    app.response_headers
        .insert("X-Atelier-Backend".into(), "rust".into());
    if app.allowed_origin() {
        app.response_headers.insert(
            "Access-Control-Allow-Origin".into(),
            app.header("origin").into(),
        );
        app.response_headers.insert("Vary".into(), "Origin".into());
        app.response_headers.insert(
            "Access-Control-Allow-Methods".into(),
            "GET, POST, OPTIONS".into(),
        );
        app.response_headers.insert("Access-Control-Allow-Headers".into(),"Content-Type, Authorization, X-Atelier-Request, X-Atelier-Access, X-Atelier-Admin, X-Atelier-Client".into());
        app.response_headers
            .insert("Access-Control-Max-Age".into(), "600".into());
    }
    Ok(json!({"status":status,"body":body,"headers":app.response_headers}).to_string())
}
