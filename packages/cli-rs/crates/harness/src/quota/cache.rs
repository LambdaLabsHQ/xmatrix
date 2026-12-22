// Shared TTL caching, generation-fenced single-flight deduplication, and
// bounded HTTP JSON fetching behind every provider quota reader.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use colored::Colorize;
use serde_json::Value;

use crate::usage::LlmUsage;

const PROVIDER_USAGE_READ_TIMEOUT: Duration = Duration::from_secs(10);
pub(crate) const MAX_KEYED_SLOTS: usize = 128;

type CachedEntry<T> = (Instant, Option<T>);

fn is_fresh<T>(entry: &CachedEntry<T>, fresh_ttl: Duration, error_ttl: Duration) -> bool {
    let ttl = if entry.1.is_some() {
        fresh_ttl
    } else {
        error_ttl
    };
    entry.0.elapsed() < ttl
}

/// Distinct provider-owned account meters never reuse one another's observation.
pub(crate) enum AccountMeter {
    Cursor,
    /// OpenCode Go, read under a grant on an OpenCode release without the
    /// usage-limits route.
    OpenCode,
}

pub(crate) fn account_meter_cache(provider: AccountMeter) -> &'static ProviderUsageCache {
    static CURSOR: ProviderUsageCache = ProviderUsageCache::account_meter();
    static OPENCODE: ProviderUsageCache = ProviderUsageCache::account_meter();
    match provider {
        AccountMeter::Cursor => &CURSOR,
        AccountMeter::OpenCode => &OPENCODE,
    }
}

/// Send one bounded provider request and return its JSON body, logging failures
/// under `XMATRIX_<VENDOR>_QUOTA_DEBUG`.
pub(crate) async fn fetch_provider_json(
    vendor: &str,
    request: reqwest::RequestBuilder,
) -> Option<Value> {
    let report = |detail: String| {
        if std::env::var(format!(
            "XMATRIX_{}_QUOTA_DEBUG",
            vendor.to_ascii_uppercase()
        ))
        .is_ok()
        {
            eprintln!("{} {vendor} quota {detail}", "⚠".yellow().bold());
        }
    };
    let response = match request.timeout(PROVIDER_USAGE_READ_TIMEOUT).send().await {
        Ok(response) => response,
        Err(err) => {
            report(format!("read failed: {err}"));
            return None;
        }
    };
    if !response.status().is_success() {
        report(format!("read HTTP {}", response.status()));
        return None;
    }
    match response.json::<Value>().await {
        Ok(value) => Some(value),
        Err(err) => {
            report(format!("parse failed: {err}"));
            None
        }
    }
}

/// Keyed, bounded, generation-fenced TTL cache with per-key single-flight
/// deduplication. Separate TTLs apply to positive vs negative (error) entries.
pub(crate) struct KeyedCache<T> {
    slots: OnceLock<Mutex<HashMap<String, CachedEntry<T>>>>,
    gates: OnceLock<Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>>,
    generation: AtomicU64,
    fresh_ttl: Duration,
    error_ttl: Duration,
}

pub(crate) type KeyedProviderUsageCache = KeyedCache<LlmUsage>;

impl<T: Clone> KeyedCache<T> {
    pub const fn new(fresh_ttl: Duration, error_ttl: Duration) -> Self {
        Self {
            slots: OnceLock::new(),
            gates: OnceLock::new(),
            generation: AtomicU64::new(0),
            fresh_ttl,
            error_ttl,
        }
    }

    fn slots(&self) -> &Mutex<HashMap<String, CachedEntry<T>>> {
        self.slots.get_or_init(|| Mutex::new(HashMap::new()))
    }

    pub(crate) fn hit(&self, key: &str) -> Option<Option<T>> {
        let cache = self.slots().lock().ok()?;
        let entry = cache.get(key)?;
        is_fresh(entry, self.fresh_ttl, self.error_ttl).then(|| entry.1.clone())
    }

    pub(crate) fn hit_unless_forced(&self, key: &str, force: bool) -> Option<Option<T>> {
        if force { None } else { self.hit(key) }
    }

    pub(crate) fn store(&self, key: &str, value: Option<T>) {
        let Ok(mut cache) = self.slots().lock() else {
            return;
        };
        cache.insert(key.to_string(), (Instant::now(), value));
        if cache.len() <= MAX_KEYED_SLOTS {
            return;
        }
        cache.retain(|_, entry| is_fresh(entry, self.fresh_ttl, self.error_ttl));
        while cache.len() > MAX_KEYED_SLOTS {
            let Some(oldest) = cache
                .iter()
                .min_by_key(|(_, (fetched_at, _))| *fetched_at)
                .map(|(key, _)| key.clone())
            else {
                break;
            };
            cache.remove(&oldest);
        }
    }

    pub(crate) fn unavailable(&self, key: &str) -> Option<T> {
        self.store(key, None);
        None
    }

    pub(crate) fn clear(&self) {
        if let Ok(mut cache) = self.slots().lock() {
            cache.clear();
        }
    }

    /// Bump the generation counter and drop all cached slots so any in-flight
    /// read started before this point is discarded instead of poisoning the
    /// cache with a previous account's snapshot.
    pub(crate) fn invalidate(&self) {
        self.generation.fetch_add(1, Ordering::AcqRel);
        self.clear();
    }

    /// Run `read` for `key` unless another read for `key` is already in flight.
    pub(crate) async fn single_flight<F, Fut>(&self, key: &str, read: F) -> Option<T>
    where
        F: FnOnce() -> Fut,
        Fut: std::future::Future<Output = Option<T>>,
    {
        let asked = Instant::now();
        let gate = {
            let mut gates = self
                .gates
                .get_or_init(|| Mutex::new(HashMap::new()))
                .lock()
                .unwrap_or_else(|poison| poison.into_inner());
            gates.retain(|_, gate| Arc::strong_count(gate) > 1);
            gates.entry(key.to_string()).or_default().clone()
        };
        let _turn = gate.lock().await;
        let shared = self.slots().lock().ok().and_then(|cache| {
            let (fetched_at, value) = cache.get(key)?;
            (*fetched_at >= asked).then(|| value.clone())
        });
        match shared {
            Some(value) => value,
            None => read().await,
        }
    }

    /// Generation- and key-fenced single-flight read: discards results if
    /// [`Self::invalidate`] ran or `key_fn()` changed mid-flight, optionally
    /// retrying once when forced and the login key switched mid-flight.
    pub(crate) async fn read_fenced<K, F, Fut>(
        &self,
        force: bool,
        retry_on_switch: bool,
        key_fn: K,
        mut fetch: F,
    ) -> Option<T>
    where
        K: Fn() -> String,
        F: FnMut() -> Fut,
        Fut: std::future::Future<Output = Option<T>>,
    {
        let attempts = if retry_on_switch { 2 } else { 1 };
        for attempt in 0..attempts {
            let key = key_fn();
            if let Some(cached) = self.hit_unless_forced(&key, force || attempt > 0) {
                return cached;
            }
            let switched = AtomicBool::new(false);
            let result = self
                .single_flight(&key, || async {
                    let gen_before = self.generation.load(Ordering::Acquire);
                    let value = fetch().await;
                    let gen_same = self.generation.load(Ordering::Acquire) == gen_before;
                    let key_same = key_fn() == key;
                    if !gen_same || !key_same {
                        if gen_same && !key_same {
                            switched.store(true, Ordering::Release);
                        }
                        return None;
                    }
                    self.store(&key, value.clone());
                    value
                })
                .await;
            if retry_on_switch && switched.load(Ordering::Acquire) && force && attempt == 0 {
                continue;
            }
            return result;
        }
        None
    }

    pub(crate) async fn fetch_json(
        &self,
        key: &str,
        vendor: &str,
        request: reqwest::RequestBuilder,
    ) -> Option<Value> {
        let value = fetch_provider_json(vendor, request).await;
        if value.is_none() {
            self.store(key, None);
        }
        value
    }
}

/// Single-slot provider usage cache built on [`KeyedProviderUsageCache`].
pub(crate) struct ProviderUsageCache(KeyedProviderUsageCache);

impl ProviderUsageCache {
    pub const fn new(fresh_ttl: Duration, error_ttl: Duration) -> Self {
        Self(KeyedCache::new(fresh_ttl, error_ttl))
    }

    pub(crate) const fn account_meter() -> Self {
        Self::new(Duration::from_secs(120), Duration::from_secs(60))
    }

    pub(crate) fn store(&self, usage: Option<LlmUsage>) {
        self.0.store("", usage);
    }

    pub(crate) fn hit_unless_forced(&self, force: bool) -> Option<Option<LlmUsage>> {
        self.0.hit_unless_forced("", force)
    }

    pub(crate) fn clear(&self) {
        self.0.clear();
    }

    pub(crate) fn unavailable(&self) -> Option<LlmUsage> {
        self.0.unavailable("")
    }

    pub(crate) async fn fetch_json(
        &self,
        vendor: &str,
        request: reqwest::RequestBuilder,
    ) -> Option<Value> {
        self.0.fetch_json("", vendor, request).await
    }

    pub(crate) async fn read_json_with(
        &self,
        force: bool,
        vendor: &str,
        request: Option<reqwest::RequestBuilder>,
        parse: impl FnOnce(&Value) -> Option<LlmUsage>,
    ) -> Option<LlmUsage> {
        if super::quota_probes_disabled() {
            return None;
        }
        if let Some(cached) = self.hit_unless_forced(force) {
            return cached;
        }
        let Some(request) = request else {
            return self.unavailable();
        };
        let value = self.fetch_json(vendor, request).await?;
        let usage = parse(&value);
        self.store(usage.clone());
        usage
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::usage::LlmQuotaUsage;

    fn usage(observed_at: &str, percent: f64) -> LlmUsage {
        LlmUsage {
            quota_source: Some("provider_api".into()),
            quota_observed_at: Some(observed_at.into()),
            quota_usages: Some(vec![LlmQuotaUsage {
                label: Some("1w".into()),
                percent: Some(percent),
                ..Default::default()
            }]),
            ..Default::default()
        }
    }

    #[test]
    fn cache_ttls_account_isolation_negative_entries_and_eviction() {
        let (s1, s3) = (Duration::from_secs(1), Duration::from_secs(3));
        let past = Instant::now() - Duration::from_secs(2);
        let ok = (past, Some(usage("2026-09-21T18:00:00Z", 1.0)));
        assert!(is_fresh(&ok, s3, s1) && !is_fresh::<LlmUsage>(&(past, None), s3, s1));
        assert!(!is_fresh(&ok, Duration::ZERO, s1));

        let cache = KeyedProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));
        cache.store("home-a", Some(usage("2026-09-21T18:00:00Z", 100.0)));
        assert!(cache.hit("home-b").is_none());
        assert_eq!(
            cache
                .hit("home-a")
                .unwrap()
                .unwrap()
                .quota_observed_at
                .as_deref(),
            Some("2026-09-21T18:00:00Z")
        );

        cache.store("neg", None);
        assert!(cache.hit_unless_forced("neg", true).is_none());
        assert!(cache.hit_unless_forced("neg", false).is_some());

        let hr = Duration::from_secs(3600);
        let bounded = KeyedProviderUsageCache::new(hr, hr);
        for i in 0..(MAX_KEYED_SLOTS + 8) {
            bounded.store(
                &format!("home-{i}"),
                Some(usage("2026-09-21T18:00:00Z", 1.0)),
            );
        }
        assert!(bounded.hit("home-0").is_none());
        assert!(
            bounded
                .hit(&format!("home-{}", MAX_KEYED_SLOTS + 7))
                .is_some()
        );
    }

    #[tokio::test]
    async fn concurrent_reads_of_one_account_share_one_request() {
        use std::sync::atomic::AtomicUsize;
        let cache = KeyedProviderUsageCache::new(Duration::from_secs(120), Duration::from_secs(60));
        let reqs = AtomicUsize::new(0);
        let read = |key: &'static str| {
            let (cache, reqs) = (&cache, &reqs);
            async move {
                cache
                    .single_flight(key, || async {
                        reqs.fetch_add(1, Ordering::SeqCst);
                        tokio::time::sleep(Duration::from_millis(20)).await;
                        let r = Some(usage("2026-11-15T18:00:00Z", 100.0));
                        cache.store(key, r.clone());
                        r
                    })
                    .await
            }
        };
        let (a, b, c) = tokio::join!(read("a"), read("a"), read("b"));
        assert!(a.is_some() && b.is_some() && c.is_some() && reqs.load(Ordering::SeqCst) == 2);
        read("a").await;
        assert_eq!(reqs.load(Ordering::SeqCst), 3);
    }
}
