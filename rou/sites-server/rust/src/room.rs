use crate::{model::*, npc::NpcTable, service::App};
use serde_json::{Value, json};
mod recorded {
    include!("../data/archive.rs");
    pub fn index(round: i64) -> usize {
        (round - FEED_ANCHOR / 30000).rem_euclid(ARCHIVE.len() as i64) as usize
    }
    pub fn metadata(time: i64) -> serde_json::Value {
        let slot = time / 30000 - FEED_ANCHOR / 30000;
        let cycle = slot.div_euclid(ARCHIVE.len() as i64);
        serde_json::json!({"pinned":true,"archiveHash":ARCHIVE_SHA,
            "count":ARCHIVE.len(),"anchor":FEED_ANCHOR,"interval":30000,
            "record":index(time/30000)+1,"week":slot.div_euclid(20160)+1,
            "cycle":cycle+1,"repeated":cycle>0})
    }
}

fn public_payout(record: &Value, room: i64, round: i64) -> Value {
    if num(record, "returned") > 0 && num(record, "net") > 0
        && record["roomId"].as_i64().unwrap_or(1) == room
        && (round - 1..=round).contains(&num(record, "roundId")) {
        json!({"roomId":room,"roundId":record["roundId"],"number":record["number"],"returned":record["returned"],"net":record["net"]})
    } else {
        Value::Null
    }
}

impl App {
    pub fn room_ceiling(&self) -> i64 {
        self.config("ROOM_CAPACITY_LIMIT")
            .parse::<i64>()
            .ok()
            .filter(|n| (1..=100).contains(n))
            .unwrap_or(10)
    }
    pub fn random_int(&self, max: u32) -> u32 {
        let limit = (u32::MAX as u64 + 1) / max as u64 * max as u64;
        loop {
            let n = u32::from_str_radix(&self.random(4), 16).unwrap();
            if (n as u64) < limit {
                return n % max;
            }
        }
    }
    pub async fn runtime(&self) -> R<Value> {
        let r = self
            .first(
                "SELECT value FROM runtime_state WHERE key='room'",
                json!([]),
            )
            .await?;
        let mut state = if r.is_null() {
            json!({"running":true})
        } else {
            serde_json::from_str(text(&r, "value"))
                .map_err(|_| Fault::new(500, "Invalid runtime state."))?
        };
        state["maxRooms"] = json!(
            state["maxRooms"]
                .as_i64()
                .unwrap_or(10)
                .clamp(1, self.room_ceiling())
        );
        state["capacityLimit"] = json!(self.room_ceiling());
        state["source"] = json!("recorded");
        state["datasetId"] = Value::Null;
        state["feed"] = recorded::metadata(self.time());
        Ok(state)
    }
    pub async fn write_runtime(&self, state: &Value) -> R<()> {
        self.run("INSERT INTO runtime_state (key,value) VALUES ('room',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",json!([state.to_string()])).await?;
        Ok(())
    }
    async fn round(&self, room: i64, id: i64) -> R<Value> {
        // Preserve room 1's existing positive IDs, including in-flight wagers.
        let key = if room == 1 { id } else { -(id * 1000 + room) };
        let mut existing = self
            .first("SELECT * FROM room_rounds WHERE id=?", json!([key]))
            .await?;
        if !existing.is_null() {
            existing["id"] = json!(id);
            return Ok(existing);
        }
        // One calendar slot identifies the same archived draw in every room.
        // Persisted draws above remain immutable across upgrades and settlement.
        let index = recorded::index(id);
        let source = format!("replay:{}", recorded::ARCHIVE_SHA);
        let draw_key = format!("{source}:{index}");
        let number = recorded::ARCHIVE[index];
        self.run(
            "INSERT OR IGNORE INTO room_rounds (id,number,source_id,draw_key) VALUES (?,?,?,?)",
            json!([key, number, source, draw_key]),
        )
        .await?;
        let mut draw = self
            .first("SELECT * FROM room_rounds WHERE id=?", json!([key]))
            .await?;
        draw["id"] = json!(id);
        Ok(draw)
    }
    pub async fn settle(&self, id: &str) -> R<()> {
        let p = self
            .first("SELECT profile FROM players WHERE id=?", json!([id]))
            .await?;
        self.settle_known(id, &p).await
    }
    async fn settle_known(&self, id: &str, p: &Value) -> R<()> {
        if p.is_null() {
            return Ok(());
        }
        let profile = Self::player_profile(&p)?;
        let wager = &profile["game"]["wager"];
        if wager.is_null()
            || wager["settled"] == true
            || self.time() < num(wager, "roundId") * 30000 + 27000
        {
            return Ok(());
        }
        let room = wager["roomId"].as_i64().unwrap_or(1);
        let draw = self.round(room, num(wager, "roundId")).await?;
        self.mutate(id,|mut p,b|{
            let w=&p["game"]["wager"];
            if w.is_null()||w["settled"]==true||num(w,"roundId")!=num(&draw,"id")||w["roomId"].as_i64().unwrap_or(1)!=room{return Ok((p,b,None));}
            let stake:i64=w["bets"].as_array().unwrap().iter().map(|v|num(v,"amount")).sum();
            let returned=returned(&w["bets"],num(&draw,"number"));
            let mut record=json!({"roundId":w["roundId"],"roomId":room,"sourceId":draw["source_id"],"drawKey":draw["draw_key"].as_str().map(str::to_string).unwrap_or_else(||format!("legacy:{}",num(&draw,"id"))),"number":draw["number"],"bets":w["bets"],"stake":stake,"returned":returned,"net":returned-stake,"settledAt":num(&draw,"id")*30000+27000});
            if let Some((wins,even))=outcome_pockets(&w["bets"]){
                record["winningPockets"]=json!(wins);
                record["breakEvenPockets"]=json!(even);
            }
            let bets=w["bets"].clone();p["game"]["wager"]["settled"]=json!(true);p["game"]["wager"]["record"]=record.clone();
            p["game"]["lastPayout"]=json!({"roomId":room,"roundId":record["roundId"],"number":draw["number"],"returned":returned,"net":returned-stake});
            p["game"]["net"]=json!(num(&p["game"],"net")+returned-stake);p["game"]["lastBets"]=bets;
            let recent=p["game"]["recent"].as_array_mut().unwrap();recent.push(draw["number"].clone());if recent.len()>222{recent.remove(0);}
            Ok((p,b+returned,if stake>0{Some(record)}else{None}))
        }).await?;
        Ok(())
    }
    async fn npc_snapshot(&self, room: i64, now: i64, draw: &Value, running: bool, vacancies: &[i64], key: &str, mut prior: Option<String>) -> R<(Vec<Value>, Vec<Value>)> {
        let round = now / 30000;
        // Polls from different viewers may arrive together. Only one can publish each transition.
        for _ in 0..6 {
            let mut table: NpcTable = match prior.as_deref() {
                Some(value) => serde_json::from_str(value).map_err(|_| Fault::new(500, "Invalid NPC table state."))?,
                None => NpcTable::default(),
            };
            let mut changed = false;
            if let Some(wager_round) = table.round_id {
                if !table.settled && now >= wager_round * 30000 + 27000 {
                    let number = if wager_round == round { num(draw, "number") }
                        else { num(&self.round(room, wager_round).await?, "number") };
                    table.settle(room, wager_round, number);
                    changed = true;
                }
            }
            if table.round_id.is_none_or(|old| old < round) {
                table.open(round, vacancies, running && now % 30000 < 20000, |max| self.random_int(max));
                changed = true;
            }
            if !changed {
                return Ok(table.snapshots(round, vacancies));
            }
            let value = serde_json::to_string(&table).map_err(|_| Fault::new(500, "Could not save the NPC table."))?;
            let saved = match prior.as_deref() {
                Some(old) => self.first("UPDATE runtime_state SET value=? WHERE key=? AND value=? RETURNING key", json!([value,key,old])).await?,
                None => self.first("INSERT INTO runtime_state (key,value) VALUES (?,?) ON CONFLICT(key) DO NOTHING RETURNING key", json!([key,value])).await?,
            };
            if !saved.is_null() {
                return Ok(table.snapshots(round, vacancies));
            }
            let row = self.first("SELECT value FROM runtime_state WHERE key=?", json!([key])).await?;
            prior = row["value"].as_str().map(str::to_owned);
        }
        Err(Fault::new(503, "The NPC table is updating. Refresh the room shortly."))
    }
    async fn snapshot(&self, id: &str, seat: &Value, runtime: &Value) -> R<Value> {
        let now = self.time();
        let room = (num(&seat, "seat") - 1) / 6 + 1;
        let first = (room - 1) * 6 + 1;
        // A player's result must reach the room even before their next poll.
        let due = self.rows("SELECT p.id FROM room_seats s JOIN players p ON p.id=s.player_id WHERE s.seat BETWEEN ? AND ? AND s.last_seen>? AND p.id<>? AND json_extract(p.profile,'$.game.wager.settled')=0 AND json_extract(p.profile,'$.game.wager.roundId')*30000+27000<=?", json!([first,first+5,now-15000,id,now])).await?;
        for player in due.as_array().unwrap() {
            self.settle(text(player, "id")).await?;
        }
        let round_id = now / 30000;
        let draw = self.round(room, round_id).await?;
        let npc_key = format!("room-npcs:{room}");
        let rows=self.rows("SELECT s.seat,p.id,p.email,p.username,p.verified_at,p.balance,p.profile,CASE WHEN p.id=? THEN (SELECT value FROM runtime_state WHERE key=?) END AS npc_state FROM room_seats s JOIN players p ON p.id=s.player_id WHERE s.seat BETWEEN ? AND ? AND s.last_seen>? ORDER BY s.seat",json!([id,npc_key,first,first+5,now-15000])).await?;
        let player = rows.as_array().unwrap().iter().find(|p| text(p,"id")==id)
            .ok_or_else(|| Fault::new(409,"Your seat expired. Return to launch and join Multiplayer again."))?;
        let p = Self::player_profile(player)?;
        let mut seats = vec![];
        for r in rows.as_array().unwrap() {
            let profile = Self::player_profile(r)?;
            let wager = &profile["game"]["wager"];
            let saved = &profile["game"]["lastPayout"];
            let record = if saved["net"].as_i64().is_some() { saved } else if wager["settled"] == true { &wager["record"] } else { &Value::Null };
            let payout = public_payout(record, room, round_id);
            seats.push(json!({"seat":(num(r,"seat")-1)%6+1,"id":r["id"],"username":r["username"],"balance":r["balance"],"showcase":profile["showcase"],"payout":payout}));
        }
        let vacancies: Vec<_> = (1..=6).filter(|seat| !seats.iter().any(|member| num(member, "seat") == *seat)).collect();
        let (npc_seats, mut payouts) = self.npc_snapshot(room, now, &draw, runtime["running"] != false, &vacancies, &npc_key, player["npc_state"].as_str().map(str::to_owned)).await?;
        seats.extend(npc_seats);
        seats.sort_by_key(|member| num(member, "seat"));
        if !(7000..27000).contains(&(now % 30000)) {
            // A winner who leaves as soon as a round settles may be gone before the next poll.
            let recent_wins = self.rows("SELECT p.id,p.username,p.balance,g.record FROM game_records g JOIN players p ON p.id=g.player_id WHERE json_extract(g.record,'$.settledAt') IN (?,?) AND coalesce(json_extract(g.record,'$.roomId'),1)=? AND json_extract(g.record,'$.net')>0 ORDER BY json_extract(g.record,'$.settledAt') DESC", json!([(round_id-1)*30000+27000,round_id*30000+27000,room])).await?;
            for winner in recent_wins.as_array().unwrap() {
                if seats.iter().chain(payouts.iter()).any(|member| member["id"] == winner["id"]) { continue; }
                let record: Value = serde_json::from_str(text(winner, "record")).map_err(|_| Fault::new(500, "Invalid wager record."))?;
                let payout = public_payout(&record, room, round_id);
                if !payout.is_null() {
                    payouts.push(json!({"id":winner["id"],"username":winner["username"],"balance":winner["balance"],"payout":payout}));
                }
            }
        }
        let source = if text(&draw, "source_id").starts_with("replay:") {
            "recorded"
        } else {
            "legacy"
        };
        let room = json!({"roomId":room,"serverTime":self.time(),"running":runtime["running"],"source":source,"feed":runtime["feed"],"round":{"id":round_id,"start":round_id*30000,"number":if now%30000>=20000{draw["number"].clone()}else{Value::Null}},"wager":p["game"]["wager"],"lastBets":p["game"]["lastBets"].as_array().cloned().unwrap_or_default(),"recent":p["game"]["recent"].as_array().cloned().unwrap_or_default(),"net":num(&p["game"],"net"),"seats":seats});
        let mut room = room;
        room["payouts"] = json!(payouts);
        Ok(json!({"room":room,"player":Self::public_player(player)?}))
    }
    pub async fn room(&self, player: &Value) -> R<Value> {
        let id = text(player, "id");
        let action = self.action.as_str();
        if !["room-join", "room-bet", "room-poll", "room-leave"].contains(&action) {
            return fail("Unknown room action.");
        }
        self.settle_known(id, player).await?;
        let runtime = self.runtime().await?;
        if ["room-join", "room-bet"].contains(&action) && runtime["running"] == false {
            return fail(
                "Multiplayer is stopped by the developer. Please try again after it starts.",
            );
        }
        if action == "room-join" {
            self.run(
                "DELETE FROM room_seats WHERE last_seen<? AND NOT EXISTS (SELECT 1 FROM players p WHERE p.id=room_seats.player_id AND json_extract(p.profile,'$.game.wager.settled')=0 AND json_array_length(json_extract(p.profile,'$.game.wager.bets'))>0 AND json_extract(p.profile,'$.game.wager.roundId')*30000+27000>?)",
                json!([self.time() - 15000,self.time()]),
            )
            .await?;
            // One statement claims the lowest free slot; uniqueness handles racing joins.
            self.run("WITH RECURSIVE slots(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM slots WHERE n < 6*min(?,coalesce((SELECT json_extract(value,'$.maxRooms') FROM runtime_state WHERE key='room'),10))) INSERT OR IGNORE INTO room_seats (seat,player_id,last_seen) SELECT n,?,? FROM slots WHERE n NOT IN (SELECT seat FROM room_seats) AND NOT EXISTS (SELECT 1 FROM room_seats WHERE player_id=?) ORDER BY n LIMIT 1",json!([self.room_ceiling(),id,self.time(),id])).await?;
            if self
                .first("SELECT seat FROM room_seats WHERE player_id=?", json!([id]))
                .await?
                .is_null()
            {
                return Err(Fault::new(
                    409,
                    "All available rooms are full. Please try again when a seat opens.",
                ));
            }
        }
        if action == "room-leave" {
            let p = Self::player_profile(
                &self
                    .first("SELECT profile FROM players WHERE id=?", json!([id]))
                    .await?,
            )?;
            let w = &p["game"]["wager"];
            if !w.is_null()
                && w["settled"] != true
                && w["bets"].as_array().is_some_and(|a| !a.is_empty())
            {
                return fail("Wait for the accepted wager to settle before leaving the room.");
            }
            self.run("DELETE FROM room_seats WHERE player_id=?", json!([id]))
                .await?;
            return Ok(
                json!({"room":{"left":true},"player":Self::public_player(&self.player(id).await?)?}),
            );
        }
        let seat = self
            .first(
                "UPDATE room_seats SET last_seen=? WHERE player_id=? AND (last_seen>? OR ?=1) RETURNING seat",
                json!([self.time(),id, self.time() - 15000,if action=="room-join"{1}else{0}]),
            )
            .await?;
        if seat.is_null() {
            return fail("Your seat expired. Return to launch and join Multiplayer again.");
        }
        if action == "room-bet" {
            let room = (num(&seat, "seat") - 1) / 6 + 1;
            if !self.body["roomId"].is_null() && self.body["roomId"].as_i64() != Some(room) {
                return Err(Fault::new(
                    409,
                    "Your room changed. Refresh before placing another wager.",
                ));
            }
            let reference = text(&self.body, "requestId");
            if !regex::Regex::new("^[a-zA-Z0-9-]{16,80}$")
                .unwrap()
                .is_match(reference)
            {
                return fail("Invalid wager reference.");
            }
            let op = text(&self.body, "operation");
            if !["add", "undo", "clear"].contains(&op) {
                return fail("Unknown wager operation.");
            }
            let entries = self.body["entries"].as_array().cloned().unwrap_or_default();
            if op == "add"
                && (entries.is_empty()
                    || entries.len() > 50
                    || entries.iter().any(|b| {
                        bet_numbers(text(b, "id")).is_none() || !integer(&b["amount"], 1, MAX)
                    }))
            {
                return fail("Invalid wager.");
            }
            self.mutate(id, |mut p, balance| {
                let now = self.time();
                let rid = now / 30000;
                if self.body["roundId"].as_i64() != Some(rid) || now % 30000 >= 20000 {
                    return fail("Betting is closed for this round.");
                }
                if p["game"].is_null() {
                    p["game"] = json!({"recent":[],"net":0,"lastBets":[]});
                }
                if p["game"]["wager"]["roundId"].as_i64() != Some(rid) || p["game"]["wager"]["roomId"].as_i64().unwrap_or(1)!=room {
                    p["game"]["wager"] =
                        json!({"roundId":rid,"roomId":room,"bets":[],"requests":[],"settled":false});
                }
                let w = &mut p["game"]["wager"];
                if w["requests"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|r| r == reference)
                {
                    return Ok((p, balance, None));
                }
                if w["requests"].as_array().unwrap().len() >= 300 {
                    return fail("This round has reached its action limit.");
                }
                let bets = w["bets"].as_array_mut().unwrap();
                let before: i64 = bets.iter().map(|b| num(b, "amount")).sum();
                if op == "add" {
                    for b in &entries {
                        bets.push(json!({"id":b["id"],"amount":b["amount"],"group":reference}));
                    }
                } else if op == "clear" {
                    bets.clear();
                } else if let Some(last) = bets.last() {
                    let group = last["group"].clone();
                    bets.retain(|b| b["group"] != group);
                }
                let after: i64 = bets.iter().map(|b| num(b, "amount")).sum();
                let remaining = balance + before - after;
                if remaining < 0 {
                    return fail("Your available bankroll does not cover this wager.");
                }
                if bets.len() > 300 || (remaining as i128) + (after as i128) * 36 > MAX as i128 {
                    return fail("The wager exceeds the supported limit.");
                }
                w["requests"].as_array_mut().unwrap().push(json!(reference));
                Ok((p, remaining, None))
            })
            .await?;
        }
        self.snapshot(id, &seat, &runtime).await
    }
}
