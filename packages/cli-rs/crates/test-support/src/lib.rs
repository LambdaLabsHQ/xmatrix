//! Shared RAII fixtures for `packages/cli-rs` unit and integration tests.
//! Dev-dependency only; never linked into release binaries.

#![deny(warnings)]

use std::ffi::{OsStr, OsString};
use std::ops::Deref;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock};

/// Deterministic 64-bit SplitMix PRNG for seeded property-based tests.
pub fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    z ^ (z >> 31)
}

/// Temporary directory that cleans itself up on `Drop` (best-effort on Windows).
#[derive(Debug)]
pub struct TempDir {
    path: PathBuf,
}

impl TempDir {
    /// Creates a unique temporary directory under `std::env::temp_dir()`.
    pub fn new(label: &str) -> Self {
        let id = uuid::Uuid::new_v4().simple().to_string();
        let dir = std::env::temp_dir().join(format!(
            "xmatrix-{label}-{}-{}",
            std::process::id(),
            &id[..8]
        ));
        Self::create(dir)
    }

    /// Creates a short-path temporary directory (`C:\xmt\<lbl>-<id>` on Windows)
    /// without a `\\?\` prefix so Git worktree/remote paths stay under MAX_PATH.
    pub fn short(label: &str) -> Self {
        let id = uuid::Uuid::new_v4().simple().to_string();
        let root = if cfg!(windows) {
            PathBuf::from(r"C:\xmt")
        } else {
            std::env::temp_dir().join("xmt")
        };
        let short_label: String = label.chars().take(3).collect();
        Self::create(root.join(format!("{short_label}-{}", &id[..8])))
    }

    fn create(dir: PathBuf) -> Self {
        std::fs::create_dir_all(&dir).unwrap();
        let abs = std::fs::canonicalize(&dir).unwrap_or(dir);
        let text = abs.to_string_lossy();
        let path = match text.strip_prefix(r"\\?\") {
            Some(stripped) => PathBuf::from(stripped),
            None => abs,
        };
        Self { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }
}

impl Deref for TempDir {
    type Target = Path;

    fn deref(&self) -> &Self::Target {
        &self.path
    }
}

impl AsRef<Path> for TempDir {
    fn as_ref(&self) -> &Path {
        &self.path
    }
}

impl AsRef<OsStr> for TempDir {
    fn as_ref(&self) -> &OsStr {
        self.path.as_os_str()
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

/// Serializes tests that mutate process-global environment variables.
pub fn process_env_lock() -> MutexGuard<'static, ()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Returns the active package's `CARGO_MANIFEST_DIR` at test runtime instead of
/// baking an absolute checkout path into the crate via `env!("CARGO_MANIFEST_DIR")`.
/// Compile-time `env!("CARGO_MANIFEST_DIR")` forces `kache` to keep the absolute
/// worktree path in the cache key, causing 100% cache misses across self-hosted
/// runner slots and local worktrees. Cargo and `cargo-nextest` both populate
/// `CARGO_MANIFEST_DIR` in the runtime environment of every test binary.
pub fn crate_manifest_dir() -> &'static str {
    static DIR: OnceLock<String> = OnceLock::new();
    DIR.get_or_init(|| {
        std::env::var("CARGO_MANIFEST_DIR")
            .expect("CARGO_MANIFEST_DIR must be set in the test environment (run via cargo test)")
    })
}

/// Holds the process-wide env lock and restores every modified variable on `Drop`.
pub struct EnvGuard {
    _lock: MutexGuard<'static, ()>,
    saved: Vec<(OsString, Option<OsString>)>,
}

impl Default for EnvGuard {
    fn default() -> Self {
        Self::new()
    }
}

impl EnvGuard {
    pub fn new() -> Self {
        Self {
            _lock: process_env_lock(),
            saved: Vec::new(),
        }
    }

    pub fn set(mut self, key: impl AsRef<OsStr>, value: impl AsRef<OsStr>) -> Self {
        self.set_var(key, value);
        self
    }

    pub fn remove(mut self, key: impl AsRef<OsStr>) -> Self {
        self.remove_var(key);
        self
    }

    pub fn set_many<K: AsRef<OsStr>, V: AsRef<OsStr>>(
        mut self,
        pairs: impl IntoIterator<Item = (K, V)>,
    ) -> Self {
        for (k, v) in pairs {
            self.set_var(k, v);
        }
        self
    }

    pub fn remove_many<K: AsRef<OsStr>>(mut self, keys: impl IntoIterator<Item = K>) -> Self {
        for k in keys {
            self.remove_var(k);
        }
        self
    }

    pub fn set_var(&mut self, key: impl AsRef<OsStr>, value: impl AsRef<OsStr>) {
        let key = key.as_ref();
        self.record(key);
        // SAFETY: `self._lock` serializes process-wide env mutations across test threads.
        unsafe { std::env::set_var(key, value) };
    }

    pub fn remove_var(&mut self, key: impl AsRef<OsStr>) {
        let key = key.as_ref();
        self.record(key);
        // SAFETY: `self._lock` serializes process-wide env mutations across test threads.
        unsafe { std::env::remove_var(key) };
    }

    fn record(&mut self, key: &OsStr) {
        if !self.saved.iter().any(|(existing, _)| existing == key) {
            self.saved.push((key.to_os_string(), std::env::var_os(key)));
        }
    }
}

impl Drop for EnvGuard {
    fn drop(&mut self) {
        for (key, previous) in self.saved.iter().rev() {
            match previous {
                // SAFETY: `self._lock` is still held until after `saved` drops.
                Some(value) => unsafe { std::env::set_var(key, value) },
                None => unsafe { std::env::remove_var(key) },
            }
        }
    }
}

/// Shared git command and repository seeding helpers.
pub mod git {
    use std::path::Path;
    use std::process::Command;

    pub fn available() -> bool {
        Command::new("git")
            .arg("--version")
            .output()
            .map(|output| output.status.success())
            .unwrap_or(false)
    }

    /// Returns a `git` command scrubbed of hook-inherited repo env vars so
    /// fixtures never mutate the caller's real worktree during pre-commit hooks.
    pub fn command() -> Command {
        let mut cmd = Command::new("git");
        cmd.env_remove("GIT_DIR")
            .env_remove("GIT_INDEX_FILE")
            .env_remove("GIT_WORK_TREE")
            .env_remove("GIT_OBJECT_DIRECTORY")
            .env_remove("GIT_ALTERNATE_OBJECT_DIRECTORIES");
        cmd
    }

    pub fn run(cwd: &Path, args: &[&str]) {
        let status = command().arg("-C").arg(cwd).args(args).status().unwrap();
        assert!(status.success(), "git {args:?} failed in {}", cwd.display());
    }

    pub fn output(cwd: &Path, args: &[&str]) -> String {
        let out = command().arg("-C").arg(cwd).args(args).output().unwrap();
        assert!(
            out.status.success(),
            "git {args:?} failed in {}: {}",
            cwd.display(),
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout).unwrap().trim().to_string()
    }

    pub fn run_no_cwd(args: &[&str]) {
        let status = command().args(args).status().unwrap();
        assert!(status.success(), "git {args:?} failed");
    }

    pub fn init_repo_with_commit(dir: &Path) {
        run(dir, &["init", "--quiet", "--initial-branch=main"]);
        run(dir, &["config", "user.email", "test@example.com"]);
        run(dir, &["config", "user.name", "Test"]);
        std::fs::write(dir.join("README.md"), "hello").unwrap();
        run(dir, &["add", "."]);
        run(dir, &["commit", "--quiet", "-m", "init"]);
    }

    pub fn seed_remote(remote: &Path, seed: &Path) -> String {
        std::fs::create_dir_all(remote).unwrap();
        std::fs::create_dir_all(seed).unwrap();
        run(
            remote,
            &["init", "--bare", "--quiet", "--initial-branch=main"],
        );
        init_repo_with_commit(seed);
        let remote_arg = remote.display().to_string();
        run(seed, &["remote", "add", "origin", &remote_arg]);
        run(seed, &["push", "--quiet", "-u", "origin", "main"]);
        remote_arg
    }
}

/// Shared local HTTP/1.1 mock server primitives.
pub mod http {
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::{Arc, Barrier};
    use std::thread::JoinHandle;
    use std::time::Duration;

    pub fn content_length(headers: &str) -> Option<usize> {
        headers.lines().find_map(|line| {
            line.to_ascii_lowercase()
                .strip_prefix("content-length:")
                .and_then(|value| value.trim().parse::<usize>().ok())
        })
    }

    pub fn read_request(socket: &mut TcpStream) -> (String, Vec<u8>) {
        // Accepted sockets inherit non-blocking mode from a non-blocking
        // TcpListener on Windows (Winsock2), which would fail read_line with
        // WSAEWOULDBLOCK before the client flushes its request.
        socket.set_nonblocking(false).unwrap();
        socket
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        let mut input = BufReader::new(socket);
        let mut headers = String::new();
        loop {
            let mut line = String::new();
            input.read_line(&mut line).unwrap();
            let end = line == "\r\n";
            headers.push_str(&line);
            if end {
                break;
            }
        }
        let mut body = vec![0; content_length(&headers).unwrap_or(0)];
        input.read_exact(&mut body).unwrap();
        (headers, body)
    }

    pub fn write_response(socket: &mut TcpStream, status: &str, content_type: &str, body: &[u8]) {
        write!(
            socket,
            "HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        )
        .unwrap();
        socket.write_all(body).unwrap();
    }

    pub fn spawn_barrier_server<F>(
        count: usize,
        content_type: &'static str,
        respond: F,
    ) -> (String, JoinHandle<()>)
    where
        F: Fn(&str, &[u8]) -> Vec<u8> + Send + Sync + 'static,
    {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base_url = format!("http://{}", listener.local_addr().unwrap());
        let barrier = Arc::new(Barrier::new(count));
        let respond = Arc::new(respond);
        let handle = std::thread::spawn(move || {
            let mut workers = Vec::with_capacity(count);
            for _ in 0..count {
                let (mut socket, _) = listener.accept().unwrap();
                let barrier = Arc::clone(&barrier);
                let respond = Arc::clone(&respond);
                workers.push(std::thread::spawn(move || {
                    let (headers, body) = read_request(&mut socket);
                    let payload = respond(&headers, &body);
                    barrier.wait();
                    write_response(&mut socket, "200 OK", content_type, &payload);
                }));
            }
            for worker in workers {
                worker.join().unwrap();
            }
        });
        (base_url, handle)
    }

    pub fn accept_before(listener: &TcpListener, timeout: Duration, failure: &str) -> TcpStream {
        let deadline = std::time::Instant::now() + timeout;
        loop {
            match listener.accept() {
                Ok((stream, _)) => {
                    stream.set_nonblocking(false).unwrap();
                    return stream;
                }
                Err(error)
                    if error.kind() == std::io::ErrorKind::WouldBlock
                        && std::time::Instant::now() < deadline =>
                {
                    std::thread::sleep(Duration::from_millis(5));
                }
                Err(error) => panic!("{failure}: {error}"),
            }
        }
    }

    pub async fn accept_single_request(
        listener: &tokio::net::TcpListener,
    ) -> (tokio::net::TcpStream, String) {
        use tokio::io::AsyncReadExt;
        let (mut stream, _) = listener.accept().await.unwrap();
        let mut request = vec![0_u8; 4096];
        let read = stream.read(&mut request).await.unwrap();
        let request = String::from_utf8_lossy(&request[..read]).to_string();
        (stream, request)
    }

    pub async fn spawn_single_request_server<F>(
        handler: impl FnOnce(tokio::net::TcpStream, String) -> F + Send + 'static,
    ) -> (std::net::SocketAddr, tokio::task::JoinHandle<F::Output>)
    where
        F: std::future::Future + Send + 'static,
        F::Output: Send + 'static,
    {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (stream, request) = accept_single_request(&listener).await;
            handler(stream, request).await
        });
        (address, server)
    }

    pub async fn read_async_request(stream: &mut tokio::net::TcpStream) -> String {
        use tokio::io::AsyncReadExt;
        let mut request = Vec::new();
        let mut buffer = [0_u8; 1_024];
        loop {
            let read = stream.read(&mut buffer).await.unwrap();
            assert!(read > 0, "HTTP request closed before its body");
            request.extend_from_slice(&buffer[..read]);
            let Some(header_end) = request.windows(4).position(|window| window == b"\r\n\r\n")
            else {
                continue;
            };
            let headers = String::from_utf8_lossy(&request[..header_end + 4]);
            let len = content_length(&headers).unwrap_or(0);
            if request.len() >= header_end + 4 + len {
                return String::from_utf8(request).unwrap();
            }
        }
    }

    pub async fn write_async_json(stream: &mut tokio::net::TcpStream, status: &str, payload: &str) {
        use tokio::io::AsyncWriteExt;
        let response = format!(
            "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
            payload.len()
        );
        stream.write_all(response.as_bytes()).await.unwrap();
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn read_request_switches_nonblocking_socket_back_to_blocking() {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let addr = listener.local_addr().unwrap();
            listener.set_nonblocking(true).unwrap();

            let client = std::thread::spawn(move || {
                let mut stream = TcpStream::connect(addr).unwrap();
                std::thread::sleep(Duration::from_millis(30));
                stream
                    .write_all(
                        b"GET /health HTTP/1.1\r\nHost: localhost\r\nContent-Length: 0\r\n\r\n",
                    )
                    .unwrap();
                let mut response = String::new();
                stream.read_to_string(&mut response).unwrap();
                response
            });

            let mut server = accept_before(&listener, Duration::from_secs(5), "accept test client");
            // Simulate Winsock2 inheriting non-blocking mode from the listener.
            server.set_nonblocking(true).unwrap();
            let (headers, body) = read_request(&mut server);
            assert!(headers.starts_with("GET /health HTTP/1.1\r\n"));
            assert!(body.is_empty());
            write_response(&mut server, "200 OK", "text/plain", b"ok");
            drop(server);

            let response = client.join().unwrap();
            assert!(response.ends_with("\r\n\r\nok"));
        }
    }
}
