//! The local daemons exchange bounded HTTP/1.1 JSON requests and responses with
//! explicit byte lengths so completion never depends on a later TCP FIN.
use crate::error::{CliError, Result};
use std::collections::HashMap;
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncReadExt as _, AsyncWrite, AsyncWriteExt as _};

#[derive(Debug)]
pub struct LocalHttpRequest {
    pub method: String,
    pub path: String,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
}

impl LocalHttpRequest {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .get(&name.to_ascii_lowercase())
            .map(String::as_str)
    }

    pub fn body_text(&self) -> std::result::Result<&str, String> {
        std::str::from_utf8(&self.body).map_err(|_| "request body must be UTF-8".to_string())
    }
}

pub async fn read_local_http_request<S: AsyncRead + Unpin>(
    stream: &mut S,
    max_header_bytes: usize,
    max_body_bytes: usize,
    timeout: Duration,
    require_http_1_1: bool,
) -> std::result::Result<LocalHttpRequest, &'static str> {
    tokio::time::timeout(timeout, async {
        let mut bytes = Vec::new();
        let mut chunk = [0_u8; 4096];
        let max_total = max_header_bytes.saturating_add(max_body_bytes);
        let (header_end, content_length) = loop {
            let read = stream
                .read(&mut chunk)
                .await
                .map_err(|_| "Failed to read local HTTP request")?;
            if read == 0 {
                return Err("Incomplete local HTTP request");
            }
            bytes.extend_from_slice(&chunk[..read]);
            if let Some(end) = bytes.windows(4).position(|window| window == b"\r\n\r\n") {
                if end > max_header_bytes {
                    return Err("Local HTTP request is too large");
                }
                let header_str = std::str::from_utf8(&bytes[..end])
                    .map_err(|_| "Local HTTP request headers are not UTF-8")?;
                let content_length = header_str
                    .lines()
                    .skip(1)
                    .find_map(|line| {
                        let (key, value) = line.split_once(':')?;
                        key.trim()
                            .eq_ignore_ascii_case("content-length")
                            .then(|| value.trim().parse::<usize>())
                    })
                    .transpose()
                    .map_err(|_| "Invalid content-length")?
                    .unwrap_or(0);
                if content_length > max_body_bytes || end + 4 + content_length > max_total {
                    return Err("Local HTTP request is too large");
                }
                break (end, content_length);
            }
            if bytes.len() > max_header_bytes {
                return Err("Local HTTP request is too large");
            }
        };
        while bytes.len() < header_end + 4 + content_length {
            let read = stream
                .read(&mut chunk)
                .await
                .map_err(|_| "Failed to read local HTTP request body")?;
            if read == 0 {
                return Err("Incomplete local HTTP request body");
            }
            bytes.extend_from_slice(&chunk[..read]);
            if bytes.len() > max_total {
                return Err("Local HTTP request is too large");
            }
        }
        let header_text = std::str::from_utf8(&bytes[..header_end])
            .map_err(|_| "Local HTTP request headers are not UTF-8")?;
        let mut lines = header_text.lines();
        let mut parts = lines
            .next()
            .ok_or("Invalid local HTTP request line")?
            .split_whitespace();
        let method = parts
            .next()
            .ok_or("Invalid local HTTP request line")?
            .to_string();
        let raw_path = parts.next().ok_or("Invalid local HTTP request line")?;
        if require_http_1_1 && (parts.next() != Some("HTTP/1.1") || parts.next().is_some()) {
            return Err("Invalid local HTTP request line");
        }
        let path = raw_path
            .split_once('?')
            .map_or(raw_path, |(path, _)| path)
            .to_string();
        let mut headers = HashMap::new();
        for line in lines {
            if let Some((key, value)) = line.split_once(':') {
                headers.insert(key.trim().to_ascii_lowercase(), value.trim().to_string());
            }
        }
        Ok(LocalHttpRequest {
            method,
            path,
            headers,
            body: bytes[header_end + 4..header_end + 4 + content_length].to_vec(),
        })
    })
    .await
    .map_err(|_| "Local HTTP request timed out")?
}

pub async fn write_local_http_json_response<S: AsyncWrite + Unpin>(
    stream: &mut S,
    status: &str,
    body: &str,
    no_store: bool,
    shutdown: bool,
) {
    let cache = if no_store {
        "cache-control: no-store\r\n"
    } else {
        ""
    };
    let response = format!(
        "HTTP/1.1 {status}\r\ncontent-type: application/json\r\n{cache}content-length: {}\r\nconnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes()).await;
    if shutdown {
        let _ = stream.shutdown().await;
    } else {
        let _ = stream.flush().await;
    }
}

pub async fn read_local_http_response(
    reader: &mut (impl AsyncRead + Unpin),
) -> Result<(u16, Vec<u8>)> {
    let mut bytes = Vec::new();
    let (status, body_start, content_length) = loop {
        if let Some(end) = bytes.windows(4).position(|window| window == b"\r\n\r\n") {
            if end > 16 * 1024 {
                return Err(invalid());
            }
            let headers = std::str::from_utf8(&bytes[..end]).map_err(|_| invalid())?;
            let mut lines = headers.split("\r\n");
            let mut status = lines.next().ok_or_else(invalid)?.split_whitespace();
            if !matches!(status.next(), Some("HTTP/1.1" | "HTTP/1.0")) {
                return Err(invalid());
            }
            let code = status.next().ok_or_else(invalid)?;
            if code.len() != 3 || !code.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err(invalid());
            }
            let code: u16 = code.parse().map_err(|_| invalid())?;
            let mut length = None;
            for line in lines {
                let (key, value) = line.split_once(':').ok_or_else(invalid)?;
                if key.eq_ignore_ascii_case("transfer-encoding") {
                    return Err(invalid());
                }
                if key.eq_ignore_ascii_case("content-length") {
                    let value = value.trim();
                    if length.is_some()
                        || value.is_empty()
                        || !value.bytes().all(|byte| byte.is_ascii_digit())
                    {
                        return Err(invalid());
                    }
                    let parsed: usize = value.parse().map_err(|_| invalid())?;
                    if parsed > 64 * 1024 {
                        return Err(invalid());
                    }
                    length = Some(parsed);
                }
            }
            break (code, end + 4, length.ok_or_else(invalid)?);
        }
        if bytes.len() > 16 * 1024 {
            return Err(invalid());
        }
        let mut chunk = [0_u8; 1024];
        let count = reader.read(&mut chunk).await?;
        if count == 0 {
            return Err(invalid());
        }
        bytes.extend_from_slice(&chunk[..count]);
    };
    while bytes.len() < body_start + content_length {
        let remaining = body_start + content_length - bytes.len();
        let mut chunk = [0_u8; 4096];
        let count = reader.read(&mut chunk[..remaining.min(4096)]).await?;
        if count == 0 {
            return Err(invalid());
        }
        bytes.extend_from_slice(&chunk[..count]);
    }
    Ok((
        status,
        bytes[body_start..body_start + content_length].to_vec(),
    ))
}

fn invalid() -> CliError {
    CliError::Auth("Local daemon HTTP response has invalid or incomplete framing".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn complete_json_returns_without_waiting_for_connection_close() {
        let (mut client, mut server) = tokio::io::duplex(1024);
        server
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n{}")
            .await
            .unwrap();
        let response = tokio::time::timeout(
            std::time::Duration::from_secs(1),
            read_local_http_response(&mut client),
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(response, (200, b"{}".to_vec()));
        drop(server);
    }

    #[tokio::test]
    async fn ambiguous_oversized_and_truncated_responses_fail_closed() {
        for raw in [
            "HTTP/1.1 200 OK\r\nContent-Length: 3\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nContent-Length: 2\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nContent-Length: 2\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nContent-Length: 65537\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\n\r\n{}",
        ] {
            assert!(read_local_http_response(&mut raw.as_bytes()).await.is_err());
        }
        let response = read_local_http_response(
            &mut b"HTTP/1.1 403 reason 200 OK\r\nContent-Length: 2\r\n\r\n{}".as_slice(),
        )
        .await
        .unwrap();
        assert_eq!(response.0, 403);
    }
}
