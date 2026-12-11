use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::sync::LazyLock;
use unicode_normalization::UnicodeNormalization;
pub const MAX: i64 = 9_007_199_254_740_991;
pub const DAY: i64 = 86_400_000;
pub const CHUNK: i64 = 4000;
pub type R<T> = Result<T, Fault>;
#[derive(Debug)]
pub struct Fault {
    pub status: u16,
    pub message: String,
}
impl Fault {
    pub fn new(status: u16, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }
}
pub fn fail<T>(message: &str) -> R<T> {
    Err(Fault::new(400, message))
}
pub fn text<'a>(v: &'a Value, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("")
}
pub fn num(v: &Value, k: &str) -> i64 {
    v[k].as_i64().unwrap_or(0)
}
pub fn integer(v: &Value, min: i64, max: i64) -> bool {
    v.as_i64().is_some_and(|n| n >= min && n <= max)
}
pub fn digest(s: &str) -> String {
    format!("{:x}", Sha256::digest(s.as_bytes()))
}
pub fn equal(a: &str, b: &str) -> bool {
    use subtle::ConstantTimeEq;
    a.as_bytes().ct_eq(b.as_bytes()).into()
}
pub fn email(v: &str) -> R<String> {
    let s = v.trim().to_lowercase();
    if s.encode_utf16().count() > 254
        || !regex::Regex::new(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
            .unwrap()
            .is_match(&s)
    {
        return fail("Enter a valid email address.");
    }
    Ok(s)
}
pub fn username(v: &str) -> R<String> {
    let s: String = v.trim().nfc().collect();
    static ALLOWED: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"^[\p{L}\p{M}\p{N} ._'’-]{3,24}$").unwrap());
    static LETTER_OR_NUMBER: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"[\p{L}\p{N}]").unwrap());
    if !ALLOWED.is_match(&s) || !LETTER_OR_NUMBER.is_match(&s) {
        return fail(
            "Use 3–24 characters: letters, numbers, spaces, apostrophes, dots, hyphens or underscores.",
        );
    }
    Ok(s)
}
pub fn check_password(s: &str) -> R<()> {
    if !(12..=128).contains(&s.encode_utf16().count()) {
        return fail("Use a password of 12–128 characters.");
    }
    Ok(())
}
pub fn profile(now: i64, id: String) -> Value {
    json!({"version":1,"epoch":id,"resetAt":now,"items":[],"showcase":null,"insightsUntil":0,"orders":[]})
}
pub fn wealth(p: &Value, b: i64) -> R<Value> {
    let items = p["items"]
        .as_array()
        .ok_or_else(|| Fault::new(400, "Invalid wealth total."))?;
    let mut value = 0i64;
    for i in items {
        value = value
            .checked_add(num(i, "paid"))
            .ok_or_else(|| Fault::new(400, "Invalid wealth total."))?;
    }
    let total = b
        .checked_add(value)
        .filter(|n| *n >= 0 && *n <= MAX)
        .ok_or_else(|| Fault::new(400, "Invalid wealth total."))?;
    Ok(json!({"chips":b,"itemValue":value,"total":total,"copies":items.len()}))
}
pub fn item_price(id: &str) -> Option<i64> {
    Some(match id {
        "watch" => 200000,
        "pendant" => 400000,
        "limo" => 500000,
        "yacht" => 25000000,
        "mansion" => 80000000,
        "golf-course" => 160000000,
        "jet" => 300000000,
        "island" => 500000000,
        "shuttle" => 5000000000,
        _ => return None,
    })
}
pub fn purchase(
    mut p: Value,
    mut b: i64,
    product: &str,
    order: &str,
    result: &str,
    now: i64,
) -> R<(Value, i64)> {
    if !["success", "decline", "pending"].contains(&result) {
        return fail("Unknown simulator result.");
    }
    let (chips, cents) = match product {
        "chips-100k" => (100000, 490),
        "chips-1m" => (1000000, 990),
        "chips-50m" => (50000000, 4990),
        "chips-500m" => (500000000, 9990),
        "chips-5b" => (5000000000, 49990),
        "insights-30d" => (0, 490),
        _ => return fail("Invalid test purchase."),
    };
    if order.is_empty() || !(0..=MAX).contains(&b) {
        return fail("Invalid test purchase.");
    }
    let existing = p["orders"]
        .as_array()
        .unwrap()
        .iter()
        .position(|o| text(o, "id") == order);
    if let Some(i) = existing {
        let o = &p["orders"][i];
        if text(o, "productId") != product {
            return fail("That order ID belongs to another product.");
        }
        if ["success", "decline"].contains(&text(o, "status")) {
            return Ok((p, b));
        }
    }
    let i=existing.unwrap_or_else(||{let a=p["orders"].as_array_mut().unwrap();a.push(json!({"id":order,"productId":product,"createdAt":now,"cents":cents,"mode":"simulated"}));a.len()-1});
    p["orders"][i]["status"] = json!(result);
    if result == "success" {
        if chips > 0 {
            b = b
                .checked_add(chips)
                .filter(|v| *v <= MAX)
                .ok_or_else(|| Fault::new(400, "This purchase exceeds the supported balance."))?;
        } else {
            p["insightsUntil"] = json!(now.max(num(&p, "insightsUntil")) + 30 * DAY);
        }
        p["orders"][i]["completedAt"] = json!(now);
    }
    Ok((p, b))
}
pub fn bet_numbers(id: &str) -> Option<Vec<i64>> {
    let red = [
        1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
    ];
    let ns: Vec<i64> = (1..=36)
        .filter(|n| match id {
            "red" => red.contains(n),
            "black" => !red.contains(n),
            "odd" => n % 2 == 1,
            "even" => n % 2 == 0,
            "low" => *n <= 18,
            "high" => *n >= 19,
            _ => false,
        })
        .collect();
    if !ns.is_empty() {
        return Some(ns);
    }
    if let Some(s) = id.strip_prefix("column") {
        let i = s.parse::<i64>().ok()?;
        if s != i.to_string() {
            return None;
        }
        return (1..=3)
            .contains(&i)
            .then(|| (1..=36).filter(|n| (n - 1) % 3 == i - 1).collect());
    }
    if let Some(s) = id.strip_prefix("dozen") {
        let i = s.parse::<i64>().ok()?;
        if s != i.to_string() {
            return None;
        }
        return (1..=3)
            .contains(&i)
            .then(|| ((i - 1) * 12 + 1..=i * 12).collect());
    }
    let raw = id.strip_prefix("n:")?;
    let ns: Vec<i64> = raw
        .split('-')
        .map(str::parse)
        .collect::<Result<_, _>>()
        .ok()?;
    if ns.iter().any(|n| !(0..=36).contains(n))
        || id
            != format!(
                "n:{}",
                ns.iter()
                    .map(ToString::to_string)
                    .collect::<Vec<_>>()
                    .join("-")
            )
    {
        return None;
    }
    let n = *ns.first()?;
    let legal = match ns.len() {
        1 => true,
        2 => {
            ns == vec![n, n + 1] && n > 0 && n % 3 != 0
                || ns == vec![n, n + 3] && n > 0
                || [vec![0, 1], vec![0, 2], vec![0, 3]].contains(&ns)
        }
        3 => {
            ns == vec![n, n + 1, n + 2] && n % 3 == 1
                || [vec![0, 1, 2], vec![0, 2, 3]].contains(&ns)
        }
        4 => {
            ns == vec![n, n + 1, n + 3, n + 4] && n > 0 && n <= 32 && n % 3 != 0
                || ns == vec![0, 1, 2, 3]
        }
        6 => ns == (n..=n + 5).collect::<Vec<_>>() && n % 3 == 1 && n <= 31,
        _ => false,
    };
    legal.then_some(ns)
}
pub fn returned(bets: &Value, number: i64) -> i64 {
    bets.as_array()
        .unwrap()
        .iter()
        .map(|b| {
            let ns = bet_numbers(text(b, "id")).unwrap();
            if ns.contains(&number) {
                num(b, "amount") * (36 / ns.len() as i64)
            } else {
                0
            }
        })
        .sum()
}

pub fn outcome_pockets(bets: &Value) -> Option<(i64, i64)> {
    let mut stake = 0_i64;
    let mut gross = [0_i64; 37];
    for bet in bets.as_array()?.iter() {
        let pockets = bet_numbers(text(bet, "id"))?;
        let amount = bet["amount"].as_i64().filter(|amount| *amount > 0)?;
        stake = stake.checked_add(amount)?;
        let payout = amount.checked_mul(36 / pockets.len() as i64)?;
        for pocket in pockets {
            let total = &mut gross[pocket as usize];
            *total = total.checked_add(payout)?;
        }
    }
    (stake > 0).then(|| {
        let wins = gross.iter().filter(|&&payout| payout > stake).count() as i64;
        let even = gross.iter().filter(|&&payout| payout == stake).count() as i64;
        (wins, even)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ownership_copies_and_wealth() {
        let mut p = profile(1, "epoch".into());
        p["items"] = json!([{"paid":200000},{"paid":200000}]);
        assert_eq!(wealth(&p, 610000).unwrap()["total"], 1010000);
        assert!(wealth(&p, MAX).is_err());
    }
    #[test]
    fn orders_are_idempotent() {
        let p = profile(1, "epoch".into());
        let (p, b) = purchase(p, 10000, "chips-5b", "o", "success", 2).unwrap();
        let (_, again) = purchase(p, b, "chips-5b", "o", "success", 3).unwrap();
        assert_eq!(b, again);
    }
    #[test]
    fn roulette_groups() {
        for id in ["red", "black", "odd", "even", "low", "high"] {
            let ns = bet_numbers(id).unwrap();
            assert_eq!(ns.len(), 18);
            assert!(!ns.contains(&0));
        }
        assert!(bet_numbers("n:3-4").is_none());
        assert!(bet_numbers("n:00").is_none());
        assert!(bet_numbers("n:0-1-2").is_some());
        assert_eq!(returned(&json!([{"id":"red","amount":25}]), 0), 0);
    }
    #[test]
    fn account_validation() {
        assert_eq!(email(" TEST@EXAMPLE.TEST ").unwrap(), "test@example.test");
        assert!(username("Anne-Marie O'Brien").is_ok());
        assert!(username("___").is_err());
        assert!(check_password("too short").is_err());
    }
}
