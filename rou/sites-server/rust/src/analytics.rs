use crate::{model::*, service::App};
use serde_json::{Map, Value, json};
use std::collections::BTreeMap;

const REPORT_DAYS: i64 = 30;
const HOUR: i64 = 3_600_000;
const GMT_PLUS_8: i64 = 8 * HOUR;
const PAGE_SIZE: usize = 50;

#[derive(Default)]
struct ExpectedOutcomes {
    rounds: i64,
    win_pockets: i64,
    even_pockets: i64,
    actual_wins: i64,
}

impl ExpectedOutcomes {
    fn add(&mut self, other: &Self) {
        self.rounds += other.rounds;
        self.win_pockets += other.win_pockets;
        self.even_pockets += other.even_pockets;
        self.actual_wins += other.actual_wins;
    }

    fn as_json(&self) -> Value {
        json!({
            "rounds":self.rounds,
            "wins":self.win_pockets as f64/37.0,
            "losses":(self.rounds*37-self.win_pockets-self.even_pockets) as f64/37.0,
            "breakEven":self.even_pockets as f64/37.0,
        })
    }
}

impl App {
    async fn analytics_expected_outcomes(&self, selection: &str, args: Value) -> R<(Value, Value)> {
        let sql=format!(
            "WITH odds(source,day,net,winning_pockets,break_even_pockets,bets) AS ({selection})
             SELECT source,day,winning_pockets,break_even_pockets,bets,count(*) AS count,
                    sum(CASE WHEN net>0 THEN 1 ELSE 0 END) AS actual_wins
             FROM odds GROUP BY source,day,winning_pockets,break_even_pockets,bets"
        );
        let rows=self.rows(&sql,args).await?;
        let mut by_source: BTreeMap<String, BTreeMap<i64, ExpectedOutcomes>> = BTreeMap::new();
        for row in rows.as_array().unwrap() {
            let recorded = row["winning_pockets"].as_i64().zip(row["break_even_pockets"].as_i64());
            let pockets = recorded.or_else(|| {
                let bets = serde_json::from_str(row["bets"].as_str()?).ok()?;
                outcome_pockets(&bets)
            });
            if let Some((wins, even)) = pockets {
                let count = num(row, "count");
                let day = by_source.entry(text(row, "source").to_owned()).or_default()
                    .entry(num(row, "day")).or_default();
                day.add(&ExpectedOutcomes {
                    rounds: count, win_pockets: count*wins, even_pockets: count*even,
                    actual_wins: num(row, "actual_wins"),
                });
            }
        }
        let mut summaries = Map::new();
        let mut chart = Map::new();
        for (source, days) in by_source {
            let mut summary = ExpectedOutcomes::default();
            let points: Vec<_> = days.into_iter().map(|(day, odds)| {
                summary.add(&odds);
                json!({"day":day,"rounds":odds.rounds,"actualWins":odds.actual_wins,
                       "expectedWins":odds.win_pockets as f64/37.0})
            }).collect();
            summaries.insert(source.clone(), summary.as_json());
            chart.insert(source, json!(points));
        }
        Ok((Value::Object(summaries), Value::Object(chart)))
    }

    fn analytics_day(&self) -> i64 {
        (self.now() + GMT_PLUS_8).div_euclid(DAY)
    }

    fn analytics_country(&self) -> Option<&str> {
        let value = text(&self.input, "country");
        (value.len() == 2 && value.bytes().all(|b| b.is_ascii_uppercase())
            && !["XX", "ZZ"].contains(&value))
        .then_some(value)
    }

    fn player_country_sql(player_id: &str, country: &str) -> Value {
        Self::statement(
            "INSERT INTO analytics_player_origins (player_id,country) SELECT id,? FROM players WHERE id=?
             ON CONFLICT(player_id) DO UPDATE SET country=excluded.country WHERE excluded.country<>country",
            json!([country, player_id]),
        )
    }

    pub async fn analytics_visit(&self) -> R<Value> {
        let country = self.analytics_country();
        let visitor = digest(&self.who);
        let player = self.session().await?;
        let day = self.analytics_day();
        let mut statements = vec![Self::statement(
            "DELETE FROM analytics_guest_visits WHERE seen_day < ?",
            json!([day - REPORT_DAYS + 1]),
        )];
        if player.is_null() {
            statements.push(Self::statement(
                "INSERT INTO analytics_guest_visits (visitor,country,seen_day) VALUES (?,?,?)
                 ON CONFLICT(visitor) DO UPDATE SET country=coalesce(excluded.country,country), seen_day=excluded.seen_day
                 WHERE excluded.seen_day > seen_day OR (excluded.country IS NOT NULL AND excluded.country IS NOT country)",
                json!([visitor, country, day]),
            ));
        } else {
            if let Some(country) = country {
                statements.push(Self::player_country_sql(text(&player, "id"), country));
            }
            statements.push(Self::statement(
                "DELETE FROM analytics_guest_visits WHERE visitor=?",
                json!([visitor]),
            ));
        }
        self.batch(json!(statements)).await?;
        Ok(json!({"recorded":true,"countryCaptured":country.is_some()}))
    }

    pub async fn analytics_solo(&self, id: &str) -> R<Value> {
        let round_ref = text(&self.body, "roundRef");
        let number = &self.body["number"];
        if self.body["playerId"] != id
            || !regex::Regex::new("^[a-zA-Z0-9-]{5,80}$").unwrap().is_match(round_ref)
            || !integer(number, 0, 36)
        {
            return fail("Invalid solo result.");
        }
        let bets = self.body["bets"]
            .as_array()
            .filter(|bets| !bets.is_empty())
            .ok_or_else(|| Fault::new(400, "A settled solo wager is required."))?;
        let mut stake = 0;
        for bet in bets {
            if bet_numbers(text(bet, "id")).is_none() {
                return fail("Invalid solo bet.");
            }
            if !integer(&bet["amount"], 1, MAX / 36 - stake) {
                return fail("Invalid solo stake.");
            }
            stake += num(bet, "amount");
        }
        let payout = returned(&self.body["bets"], num(&self.body, "number"));
        let (wins, even) = outcome_pockets(&self.body["bets"])
            .ok_or_else(|| Fault::new(400, "Invalid solo wager."))?;
        self.run(
            "INSERT INTO analytics_solo_rounds (player_id,round_ref,settled_at,stake,net,winning_pockets,break_even_pockets)
             SELECT id,?,?,?,?,?,? FROM players WHERE id=? ON CONFLICT(player_id,round_ref) DO NOTHING",
            json!([round_ref, self.now(), stake, payout - stake, wins, even, id]),
        ).await?;
        Ok(json!({"recorded":true}))
    }

    async fn player_insights_chart(&self, id: &str, now: i64) -> R<Value> {
        self.settle(id).await?;
        let player = self.player(id).await?;
        if player.is_null() {
            return Err(Fault::new(404, "Player account not found."));
        }
        let profile = Self::player_profile(&player)?;
        let bounds = self.first(
            "SELECT min(json_extract(g.record,'$.settledAt')) AS first_settlement,
                    max(json_extract(g.record,'$.settledAt')) AS last_settlement, max(g.rowid) AS last_cursor
             FROM game_records g WHERE g.player_id=? AND g.epoch=?",
            json!([id, profile["epoch"]]),
        ).await?;
        let start_day = (bounds["first_settlement"].as_i64().unwrap_or(now) + GMT_PLUS_8).div_euclid(DAY);
        let end = now.max(num(&bounds, "last_settlement"));
        let period_days = (end + GMT_PLUS_8).div_euclid(DAY) - start_day + 1;
        let start = start_day * DAY - GMT_PLUS_8;
        let bucket_ms = if period_days == 1 { HOUR } else { (period_days + 365) / 366 * DAY };
        let bucket_count = (end - start) / bucket_ms + 1;
        // Insights lists sources in record cursor order and counts all wagers within each source.
        let days = self.rows(
            "WITH plays AS (
                SELECT coalesce(nullif(json_extract(g.record,'$.sourceId'),''),'legacy') AS source,
                       CAST((json_extract(g.record,'$.settledAt')-?)/? AS INTEGER) AS day,
                       json_extract(g.record,'$.stake') AS stake,json_extract(g.record,'$.net') AS net,
                       g.rowid AS cursor
                FROM game_records g WHERE g.player_id=? AND g.epoch=? AND g.rowid<=?
             )
             SELECT source,day,total(stake) AS stake,total(net) AS net,count(*) AS count,
                    sum(CASE WHEN net>0 THEN 1 ELSE 0 END) AS wins,
                    sum(CASE WHEN net<0 THEN 1 ELSE 0 END) AS losses,
                    sum(CASE WHEN net=0 THEN 1 ELSE 0 END) AS breakEven
             FROM plays WHERE stake>0 GROUP BY source,day ORDER BY min(cursor)",
            json!([start, bucket_ms, id, profile["epoch"], bounds["last_cursor"]]),
        ).await?;
        let (expected_outcomes, win_rate_days) = self.analytics_expected_outcomes(
            "SELECT coalesce(nullif(json_extract(record,'$.sourceId'),''),'legacy'),
                    CAST((json_extract(record,'$.settledAt')-?)/? AS INTEGER),json_extract(record,'$.net'),
                    json_extract(record,'$.winningPockets'),json_extract(record,'$.breakEvenPockets'),
                    CASE WHEN json_extract(record,'$.winningPockets') IS NULL THEN json_extract(record,'$.bets') END
             FROM game_records WHERE player_id=? AND epoch=? AND rowid<=? AND json_extract(record,'$.stake')>0",
            json!([start,bucket_ms,id,profile["epoch"],bounds["last_cursor"]]),
        ).await?;
        Ok(json!({"player":{"id":id,"username":player["username"]},"resetAt":profile["resetAt"],
                  "start":start,"periodDays":period_days,"bucketMs":bucket_ms,"bucketCount":bucket_count,"days":days,
                  "expectedOutcomes":expected_outcomes,"winRateDays":win_rate_days}))
    }

    pub async fn analytics(&self, operator_id: &str) -> R<Value> {
        let now = self.now();
        let today = (now + GMT_PLUS_8).div_euclid(DAY);
        let range = &self.body["range"];
        let (start_day, end_day) = if range.is_null() || range == "last30" {
            (today - REPORT_DAYS + 1, today)
        } else if range == "today" {
            (today, today)
        } else if integer(&range["fromDay"], 0, today) && integer(&range["toDay"], 0, today) {
            (num(range, "fromDay"), num(range, "toDay"))
        } else {
            return fail("Choose valid analytics dates up to today.");
        };
        if start_day > end_day {
            return fail("The start date must be on or before the end date.");
        }
        let period_days = end_day - start_day + 1;
        let start = start_day * DAY - GMT_PLUS_8;
        let end = ((end_day + 1) * DAY - GMT_PLUS_8).min(now + 1);
        // Keep an intraday chart for one date and a bounded number of points for longer ranges.
        let bucket_ms = if period_days == 1 { HOUR } else { (period_days + 365) / 366 * DAY };
        let bucket_count = (end - start + bucket_ms - 1) / bucket_ms;
        let offset = self.body["offset"].as_u64().unwrap_or(0).min(10_000_000);
        let selected = self.body["playerId"].as_str();
        let player_insights = if let Some(id) = selected {
            self.player_insights_chart(id, now).await?
        } else {
            Value::Null
        };
        if let Some(country) = self.analytics_country() {
            self.batch(json!([Self::player_country_sql(operator_id, country)])).await?;
        }
        let registered = self.rows(
            "SELECT o.country,count(*) AS count FROM players p LEFT JOIN analytics_player_origins o ON o.player_id=p.id
             GROUP BY o.country ORDER BY count DESC,o.country",
            json!([]),
        ).await?;
        let guests = self.rows(
            "SELECT country,count(*) AS count FROM analytics_guest_visits WHERE seen_day BETWEEN ? AND ?
             GROUP BY country ORDER BY count DESC,country",
            json!([start_day.max(today - REPORT_DAYS + 1), end_day]),
        ).await?;
        let players = self.rows(
            "SELECT p.id,p.username,p.created_at AS createdAt,o.country,
                (SELECT count(*) FROM game_records WHERE player_id=p.id
                   AND json_extract(record,'$.settledAt')>=?1 AND json_extract(record,'$.settledAt')<?2) AS multiplayer,
                (SELECT count(*) FROM analytics_solo_rounds WHERE player_id=p.id
                   AND settled_at>=?1 AND settled_at<?2) AS solo
             FROM players p LEFT JOIN analytics_player_origins o ON o.player_id=p.id
             ORDER BY p.created_at,p.id LIMIT ? OFFSET ?",
            json!([start, end, PAGE_SIZE + 1, offset]),
        ).await?;
        let players = players.as_array().unwrap();
        let totals = self.first(
            "SELECT (SELECT count(*) FROM game_records WHERE json_extract(record,'$.settledAt')>=?1 AND json_extract(record,'$.settledAt')<?2) AS multiplayer,
                    (SELECT count(*) FROM analytics_solo_rounds WHERE settled_at>=?1 AND settled_at<?2) AS solo",
            json!([start, end]),
        ).await?;
        let chart_snapshot=self.first(
            "SELECT (SELECT max(rowid) FROM game_records) AS multiplayer,
                    (SELECT max(rowid) FROM analytics_solo_rounds) AS solo",
            json!([]),
        ).await?;
        let days = self.rows(
            "WITH plays(day,stake,net) AS (
               SELECT CAST((json_extract(record,'$.settledAt')-?1)/?2 AS INTEGER) AS day,
                      json_extract(record,'$.stake'),json_extract(record,'$.net')
               FROM game_records WHERE json_extract(record,'$.settledAt')>=?1 AND json_extract(record,'$.settledAt')<?3
                      AND (?4 IS NULL OR player_id=?4) AND rowid<=?5
               UNION ALL
               SELECT CAST((settled_at-?1)/?2 AS INTEGER),stake,net
               FROM analytics_solo_rounds WHERE settled_at>=?1 AND settled_at<?3
                      AND (?4 IS NULL OR player_id=?4) AND rowid<=?6
             )
             SELECT day,total(stake) AS stake,total(net) AS net,count(*) AS count,
                    sum(CASE WHEN net>0 THEN 1 ELSE 0 END) AS wins,
                    sum(CASE WHEN net<0 THEN 1 ELSE 0 END) AS losses,
                    sum(CASE WHEN net=0 THEN 1 ELSE 0 END) AS breakEven
             FROM plays GROUP BY day ORDER BY day",
            json!([start, bucket_ms, end, selected, chart_snapshot["multiplayer"], chart_snapshot["solo"]]),
        ).await?;
        let (expected_outcomes, win_rate_days) = self.analytics_expected_outcomes(
            "SELECT '',CAST((json_extract(record,'$.settledAt')-?1)/?2 AS INTEGER),json_extract(record,'$.net'),
                    json_extract(record,'$.winningPockets'),json_extract(record,'$.breakEvenPockets'),
                    CASE WHEN json_extract(record,'$.winningPockets') IS NULL THEN json_extract(record,'$.bets') END
             FROM game_records WHERE json_extract(record,'$.settledAt')>=?1 AND json_extract(record,'$.settledAt')<?3
                  AND (?4 IS NULL OR player_id=?4) AND rowid<=?5
             UNION ALL
             SELECT '',CAST((settled_at-?1)/?2 AS INTEGER),net,winning_pockets,break_even_pockets,NULL FROM analytics_solo_rounds
             WHERE settled_at>=?1 AND settled_at<?3 AND (?4 IS NULL OR player_id=?4) AND rowid<=?6",
            json!([start,bucket_ms,end,selected,chart_snapshot["multiplayer"],chart_snapshot["solo"]]),
        ).await?;
        Ok(json!({
            "registered":registered, "guests":guests, "players":players.iter().take(PAGE_SIZE).collect::<Vec<_>>(),
            "hasMore":players.len()>PAGE_SIZE, "totals":totals, "player":player_insights["player"], "playerInsights":player_insights,
            "start":start, "periodDays":period_days, "today":today,
            "bucketMs":bucket_ms, "bucketCount":bucket_count, "days":days, "expectedOutcomes":expected_outcomes[""],
            "winRateDays":win_rate_days[""]
        }))
    }
}
