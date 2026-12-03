// Formal SettledCache TTL expiry & bounded LRU eviction invariants.
// Proved by Z3 via `moon prove`.

///|
#export_name("cache_entry_alive")
pub fn cache_entry_alive(expires_at_ms : Int64, now_ms : Int64) -> Bool where {
  proof_ensure: res => if expires_at_ms <= now_ms { !res } else { res },
} {
  expires_at_ms > now_ms
}

///|
#export_name("cache_evict_count")
pub fn cache_evict_count(current_size : Int, max_entries : Int) -> Int where {
  proof_require: current_size >= 0,
  proof_require: max_entries >= 1,
  proof_ensure: res => res >= 0 && current_size - res <= max_entries,
  proof_ensure: res => if current_size <= max_entries { res == 0 } else { current_size - res == max_entries },
} {
  if current_size > max_entries {
    current_size - max_entries
  } else {
    0
  }
}
