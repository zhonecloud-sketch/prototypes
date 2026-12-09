use crate::model::{num, returned};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::BTreeMap;

// Existing entries keep their indices because room state stores NPC wallets by index.
const PLAYERS: [(&str, &str, &str); 40] = [
    ("npc-my", "KC Liew", "Malaysia"),
    ("npc-ar", "Lucía Benítez", "Argentina"),
    ("npc-es", "Mateo Navarro", "Spain"),
    ("npc-au", "Ruby Mitchell", "Australia"),
    ("npc-it", "Giulia Moretti", "Italy"),
    ("npc-my-2", "Nadia Rahman", "Malaysia"),
    ("npc-my-3", "Aaron Tan", "Malaysia"),
    ("npc-sg", "Elaine Lim", "Singapore"),
    ("npc-sg-2", "Dinesh Nair", "Singapore"),
    ("npc-th", "Nok Srisai", "Thailand"),
    ("npc-vn", "Linh Trần", "Vietnam"),
    ("npc-id", "Rafi Pratama", "Indonesia"),
    ("npc-ph", "Mara Santos", "Philippines"),
    ("npc-jp", "Riku Mori", "Japan"),
    ("npc-jp-2", "Aoi Fujita", "Japan"),
    ("npc-kr", "Ji-woo Han", "South Korea"),
    ("npc-tw", "Yun-ting Lin", "Taiwan"),
    ("npc-in", "Meera Iyer", "India"),
    ("npc-in-2", "Arjun Rao", "India"),
    ("npc-nz", "Hana Te Rangi", "New Zealand"),
    ("npc-au-2", "Liam Brooks", "Australia"),
    ("npc-gb", "Priya Shah", "United Kingdom"),
    ("npc-gb-2", "Owen Clarke", "United Kingdom"),
    ("npc-ie", "Niamh Doyle", "Ireland"),
    ("npc-fr", "Camille Laurent", "France"),
    ("npc-de", "Lena Vogt", "Germany"),
    ("npc-nl", "Sanne de Vries", "Netherlands"),
    ("npc-pt", "Inês Costa", "Portugal"),
    ("npc-pl", "Marek Nowak", "Poland"),
    ("npc-se", "Elsa Lindberg", "Sweden"),
    ("npc-gr", "Nikos Pappas", "Greece"),
    ("npc-tr", "Deniz Kaya", "Türkiye"),
    ("npc-ma", "Salma Amrani", "Morocco"),
    ("npc-za", "Thabo Mokoena", "South Africa"),
    ("npc-ke", "Amina Otieno", "Kenya"),
    ("npc-br", "Rafael Nunes", "Brazil"),
    ("npc-mx", "Ximena Reyes", "Mexico"),
    ("npc-co", "Santiago Rojas", "Colombia"),
    ("npc-ca", "Noah Tremblay", "Canada"),
    ("npc-us", "Avery Reed", "United States"),
];
const START_BALANCE: i64 = 25_000;
const MAX_SEATS: usize = 3;
const MIN_STAY: i64 = 3;
const MAX_STAY: i64 = 16;
const MIN_BREAK: i64 = 24;
const MAX_BREAK: i64 = 72;

#[derive(Serialize, Deserialize)]
struct NpcSession {
    index: usize,
    seat: i64,
    // The first round in which this account is no longer seated.
    leave_round: i64,
}

#[derive(Serialize, Deserialize)]
pub struct NpcTable {
    pub round_id: Option<i64>,
    pub settled: bool,
    balances: Vec<i64>,
    lineup: Vec<(usize, Value)>,
    payouts: Vec<Value>,
    #[serde(default)]
    sessions: Option<Vec<NpcSession>>,
    #[serde(default)]
    cooldowns: BTreeMap<usize, i64>,
}

impl Default for NpcTable {
    fn default() -> Self {
        Self {
            round_id: None,
            settled: true,
            balances: vec![START_BALANCE; PLAYERS.len()],
            lineup: Vec::new(),
            payouts: Vec::new(),
            sessions: None,
            cooldowns: BTreeMap::new(),
        }
    }
}

impl NpcTable {
    pub fn open(
        &mut self,
        round: i64,
        vacancies: &[i64],
        betting: bool,
        random: impl Fn(u32) -> u32,
    ) {
        let first_round = self.round_id.is_none();
        let mut sessions = self.sessions.take().unwrap_or_else(|| {
            // Carry seats forward from the old format when upgrading between consecutive rounds.
            if self.round_id != Some(round - 1) {
                return Vec::new();
            }
            self.lineup
                .iter()
                .zip(vacancies)
                .map(|(&(index, _), &seat)| NpcSession {
                    index,
                    seat,
                    leave_round: round + MIN_STAY + random((MAX_STAY - MIN_STAY + 1) as u32) as i64,
                })
                .collect()
        });
        let mut staying = 0;
        sessions.retain(|session| {
            if session.leave_round > round && staying < MAX_SEATS {
                staying += 1;
                return true;
            }
            let cooldown = MIN_BREAK + random((MAX_BREAK - MIN_BREAK + 1) as u32) as i64;
            self.cooldowns
                .insert(session.index, session.leave_round.min(round) + cooldown);
            false
        });
        let free: Vec<_> = vacancies
            .iter()
            .copied()
            .filter(|seat| !sessions.iter().any(|session| session.seat == *seat))
            .collect();
        let mut seats = free.into_iter();
        sessions.retain_mut(|session| {
            if vacancies.contains(&session.seat) {
                return true;
            }
            if let Some(seat) = seats.next() {
                session.seat = seat;
                return true;
            }
            // A human can take an NPC's seat before its scheduled departure.
            let cooldown = MIN_BREAK + random((MAX_BREAK - MIN_BREAK + 1) as u32) as i64;
            self.cooldowns.insert(session.index, round + cooldown);
            false
        });
        self.cooldowns.retain(|_, available| *available > round);
        if betting && seats.len() > 0 && sessions.len() < MAX_SEATS {
            let count = if first_round {
                1 + random(MAX_SEATS as u32) as usize
            } else {
                usize::from(sessions.is_empty() || random(5) < 3)
            };
            let count = count.min(MAX_SEATS - sessions.len());
            let mut candidates: Vec<_> = (0..PLAYERS.len())
                .filter(|index| {
                    !self.cooldowns.contains_key(index)
                        && !sessions.iter().any(|session| session.index == *index)
                })
                .collect();
            for seat in seats.take(count.min(candidates.len())) {
                let index = candidates.swap_remove(random(candidates.len() as u32) as usize);
                let stay = MIN_STAY + random((MAX_STAY - MIN_STAY + 1) as u32) as i64;
                sessions.push(NpcSession {
                    index,
                    seat,
                    leave_round: round + stay,
                });
            }
        }
        self.round_id = Some(round);
        self.settled = !betting || sessions.is_empty();
        self.balances.resize(PLAYERS.len(), START_BALANCE);
        self.lineup.clear();
        if betting {
            for session in &sessions {
                let outside = ["red", "black", "even", "odd", "low", "high"][random(6) as usize];
                let amount = 100 + 50 * random(13) as i64;
                let number = random(37);
                self.balances[session.index] -= amount + 25;
                let bets = json!([{"id":outside,"amount":amount},{"id":format!("n:{number}"),"amount":25}]);
                self.lineup.push((session.index, bets));
            }
        }
        self.sessions = Some(sessions);
    }

    pub fn settle(&mut self, room: i64, round: i64, number: i64) {
        if self.settled || self.round_id != Some(round) {
            return;
        }
        self.payouts.clear();
        for (index, bets) in &self.lineup {
            let stake: i64 = bets
                .as_array()
                .iter()
                .flat_map(|bets| bets.iter())
                .map(|bet| num(bet, "amount"))
                .sum();
            let paid = returned(bets, number);
            self.balances[*index] += paid;
            if self.balances[*index] < 1_000 {
                self.balances[*index] = START_BALANCE;
            }
            if paid > stake {
                let (id, name, _) = PLAYERS[*index];
                self.payouts.push(json!({"id":id,"username":name,
                    "payout":{"roomId":room,"roundId":round,"number":number,"returned":paid,"net":paid-stake}}));
            }
        }
        self.settled = true;
    }

    pub fn snapshots(&self, round: i64, vacancies: &[i64]) -> (Vec<Value>, Vec<Value>) {
        let mut payouts: Vec<_> = self
            .payouts
            .iter()
            .filter(|row| num(&row["payout"], "roundId") >= round - 1)
            .cloned()
            .collect();
        for row in &mut payouts {
            let index = PLAYERS
                .iter()
                .position(|(id, _, _)| row["id"].as_str() == Some(*id))
                .unwrap();
            row["balance"] = json!(self.balances[index]);
        }
        let occupied: Vec<_> = match &self.sessions {
            Some(sessions) => sessions
                .iter()
                .take(MAX_SEATS)
                .filter(|session| vacancies.contains(&session.seat))
                .map(|session| (session.index, session.seat))
                .collect(),
            None => self
                .lineup
                .iter()
                .zip(vacancies)
                .take(MAX_SEATS)
                .map(|(&(index, _), &seat)| (index, seat))
                .collect(),
        };
        let seats = occupied
            .into_iter()
            .map(|(index, seat)| {
                let (id, name, country) = PLAYERS[index];
                let payout = payouts
                    .iter()
                    .find(|row| row["id"].as_str() == Some(id))
                    .map(|row| &row["payout"])
                    .unwrap_or(&Value::Null);
                json!({"id":id,"username":name,"country":country,"npc":true,"seat":seat,
                "balance":self.balances[index],"showcase":null,"payout":payout})
            })
            .collect();
        (seats, payouts)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn three_unique_npcs_can_fill_vacancies_and_leave_human_seats_free() {
        let mut table = NpcTable::default();
        table.open(10, &[1, 2, 4, 5, 6], true, |max| max - 1);
        let (seats, _) = table.snapshots(10, &[1, 2, 4, 5, 6]);
        assert_eq!(seats.len(), 3);
        assert_eq!(seats.iter().filter(|seat| seat["seat"] == 3).count(), 0);
        let ids: std::collections::HashSet<_> =
            seats.iter().map(|seat| seat["id"].as_str()).collect();
        assert_eq!(ids.len(), 3);
        assert_eq!(table.snapshots(10, &[4]).0.len(), 1);
        assert!(table.snapshots(10, &[]).0.is_empty());
        assert!(
            table
                .sessions
                .as_ref()
                .unwrap()
                .iter()
                .all(|session| session.leave_round == 26)
        );
        assert!(
            seats
                .iter()
                .all(|seat| !PLAYERS[..5].iter().any(|(id, _, _)| seat["id"] == *id))
        );
    }

    #[test]
    fn an_existing_five_npc_table_obeys_the_cap_without_losing_accepted_wagers() {
        let mut legacy: NpcTable = serde_json::from_value(json!({
            "round_id":10,"settled":false,"balances":[24900,24900,24900,24900,24900],
            "lineup":(0..5).map(|index| json!([index,[{"id":"n:1","amount":100}]] )).collect::<Vec<_>>(),
            "payouts":[]
        })).unwrap();
        let vacancies = [2, 3, 4, 5, 6];
        assert_eq!(legacy.snapshots(10, &vacancies).0.len(), 3);
        legacy.settle(1, 10, 1);
        assert_eq!(legacy.snapshots(10, &vacancies).1.len(), 5);
        legacy.open(11, &vacancies, true, |_| 0);
        assert_eq!(legacy.lineup.len(), 3);
        assert_eq!(legacy.snapshots(11, &vacancies).0.len(), 3);
        assert_eq!(legacy.cooldowns[&4], 35);
    }

    #[test]
    fn a_win_settles_once_and_a_low_losing_wallet_is_replenished_without_a_payout() {
        let mut table = NpcTable::default();
        table.open(10, &[2], true, |_| 0);
        assert_eq!(table.balances[0], 24_875);
        table.settle(1, 10, 1);
        table.settle(1, 10, 1);
        assert_eq!(table.balances[0], 25_075);
        assert_eq!(table.snapshots(11, &[2]).1[0]["payout"]["net"], 75);
        table.balances[0] = 1_050;
        table.open(11, &[2], true, |_| 0);
        table.settle(1, 11, 2);
        assert_eq!(table.balances[0], 25_000);
        assert!(table.snapshots(11, &[2]).1.is_empty());
    }

    #[test]
    fn a_session_keeps_its_seat_until_the_chosen_round_then_takes_a_break() {
        let mut table = NpcTable::default();
        table.open(10, &[3], true, |_| 0);
        let id = json!(PLAYERS[0].0);
        for round in 10..13 {
            assert_eq!(table.sessions.as_ref().unwrap()[0].leave_round, 13);
            assert_eq!(table.snapshots(round, &[2, 3, 4]).0[0]["id"], id);
            assert_eq!(table.snapshots(round, &[2, 3, 4]).0[0]["seat"], 3);
            table.settle(1, round, 1);
            // Each new request reloads the persisted table.
            table = serde_json::from_str(&serde_json::to_string(&table).unwrap()).unwrap();
            table.open(round + 1, &[3], true, |_| 0);
        }
        assert_ne!(table.snapshots(13, &[3]).0[0]["id"], id);
        assert_eq!(table.snapshots(13, &[3]).1[0]["id"], id);
        assert_eq!(table.cooldowns[&0], 37);

        table.settle(1, 13, 1);
        table.open(36, &[3], true, |_| 0);
        assert_ne!(table.snapshots(36, &[3]).0[0]["id"], id);
        table.settle(1, 36, 1);
        table.open(39, &[3], true, |_| 0);
        let returned = &table.snapshots(39, &[3]).0[0];
        assert_eq!(returned["id"], id);
        assert_eq!(returned["balance"], START_BALANCE + 3 * 75 - 125);
    }

    #[test]
    fn occupied_human_seats_hide_npcs_without_losing_their_final_payout() {
        let mut table = NpcTable::default();
        table.open(10, &[2], true, |_| 0);
        assert!(table.snapshots(10, &[3]).0.is_empty());
        table.settle(1, 10, 1);
        table.open(11, &[], true, |_| 0);
        let (seats, payouts) = table.snapshots(11, &[]);
        assert!(seats.is_empty());
        assert!(table.lineup.is_empty());
        assert_eq!(payouts[0]["id"], PLAYERS[0].0);
        assert_eq!(table.cooldowns[&0], 35);
    }

    #[test]
    fn a_legacy_table_can_settle_and_keep_its_wallets_at_upgrade() {
        let mut legacy: NpcTable = serde_json::from_value(json!({
            "round_id":10,"settled":false,"balances":[24900,25000,25000,25000,25000],
            "lineup":[[0,[{"id":"n:1","amount":100}]]],"payouts":[]
        }))
        .unwrap();
        assert_eq!(legacy.snapshots(10, &[2]).0[0]["id"], PLAYERS[0].0);
        legacy.settle(1, 10, 1);
        legacy.open(11, &[2], true, |_| 0);
        assert_eq!(legacy.balances.len(), PLAYERS.len());
        assert_eq!(legacy.balances[0], 28_375);
        assert_eq!(legacy.snapshots(11, &[2]).0[0]["payout"]["net"], 3_500);
    }
}
