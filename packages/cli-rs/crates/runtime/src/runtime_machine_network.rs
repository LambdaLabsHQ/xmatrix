//! Bounded active network quality measurements. Fixed public targets plus
//! this daemon's Hub and installed harnesses' provider API origins; no
//! credentials or model calls, no redirects, no privileged socket operations.
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde_json::{Map, Value, json};

const DOWN: &str = "https://speed.cloudflare.com/__down";
const UP: &str = "https://speed.cloudflare.com/__up";
const INTERVAL: Duration = Duration::from_secs(300);
const PACKETS: usize = 100;
const ENDPOINT_ATTEMPTS: usize = 6;
const MAX_HARNESS_PROBES: usize = 12;
const MAX_CONCURRENT_ENDPOINT_PROBES: usize = 4;
static CACHE: OnceLock<Mutex<Option<Value>>> = OnceLock::new();
static HUB_URL: OnceLock<Mutex<Option<String>>> = OnceLock::new();
static STARTED: AtomicBool = AtomicBool::new(false);

/// Record this daemon's Hub URL so the background network sampler can measure
/// warmed HTTPS RTT to it alongside installed provider API endpoints.
pub(crate) fn configure(hub_url: String) {
    let normalized = hub_probe_url(&hub_url);
    if let Ok(mut guard) = HUB_URL.get_or_init(|| Mutex::new(None)).lock() {
        *guard = normalized;
    }
}

fn configured_hub_url() -> Option<String> {
    HUB_URL
        .get_or_init(|| Mutex::new(None))
        .lock()
        .ok()
        .and_then(|guard| guard.clone())
}

/// Normalize a Hub URL to its origin root (`scheme://host[:port]/`).
fn hub_probe_url(raw: &str) -> Option<String> {
    let parsed = reqwest::Url::parse(raw.trim()).ok()?;
    if !matches!(parsed.scheme(), "http" | "https") || parsed.host_str().is_none() {
        return None;
    }
    let mut origin = format!("{}://{}", parsed.scheme(), parsed.host_str()?);
    if let Some(port) = parsed.port() {
        origin.push_str(&format!(":{port}"));
    }
    origin.push('/');
    Some(origin)
}

/// Canonical fixed public API origin for a known harness. No credentials or
/// model payloads are sent; only an unauthenticated `HEAD` round-trip is timed.
fn provider_probe_url(harness_id: &str) -> Option<&'static str> {
    match harness_id {
        "claude" => Some("https://api.anthropic.com/"),
        "codex" => Some("https://api.openai.com/"),
        "antigravity" | "gemini" => Some("https://generativelanguage.googleapis.com/"),
        "grok" => Some("https://api.x.ai/"),
        "cursor" => Some("https://api2.cursor.sh/"),
        "deepseek" => Some("https://api.deepseek.com/"),
        "kimi" => Some("https://api.moonshot.cn/"),
        "copilot" => Some("https://api.github.com/"),
        "opencode" => Some("https://opencode.ai/"),
        _ => None,
    }
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
struct ProxyOverride {
    proxy_url: String,
    no_proxy: Option<String>,
}

fn proxy_override_from_env(env: &BTreeMap<String, String>) -> Option<ProxyOverride> {
    let non_empty = |keys: &[&str]| {
        keys.iter().find_map(|key| {
            env.get(*key)
                .map(|value| value.trim())
                .filter(|value| !value.is_empty())
                .map(str::to_string)
        })
    };
    let proxy_url = non_empty(&["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"])?;
    let no_proxy = non_empty(&["NO_PROXY", "no_proxy"]);
    Some(ProxyOverride {
        proxy_url,
        no_proxy,
    })
}

fn build_probe_client(override_proxy: Option<&ProxyOverride>) -> Option<reqwest::Client> {
    crate::ensure_reqwest_crypto_provider();
    let mut builder = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("xMatrix-network-quality/1");
    if let Some(config) = override_proxy {
        let mut proxy = reqwest::Proxy::all(&config.proxy_url).ok()?;
        if let Some(no_proxy) = config.no_proxy.as_deref() {
            proxy = proxy.no_proxy(reqwest::NoProxy::from_string(no_proxy));
        }
        builder = builder.no_proxy().proxy(proxy);
    }
    builder.build().ok()
}

/// Called only by the daemon's existing resource sampler. The task lives with
/// that daemon; probes never block admission, Run progress or resource sampling.
pub(crate) fn snapshot() -> Option<Value> {
    if cfg!(test) {
        return None;
    }
    let cache = CACHE.get_or_init(|| Mutex::new(None));
    if let Ok(handle) = tokio::runtime::Handle::try_current()
        && !STARTED.swap(true, Ordering::AcqRel)
    {
        handle.spawn(async {
            let Some(client) = build_probe_client(None) else {
                STARTED.store(false, Ordering::Release);
                return;
            };
            let mut cycle = 0_u32;
            let mut transfers = (None, None);
            loop {
                let started = Instant::now();
                let hub = configured_hub_url();
                let harness_targets = installed_harness_targets(dirs::home_dir().as_deref());
                // Retain the previous sample on timeout so the Hub sees its
                // original observedAt age into staleness instead of treating
                // an unmeasured machine as neutral.
                if let Ok(measured) = tokio::time::timeout(
                    Duration::from_secs(90),
                    measure(
                        &client,
                        hub.as_deref(),
                        &harness_targets,
                        cycle.is_multiple_of(12),
                        &mut transfers,
                    ),
                )
                .await
                {
                    *CACHE
                        .get()
                        .unwrap()
                        .lock()
                        .unwrap_or_else(|p| p.into_inner()) = Some(measured);
                }
                cycle = cycle.wrapping_add(1);
                let jitter =
                    Duration::from_millis((uuid::Uuid::new_v4().as_u128() % 30_000) as u64);
                tokio::time::sleep(INTERVAL.saturating_sub(started.elapsed()) + jitter).await;
            }
        });
    }
    cache.lock().ok()?.clone()
}

#[derive(Clone, Debug)]
struct HarnessProbeTarget {
    harness: String,
    url: String,
    proxy: Option<ProxyOverride>,
}

fn installed_harness_targets(home: Option<&Path>) -> Vec<HarnessProbeTarget> {
    let mut targets = Vec::new();
    for preset in xmatrix_cli_agent::agent_presets() {
        if targets.len() >= MAX_HARNESS_PROBES {
            break;
        }
        let Some(url) = provider_probe_url(&preset.id) else {
            continue;
        };
        if crate::runtime_daemon_harness_inventory::resolve_launcher(preset).is_none() {
            continue;
        }
        let env = crate::runtime_daemon_harness_policy::preset_env_file_vars(preset, home);
        targets.push(HarnessProbeTarget {
            harness: preset.id.clone(),
            url: url.to_string(),
            proxy: proxy_override_from_env(&env),
        });
    }
    targets
}

fn timestamp() -> String {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default()
}

fn summary(samples: &[f64]) -> Option<(f64, f64, f64)> {
    if samples.is_empty() {
        return None;
    }
    let jitter = samples
        .windows(2)
        .map(|pair| (pair[1] - pair[0]).abs())
        .sum::<f64>()
        / samples.len().saturating_sub(1).max(1) as f64;
    let mut sorted = samples.to_vec();
    sorted.sort_by(f64::total_cmp);
    let percentile = |fraction: f64| {
        sorted[((sorted.len() as f64 * fraction).ceil() as usize).saturating_sub(1)]
    };
    let middle = sorted.len() / 2;
    let median = if sorted.len().is_multiple_of(2) {
        (sorted[middle - 1] + sorted[middle]) / 2.0
    } else {
        sorted[middle]
    };
    Some((median, percentile(0.95), jitter))
}

fn endpoint_value(attempts: usize, samples: &[f64]) -> Value {
    let mut value = json!({
        "observedAt": timestamp(),
        "protocol": "https",
        "attempts": attempts,
        "failures": attempts.saturating_sub(samples.len()),
    });
    if let Some((median, p95, jitter)) = summary(samples) {
        value["latencyMedianMs"] = json!(median);
        value["latencyP95Ms"] = json!(p95);
        value["jitterMs"] = json!(jitter);
    }
    value
}

async fn latency(client: &reqwest::Client) -> Option<f64> {
    let start = Instant::now();
    let response = client
        .get(format!(
            "{DOWN}?bytes=0&xmatrix={}",
            crate::unix_millis_now()
        ))
        .timeout(Duration::from_secs(3))
        .header("Cache-Control", "no-cache")
        .header("Accept-Encoding", "identity")
        .send()
        .await
        .ok()?;
    response
        .status()
        .is_success()
        .then(|| start.elapsed().as_secs_f64() * 1000.0)
}

async fn idle_latency(client: &reqwest::Client) -> Vec<f64> {
    // Warm the connection so the sample measures request RTT, not DNS/TLS.
    let _ = latency(client).await;
    let mut samples = Vec::new();
    for _ in 0..10 {
        if let Some(ms) = latency(client).await {
            samples.push(ms);
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    samples
}

async fn endpoint_request_ms(client: &reqwest::Client, url: &str, hub_health: bool) -> Option<f64> {
    let start = Instant::now();
    let request = if hub_health {
        client.get(format!("{url}?xmatrix={}", crate::unix_millis_now()))
    } else {
        client.head(url)
    };
    let response = request
        .timeout(Duration::from_secs(5))
        .header("Cache-Control", "no-cache")
        .header("Accept-Encoding", "identity")
        .send()
        .await
        .ok()?;
    // Hub root returns 200 JSON; provider API origins often answer 401/404/421
    // to unauthenticated HEAD requests, which still proves an HTTPS round-trip.
    if hub_health && !response.status().is_success() {
        return None;
    }
    Some(start.elapsed().as_secs_f64() * 1000.0)
}

async fn probe_endpoint(client: &reqwest::Client, url: &str, hub_health: bool) -> Value {
    let _ = endpoint_request_ms(client, url, hub_health).await;
    let mut samples = Vec::new();
    for _ in 0..ENDPOINT_ATTEMPTS {
        if let Some(ms) = endpoint_request_ms(client, url, hub_health).await {
            samples.push(ms);
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    endpoint_value(ENDPOINT_ATTEMPTS, &samples)
}

async fn probe_harnesses(
    default_client: &reqwest::Client,
    targets: &[HarnessProbeTarget],
) -> Map<String, Value> {
    // Deduplicate harnesses that share the same provider origin and proxy.
    let mut groups: BTreeMap<(String, Option<ProxyOverride>), Vec<String>> = BTreeMap::new();
    for target in targets {
        groups
            .entry((target.url.clone(), target.proxy.clone()))
            .or_default()
            .push(target.harness.clone());
    }
    let mut results = Map::new();
    let mut in_flight: tokio::task::JoinSet<(Vec<String>, Value)> = tokio::task::JoinSet::new();
    for ((url, proxy), harnesses) in groups {
        if in_flight.len() >= MAX_CONCURRENT_ENDPOINT_PROBES
            && let Some(Ok((group_harnesses, reading))) = in_flight.join_next().await
        {
            for harness in group_harnesses {
                results.insert(harness, reading.clone());
            }
        }
        let client = match proxy.as_ref() {
            Some(override_proxy) => build_probe_client(Some(override_proxy)),
            None => Some(default_client.clone()),
        };
        in_flight.spawn(async move {
            let reading = match client {
                Some(client) => probe_endpoint(&client, &url, false).await,
                None => endpoint_value(ENDPOINT_ATTEMPTS, &[]),
            };
            (harnesses, reading)
        });
    }
    while let Some(joined) = in_flight.join_next().await {
        if let Ok((group_harnesses, reading)) = joined {
            for harness in group_harnesses {
                results.insert(harness, reading.clone());
            }
        }
    }
    results
}

async fn transfer(client: &reqwest::Client, upload: bool, bytes: usize) -> Option<Value> {
    let request = if upload {
        let mut payload = vec![0_u8; bytes];
        getrandom::fill(&mut payload).ok()?;
        client.post(UP).body(payload)
    } else {
        client.get(format!(
            "{DOWN}?bytes={bytes}&xmatrix={}",
            crate::unix_millis_now()
        ))
    };
    let start = Instant::now();
    let response = request
        .header("Cache-Control", "no-cache")
        .header("Accept-Encoding", "identity")
        .send()
        .await
        .ok()?;
    if !complete_response(response, if upload { 64 * 1024 } else { bytes }, !upload).await {
        return None;
    }
    let duration = start.elapsed().as_secs_f64() * 1000.0;
    (duration >= 1.0).then(|| {
        json!({"observedAt":timestamp(), "bytes":bytes,
        "durationMs":duration, "mbps":bytes as f64 * 8.0 / duration / 1000.0,
        "shortSample":duration < 250.0})
    })
}

async fn complete_response(mut response: reqwest::Response, limit: usize, exact: bool) -> bool {
    if !response.status().is_success() {
        return false;
    }
    let mut received = 0;
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) => received += chunk.len(),
            Ok(None) => break,
            Err(_) => return false,
        }
        if received > limit {
            return false;
        }
    }
    !exact || received == limit
}

async fn direction(client: &reqwest::Client, upload: bool) -> (Option<Value>, Option<f64>) {
    // Keep a second warm connection available for HTTP/1 loaded-RTT probes.
    let _ = tokio::join!(latency(client), latency(client));
    let (done, mut stopped) = tokio::sync::watch::channel(false);
    let transfer = async {
        let mut latest = None;
        // Adaptive size, at most 5.25 MiB per direction, once an hour.
        for bytes in [256 * 1024, 1024 * 1024, 4 * 1024 * 1024] {
            let Some(sample) = transfer(client, upload, bytes).await else {
                break;
            };
            let long_enough = sample["shortSample"] == false;
            latest = Some(sample);
            if long_enough {
                break;
            }
        }
        let _ = done.send(true);
        latest
    };
    let loaded_latency = async {
        let mut samples = Vec::new();
        loop {
            tokio::select! {
                _ = stopped.changed() => break,
                _ = tokio::time::sleep(Duration::from_millis(50)) => {}
            }
            tokio::select! {
                _ = stopped.changed() => break,
                ms = latency(client) => if let Some(ms) = ms { samples.push(ms); }
            }
        }
        summary(&samples).map(|(median, _, _)| median)
    };
    tokio::join!(transfer, loaded_latency)
}

async fn echo_probe() -> Option<bool> {
    let mut command = tokio::process::Command::new("ping");
    crate::process_tree::hide_tokio_console_window(&mut command);
    #[cfg(windows)]
    command.args(["-n", "1", "-w", "1000", "1.1.1.1"]);
    #[cfg(target_os = "macos")]
    command.args(["-n", "-c", "1", "-W", "1000", "1.1.1.1"]);
    #[cfg(not(any(windows, target_os = "macos")))]
    command.args(["-n", "-c", "1", "-W", "1", "1.1.1.1"]);
    command
        .stdin(std::process::Stdio::null())
        .env("LC_ALL", "C")
        .kill_on_drop(true);
    let output = tokio::time::timeout(Duration::from_millis(1500), command.output())
        .await
        .ok()?
        .ok()?;
    // Exit 2 includes unsupported flags, missing permission or local error.
    if output.status.code() == Some(2) {
        return None;
    }
    let success = output.status.success();
    // Windows ping may return success for a destination-unreachable reply.
    #[cfg(windows)]
    let success = success
        && String::from_utf8_lossy(&output.stdout)
            .to_ascii_lowercase()
            .contains("ttl=");
    Some(success)
}

async fn packet_loss() -> Option<Value> {
    let mut probes = tokio::task::JoinSet::new();
    let mut received = 0;
    for _ in 0..PACKETS {
        // At most ten launches/second and five children at once, including
        // Windows where one native ping process otherwise waits a full second.
        if probes.len() >= 5 {
            received += usize::from(probes.join_next().await?.ok()??);
        }
        probes.spawn(echo_probe());
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    while let Some(result) = probes.join_next().await {
        received += usize::from(result.ok()??);
    }
    // Total silence cannot distinguish filtered ICMP from actual path loss.
    (received > 0).then(|| {
        json!({"protocol":"icmp", "target":"1.1.1.1",
        "sent":PACKETS, "received":received})
    })
}

async fn measure(
    client: &reqwest::Client,
    hub_url: Option<&str>,
    harness_targets: &[HarnessProbeTarget],
    bandwidth: bool,
    transfers: &mut (Option<Value>, Option<Value>),
) -> Value {
    // Idle measurements must finish before introducing our own transfer load.
    let hub_probe = async {
        match hub_url {
            Some(url) => Some(probe_endpoint(client, url, true).await),
            None => None,
        }
    };
    let (samples, loss, hub, harnesses) = tokio::join!(
        idle_latency(client),
        packet_loss(),
        hub_probe,
        probe_harnesses(client, harness_targets),
    );
    let mut value = json!({"observedAt":timestamp(), "target":"cloudflare-speed",
        "protocol":"https", "attempts":10, "failures":10 - samples.len()});
    if let Some((median, p95, jitter)) = summary(&samples) {
        value["latencyMedianMs"] = json!(median);
        value["latencyP95Ms"] = json!(p95);
        value["jitterMs"] = json!(jitter);
    }
    if let Some(loss) = loss {
        value["packetLoss"] = loss;
    }
    if let Some(hub) = hub {
        value["hub"] = hub;
    }
    if !harnesses.is_empty() {
        value["harnesses"] = Value::Object(harnesses);
    }
    if bandwidth && !samples.is_empty() {
        let (mut down, loaded_down) = direction(client, false).await;
        let (mut up, loaded_up) = direction(client, true).await;
        if let (Some(sample), Some(ms)) = (&mut down, loaded_down) {
            sample["loadedLatencyMs"] = json!(ms);
        }
        if let (Some(sample), Some(ms)) = (&mut up, loaded_up) {
            sample["loadedLatencyMs"] = json!(ms);
        }
        *transfers = (down, up);
    }
    if let Some(down) = &transfers.0 {
        value["download"] = down.clone();
    }
    if let Some(up) = &transfers.1 {
        value["upload"] = up.clone();
    }
    value
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    use super::*;

    #[test]
    fn network_summary_preserves_tail_latency_and_consecutive_jitter() {
        assert_eq!(summary(&[]), None);
        assert_eq!(
            summary(&[10.0, 30.0, 20.0, 100.0]),
            Some((25.0, 100.0, 110.0 / 3.0))
        );
    }

    #[test]
    fn hub_probe_url_normalizes_origin_and_rejects_non_http() {
        assert_eq!(
            hub_probe_url("https://xmatrix-hub.xmatrix.sh/api/v1?x=1"),
            Some("https://xmatrix-hub.xmatrix.sh/".to_string())
        );
        assert_eq!(
            hub_probe_url("http://127.0.0.1:8787/ws"),
            Some("http://127.0.0.1:8787/".to_string())
        );
        assert_eq!(hub_probe_url("file:///etc/passwd"), None);
        assert_eq!(hub_probe_url("wss://xmatrix-hub.xmatrix.sh"), None);
    }

    #[test]
    fn proxy_override_reads_harness_env_without_empty_values() {
        let mut env = BTreeMap::new();
        env.insert("HTTPS_PROXY".to_string(), "   ".to_string());
        env.insert("all_proxy".to_string(), "http://127.0.0.1:7890".to_string());
        env.insert("NO_PROXY".to_string(), "localhost,127.0.0.1".to_string());
        assert_eq!(
            proxy_override_from_env(&env),
            Some(ProxyOverride {
                proxy_url: "http://127.0.0.1:7890".to_string(),
                no_proxy: Some("localhost,127.0.0.1".to_string()),
            })
        );
    }

    async fn spawn_status_server(
        status: &'static str,
        hits: Arc<AtomicUsize>,
    ) -> (std::net::SocketAddr, tokio::task::JoinHandle<()>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            loop {
                let Ok((mut socket, _)) = listener.accept().await else {
                    break;
                };
                let hits = hits.clone();
                tokio::spawn(async move {
                    let mut buf = [0_u8; 4096];
                    while let Ok(n) = socket.read(&mut buf).await {
                        if n == 0 {
                            break;
                        }
                        hits.fetch_add(1, Ordering::Relaxed);
                        let response = format!(
                            "HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: keep-alive\r\n\r\n"
                        );
                        if socket.write_all(response.as_bytes()).await.is_err() {
                            break;
                        }
                    }
                });
            }
        });
        (address, handle)
    }

    #[tokio::test]
    async fn hub_and_provider_probes_handle_status_codes_dedup_and_proxy_override() {
        crate::ensure_reqwest_crypto_provider();
        let hub_hits = Arc::new(AtomicUsize::new(0));
        let (hub_addr, hub_server) = spawn_status_server("200 OK", hub_hits.clone()).await;
        let provider_hits = Arc::new(AtomicUsize::new(0));
        let (provider_addr, provider_server) =
            spawn_status_server("404 Not Found", provider_hits.clone()).await;
        let proxy_hits = Arc::new(AtomicUsize::new(0));
        let (proxy_addr, proxy_server) =
            spawn_status_server("421 Misdirected Request", proxy_hits.clone()).await;

        let default_client = reqwest::Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(2))
            .build()
            .unwrap();
        let hub = probe_endpoint(&default_client, &format!("http://{hub_addr}/"), true).await;
        assert_eq!(hub["attempts"], ENDPOINT_ATTEMPTS);
        assert_eq!(hub["failures"], 0);
        assert!(hub["latencyMedianMs"].as_f64().is_some());
        assert_eq!(hub_hits.load(Ordering::Relaxed), ENDPOINT_ATTEMPTS + 1);

        // Two harnesses share one provider origin (deduplicated to one batch),
        // while a third uses an explicit harness proxy override.
        let targets = vec![
            HarnessProbeTarget {
                harness: "antigravity".to_string(),
                url: format!("http://{provider_addr}/"),
                proxy: None,
            },
            HarnessProbeTarget {
                harness: "gemini".to_string(),
                url: format!("http://{provider_addr}/"),
                proxy: None,
            },
            HarnessProbeTarget {
                harness: "claude".to_string(),
                url: "http://provider.invalid/".to_string(),
                proxy: Some(ProxyOverride {
                    proxy_url: format!("http://{proxy_addr}"),
                    no_proxy: None,
                }),
            },
        ];
        let results = probe_harnesses(&default_client, &targets).await;
        assert_eq!(results["antigravity"]["failures"], 0);
        assert_eq!(results["gemini"]["failures"], 0);
        assert_eq!(results["claude"]["failures"], 0);
        // Provider was hit once for both antigravity and gemini (1 warmup + 6 probes).
        assert_eq!(provider_hits.load(Ordering::Relaxed), ENDPOINT_ATTEMPTS + 1);
        // Proxy override intercepted requests for claude without leaking the proxy URL.
        assert_eq!(proxy_hits.load(Ordering::Relaxed), ENDPOINT_ATTEMPTS + 1);
        assert!(
            !serde_json::to_string(&results)
                .unwrap()
                .contains(&proxy_addr.to_string())
        );

        hub_server.abort();
        provider_server.abort();
        proxy_server.abort();
    }

    #[tokio::test]
    async fn oversized_or_incomplete_http_bodies_cannot_manufacture_a_bandwidth_sample() {
        crate::ensure_reqwest_crypto_provider();
        for (body, expected) in [("abcd", true), ("abc", false), ("abcde", false)] {
            let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let address = listener.local_addr().unwrap();
            let server = tokio::spawn(async move {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut request = [0_u8; 4096];
                let mut count = 0;
                while !request[..count]
                    .windows(4)
                    .any(|bytes| bytes == b"\r\n\r\n")
                {
                    let read = socket.read(&mut request[count..]).await.unwrap();
                    assert!(read > 0 && count + read < request.len());
                    count += read;
                }
                socket.write_all(format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes()).await.unwrap();
            });
            let client = reqwest::Client::builder()
                .no_proxy()
                .timeout(Duration::from_secs(2))
                .build()
                .unwrap();
            let response = client
                .get(format!("http://{address}"))
                .send()
                .await
                .unwrap();
            assert_eq!(complete_response(response, 4, true).await, expected);
            server.await.unwrap();
        }
    }
}
