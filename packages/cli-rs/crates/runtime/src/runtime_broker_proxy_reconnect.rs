use std::io::{self, Read};
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::time::Duration;

use serde::Deserialize;

const MAX_BROKER_STATE_BYTES: u64 = 4096;

pub(super) fn loopback_broker_address(url: &str) -> io::Result<SocketAddr> {
    let address = url
        .strip_prefix("http://")
        .and_then(|value| value.parse::<SocketAddr>().ok())
        .filter(|address| address.ip().is_loopback() && address.port() != 0)
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                "broker URL is not loopback HTTP",
            )
        })?;
    Ok(address)
}

fn discovered_broker_url(path: &Path) -> io::Result<Option<String>> {
    let metadata = match std::fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    };
    if metadata.file_type().is_symlink()
        || !metadata.is_file()
        || metadata.len() > MAX_BROKER_STATE_BYTES
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "unsafe broker state file",
        ));
    }
    let mut bytes = Vec::new();
    std::fs::File::open(path)?
        .take(MAX_BROKER_STATE_BYTES + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_BROKER_STATE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "oversized broker state file",
        ));
    }
    #[derive(Deserialize)]
    struct State {
        url: String,
    }
    let state: State = serde_json::from_slice(&bytes)
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "invalid broker state file"))?;
    loopback_broker_address(&state.url)?;
    Ok(Some(state.url))
}

/// Resolve legacy daemon routing before sending request bytes. An old port may
/// already have been reused, so a current Profile locator wins even if it accepts
/// connections. The caller retains its original scoped upstream capability.
pub(super) fn connect_broker_upstream(
    target_url: &str,
    state_path: &Path,
    timeout: Duration,
) -> io::Result<(TcpStream, String)> {
    loopback_broker_address(target_url)?;
    let selected = discovered_broker_url(state_path)?.unwrap_or_else(|| target_url.to_string());
    let stream = TcpStream::connect_timeout(&loopback_broker_address(&selected)?, timeout)?;
    Ok((stream, selected))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::TcpListener;
    use xmatrix_test_support::TempDir;

    fn listener() -> (TcpListener, String) {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", l.local_addr().unwrap());
        (l, url)
    }

    fn write_state(root: &TempDir, name: &str, url: &str) -> std::path::PathBuf {
        let path = root.join(name);
        std::fs::write(&path, serde_json::json!({ "url": url }).to_string()).unwrap();
        path
    }

    #[test]
    fn broker_reconnect_discovers_replacement_isolates_old_port_and_validates_state() {
        let root = TempDir::new("broker-reconnect");

        // 1. Replaced daemon port receives the original run proof.
        let (old, old_url) = listener();
        let (new, new_url) = listener();
        drop(old);
        let state = write_state(&root, "daemon-auth-broker.json", &new_url);
        let (mut up, sel) =
            connect_broker_upstream(&old_url, &state, Duration::from_secs(1)).unwrap();
        assert_eq!(sel, new_url);
        let (mut rx, _) = new.accept().unwrap();
        let req =
            b"GET /auth/token HTTP/1.1\r\nx-xmatrix-auth-capability: original-run-proof\r\n\r\n";
        up.write_all(req).unwrap();
        let mut got = vec![0; req.len()];
        rx.read_exact(&mut got).unwrap();
        assert_eq!(got, req);

        // 2. Reused old port never receives traffic when state points elsewhere.
        let (cur, cur_url) = listener();
        let (other, other_url) = listener();
        cur.set_nonblocking(true).unwrap();
        let state = write_state(&root, "daemon-request-broker.json", &other_url);
        let (mut up, sel) =
            connect_broker_upstream(&cur_url, &state, Duration::from_secs(1)).unwrap();
        assert_eq!(sel, other_url);
        let (mut rx, _) = other.accept().unwrap();
        up.write_all(b"POST").unwrap();
        let mut b = [0; 4];
        rx.read_exact(&mut b).unwrap();
        drop(rx);
        assert_eq!(cur.accept().unwrap_err().kind(), io::ErrorKind::WouldBlock);

        // 3. Discovery rejects off-host/malformed/oversized URLs and invalid JSON.
        for bad_url in [
            "https://127.0.0.1:1234",
            "http://192.0.2.1:1234",
            "http://localhost:1234",
            "http://127.0.0.1:0",
            "http://127.0.0.1:1234/auth/token",
        ] {
            let s = write_state(&root, "daemon-auth-broker.json", bad_url);
            assert_eq!(
                connect_broker_upstream(&old_url, &s, Duration::from_secs(1))
                    .unwrap_err()
                    .kind(),
                io::ErrorKind::InvalidData
            );
        }
        let s = root.join("daemon-auth-broker.json");
        for bytes in [
            vec![b' '; MAX_BROKER_STATE_BYTES as usize + 1],
            b"not-json".to_vec(),
        ] {
            std::fs::write(&s, bytes).unwrap();
            assert_eq!(
                connect_broker_upstream(&old_url, &s, Duration::from_secs(1))
                    .unwrap_err()
                    .kind(),
                io::ErrorKind::InvalidData
            );
        }

        // 4. Stays on captured broker when state is missing or unchanged.
        let (live, live_url) = listener();
        assert_eq!(
            connect_broker_upstream(
                &live_url,
                &root.join("missing.json"),
                Duration::from_secs(1)
            )
            .unwrap()
            .1,
            live_url
        );
        let same = write_state(&root, "same.json", &live_url);
        assert_eq!(
            connect_broker_upstream(&live_url, &same, Duration::from_secs(1))
                .unwrap()
                .1,
            live_url
        );
        drop(live);

        // 5. Symlinked state rejected on Unix.
        #[cfg(unix)]
        {
            let (_t, t_url) = listener();
            let target = write_state(&root, "target.json", &t_url);
            let link = root.join("symlink.json");
            std::os::unix::fs::symlink(target, &link).unwrap();
            assert_eq!(
                connect_broker_upstream(&old_url, &link, Duration::from_secs(1))
                    .unwrap_err()
                    .kind(),
                io::ErrorKind::InvalidData
            );
        }
    }
}
