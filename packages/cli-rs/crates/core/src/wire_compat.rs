//! Forward-compatible JSON decoder that repairs absent required fields and reports diffs.

use std::collections::HashMap;

use serde::de::DeserializeOwned;
use serde_json::Value;

const MAX_REPAIRS: usize = 16;
const CANDIDATES: [(&str, &str); 5] = [
    ("string", "\"\""),
    ("integer", "0"),
    ("boolean", "false"),
    ("sequence", "[]"),
    ("map", "{}"),
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WireRepair {
    pub field: String,
}

#[derive(Debug, Clone)]
pub(crate) struct WireDecoded<T> {
    pub value: T,
    pub repairs: Vec<WireRepair>,
}

fn missing_field(message: &str) -> Option<String> {
    let rest = &message[message.find("missing field `")? + "missing field `".len()..];
    Some(rest[..rest.find('`')?].to_string())
}

fn fill_missing_field(value: &mut Value, field: &str, fill: &Value) -> bool {
    let mut filled = false;
    match value {
        Value::Object(map) => {
            if !map.contains_key(field) {
                map.insert(field.to_string(), fill.clone());
                filled = true;
            }
            for child in map.values_mut() {
                filled |= fill_missing_field(child, field, fill);
            }
        }
        Value::Array(items) => {
            for item in items.iter_mut() {
                filled |= fill_missing_field(item, field, fill);
            }
        }
        _ => {}
    }
    filled
}

pub(crate) fn decode_tolerant<T: DeserializeOwned>(
    payload: &Value,
) -> Result<WireDecoded<T>, String> {
    let (mut current, mut repairs) = (payload.clone(), Vec::new());
    for _ in 0..=MAX_REPAIRS {
        let error = match serde_json::from_value::<T>(current.clone()) {
            Ok(value) => return Ok(WireDecoded { value, repairs }),
            Err(error) => error.to_string(),
        };
        let Some(field) = missing_field(&error) else {
            return Err(error);
        };
        let mut advanced = false;
        for (serde_type, literal) in CANDIDATES {
            let fill: Value = serde_json::from_str(literal).expect("valid JSON candidate");
            let mut trial = current.clone();
            if !fill_missing_field(&mut trial, &field, &fill) {
                return Err(error);
            }
            let accepted = match serde_json::from_value::<T>(trial.clone()) {
                Ok(_) => true,
                Err(next) => !next
                    .to_string()
                    .contains(&format!("invalid type: {serde_type}")),
            };
            if accepted {
                current = trial;
                repairs.push(WireRepair {
                    field: field.clone(),
                });
                advanced = true;
                break;
            }
        }
        if !advanced {
            return Err(error);
        }
    }
    Err(format!(
        "payload needed more than {MAX_REPAIRS} compatibility repairs; this CLI is too old to read it",
    ))
}

pub fn decode_rows_tolerant<T: DeserializeOwned>(
    rows: &[Value],
) -> (Vec<T>, Vec<WireRepair>, Vec<String>) {
    let (mut decoded, mut repairs, mut failures) =
        (Vec::with_capacity(rows.len()), Vec::new(), Vec::new());
    for row in rows {
        match decode_tolerant::<T>(row) {
            Ok(res) => {
                repairs.extend(res.repairs);
                decoded.push(res.value);
            }
            Err(err) => failures.push(err),
        }
    }
    (decoded, repairs, failures)
}

pub fn repair_summary(repairs: &[WireRepair]) -> Vec<(String, usize)> {
    let mut counts: HashMap<String, usize> = HashMap::new();
    for r in repairs {
        *counts.entry(r.field.clone()).or_insert(0) += 1;
    }
    let mut summary: Vec<_> = counts.into_iter().collect();
    summary.sort_by(|l, r| r.1.cmp(&l.1).then_with(|| l.0.cmp(&r.0)));
    summary
}

wire_struct! {
    struct HubCompatibilityPolicy {
        protocol_version?: u64,
        upgrade_url?: String,
    }
}

pub fn compatibility_report(
    summary: &[(String, usize)],
    unreadable_rows: usize,
    policy: Option<&Value>,
) -> Option<String> {
    if summary.is_empty() && unreadable_rows == 0 {
        return None;
    }
    let mut line = String::from("⚠ This xMatrix CLI is older than the Hub's payload shape.");
    if !summary.is_empty() {
        let fields = summary
            .iter()
            .map(|(f, n)| format!("`{f}` ({n})"))
            .collect::<Vec<_>>()
            .join(", ");
        line.push_str(&format!(" Filled absent field(s): {fields}."));
    }
    if unreadable_rows > 0 {
        line.push_str(&format!(
            " {unreadable_rows} row(s) could not be read at all and were skipped."
        ));
    }
    let parsed =
        policy.and_then(|v| serde_json::from_value::<HubCompatibilityPolicy>(v.clone()).ok());
    if let Some(version) = parsed.as_ref().and_then(|p| p.protocol_version) {
        line.push_str(&format!(" Hub protocol version {version}."));
    }
    line.push_str(" Run `xmatrix update`");
    if let Some(url) = parsed.as_ref().and_then(|p| p.upgrade_url.as_deref()) {
        line.push_str(&format!(" ({url})"));
    }
    line.push('.');
    Some(line)
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;
    use serde_json::json;

    use super::*;
    use crate::protocol::ChannelMessage;

    #[derive(Debug, Deserialize, PartialEq, Eq)]
    #[serde(rename_all = "camelCase")]
    struct Sender {
        kind: String,
        label: String,
        user_id: String,
        email: String,
    }

    #[derive(Debug, Deserialize, PartialEq, Eq)]
    #[serde(rename_all = "camelCase")]
    struct Message {
        message_id: String,
        from: Sender,
        body: String,
        #[serde(default)]
        tags: Vec<String>,
    }

    #[test]
    fn tolerant_decode_repairs_absent_fields_rejects_wrong_types_and_isolates_rows() {
        let missing_email = json!({
            "messageId": "m1",
            "from": { "kind": "agent", "label": "xMatrix", "userId": "u1" },
            "body": "hello",
        });
        let dec = decode_tolerant::<Message>(&missing_email).unwrap();
        assert_eq!(
            (dec.value.message_id.as_str(), dec.value.body.as_str()),
            ("m1", "hello")
        );
        assert_eq!(
            (dec.value.from.label.as_str(), dec.value.from.email.as_str()),
            ("xMatrix", "")
        );
        assert_eq!(
            dec.repairs,
            vec![WireRepair {
                field: "email".into()
            }]
        );

        let complete = json!({"messageId":"m1","from":{"kind":"user","label":"Y","userId":"u1","email":"y@example.com"},"body":"hello"});
        let clean = decode_tolerant::<Message>(&complete).unwrap();
        assert_eq!(clean.value.from.email, "y@example.com");
        assert!(clean.repairs.is_empty());

        #[derive(Debug, Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Counted {
            name: String,
            count: u64,
            enabled: bool,
            items: Vec<String>,
        }
        let filled = decode_tolerant::<Counted>(&json!({ "name": "x" })).unwrap();
        assert_eq!(
            (
                filled.value.name.as_str(),
                filled.value.count,
                filled.value.enabled
            ),
            ("x", 0, false)
        );
        assert!(filled.value.items.is_empty() && filled.repairs.len() == 3);

        let bad = json!({"messageId":7,"from":{"kind":"user","label":"Y","userId":"u1","email":"y@example.com"},"body":"hello"});
        assert!(
            decode_tolerant::<Message>(&bad)
                .unwrap_err()
                .contains("invalid type")
        );

        let m3 = json!({"messageId":"m3","from":{"kind":"user","label":"Y","userId":"u1","email":"y@e.com"},"body":"third"});
        let (rows, repairs, fails) = decode_rows_tolerant::<Message>(&[
            missing_email.clone(),
            json!({ "messageId": 7, "from": {}, "body": "bad" }),
            m3,
        ]);
        assert_eq!(
            (rows.len(), rows[1].body.as_str(), fails.len()),
            (2, "third", 1)
        );
        assert_eq!(repair_summary(&repairs), vec![("email".to_string(), 1)]);

        let (dups, dup_rep, dup_fail) =
            decode_rows_tolerant::<Message>(&[missing_email.clone(), missing_email]);
        assert_eq!((dups.len(), dup_fail.len(), dup_rep.len()), (2, 0, 2));
        assert_eq!(repair_summary(&dup_rep), vec![("email".to_string(), 2)]);
    }

    #[test]
    fn compatibility_reports_and_real_channel_message_repairs() {
        assert_eq!(compatibility_report(&[], 0, None), None);
        let pol = json!({ "protocolVersion": 3, "upgradeUrl": "https://xmatrix.sh/download" });
        for (summary, unreadable, p, needles) in [
            (
                vec![("email".into(), 12)],
                0,
                None,
                &["`email` (12)", "xmatrix update"][..],
            ),
            (
                vec![("email".into(), 1)],
                0,
                Some(&pol),
                &["protocol version 3", "https://xmatrix.sh/download"][..],
            ),
            (vec![], 3, None, &["3 row(s)", "xmatrix update"][..]),
        ] {
            let report = compatibility_report(&summary, unreadable, p).unwrap();
            for needle in needles {
                assert!(report.contains(needle), "{report}");
            }
        }

        let mgmt = json!({
            "messageId":"msg-1","channelId":"ch-1","sequence":12,
            "from":{"identityId":"xmatrix:management","kind":"agent","agentId":"agent:o:s","label":"xMatrix","name":"xMatrix","agentName":"xMatrix","userId":"u1","avatarUrl":"/brand/icon.png","instanceId":"i1"},
            "body":"Channel About refreshed.","sentAt":"2026-09-16T21:28:46.000Z"
        });
        let clean = decode_tolerant::<ChannelMessage>(&mgmt).unwrap();
        assert_eq!(
            (
                clean.value.from.label.as_str(),
                clean.value.from.email.as_str()
            ),
            ("xMatrix", "")
        );
        assert!(clean.repairs.is_empty());

        let mut missing_label = mgmt;
        missing_label["from"]
            .as_object_mut()
            .unwrap()
            .remove("label");
        let rep = decode_tolerant::<ChannelMessage>(&missing_label).unwrap();
        assert_eq!(rep.value.from.label, "");
        assert_eq!(
            rep.repairs,
            vec![WireRepair {
                field: "label".into()
            }]
        );
        assert!(
            compatibility_report(&repair_summary(&rep.repairs), 0, None)
                .unwrap()
                .contains("`label` (1)")
        );

        let ordinary = json!({
            "messageId":"msg-2","channelId":"ch-1","sequence":13,
            "from":{"kind":"user","label":"Yiming","userId":"u2","email":"yiming@example.com"},
            "body":"second","sentAt":"2026-09-16T21:29:00.000Z"
        });
        let (rows, repairs, fails) =
            decode_rows_tolerant::<ChannelMessage>(&[missing_label, ordinary]);
        assert!(rows.len() == 2 && fails.is_empty());
        assert_eq!(repair_summary(&repairs), vec![("label".to_string(), 1)]);
    }
}
