#![recursion_limit = "512"]

/// Diagnostics this crate prints carry their time once a daemon asks for it
/// (see `daemon_log`); the name shadows the standard macro for every module
/// declared below.
macro_rules! eprintln {
    ($($arg:tt)*) => {
        $crate::daemon_log::eprintln(format_args!($($arg)*))
    };
}

/// Internal declarative macros for camelCase wire structs and tagged wire enums:
/// `field?: T` (skip_if None), `field?[]: T` (skip_if empty Vec),
/// `field?false: bool` (skip_if false), `field~: T` (default), `field: T`.
#[doc(hidden)]
#[macro_export]
macro_rules! __wire_fields {
    (@finish [struct $(#[$m:meta])* $v:vis $n:ident] [$($acc:tt)*]) => {
        #[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        $(#[$m])*
        $v struct $n { $($acc)* }
    };
    (@finish [variant $eh:tt [$($done:tt)*] $(#[$vm:meta])* $vn:ident $rest:tt] [$($acc:tt)*]) => {
        $crate::__wire_enum_variants! { @enum $eh @done [$($done)* $(#[$vm])* $vn { $($acc)* },] @rest $rest }
    };
    ($cb:tt [$($acc:tt)*]) => { $crate::__wire_fields!(@finish $cb [$($acc)*]); };
    ($cb:tt [$($acc:tt)*] $(#[$m:meta])* $v:vis $f:ident ?: $t:ty, $($r:tt)*) => {
        $crate::__wire_fields!($cb [$($acc)* $(#[$m])* #[serde(skip_serializing_if = "Option::is_none", default)] $v $f: Option<$t>,] $($r)*);
    };
    ($cb:tt [$($acc:tt)*] $(#[$m:meta])* $v:vis $f:ident ?[]: $t:ty, $($r:tt)*) => {
        $crate::__wire_fields!($cb [$($acc)* $(#[$m])* #[serde(skip_serializing_if = "Vec::is_empty", default)] $v $f: Vec<$t>,] $($r)*);
    };
    ($cb:tt [$($acc:tt)*] $(#[$m:meta])* $v:vis $f:ident ?false: bool, $($r:tt)*) => {
        $crate::__wire_fields!($cb [$($acc)* $(#[$m])* #[serde(default, skip_serializing_if = "std::ops::Not::not")] $v $f: bool,] $($r)*);
    };
    ($cb:tt [$($acc:tt)*] $(#[$m:meta])* $v:vis $f:ident ~: $t:ty, $($r:tt)*) => {
        $crate::__wire_fields!($cb [$($acc)* $(#[$m])* #[serde(default)] $v $f: $t,] $($r)*);
    };
    ($cb:tt [$($acc:tt)*] $(#[$m:meta])* $v:vis $f:ident : $t:ty, $($r:tt)*) => {
        $crate::__wire_fields!($cb [$($acc)* $(#[$m])* $v $f: $t,] $($r)*);
    };
}

#[macro_export]
macro_rules! wire_struct {
    ($($(#[$m:meta])* $v:vis struct $n:ident { $($fields:tt)* })*) => {
        $($crate::__wire_fields!([struct $(#[$m])* $v $n] [] $($fields)*);)*
    };
}

#[doc(hidden)]
#[macro_export]
macro_rules! __wire_enum_variants {
    (@enum [$(#[$m:meta])* $v:vis enum $n:ident ($tag:literal)] @done [$($done:tt)*] @rest []) => {
        #[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
        #[serde(tag = $tag, rename_all = "snake_case", rename_all_fields = "camelCase")]
        $(#[$m])*
        $v enum $n { $($done)* }
    };
    (@enum $eh:tt @done $done:tt @rest [$(#[$vm:meta])* $vn:ident { $($fields:tt)* }, $($rest:tt)*]) => {
        $crate::__wire_fields!([variant $eh $done $(#[$vm])* $vn [$($rest)*]] [] $($fields)*);
    };
}

#[macro_export]
macro_rules! wire_enum {
    ($(#[$m:meta])* $v:vis enum $n:ident (tag = $tag:literal) { $($variants:tt)* }) => {
        $crate::__wire_enum_variants! { @enum [$(#[$m])* $v enum $n ($tag)] @done [] @rest [$($variants)*] }
    };
}

pub mod access;
pub mod agent_instance_connection;
mod agent_instance_delivery;
pub mod agent_registration;
mod agent_runtime_issue;
pub mod agent_trace_read;
pub mod agent_trace_store;
pub mod atomic_limit;
pub mod attachment_cache;
pub mod auth;
pub mod backoff;
pub mod bootstrap;
pub mod bootstrap_prompts;
pub mod channel_read_context;
pub mod config;
pub mod daemon_auth;
pub mod daemon_control;
pub mod daemon_log;
pub mod daemon_record;
pub mod error;
pub mod failure_detail;
pub mod fs;
pub mod git_credential;
pub mod hex;
pub mod http;
pub mod hub_client;
pub mod hub_harness_registry;
pub mod human_connection;
pub mod instant;
pub mod local_http_response;
pub mod machine_daemon_connection;
pub mod machine_naming;
pub mod media_cache;
pub mod media_types;
pub mod document_interaction;
pub mod page_assistant_output;
pub mod page_co_write;
pub mod page_media;
pub mod presentation_barrier;
pub mod private_upload;
pub mod protocol;
pub mod quota_access;
pub mod route_key;
pub mod run_env;
pub mod space_ref;
pub mod stdout;
pub mod telemetry_consent;
pub mod text_input;
pub mod version;
pub mod websocket;
pub mod wire_compat;

#[cfg(test)]
#[path = "../tests/support/channel_fixtures.rs"]
mod channel_fixtures;

#[cfg(test)]
mod test_support;
