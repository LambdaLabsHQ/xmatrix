use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value};

use crate::error::{self, CliError};
use crate::http;
use crate::protocol::with_route;

#[derive(Clone, Copy)]
pub struct HubClient<'a> {
    pub url: &'a str,
    pub token: &'a str,
}

impl<'a> HubClient<'a> {
    pub fn new(url: &'a str, token: &'a str) -> Self {
        Self { url, token }
    }

    pub async fn request<T: DeserializeOwned>(
        self,
        method: &str,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        http::request_json(&with_route(self.url, route), method, Some(self.token), body).await
    }

    pub async fn get<T: DeserializeOwned>(self, route: &str) -> error::Result<T> {
        self.request("GET", route, None).await
    }

    pub async fn post<T: DeserializeOwned>(
        self,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        self.request("POST", route, body).await
    }

    pub async fn put<T: DeserializeOwned>(self, route: &str, body: Value) -> error::Result<T> {
        self.request("PUT", route, Some(body)).await
    }

    pub async fn patch<T: DeserializeOwned>(self, route: &str, body: Value) -> error::Result<T> {
        self.request("PATCH", route, Some(body)).await
    }

    pub async fn delete<T: DeserializeOwned>(
        self,
        route: &str,
        body: Option<Value>,
    ) -> error::Result<T> {
        self.request("DELETE", route, body).await
    }

    pub async fn field<T: DeserializeOwned>(
        self,
        method: &str,
        route: &str,
        body: Option<Value>,
        key: &str,
    ) -> error::Result<T> {
        let mut raw: Value = self.request(method, route, body).await?;
        let inner = raw
            .get_mut(key)
            .map(Value::take)
            .ok_or_else(|| CliError::Launch(format!("missing `{key}` in Hub response")))?;
        serde_json::from_value(inner).map_err(Into::into)
    }

    pub async fn get_field<T: DeserializeOwned>(self, route: &str, key: &str) -> error::Result<T> {
        self.field("GET", route, None, key).await
    }
}

pub fn enc(value: &str) -> String {
    urlencoding::encode(value).into_owned()
}

pub fn channel_path(channel_id: &str, suffix: &str) -> String {
    format!("/api/channels/{}{suffix}", enc(channel_id))
}

pub fn space_path(space_id: &str, suffix: &str) -> String {
    format!("/api/spaces/{}{suffix}", enc(space_id))
}

pub fn with_query(base: &str, params: &[(&str, Option<&str>)]) -> String {
    let query = params
        .iter()
        .filter_map(|(k, v)| {
            v.filter(|v| !v.is_empty())
                .map(|v| format!("{k}={}", enc(v)))
        })
        .collect::<Vec<_>>()
        .join("&");
    if query.is_empty() {
        base.to_string()
    } else {
        format!("{base}?{query}")
    }
}

pub fn non_empty(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|s| !s.is_empty())
}

pub fn str_map(pairs: &[(&str, Option<&str>)]) -> Map<String, Value> {
    let mut map = Map::new();
    for &(k, v) in pairs {
        put_opt_str(&mut map, k, v);
    }
    map
}

pub fn put_opt_str(map: &mut Map<String, Value>, key: &str, value: Option<&str>) {
    if let Some(value) = value {
        map.insert(key.into(), Value::String(value.to_string()));
    }
}

pub fn put_flag(map: &mut Map<String, Value>, key: &str, enabled: bool) {
    if enabled {
        map.insert(key.into(), Value::Bool(true));
    }
}

pub fn print_json<T: Serialize>(value: &T) -> error::Result<()> {
    println!("{}", serde_json::to_string_pretty(value)?);
    Ok(())
}

pub fn emit_json_or<T: Serialize>(
    json: bool,
    value: &T,
    fallback: impl FnOnce(),
) -> error::Result<()> {
    if json {
        print_json(value)
    } else {
        fallback();
        Ok(())
    }
}
