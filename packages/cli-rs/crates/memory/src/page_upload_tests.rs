use std::fs;
use std::net::TcpListener;
use std::time::Duration;

use serde_json::{Value, json};
use xmatrix_test_support::{EnvGuard, TempDir, http as http_fixture};

#[tokio::test]
async fn local_upload_sends_bytes_and_refuses_invalid_inputs() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    let dir = TempDir::new("page-upload");
    for (name, size) in [("bad.svg", 16), ("empty.png", 0)] {
        let bad = dir.join(name);
        fs::File::create(&bad).unwrap().set_len(size).unwrap();
        let res = super::upload("http://127.0.0.1:1", "test", "s", "p", &bad).await;
        assert!(matches!(
            res,
            Err(xmatrix_cli_core::error::CliError::Launch(_))
        ));
    }

    let path = dir.join("shot.JPEG");
    fs::write(&path, b"local screenshot").unwrap();

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let hub = format!("http://{}", listener.local_addr().unwrap());
    let server = std::thread::spawn(move || {
        let (mut hash, mut upload_path) = (String::new(), String::new());
        for step in 0..4 {
            let (mut socket, _) = listener.accept().unwrap();
            let (headers, bytes) = http_fixture::read_request(&mut socket);
            assert!(
                headers
                    .to_ascii_lowercase()
                    .contains("authorization: bearer test-upload-token")
            );
            let response = match step {
                0 => {
                    assert!(headers.starts_with("GET /api/spaces/s/pages/p "));
                    json!({"page": {"canEdit": true}})
                }
                1 => {
                    assert!(headers.starts_with("POST /api/relay-v2/private-r2/upload-intents "));
                    let body: Value = serde_json::from_slice(&bytes).unwrap();
                    assert_eq!(
                        (&body["visibilityScopeId"], &body["encodedSize"]),
                        (&json!("space:s"), &json!(16))
                    );
                    hash = body["contentHash"].as_str().unwrap().to_string();
                    upload_path = format!(
                        "/api/relay-v2/private-r2/uploads/{}/scope/space%3As",
                        body["intentId"].as_str().unwrap()
                    );
                    json!({"upload": {"finalPath": upload_path}})
                }
                2 => {
                    assert!(
                        headers.starts_with(&format!("PUT {upload_path} "))
                            && headers.contains("image/jpeg")
                    );
                    assert_eq!(bytes, b"local screenshot");
                    json!({"verified": true})
                }
                _ => {
                    assert!(headers.starts_with("POST /api/relay-v2/private-r2/blob-refs "));
                    let body: Value = serde_json::from_slice(&bytes).unwrap();
                    let expected_ref = format!("page-media:p:{hash}");
                    assert_eq!(body["ownerKind"], "page_media");
                    assert_eq!(body["ownerId"], "p");
                    assert_eq!(body["visibilityScopeId"], "space:s");
                    assert_eq!(body["refId"], expected_ref);
                    json!({"refId": expected_ref})
                }
            }
            .to_string();
            http_fixture::write_response(
                &mut socket,
                "200 OK",
                "application/json",
                response.as_bytes(),
            );
        }
    });

    let result = tokio::time::timeout(
        Duration::from_secs(20),
        super::upload(&hub, "test-upload-token", "s", "p", &path),
    )
    .await
    .unwrap();
    server.join().unwrap();
    assert_eq!(
        result.unwrap(),
        "![media](xmatrix:page-media/1c613d430fa27ec04a40e86427e258618595083ee33bdfa037cca49d30d447bc.jpg)"
    );
}

#[tokio::test]
async fn page_text_for_agent_downloads_images_concurrently() {
    use xmatrix_cli_core::hex::sha256_hex;

    let _ = rustls::crypto::ring::default_provider().install_default();
    let (img_a, img_b) = (b"page-image-alpha", b"page-image-bravo");
    let (file_a, file_b) = (
        format!("{}.png", sha256_hex(img_a)),
        format!("{}.png", sha256_hex(img_b)),
    );
    let body = format!("![a](xmatrix:page-media/{file_a})\n![b](xmatrix:page-media/{file_b})\n");
    let cache_root = TempDir::new("page-media-parallel");
    let _env = EnvGuard::new().set("XMATRIX_CONFIG_DIR", cache_root.path());

    let (exp_a, exp_b) = (
        format!("GET /api/spaces/s/pages/p/media/{file_a} "),
        format!("GET /api/spaces/s/pages/p/media/{file_b} "),
    );
    let (hub, server) = http_fixture::spawn_barrier_server(2, "image/png", move |headers, _| {
        if headers.starts_with(&exp_a) {
            img_a.to_vec()
        } else if headers.starts_with(&exp_b) {
            img_b.to_vec()
        } else {
            panic!("unexpected page media request: {headers}");
        }
    });

    let rendered = tokio::time::timeout(
        Duration::from_secs(5),
        crate::page::page_text_for_agent(&hub, "test-page-token", "s", "p", &body),
    )
    .await
    .expect("concurrent page image downloads must not deadlock on barrier");
    server.join().unwrap();

    for (file, bytes) in [(&file_a, img_a.as_slice()), (&file_b, img_b.as_slice())] {
        let cached = cache_root
            .join("attachment-cache")
            .join("page-media")
            .join(file);
        assert!(
            rendered.contains(&cached.display().to_string()),
            "{rendered}"
        );
        assert_eq!(fs::read(&cached).unwrap(), bytes);
    }
}
