//! Bounded HTTP/1.1 JSON framing for local daemon sockets.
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

async fn read_http_head<S: AsyncRead + Unpin, E>(
    stream: &mut S,
    max_header_bytes: usize,
    on_io: impl Fn(std::io::Error) -> E,
    on_eof: impl Fn() -> E,
    on_too_large: impl Fn() -> E,
) -> std::result::Result<(Vec<u8>, usize), E> {
    let mut bytes = Vec::new();
    let mut chunk = [0_u8; 4096];
    loop {
        let read = stream.read(&mut chunk).await.map_err(&on_io)?;
        if read == 0 {
            return Err(on_eof());
        }
        bytes.extend_from_slice(&chunk[..read]);
        if let Some(end) = bytes.windows(4).position(|w| w == b"\r\n\r\n") {
            return if end > max_header_bytes {
                Err(on_too_large())
            } else {
                Ok((bytes, end))
            };
        }
        if bytes.len() > max_header_bytes {
            return Err(on_too_large());
        }
    }
}

async fn read_http_body<S: AsyncRead + Unpin, E>(
    stream: &mut S,
    mut bytes: Vec<u8>,
    body_start: usize,
    content_length: usize,
    max_total: usize,
    on_io: impl Fn(std::io::Error) -> E,
    on_eof: impl Fn() -> E,
    on_too_large: impl Fn() -> E,
) -> std::result::Result<Vec<u8>, E> {
    let mut chunk = [0_u8; 4096];
    let target = body_start + content_length;
    while bytes.len() < target {
        let cap = (target - bytes.len()).min(chunk.len());
        let read = stream.read(&mut chunk[..cap]).await.map_err(&on_io)?;
        if read == 0 {
            return Err(on_eof());
        }
        bytes.extend_from_slice(&chunk[..read]);
        if bytes.len() > max_total {
            return Err(on_too_large());
        }
    }
    Ok(bytes[body_start..target].to_vec())
}

pub async fn read_local_http_request<S: AsyncRead + Unpin>(
    stream: &mut S,
    max_header_bytes: usize,
    max_body_bytes: usize,
    timeout: Duration,
    require_http_1_1: bool,
) -> std::result::Result<LocalHttpRequest, &'static str> {
    tokio::time::timeout(timeout, async {
        let max_total = max_header_bytes.saturating_add(max_body_bytes);
        let (bytes, header_end) = read_http_head(
            stream,
            max_header_bytes,
            |_| "Failed to read local HTTP request",
            || "Incomplete local HTTP request",
            || "Local HTTP request is too large",
        )
        .await?;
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
            .map_or(raw_path, |(p, _)| p)
            .to_string();
        let mut headers = HashMap::new();
        let mut content_length = 0usize;
        for line in lines {
            if let Some((key, value)) = line.split_once(':') {
                let (k, v) = (key.trim().to_ascii_lowercase(), value.trim());
                if k == "content-length" {
                    content_length = v.parse().map_err(|_| "Invalid content-length")?;
                }
                headers.insert(k, v.to_string());
            }
        }
        if content_length > max_body_bytes || header_end + 4 + content_length > max_total {
            return Err("Local HTTP request is too large");
        }
        let body = read_http_body(
            stream,
            bytes,
            header_end + 4,
            content_length,
            max_total,
            |_| "Failed to read local HTTP request body",
            || "Incomplete local HTTP request body",
            || "Local HTTP request is too large",
        )
        .await?;
        Ok(LocalHttpRequest {
            method,
            path,
            headers,
            body,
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
    let (bytes, end) = read_http_head(reader, 16 * 1024, CliError::Io, invalid, invalid).await?;
    let headers = std::str::from_utf8(&bytes[..end]).map_err(|_| invalid())?;
    let mut lines = headers.split("\r\n");
    let mut status = lines.next().ok_or_else(invalid)?.split_whitespace();
    if !matches!(status.next(), Some("HTTP/1.1" | "HTTP/1.0")) {
        return Err(invalid());
    }
    let code = status.next().ok_or_else(invalid)?;
    if code.len() != 3 || !code.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid());
    }
    let status: u16 = code.parse().map_err(|_| invalid())?;
    let mut length = None;
    for line in lines {
        let (key, value) = line.split_once(':').ok_or_else(invalid)?;
        if key.eq_ignore_ascii_case("transfer-encoding") {
            return Err(invalid());
        }
        if key.eq_ignore_ascii_case("content-length") {
            let v = value.trim();
            if length.is_some() || v.is_empty() || !v.bytes().all(|b| b.is_ascii_digit()) {
                return Err(invalid());
            }
            let parsed: usize = v.parse().map_err(|_| invalid())?;
            if parsed > 64 * 1024 {
                return Err(invalid());
            }
            length = Some(parsed);
        }
    }
    let content_length = length.ok_or_else(invalid)?;
    let body = read_http_body(
        reader,
        bytes,
        end + 4,
        content_length,
        end + 4 + content_length,
        CliError::Io,
        invalid,
        invalid,
    )
    .await?;
    Ok((status, body))
}

fn invalid() -> CliError {
    CliError::Auth("Local daemon HTTP response has invalid or incomplete framing".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn local_http_response_returns_on_content_length_and_rejects_bad_framing() {
        let (mut client, mut server) = tokio::io::duplex(1024);
        server
            .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n{}")
            .await
            .unwrap();
        let resp = tokio::time::timeout(
            std::time::Duration::from_secs(1),
            read_local_http_response(&mut client),
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(resp, (200, b"{}".to_vec()));
        drop(server);

        for raw in [
            "HTTP/1.1 200 OK\r\nContent-Length: 3\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nContent-Length: 2\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nContent-Length: 2\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\nContent-Length: 65537\r\n\r\n{}",
            "HTTP/1.1 200 OK\r\n\r\n{}",
        ] {
            assert!(read_local_http_response(&mut raw.as_bytes()).await.is_err());
        }
        let r = read_local_http_response(
            &mut b"HTTP/1.1 403 reason 200 OK\r\nContent-Length: 2\r\n\r\n{}".as_slice(),
        )
        .await
        .unwrap();
        assert_eq!(r.0, 403);
    }
}
