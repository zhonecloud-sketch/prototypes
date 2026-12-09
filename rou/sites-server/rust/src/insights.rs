use crate::{model::*, service::App};
use serde_json::{Value, json};

impl App {
    pub async fn insights(&self, id: &str) -> R<Value> {
        self.settle(id).await?;
        let player = self.player(id).await?;
        let current = Self::player_profile(&player)?;
        if self.action == "reset-insights" {
            if self.body["confirmation"] != "RESET" {
                return fail("Confirm RESET to start a new analysis record.");
            }
            let epoch = self.uuid();
            let result = self
                .mutate(id, |mut profile, balance| {
                    let w = &profile["game"]["wager"];
                    if !w.is_null()
                        && w["settled"] != true
                        && w["bets"].as_array().is_some_and(|a| !a.is_empty())
                    {
                        return fail(
                            "Wait for your accepted wager to settle before resetting Insights.",
                        );
                    }
                    profile["epoch"] = json!(epoch);
                    profile["resetAt"] = json!(self.time());
                    if !profile["game"].is_null() {
                        profile["game"]["net"] = json!(0);
                        profile["game"]["recent"] = json!([]);
                        profile["game"]["lastBets"] = json!([]);
                        profile["game"]["wager"] = Value::Null;
                    }
                    Ok((profile, balance, None))
                })
                .await?;
            return Ok(
                json!({"player":result,"message":"Analysis restarted. Your bankroll, collectibles and Insights access are unchanged."}),
            );
        }
        if !self.body["epoch"].is_null() && self.body["epoch"] != current["epoch"] {
            return Err(Fault::new(
                409,
                "Your analysis record was reset. Refresh Insights to load the current record.",
            ));
        }
        let cursor = self.body["cursor"].as_i64().unwrap_or(0);
        if cursor < 0 {
            return fail("Invalid record cursor.");
        }
        let until = if self.body["until"].is_null() {
            num(&self.first("SELECT coalesce(max(rowid),0) AS n FROM game_records WHERE player_id=? AND epoch=?",json!([id,current["epoch"]])).await?,"n")
        } else {
            if !integer(&self.body["until"], 0, MAX) {
                return fail("Invalid record snapshot.");
            }
            num(&self.body, "until")
        };
        let rows=self.rows("SELECT rowid AS cursor,record FROM game_records WHERE player_id=? AND epoch=? AND rowid>? AND rowid<=? ORDER BY rowid LIMIT 101",json!([id,current["epoch"],cursor,until])).await?;
        let rows = rows.as_array().unwrap();
        let mut records = vec![];
        for row in rows.iter().take(100) {
            let mut record: Value = serde_json::from_str(text(row, "record"))
                .map_err(|_| Fault::new(500, "Invalid gameplay record."))?;
            for bet in record["bets"]
                .as_array_mut()
                .ok_or_else(|| Fault::new(500, "Invalid gameplay record."))?
            {
                let ns = bet_numbers(text(bet, "id"))
                    .ok_or_else(|| Fault::new(500, "Unknown recorded bet."))?;
                bet["gross"] = json!(36 / ns.len());
                bet["nums"] = json!(ns);
            }
            records.push(record);
        }
        Ok(
            json!({"epoch":current["epoch"],"resetAt":current["resetAt"],"premium":num(&current,"insightsUntil")>self.now(),"until":until,"cursor":rows.iter().take(100).last().map(|r|r["cursor"].clone()).unwrap_or(json!(cursor)),"nextCursor":if rows.len()>100{rows[99]["cursor"].clone()}else{Value::Null},"records":records}),
        )
    }
}
