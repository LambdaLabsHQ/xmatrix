//! The owner's remote sign-in to a harness (`login_*` harness actions). The
//! daemon runs the preset's official sign-in command with piped I/O, or in a
//! pseudo-terminal when its prompt refuses a pipe, reads the verification URL
//! and one-time code from its output, and keeps the process waiting until the
//! owner finishes on that page. The argv, the output patterns and the status
//! command come from the compiled registry only.
use std::collections::BTreeMap;
use std::io::{Read, Write};
use std::process::Stdio;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use regex::Regex;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::ChildStdin;
use tokio::sync::{oneshot, watch};
use xmatrix_cli_agent::AgentPreset;
use xmatrix_cli_agent::management::{HarnessLogin, LoginFlow, LoginStatus};
use xmatrix_cli_core::machine_daemon_connection::{
    HarnessAction, HarnessActionResult, HarnessActionStatus, HarnessLoginProgress,
    HarnessLoginState,
};

use crate::runtime_daemon_harness_action::{
    probed_item, registry_preset, result, run_recipe, with_tail,
};
use crate::runtime_daemon_harness_inventory::{
    harness_command, resolve_launcher, resolve_recipe_program, resolve_recipe_program_checked,
};

/// How long a sign-in command may take to print its URL and code.
const START_TIMEOUT: Duration = Duration::from_secs(45);
/// Device codes expire after about 15 minutes; a sign-in left waiting longer
/// is ended so no process outlives its code.
const SESSION_TTL: Duration = Duration::from_secs(15 * 60);
/// After a pasted code, the harness only exchanges it for a token.
const EXCHANGE_TIMEOUT: Duration = Duration::from_secs(2 * 60);
const LOGOUT_TIMEOUT: Duration = Duration::from_secs(60);
const STATUS_TIMEOUT: Duration = Duration::from_secs(15);
const OUTPUT_KEEP: usize = 16 * 1024;
const URL_MAX: usize = 2048;
const USER_CODE_MAX: usize = 64;
const POLL: Duration = Duration::from_millis(200);
/// Wide enough that a sign-in link is never wrapped by the terminal size.
const TERMINAL_COLS: u16 = 1000;
const TERMINAL_ROWS: u16 = 50;

/// Where a pasted code goes: the sign-in's stdin pipe, or its terminal.
enum Input {
    Pipe(ChildStdin),
    /// Behind a lock so a waiting `Session` can be shared while it waits.
    Terminal(Mutex<Box<dyn Write + Send>>),
}

impl Input {
    async fn send_line(&mut self, code: &str) -> std::io::Result<()> {
        match self {
            Self::Pipe(stdin) => {
                stdin.write_all(format!("{code}\n").as_bytes()).await?;
                stdin.flush().await
            }
            // A terminal submits a line on Enter, which is a carriage return.
            Self::Terminal(writer) => {
                let writer = writer
                    .get_mut()
                    .map_err(|_| std::io::Error::other("the sign-in terminal is unavailable"))?;
                writer.write_all(format!("{code}\r").as_bytes())?;
                writer.flush()
            }
        }
    }
}

/// One waiting sign-in per preset; starting again replaces it.
struct Session {
    /// Finish checks the exact connection that produced the prompt.
    login: HarnessLogin,
    /// The URL and code it printed, offered again after a refused code.
    prompt: (String, Option<String>),
    input: Option<Input>,
    output: Arc<Mutex<Vec<u8>>>,
    /// `Some(exit code)` once the process ended.
    exited: watch::Receiver<Option<Option<i32>>>,
    stop: Option<oneshot::Sender<()>>,
}

impl Session {
    fn end(&mut self) {
        if let Some(stop) = self.stop.take() {
            let _ = stop.send(());
        }
    }
}

static SESSIONS: LazyLock<Mutex<BTreeMap<String, Session>>> =
    LazyLock::new(|| Mutex::new(BTreeMap::new()));

/// ANSI escape sequences, then every control character except newline and tab.
pub(crate) fn plain_output(bytes: &[u8]) -> String {
    static ANSI: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-_]")
            .expect("ANSI pattern")
    });
    ANSI.replace_all(&String::from_utf8_lossy(bytes), "")
        .chars()
        .filter(|c| matches!(c, '\n' | '\t') || !c.is_control())
        .collect()
}

fn capture(pattern: &str, text: &str) -> Option<String> {
    let found = Regex::new(pattern)
        .ok()?
        .captures(text)?
        .get(1)?
        .as_str()
        .trim()
        .to_string();
    (!found.is_empty()).then_some(found)
}

/// The verification URL and code a sign-in printed, once both are complete.
pub(crate) fn prompt(login: &HarnessLogin, text: &str) -> Option<(String, Option<String>)> {
    let url = capture(&login.url_regex, text)
        .filter(|url| url.len() <= URL_MAX && url.starts_with("https://"))
        .filter(|url| !url.chars().any(char::is_whitespace))?;
    let code = match &login.code_regex {
        Some(pattern) => Some(capture(pattern, text).filter(|code| code.len() <= USER_CODE_MAX)?),
        None => None,
    };
    Some((url, code))
}

fn progress(state: HarnessLoginState, flow: LoginFlow) -> HarnessLoginProgress {
    HarnessLoginProgress {
        state,
        flow: Some(flow.as_str().to_string()),
        verification_uri: None,
        user_code: None,
    }
}

fn answer(
    preset_id: &str,
    action: HarnessAction,
    status: HarnessActionStatus,
    login: Option<HarnessLoginProgress>,
) -> HarnessActionResult {
    let mut answer = result(preset_id, action, status);
    answer.login = login;
    answer
}

/// Append output, keeping only its most recent part.
fn keep(output: &Mutex<Vec<u8>>, bytes: &[u8]) {
    if let Ok(mut output) = output.lock() {
        output.extend_from_slice(bytes);
        if output.len() > 2 * OUTPUT_KEEP {
            let excess = output.len() - OUTPUT_KEEP;
            output.drain(..excess);
        }
    }
}

async fn pump(mut reader: impl AsyncRead + Unpin, output: Arc<Mutex<Vec<u8>>>) {
    let mut chunk = [0u8; 4096];
    while let Ok(read) = reader.read(&mut chunk).await {
        if read == 0 {
            return;
        }
        keep(&output, &chunk[..read]);
    }
}

/// `pump` for a terminal's blocking reader; it ends when the terminal closes.
fn pump_blocking(mut reader: Box<dyn Read + Send>, output: Arc<Mutex<Vec<u8>>>) {
    let mut chunk = [0u8; 4096];
    while let Ok(read) = reader.read(&mut chunk) {
        if read == 0 {
            return;
        }
        keep(&output, &chunk[..read]);
    }
}

fn snapshot(output: &Mutex<Vec<u8>>) -> Vec<u8> {
    output
        .lock()
        .map(|output| output.clone())
        .unwrap_or_default()
}

/// The harness's own launcher binds the same binary inventory reports.
fn program(preset: &AgentPreset, command: &str) -> Option<std::path::PathBuf> {
    if command == preset.runtime || preset.launcher_names.iter().any(|name| name == command) {
        resolve_launcher(preset)
    } else {
        resolve_recipe_program(&preset.id, command)
    }
}

fn take_session(preset_id: &str) -> Option<Session> {
    SESSIONS.lock().ok()?.remove(preset_id)
}

/// Remove the preset's session only if it is still the one this caller holds.
fn take_same_session(preset_id: &str, output: &Arc<Mutex<Vec<u8>>>) -> Option<Session> {
    let mut sessions = SESSIONS.lock().ok()?;
    let same = sessions
        .get(preset_id)
        .is_some_and(|session| Arc::ptr_eq(&session.output, output));
    same.then(|| sessions.remove(preset_id)).flatten()
}

/// Owner-requested sign-in work on one preset.
pub(crate) async fn execute(
    preset_id: &str,
    action: HarnessAction,
    code: Option<&str>,
) -> HarnessActionResult {
    let Some((preset, login)) = registry_preset(preset_id)
        .and_then(|preset| Some((preset, preset.management.as_ref()?.login.as_ref()?)))
    else {
        return result(preset_id, action, HarnessActionStatus::Unsupported);
    };
    let mut outcome = match action {
        HarnessAction::LoginStart => start(preset, login, action).await,
        HarnessAction::LoginStartAccount => {
            let Some(account) = preset
                .management
                .as_ref()
                .and_then(|m| m.account_login.as_ref())
            else {
                return result(preset_id, action, HarnessActionStatus::Unsupported);
            };
            start(preset, account, action).await
        }
        HarnessAction::LoginFinish => finish(preset, login, code).await,
        HarnessAction::LoginCancel => {
            if let Some(mut session) = take_session(&preset.id) {
                session.end();
            }
            answer(
                &preset.id,
                action,
                HarnessActionStatus::Succeeded,
                Some(progress(HarnessLoginState::Cancelled, login.flow)),
            )
        }
        HarnessAction::Logout => logout(preset, login).await,
        _ => result(preset_id, action, HarnessActionStatus::Unsupported),
    };
    if !matches!(
        action,
        HarnessAction::LoginStart | HarnessAction::LoginStartAccount
    ) || outcome.status != HarnessActionStatus::Succeeded
    {
        let mut item = probed_item(preset).await;
        // When `login_finish` just succeeded (the official sign-in CLI exited 0
        // and did not report signed-out), do not leave the refreshed inventory
        // stuck on `"unknown"` if the follow-up network status command timed out.
        if action == HarnessAction::LoginFinish
            && outcome.status == HarnessActionStatus::Succeeded
            && let Some(obj) = item.as_mut().and_then(serde_json::Value::as_object_mut)
            && obj.get("login").and_then(serde_json::Value::as_str) == Some("unknown")
        {
            obj.insert("login".into(), serde_json::Value::String("signed_in".into()));
        }
        outcome.item = item;
    }
    outcome
}

/// Drop pre-started standby wrappers and cached provider quota for `preset`
/// once its sign-in changed so neither the next Run nor the next quota probe
/// inherits the previous account.
async fn reset_after_account_change(preset: &AgentPreset) {
    crate::discard_standby_slots_for_preset(preset);
    xmatrix_harness::quota::invalidate_quota_cache(&preset.id).await;
}

async fn logout(preset: &AgentPreset, login: &HarnessLogin) -> HarnessActionResult {
    let Some(recipe) = login.logout.as_ref() else {
        return result(
            &preset.id,
            HarnessAction::Logout,
            HarnessActionStatus::Unsupported,
        );
    };
    if let Some(mut session) = take_session(&preset.id) {
        session.end();
    }
    let outcome = run_recipe(&preset.id, HarnessAction::Logout, recipe, LOGOUT_TIMEOUT).await;
    reset_after_account_change(preset).await;
    outcome
}

fn sign_in_failed(
    preset: &AgentPreset,
    action: HarnessAction,
    login: &HarnessLogin,
    text: &str,
) -> HarnessActionResult {
    let mut failed = with_tail(
        result(&preset.id, action, HarnessActionStatus::Failed),
        text,
    );
    failed.login = Some(progress(HarnessLoginState::Failed, login.flow));
    failed
}

async fn start(
    preset: &AgentPreset,
    login: &HarnessLogin,
    action: HarnessAction,
) -> HarnessActionResult {
    let failed = |text: &str| sign_in_failed(preset, action, login, text);
    if let Some(mut previous) = take_session(&preset.id) {
        previous.end();
    }
    let program = match resolve_recipe_program_checked(&preset.id, &login.start.command) {
        Ok(program) => program,
        Err(error) => return failed(&error.to_string()),
    };
    let output = Arc::new(Mutex::new(Vec::new()));
    let (exit_tx, exited) = watch::channel(None);
    let (stop, stopped) = oneshot::channel::<()>();
    let ends = Ends {
        output: output.clone(),
        exit_tx,
        stopped,
    };
    let spawned = if login.terminal {
        spawn_in_terminal(&program, login, ends)
    } else {
        spawn_piped(&program, login, ends)
    };
    let input = match spawned {
        Ok(input) => input,
        Err(error) => return failed(&error),
    };
    let session = Session {
        login: login.clone(),
        prompt: (String::new(), None),
        input: Some(input),
        output: output.clone(),
        exited: exited.clone(),
        stop: Some(stop),
    };
    wait_for_prompt(preset, action, session).await
}

/// Register the process before waiting for output, so cancel also works while
/// it is starting. A cancelled/replaced start cannot publish a later prompt.
async fn wait_for_prompt(
    preset: &AgentPreset,
    action: HarnessAction,
    mut session: Session,
) -> HarnessActionResult {
    let login = &session.login.clone();
    let failed = |text: &str| sign_in_failed(preset, action, login, text);
    let output = session.output.clone();
    let exited = session.exited.clone();
    {
        let Ok(mut sessions) = SESSIONS.lock() else {
            session.end();
            return failed("the sign-in session is unavailable");
        };
        sessions.insert(preset.id.clone(), session);
    }
    let deadline = tokio::time::Instant::now() + START_TIMEOUT;
    loop {
        let text = plain_output(&snapshot(&output));
        {
            let Ok(mut sessions) = SESSIONS.lock() else {
                return failed("the sign-in session is unavailable");
            };
            let current = sessions
                .get_mut(&preset.id)
                .filter(|current| Arc::ptr_eq(&current.output, &output));
            let Some(current) = current else {
                return answer(
                    &preset.id,
                    action,
                    HarnessActionStatus::Succeeded,
                    Some(progress(HarnessLoginState::Cancelled, login.flow)),
                );
            };
            if let Some((url, code)) = prompt(login, &text) {
                current.prompt = (url.clone(), code.clone());
                return answer(
                    &preset.id,
                    action,
                    HarnessActionStatus::Succeeded,
                    Some(HarnessLoginProgress {
                        state: HarnessLoginState::AwaitingUser,
                        flow: Some(login.flow.as_str().to_string()),
                        verification_uri: Some(url),
                        user_code: code,
                    }),
                );
            }
        }
        let exited_code = *exited.borrow();
        if exited_code.is_some() || tokio::time::Instant::now() >= deadline {
            if let Some(mut current) = take_same_session(&preset.id, &output) {
                current.end();
            }
            if let Some(exit_code) = exited_code {
                // Give stdout/stderr pumps a brief moment to flush final output after exit.
                tokio::time::sleep(Duration::from_millis(50)).await;
                let text = plain_output(&snapshot(&output));
                let detail = if exit_code == Some(0) {
                    let note = "The sign-in command exited without printing a sign-in link.";
                    if text.trim().is_empty() {
                        note.to_string()
                    } else {
                        format!("{}\n{note}", text.trim_end())
                    }
                } else {
                    text
                };
                let mut outcome = failed(&detail);
                outcome.exit_code = exit_code.map(i64::from);
                return outcome;
            }
            let timeout = format!("No sign-in link after {} seconds.", START_TIMEOUT.as_secs());
            return failed(&if text.trim().is_empty() {
                timeout
            } else {
                format!("{}\n{timeout}", text.trim_end())
            });
        }
        tokio::time::sleep(POLL).await;
    }
}

/// Where a started sign-in reports: its output, its exit, and the owner's stop.
struct Ends {
    output: Arc<Mutex<Vec<u8>>>,
    exit_tx: watch::Sender<Option<Option<i32>>>,
    stopped: oneshot::Receiver<()>,
}

/// Start the sign-in with piped I/O. Its supervisor owns the process: it ends
/// with the process, on a cancel, or when the code would have expired.
fn spawn_piped(
    program: &std::path::Path,
    login: &HarnessLogin,
    mut ends: Ends,
) -> Result<Input, String> {
    let name = &login.start.command;
    let mut command = harness_command(program, &login.start.args);
    command.stdin(Stdio::piped()).envs(&login.start.env);
    let mut child = command
        .spawn()
        .map_err(|error| format!("could not start {name}: {error}"))?;
    let mut tree = match crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child) {
        Ok(tree) => tree,
        Err(error) => {
            let _ = child.start_kill();
            return Err(format!("could not guard {name}: {error}"));
        }
    };
    if let Some(stdout) = child.stdout.take() {
        tokio::spawn(pump(stdout, ends.output.clone()));
    }
    if let Some(stderr) = child.stderr.take() {
        tokio::spawn(pump(stderr, ends.output));
    }
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| format!("{name} has no stdin"))?;
    tokio::spawn(async move {
        let code = tokio::select! {
            status = child.wait() => status.ok().and_then(|status| status.code()),
            _ = &mut ends.stopped => None,
            () = tokio::time::sleep(SESSION_TTL) => None,
        };
        let _ = tree.terminate();
        let _ = child.kill().await;
        let _ = ends.exit_tx.send(Some(code));
    });
    Ok(Input::Pipe(stdin))
}

/// Start the sign-in in a pseudo-terminal, for prompts that refuse a pipe.
/// The supervisor ends it exactly as `spawn_piped` does.
fn spawn_in_terminal(
    program: &std::path::Path,
    login: &HarnessLogin,
    ends: Ends,
) -> Result<Input, String> {
    let Ends {
        output,
        exit_tx,
        stopped,
    } = ends;
    let mut stopped = stopped;
    let name = &login.start.command;
    let home = dirs::home_dir().map(|home| home.to_string_lossy().into_owned());
    let env: Vec<(String, String)> = login
        .start
        .env
        .iter()
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    let program = program.to_string_lossy().into_owned();
    let args = login.start.args.clone();
    let name_owned = name.clone();
    // The terminal's slave end is not `Send` and must outlive the process
    // (on Windows it is the pseudo-console), so one thread owns the terminal
    // from spawn to exit and hands back only what the supervisor needs.
    let (ready_tx, ready) = std::sync::mpsc::channel();
    let (wait_tx, waited) = oneshot::channel();
    std::thread::spawn(move || {
        let terminal = match xmatrix_cli_terminal::pty::PtyWrapper::spawn(
            &program,
            &args,
            home.as_deref(),
            &env,
            TERMINAL_COLS,
            TERMINAL_ROWS,
        ) {
            Ok(terminal) => terminal,
            Err(error) => {
                let _ = ready_tx.send(Err(format!(
                    "could not start {name_owned} in a terminal: {error}"
                )));
                return;
            }
        };
        let (reader, writer, master, mut child, slave) = terminal.take_reader();
        let tree = match crate::process_tree::guard_portable_pty_child(child.as_mut()) {
            Ok(tree) => tree,
            Err(error) => {
                let _ = ready_tx.send(Err(format!("could not guard {name_owned}: {error}")));
                return;
            }
        };
        let killer = child.clone_killer();
        std::thread::spawn(move || pump_blocking(reader, output));
        if ready_tx.send(Ok((writer, killer, tree))).is_err() {
            let _ = child.kill();
            return;
        }
        let code = child
            .wait()
            .ok()
            .and_then(|status| i32::try_from(status.exit_code()).ok());
        // The terminal closes only after its process is gone.
        drop((master, slave));
        let _ = wait_tx.send(code);
    });
    let (writer, mut killer, mut tree) = ready
        .recv()
        .map_err(|_| format!("could not start {name} in a terminal"))??;
    tokio::spawn(async move {
        let code = tokio::select! {
            code = waited => code.ok().flatten(),
            _ = &mut stopped => None,
            () = tokio::time::sleep(SESSION_TTL) => None,
        };
        let _ = tree.terminate();
        let _ = killer.kill();
        let _ = exit_tx.send(Some(code));
    });
    Ok(Input::Terminal(Mutex::new(writer)))
}

async fn finish(
    preset: &AgentPreset,
    login: &HarnessLogin,
    code: Option<&str>,
) -> HarnessActionResult {
    let action = HarnessAction::LoginFinish;
    let Some(mut session) = take_session(&preset.id) else {
        return sign_in_failed(
            preset,
            action,
            login,
            "no sign-in is waiting on this machine; start it again",
        );
    };
    let login = &session.login.clone();
    let failed = |text: &str| sign_in_failed(preset, action, login, text);
    if login.flow == LoginFlow::UrlPasteCode {
        let Some(code) = code.map(str::trim).filter(|code| !code.is_empty()) else {
            // Put it back: the owner can still paste the code.
            if let Ok(mut sessions) = SESSIONS.lock() {
                sessions.entry(preset.id.clone()).or_insert(session);
            }
            return failed("paste the code the sign-in page showed");
        };
        let mark = snapshot(&session.output).len();
        let written = match session.input.as_mut() {
            Some(input) => input.send_line(code).await,
            None => Err(std::io::Error::other("the sign-in no longer reads input")),
        };
        if let Err(error) = written {
            session.end();
            return failed(&format!("could not hand the code to the sign-in: {error}"));
        }
        if let Some(refusal) = refused(login, &session, mark).await {
            // The same sign-in still waits: offer its link again for another code.
            let mut answer = failed(&refusal);
            answer.login = Some(HarnessLoginProgress {
                state: HarnessLoginState::AwaitingUser,
                flow: Some(login.flow.as_str().to_string()),
                verification_uri: Some(session.prompt.0.clone()),
                user_code: session.prompt.1.clone(),
            });
            if let Ok(mut sessions) = SESSIONS.lock() {
                sessions.entry(preset.id.clone()).or_insert(session);
            }
            return answer;
        }
    }
    let wait = match login.flow {
        LoginFlow::UrlPasteCode => EXCHANGE_TIMEOUT,
        LoginFlow::DeviceCode => SESSION_TTL,
    };
    let output = session.output.clone();
    let mut exited = session.exited.clone();
    // Stay registered while waiting, so the owner's cancel can still end it.
    if let Ok(mut sessions) = SESSIONS.lock() {
        sessions.insert(preset.id.clone(), session);
    }
    let ended = tokio::time::timeout(wait, exited.wait_for(Option::is_some))
        .await
        .ok()
        .and_then(|value| value.ok().map(|value| *value));
    let current = take_same_session(&preset.id, &output);
    let exit_code = match ended {
        Some(value) => value,
        None => {
            if let Some(mut session) = current {
                session.end();
            }
            return failed("the sign-in did not finish in time");
        }
    };
    let text = plain_output(&snapshot(&output));
    let status_check = if exit_code == Some(Some(0)) {
        match &login.status {
            Some(recipe) => check_status(preset, recipe).await.map(|(ok, _)| ok),
            None => Some(true),
        }
    } else {
        Some(false)
    };
    let signed_in = login_finish_succeeded(exit_code, status_check);
    if !signed_in {
        let mut failed = failed(&text);
        failed.exit_code = exit_code.flatten().map(i64::from);
        return failed;
    }
    reset_after_account_change(preset).await;
    answer(
        &preset.id,
        action,
        HarnessActionStatus::Succeeded,
        Some(progress(HarnessLoginState::SignedIn, login.flow)),
    )
}

/// The harness's refusal of a pasted code, read from output after `mark`
/// until the harness exits or the exchange would have finished.
async fn refused(login: &HarnessLogin, session: &Session, mark: usize) -> Option<String> {
    let pattern = Regex::new(login.rejected_regex.as_deref()?).ok()?;
    let deadline = tokio::time::Instant::now() + EXCHANGE_TIMEOUT;
    while tokio::time::Instant::now() < deadline && session.exited.borrow().is_none() {
        let output = snapshot(&session.output);
        let text = plain_output(output.get(mark.min(output.len())..).unwrap_or_default());
        if let Some(found) = pattern.find(&text) {
            let line = text[found.start()..]
                .lines()
                .next()
                .unwrap_or_default()
                .trim();
            return Some(line.to_string());
        }
        tokio::time::sleep(POLL).await;
    }
    None
}

const ACCOUNT_MAX: usize = 160;

/// Normalize and validate a harness account label (such as an email address).
/// Fails closed on control characters, oversize values, or token-shaped strings
/// so credentials can never enter inventory metadata.
pub(crate) fn sanitize_login_account(raw: &str) -> Option<String> {
    let trimmed = raw
        .trim()
        .trim_matches(|ch| matches!(ch, '"' | '\'' | '<' | '>' | ',' | ';'));
    if trimmed.is_empty()
        || trimmed.chars().count() > ACCOUNT_MAX
        || trimmed.chars().any(char::is_control)
    {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if [
        "sk-",
        "pk-",
        "ghp_",
        "gho_",
        "github_pat_",
        "xai-",
        "eyj",
        "bearer ",
        "ya29.",
        "aiza",
    ]
    .iter()
    .any(|prefix| lower.starts_with(prefix))
    {
        return None;
    }
    // Reject long opaque secret-like blobs that contain neither '@' nor whitespace.
    if trimmed.len() >= 32 && !trimmed.contains('@') && !trimmed.chars().any(char::is_whitespace) {
        return None;
    }
    Some(trimmed.to_string())
}

pub(crate) fn account_from_status_output(recipe: &LoginStatus, text: &str) -> Option<String> {
    let pattern = recipe.account_regex.as_deref()?;
    let captured = capture(pattern, text)?;
    sanitize_login_account(&captured)
}

fn gemini_account_from_json(raw: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    let active = value.get("active").and_then(serde_json::Value::as_str)?;
    sanitize_login_account(active)
}

fn grok_account_from_auth_json(raw: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    let root = value.as_object()?;
    for entry in root.values() {
        let Some(email) = entry.get("email").and_then(serde_json::Value::as_str) else {
            continue;
        };
        if let Some(account) = sanitize_login_account(email) {
            return Some(account);
        }
    }
    None
}

fn antigravity_account_from_json(raw: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    let email = value
        .get("id_token_email")
        .or_else(|| value.get("email"))
        .and_then(serde_json::Value::as_str)?;
    sanitize_login_account(email)
}

fn read_bounded_login_file(path: &std::path::Path) -> Option<String> {
    let metadata = std::fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > 256 * 1024 {
        return None;
    }
    let mut text = String::new();
    std::fs::File::open(path)
        .ok()?
        .take(256 * 1024 + 1)
        .read_to_string(&mut text)
        .ok()?;
    (text.len() <= 256 * 1024).then_some(text)
}

fn non_empty_env(env: &dyn Fn(&str) -> Option<String>, name: &str) -> bool {
    env(name).is_some_and(|value| !value.trim().is_empty())
}

fn expand_tilde_path(raw: &str, home: Option<&std::path::Path>) -> Option<std::path::PathBuf> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(rest) = trimmed
        .strip_prefix("~/")
        .or_else(|| trimmed.strip_prefix("~\\"))
    {
        return home.map(|base| base.join(rest));
    }
    if trimmed == "~" {
        return home.map(std::path::Path::to_path_buf);
    }
    Some(std::path::PathBuf::from(trimmed))
}

fn json_has_non_empty_string_key(raw: &str, keys: &[&str]) -> bool {
    let Ok(value) = serde_json::from_str::<serde_json::Value>(raw) else {
        return false;
    };
    let Some(object) = value.as_object() else {
        return false;
    };
    keys.iter().any(|key| {
        object
            .get(*key)
            .and_then(serde_json::Value::as_str)
            .is_some_and(|s| !s.trim().is_empty())
    })
}

fn unquoted_line_value(raw: &str) -> Option<&str> {
    let trimmed = raw.trim();
    let value = match trimmed.chars().next()? {
        quote @ ('"' | '\'') => trimmed[1..].split(quote).next()?,
        _ => trimmed.split(" #").next()?.trim(),
    };
    (!value.is_empty()).then_some(value)
}

fn gemini_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    let vertex_enabled = env("GOOGLE_GENAI_USE_VERTEXAI").is_some_and(|v| {
        matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes")
    }) && non_empty_env(env, "GOOGLE_CLOUD_PROJECT");
    if non_empty_env(env, "GEMINI_API_KEY")
        || non_empty_env(env, "GOOGLE_API_KEY")
        || non_empty_env(env, "GOOGLE_APPLICATION_CREDENTIALS")
        || vertex_enabled
    {
        return ("signed_in", None);
    }
    if let Some(dir) = home.map(|base| base.join(".gemini")) {
        if let Some(raw) = read_bounded_login_file(&dir.join("google_accounts.json"))
            && let Some(account) = gemini_account_from_json(&raw)
        {
            return ("signed_in", Some(account));
        }
        if let Some(raw) = read_bounded_login_file(&dir.join("oauth_creds.json"))
            && json_has_non_empty_string_key(&raw, &["access_token", "refresh_token", "id_token"])
        {
            return ("signed_in", None);
        }
    }
    ("signed_out", None)
}

fn visit_yaml_section_entries(
    raw: &str,
    mut on_entry: impl FnMut(&str, &str, &str) -> bool,
) {
    let mut section = "";
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if !line.starts_with([' ', '\t']) {
            section = trimmed.strip_suffix(':').unwrap_or("");
            continue;
        }
        if !section.is_empty()
            && let Some((key, value)) = trimmed.split_once(':')
            && let Some(val) = unquoted_line_value(value)
            && on_entry(section, key.trim(), val)
        {
            break;
        }
    }
}

fn dsh_credentials_yaml_has_secret(raw: &str) -> bool {
    let mut found = false;
    visit_yaml_section_entries(raw, |section, key, _value| {
        if matches!(section, "refs" | "records") && unquoted_line_value(key).is_some() {
            found = true;
            return true;
        }
        false
    });
    found
}

fn dotenv_has_non_empty_key(raw: &str, name: &str) -> bool {
    raw.lines().any(|line| {
        let line = line.trim();
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((key, value)) = line.split_once('=') else {
            return false;
        };
        key.trim() == name
            && unquoted_line_value(value).is_some_and(|value| {
                let value = value.trim();
                !value.is_empty() && !value.starts_with(['#', '$', '`'])
            })
    })
}

fn deepseek_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    if non_empty_env(env, "DEEPSEEK_API_KEY") {
        return ("signed_in", None);
    }
    let dsh_home = env("DSH_HOME")
        .and_then(|value| expand_tilde_path(&value, home))
        .or_else(|| home.map(|base| base.join(".dsh")));
    if let Some(dir) = dsh_home {
        if let Some(raw) = read_bounded_login_file(&dir.join(".credentials.yaml"))
            && dsh_credentials_yaml_has_secret(&raw)
        {
            return ("signed_in", None);
        }
        if let Some(raw) = read_bounded_login_file(&dir.join(".env"))
            && dotenv_has_non_empty_key(&raw, "DEEPSEEK_API_KEY")
        {
            return ("signed_in", None);
        }
    }
    ("signed_out", None)
}

fn copilot_config_account(raw: &str) -> Option<Option<String>> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    let root = value.as_object()?;
    if let Some(login) = root
        .get("last_logged_in_user")
        .and_then(|user| user.get("login"))
        .and_then(serde_json::Value::as_str)
        .and_then(sanitize_login_account)
    {
        return Some(Some(login));
    }
    if let Some(users) = root
        .get("logged_in_users")
        .and_then(serde_json::Value::as_array)
        && !users.is_empty()
    {
        let first = users.iter().find_map(|entry| {
            entry
                .get("login")
                .and_then(serde_json::Value::as_str)
                .and_then(sanitize_login_account)
        });
        return Some(first);
    }
    None
}

fn gh_hosts_github_account(raw: &str) -> Option<Option<String>> {
    let mut found_auth = false;
    let mut user: Option<String> = None;
    visit_yaml_section_entries(raw, |section, key, val| {
        if section != "github.com" {
            return false;
        }
        match key {
            "user" => {
                found_auth = true;
                if user.is_none() {
                    user = sanitize_login_account(val);
                }
            }
            "oauth_token" => found_auth = true,
            _ => {}
        }
        false
    });
    found_auth.then_some(user)
}

fn copilot_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    if non_empty_env(env, "COPILOT_GITHUB_TOKEN")
        || non_empty_env(env, "GH_TOKEN")
        || non_empty_env(env, "GITHUB_TOKEN")
    {
        return ("signed_in", None);
    }
    let mut config_paths = Vec::new();
    if let Some(xdg) = env("XDG_CONFIG_HOME").and_then(|v| expand_tilde_path(&v, home)) {
        config_paths.push(xdg.join("copilot").join("config.json"));
    }
    if let Some(base) = home {
        config_paths.push(base.join(".copilot").join("config.json"));
    }
    for path in config_paths {
        if let Some(raw) = read_bounded_login_file(&path)
            && let Some(account) = copilot_config_account(&raw)
        {
            return ("signed_in", account);
        }
    }
    let gh_hosts = env("GH_CONFIG_DIR")
        .and_then(|v| expand_tilde_path(&v, home))
        .or_else(|| {
            env("XDG_CONFIG_HOME")
                .and_then(|v| expand_tilde_path(&v, home))
                .map(|dir| dir.join("gh"))
        })
        .or_else(|| home.map(|base| base.join(".config").join("gh")))
        .map(|dir| dir.join("hosts.yml"));
    if let Some(path) = gh_hosts
        && let Some(raw) = read_bounded_login_file(&path)
        && let Some(account) = gh_hosts_github_account(&raw)
    {
        return ("signed_in", account);
    }
    ("signed_out", None)
}

fn kimi_config_toml_has_credential(raw: &str) -> bool {
    raw.lines().any(|line| {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            return false;
        }
        let Some((key, value)) = trimmed.split_once('=') else {
            return false;
        };
        matches!(key.trim(), "api_key" | "access_token" | "refresh_token")
            && unquoted_line_value(value).is_some()
    })
}

fn kimi_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    if non_empty_env(env, "KIMI_API_KEY") || non_empty_env(env, "MOONSHOT_API_KEY") {
        return ("signed_in", None);
    }
    let mut roots = Vec::new();
    if let Some(custom) = env("KIMI_CODE_HOME").and_then(|v| expand_tilde_path(&v, home)) {
        roots.push(custom);
    }
    if let Some(base) = home {
        roots.push(base.join(".kimi-code"));
        roots.push(base.join(".kimi"));
    }
    for root in roots {
        let creds_dir = root.join("credentials");
        if let Ok(entries) = std::fs::read_dir(&creds_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|ext| ext.to_str()) == Some("json")
                    && let Some(raw) = read_bounded_login_file(&path)
                    && json_has_non_empty_string_key(
                        &raw,
                        &["access_token", "refresh_token", "token"],
                    )
                {
                    return ("signed_in", None);
                }
            }
        }
        if let Some(raw) = read_bounded_login_file(&root.join("config.toml"))
            && kimi_config_toml_has_credential(&raw)
        {
            return ("signed_in", None);
        }
    }
    ("signed_out", None)
}

fn auggie_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    if non_empty_env(env, "AUGMENT_SESSION_AUTH") || non_empty_env(env, "AUGMENT_API_TOKEN") {
        return ("signed_in", None);
    }
    if let Some(path) = home.map(|base| base.join(".augment").join("session.json"))
        && let Some(raw) = read_bounded_login_file(&path)
        && json_has_non_empty_string_key(&raw, &["accessToken", "access_token", "token"])
    {
        return ("signed_in", None);
    }
    ("signed_out", None)
}

/// Positive evidence only. These tools can also use OS keychains, profiles,
/// custom providers or keyless local models, so absence remains unknown.
/// Only fixed vendor variable names are read from the process environment.
fn configured_login(
    preset_id: &str,
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> bool {
    let has = |name| non_empty_env(env, name);
    let root = |name: &str, default: &str| {
        env(name)
            .and_then(|value| expand_tilde_path(&value, home))
            .or_else(|| home.map(|base| base.join(default)))
            .filter(|dir| dir.is_absolute())
    };
    match preset_id {
        "amp" => has("AMP_API_KEY"),
        "junie" => has("JUNIE_API_KEY"),
        "codebuddy" => has("CODEBUDDY_API_KEY"),
        "cline" => has("CLINE_API_KEY"),
        "droid" => has("FACTORY_API_KEY"),
        "prime" => has("PRIME_API_KEY"),
        "goose" => has("GOOSE_PROVIDER") && has("GOOSE_MODEL") && has("GOOSE_PROVIDER__API_KEY"),
        "vibe" => {
            has("MISTRAL_API_KEY")
                || root("VIBE_HOME", ".vibe")
                    .and_then(|dir| read_bounded_login_file(&dir.join(".env")))
                    .is_some_and(|raw| dotenv_has_non_empty_key(&raw, "MISTRAL_API_KEY"))
        }
        "pi" => root("PI_CODING_AGENT_DIR", ".pi/agent").is_some_and(|dir| pi_configured(&dir)),
        "qwen" => home
            .and_then(|dir| read_login_json(&dir.join(".qwen/settings.json")))
            .is_some_and(|settings| qwen_configured(&settings, env)),
        "autohand" => root("AUTOHAND_HOME", ".autohand").is_some_and(|dir| {
            // Do not read a shadowed JSON configuration.
            if ["config.toml", "config.yaml", "config.yml"]
                .iter()
                .any(|file| dir.join(file).exists())
            {
                return false;
            }
            let Some(config) = read_login_json(&dir.join("config.json")) else {
                return false;
            };
            let auth = &config["auth"];
            configured_string(&auth["token"])
                && auth["expiresAt"]
                    .as_str()
                    .and_then(|expiry| {
                        time::OffsetDateTime::parse(
                            expiry,
                            &time::format_description::well_known::Rfc3339,
                        )
                        .ok()
                    })
                    .is_some_and(|expiry| expiry > time::OffsetDateTime::now_utc())
        }),
        "reasonix" => {
            let dir = if cfg!(windows) && env("REASONIX_HOME").is_none() {
                env("APPDATA").map(|path| std::path::PathBuf::from(path).join("reasonix"))
            } else {
                root("REASONIX_HOME", ".reasonix")
            };
            dir.is_some_and(|dir| reasonix_configured(&dir) == Some(true))
        }
        _ => false,
    }
}

fn read_login_json(path: &std::path::Path) -> Option<serde_json::Value> {
    serde_json::from_str(&read_bounded_login_file(path)?).ok()
}

fn configured_string(value: &serde_json::Value) -> bool {
    value.as_str().is_some_and(|s| {
        let s = s.trim();
        !s.is_empty() && !s.starts_with(['!', '$'])
    })
}

/// Ignore command-backed keys. Running a provider preflight could execute
/// a configured !command, and an inactive provider does not verify the default.
fn pi_configured(dir: &std::path::Path) -> bool {
    let Some(store) = read_login_json(&dir.join("auth.json")) else {
        return false;
    };
    let Some(providers) = store.as_object() else {
        return false;
    };
    let settings = dir.join("settings.json");
    let selected = if settings.exists() {
        let Some(settings) = read_login_json(&settings) else {
            return false;
        };
        settings["defaultProvider"].as_str().map(String::from)
    } else {
        None
    };
    let entry = match selected {
        Some(id) => providers.get(&id),
        None if providers.len() == 1 => providers.values().next(),
        None => None,
    };
    entry.is_some_and(|entry| match entry["type"].as_str() {
        Some("api_key") => configured_string(&entry["key"]),
        Some("oauth") => {
            configured_string(&entry["access"])
                && configured_string(&entry["refresh"])
                && entry["expires"].as_i64().is_some_and(|ms| {
                    i128::from(ms)
                        > time::OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000
                })
        }
        _ => false,
    })
}

fn qwen_configured(settings: &serde_json::Value, env: &dyn Fn(&str) -> Option<String>) -> bool {
    let auth = &settings["security"]["auth"];
    let Some(kind) = auth["selectedType"].as_str() else {
        return false;
    };
    let default_key = match kind {
        "openai" | "openai-responses" => "OPENAI_API_KEY",
        "anthropic" => "ANTHROPIC_API_KEY",
        "gemini" => "GEMINI_API_KEY",
        _ => return false,
    };
    let model = &settings["model"];
    let mut matches = settings["modelProviders"][kind]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|row| {
            row["id"].is_string()
                && row["id"] == model["name"]
                && (model["baseUrl"].is_null() || row["baseUrl"] == model["baseUrl"])
        });
    let selected = matches.next();
    if matches.next().is_some() {
        return false;
    }
    if let Some(key) = selected.and_then(|row| row["envKey"].as_str()) {
        return configured_string(&settings["env"][key])
            || (matches!(
                key,
                "QWENCLOUD_API_KEY" | "QWENCLOUD_TOKEN_PLAN_API_KEY" | "DASHSCOPE_API_KEY"
            ) || key == default_key)
                && non_empty_env(env, key);
    }
    configured_string(&auth["apiKey"])
        || configured_string(&settings["env"][default_key])
        || non_empty_env(env, default_key)
}

fn reasonix_configured(dir: &std::path::Path) -> Option<bool> {
    let config = read_bounded_login_file(&dir.join("config.toml"))?
        .parse::<toml_edit::DocumentMut>()
        .ok()?;
    let model = config.get("default_model")?.as_str()?.split('/').next()?;
    let providers = config.get("providers")?.as_array_of_tables()?;
    let selected = providers
        .iter()
        .find(|row| row.get("name").and_then(toml_edit::Item::as_str) == Some(model))?;
    let name = selected.get("api_key_env")?.as_str()?;
    let dotenv = read_bounded_login_file(&dir.join(".env"))?;
    Some(!name.is_empty() && dotenv_has_non_empty_key(&dotenv, name))
}

fn local_login_observation_with(
    preset_id: &str,
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> Option<(&'static str, Option<String>)> {
    match preset_id {
        "gemini" => Some(gemini_local_login(home, env)),
        "deepseek" => Some(deepseek_local_login(home, env)),
        "copilot" => Some(copilot_local_login(home, env)),
        "kimi" => Some(kimi_local_login(home, env)),
        "auggie" => Some(auggie_local_login(home, env)),
        _ => configured_login(preset_id, home, env).then_some(("signed_in", None)),
    }
}

fn local_login_observation(preset: &AgentPreset) -> Option<(&'static str, Option<String>)> {
    let home = dirs::home_dir();
    local_login_observation_with(&preset.id, home.as_deref(), &|name| {
        std::env::var(name).ok()
    })
}

/// Account identifier read through an official CLI RPC or local account
/// metadata when a harness's status command does not print the account itself.
async fn fallback_login_account(preset: &AgentPreset) -> Option<String> {
    match preset.id.as_str() {
        "codex" => {
            let program = program(preset, "codex")?;
            let email =
                xmatrix_harness::quota::codex::read_codex_account_email(&program, None).await?;
            sanitize_login_account(&email)
        }
        "gemini" => {
            let path = dirs::home_dir()?
                .join(".gemini")
                .join("google_accounts.json");
            let raw = read_bounded_login_file(&path)?;
            gemini_account_from_json(&raw)
        }
        "grok" => {
            let path = dirs::home_dir()?.join(".grok").join("auth.json");
            let raw = read_bounded_login_file(&path)?;
            grok_account_from_auth_json(&raw)
        }
        "antigravity" => {
            let dir = std::env::var_os("ANTIGRAVITY_APP_DATA_DIR")
                .map(std::path::PathBuf::from)
                .or_else(|| {
                    dirs::home_dir().map(|home| home.join(".gemini").join("antigravity-cli"))
                })?;
            for name in ["antigravity-oauth-token", "oauth_creds.json"] {
                if let Some(raw) = read_bounded_login_file(&dir.join(name))
                    && let Some(account) = antigravity_account_from_json(&raw)
                {
                    return Some(account);
                }
            }
            None
        }
        _ => None,
    }
}

fn stored_integration(text: &str, id: &str) -> bool {
    serde_json::from_str::<Vec<serde_json::Value>>(text).is_ok_and(|integrations| {
        integrations.iter().any(|item| {
            item["id"] == id
                && item["connections"]
                    .as_array()
                    .is_some_and(|rows| rows.iter().any(|row| row["type"] == "credential"))
        })
    })
}

/// Whether a completed sign-in command should be treated as signed in.
/// When the official sign-in CLI itself exited 0, only an explicit signed-out
/// observation (`Some(false)`) rejects it; an inconclusive status probe (`None`,
/// e.g. `agy models` timing out on a slow network) must not force a re-login loop.
fn login_finish_succeeded(exit_code: Option<Option<i32>>, status_check: Option<bool>) -> bool {
    exit_code == Some(Some(0)) && status_check != Some(false)
}

/// Classify a finished login status command into `Some((true, account))`
/// (signed in), `Some((false, None))` (signed out), or `None` (inconclusive /
/// transient network or timeout failure).
fn classify_status_output(
    exit_success: bool,
    recipe: &LoginStatus,
    text: &str,
) -> Option<(bool, Option<String>)> {
    if !exit_success {
        if crate::harness_network_failure(text) && !crate::harness_signed_out_error(text) {
            return None;
        }
        return Some((false, None));
    }
    let signed_in = recipe
        .stored_integration
        .as_deref()
        .is_none_or(|id| stored_integration(text, id))
        && recipe
            .signed_in_regex
            .as_deref()
            .is_none_or(|pattern| Regex::new(pattern).is_ok_and(|re| re.is_match(text)));
    let account = signed_in
        .then(|| account_from_status_output(recipe, text))
        .flatten();
    Some((signed_in, account))
}

async fn check_status(
    preset: &AgentPreset,
    recipe: &LoginStatus,
) -> Option<(bool, Option<String>)> {
    let (success, text) = status_output(
        preset,
        &recipe.command,
        &recipe.args,
        recipe.stored_integration.is_some(),
    )
    .await?;
    classify_status_output(success, recipe, &text)
}

async fn status_output(
    preset: &AgentPreset,
    executable: &str,
    args: &[String],
    stdout_only: bool,
) -> Option<(bool, String)> {
    let program = program(preset, executable)?;
    let mut command = harness_command(&program, args);
    if stdout_only {
        command.stderr(Stdio::null());
    }
    let mut child = command.spawn().ok()?;
    let mut tree = crate::process_tree::ProcessTreeGuard::bind_tokio_child(&child).ok()?;
    let output = Arc::new(Mutex::new(Vec::new()));
    let mut pumps = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        pumps.push(tokio::spawn(pump(stdout, output.clone())));
    }
    if let Some(stderr) = child.stderr.take() {
        pumps.push(tokio::spawn(pump(stderr, output.clone())));
    }
    let waited = tokio::time::timeout(STATUS_TIMEOUT, child.wait()).await;
    let Ok(Ok(exit)) = waited else {
        let _ = tree.terminate();
        let _ = child.kill().await;
        return None;
    };
    let _ = tokio::time::timeout(
        Duration::from_secs(1),
        futures_util::future::join_all(pumps.iter_mut()),
    )
    .await;
    pumps.iter().for_each(tokio::task::JoinHandle::abort);
    let text = plain_output(&snapshot(&output));
    Some((exit.success(), text))
}

/// These CLIs expose status separately from any remote sign-in flow.
/// Unknown output and failures without an explicit refusal are inconclusive.
fn inventory_status_answer(id: &str, success: bool, text: &str) -> Option<bool> {
    match id {
        // The plain status is a boolean. JSON would also include key previews.
        "dimcode" => match text.trim() {
            "Authenticated" if success => Some(true),
            "Not authenticated" => Some(false),
            _ => None,
        },
        "trae" => {
            let mut lines = text.lines().map(str::trim);
            if lines
                .clone()
                .any(|line| line.eq_ignore_ascii_case("Not logged in"))
            {
                return Some(false);
            }
            (success
                && lines.any(|line| line == "Logged in" || line.starts_with("Logged in using ")))
            .then_some(true)
        }
        "commandcode" => {
            let report: serde_json::Value = serde_json::from_str(text).ok()?;
            if !report["error"].is_null() {
                return None;
            }
            let authenticated = report["authenticated"].as_bool()?;
            (success || !authenticated).then_some(authenticated)
        }
        "omp" if success => {
            // Lists OAuth only. An empty list says nothing about API keys.
            let report: serde_json::Value = serde_json::from_str(text).ok()?;
            report["accounts"]
                .as_array()?
                .iter()
                .any(|row| {
                    row["provider"]
                        .as_str()
                        .is_some_and(|name| !name.trim().is_empty())
                        && row.get("identityKey").is_some()
                })
                .then_some(true)
        }
        "openclaw" => {
            // --check also fails for unavailable runtimes, indeterminate
            // routes and expiring accounts. None of those means signed out.
            let report: serde_json::Value = serde_json::from_str(text).ok()?;
            let missing = report["auth"]["missingProvidersInUse"].as_array()?;
            (success
                && missing.is_empty()
                && report["resolvedDefault"]
                    .as_str()
                    .is_some_and(|name| !name.trim().is_empty()))
            .then_some(true)
        }
        _ => None,
    }
}

/// The inventory's sign-in and account observations for an installed preset.
pub(crate) async fn inventory_login(
    preset: &AgentPreset,
) -> (Option<&'static str>, Option<String>) {
    let management = preset.management.as_ref();
    if let Some(recipe) = management.and_then(|m| m.inventory_status.as_ref()) {
        let observation = status_output(preset, &recipe.command, &recipe.args, preset.id != "trae")
            .await
            .and_then(|(ok, text)| inventory_status_answer(&preset.id, ok, &text));
        return (
            Some(match observation {
                Some(true) => "signed_in",
                Some(false) => "signed_out",
                None => "unknown",
            }),
            None,
        );
    }
    if let Some(recipe) = management.and_then(|m| m.login.as_ref()?.status.as_ref()) {
        match check_status(preset, recipe).await {
            Some((true, account)) => {
                let account = match account {
                    Some(account) => Some(account),
                    None => fallback_login_account(preset).await,
                };
                (Some("signed_in"), account)
            }
            Some((false, _)) => (Some("signed_out"), None),
            None => (Some("unknown"), fallback_login_account(preset).await),
        }
    } else if let Some((state, account)) = local_login_observation(preset) {
        let account = if state == "signed_in" {
            match account {
                Some(account) => Some(account),
                None => fallback_login_account(preset).await,
            }
        } else {
            None
        };
        (Some(state), account)
    } else {
        (Some("unknown"), None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_cli_agent::agent_preset_by_id;

    fn login(id: &str) -> &'static HarnessLogin {
        agent_preset_by_id(id)
            .and_then(|preset| preset.management.as_ref()?.login.as_ref())
            .unwrap_or_else(|| panic!("{id} has a sign-in"))
    }

    #[tokio::test]
    async fn cancellation_before_the_prompt_stops_the_session_and_prevents_late_output() {
        let mut preset = agent_preset_by_id("codex").unwrap().clone();
        preset.id = "test-cancel-before-prompt".into();
        let output = Arc::new(Mutex::new(Vec::new()));
        let (_exit_tx, exited) = watch::channel(None);
        let (stop, stopped) = oneshot::channel();
        let session = Session {
            login: login("codex").clone(),
            prompt: (String::new(), None),
            input: None,
            output: output.clone(),
            exited,
            stop: Some(stop),
        };
        let mut waiting = Box::pin(wait_for_prompt(&preset, HarnessAction::LoginStart, session));
        tokio::select! {
            outcome = &mut waiting => panic!("start settled before cancellation: {:?}", outcome.status),
            _ = tokio::time::sleep(Duration::from_millis(1)) => {},
        }
        let mut pending = take_session(&preset.id).expect("the starting session can be cancelled");
        pending.end();
        assert!(
            stopped.await.is_ok(),
            "cancellation reaches the process supervisor"
        );
        keep(
            &output,
            b"https://auth.openai.com/codex/device\nI3YY-8QZ91\n",
        );
        let outcome = waiting.await;
        assert_eq!(outcome.login.unwrap().state, HarnessLoginState::Cancelled);
        assert!(
            take_session(&preset.id).is_none(),
            "late output cannot restore the cancelled session"
        );
    }

    #[test]
    fn sanitize_login_account_keeps_identifiers_and_rejects_tokens() {
        assert_eq!(
            sanitize_login_account("  <dev@example.com>, "),
            Some("dev@example.com".to_string())
        );
        assert_eq!(sanitize_login_account("daniel"), Some("daniel".to_string()));
        for rejected in [
            "",
            "   ",
            "dev@example.com\nsecret",
            "sk-1234567890abcdef",
            "ghp_secret123456",
            "eyJhbGciOiJIUzI1NiJ9.payload.sig",
            "Bearer token-value",
            "xai-abcdef123456",
            "0123456789abcdef0123456789abcdef",
            &"a".repeat(161),
        ] {
            assert_eq!(
                sanitize_login_account(rejected),
                None,
                "rejected: {rejected}"
            );
        }
    }

    #[test]
    fn status_and_local_account_extractors_read_only_account_labels() {
        let claude_status = login("claude").status.as_ref().unwrap();
        assert_eq!(
            account_from_status_output(
                claude_status,
                r#"{"loggedIn":true,"email":"alice@example.com","subscriptionType":"max"}"#
            ),
            Some("alice@example.com".to_string())
        );
        let cursor_status = login("cursor").status.as_ref().unwrap();
        assert_eq!(
            account_from_status_output(cursor_status, "✓ Logged in as bob@example.com\n"),
            Some("bob@example.com".to_string())
        );
        assert_eq!(
            gemini_account_from_json(r#"{"active":"carol@example.com","old":["old@example.com"]}"#),
            Some("carol@example.com".to_string())
        );
        assert_eq!(
            grok_account_from_auth_json(
                r#"{"https://auth.x.ai::client":{"key":"xai-secret","email":"dan@example.com","refresh_token":"rt"}}"#
            ),
            Some("dan@example.com".to_string())
        );
        assert_eq!(
            antigravity_account_from_json(
                r#"{"access_token":"ya29.secret","id_token_email":"eve@example.com"}"#
            ),
            Some("eve@example.com".to_string())
        );
        // Token-only payloads never surface a token as an account label.
        assert_eq!(
            grok_account_from_auth_json(r#"{"https://auth.x.ai::client":{"key":"xai-secret"}}"#),
            None
        );
        assert_eq!(
            antigravity_account_from_json(r#"{"access_token":"ya29.secret"}"#),
            None
        );
    }

    #[test]
    fn codex_device_code_is_read_through_ansi_colors() {
        let output = b"Follow these steps to sign in with ChatGPT using device code authorization:\n\n\
1. Open this link in your browser and sign in to your account\n   \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m\n\n\
2. Enter this one-time code \x1b[90m(expires in 15 minutes)\x1b[0m\n   \x1b[94mI3YY-8QZ91\x1b[0m\n";
        let text = plain_output(output);
        assert_eq!(
            prompt(login("codex"), &text),
            Some((
                "https://auth.openai.com/codex/device".to_string(),
                Some("I3YY-8QZ91".to_string())
            ))
        );
        // Half the output is not a prompt yet.
        let partial = plain_output(&output[..output.len() / 2]);
        assert_eq!(prompt(login("codex"), &partial), None);
    }

    #[test]
    fn claude_paste_code_url_is_read_without_a_code() {
        let text = plain_output(
            "Opening browser to sign in…\nIf the browser didn't open, visit: https://claude.com/cai/oauth/authorize?code=true&client_id=9d1c&state=U8\nPaste code here if prompted > ".as_bytes(),
        );
        let (url, code) = prompt(login("claude"), &text).unwrap();
        assert_eq!(
            url,
            "https://claude.com/cai/oauth/authorize?code=true&client_id=9d1c&state=U8"
        );
        assert_eq!(code, None);
        assert_eq!(login("claude").flow, LoginFlow::UrlPasteCode);
    }

    #[test]
    fn antigravity_sign_in_link_is_read_from_acp_login() {
        // Captured from `agy acp --login` 1.5.14 over piped stdio (works both
        // when signed out and when signing in again).
        let text = plain_output(
            "Open this link in a browser to log in with Google:\n\n  https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071&code_challenge=AWsM&code_challenge_method=S256&prompt=consent&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid&state=99Xa\n\nThen paste the authorization code, or the full URL of the page you land on, and press Enter:\n".as_bytes(),
        );
        let (url, code) = prompt(login("antigravity"), &text).unwrap();
        assert_eq!(
            url,
            "https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071&code_challenge=AWsM&code_challenge_method=S256&prompt=consent&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid&state=99Xa"
        );
        assert_eq!(code, None);
        let recipe = login("antigravity");
        assert_eq!(recipe.flow, LoginFlow::UrlPasteCode);
        assert!(!recipe.terminal);
    }

    #[tokio::test]
    async fn clean_exit_without_a_sign_in_link_reports_exit_code_and_clear_reason() {
        let mut preset = agent_preset_by_id("antigravity").unwrap().clone();
        preset.id = "test-clean-exit-without-link".into();
        let output = Arc::new(Mutex::new(
            b"Commands available in print mode:\n/usage (quota)      View model quota usage\n"
                .to_vec(),
        ));
        let (_exit_tx, exited) = watch::channel(Some(Some(0)));
        let (stop, _stopped) = oneshot::channel();
        let session = Session {
            login: login("antigravity").clone(),
            prompt: (String::new(), None),
            input: None,
            output,
            exited,
            stop: Some(stop),
        };
        let outcome = wait_for_prompt(&preset, HarnessAction::LoginStart, session).await;
        assert_eq!(outcome.status, HarnessActionStatus::Failed);
        assert_eq!(outcome.exit_code, Some(0));
        let tail = outcome.output_tail.expect("output tail");
        assert_eq!(
            tail.lines().last(),
            Some("The sign-in command exited without printing a sign-in link.")
        );
    }

    #[tokio::test]
    async fn finish_fails_on_nonzero_exit_even_when_status_command_says_signed_in() {
        let mut preset = agent_preset_by_id("antigravity").unwrap().clone();
        preset.id = "test-finish-nonzero-status".into();
        let recipe: HarnessLogin = serde_json::from_value(serde_json::json!({
            "flow": "device_code",
            "start": { "command": "agy", "args": ["acp", "--login"] },
            "urlRegex": "(https://accounts\\.google\\.com/\\S+)",
            "status": { "command": "true", "args": [] }
        }))
        .unwrap();
        let output = Arc::new(Mutex::new(
            b"couldn't log in: token exchange failed: invalid_grant\n".to_vec(),
        ));
        let (_exit_tx, exited) = watch::channel(Some(Some(1)));
        let (stop, _stopped) = oneshot::channel();
        {
            let mut sessions = SESSIONS.lock().unwrap();
            sessions.insert(
                preset.id.clone(),
                Session {
                    login: recipe.clone(),
                    prompt: ("https://accounts.google.com/o/oauth2/auth".into(), None),
                    input: None,
                    output,
                    exited,
                    stop: Some(stop),
                },
            );
        }
        let outcome = finish(&preset, &recipe, None).await;
        assert_eq!(outcome.status, HarnessActionStatus::Failed);
        assert_eq!(outcome.exit_code, Some(1));
        assert_eq!(
            outcome.login.map(|progress| progress.state),
            Some(HarnessLoginState::Failed)
        );
    }

    #[test]
    fn acp_harness_device_sign_ins_are_read_from_their_real_output() {
        // Captured from each CLI's sign-in with no terminal and no browser.
        for (id, output, url, code) in [
            (
                "qoder",
                "Starting browser login...\n\nPlease open the following URL in your browser to sign in:\n\n  https://qoder.com/device/selectAccounts?challenge=ySHQ&challenge_method=S256\n\nWaiting for browser authorization...\n",
                "https://qoder.com/device/selectAccounts?challenge=ySHQ&challenge_method=S256",
                None,
            ),
            (
                "cline",
                "[auth] Enter this code in your browser: VXJH-ZKMH\n[auth] https://authkit.cline.bot/device?user_code=VXJH-ZKMH\n[auth] Could not open browser automatically; open the URL above manually.\n",
                "https://authkit.cline.bot/device?user_code=VXJH-ZKMH",
                Some("VXJH-ZKMH"),
            ),
            (
                "kilo",
                "\u{250c}  Add credential\n\u{2502}\n\u{25cf}  Go to: https://app.kilo.ai/device-auth?code=V2YJ-KXLA\n\u{2502}\n\u{25cf}  Open https://app.kilo.ai/device-auth?code=V2YJ-KXLA and enter code: V2YJ-KXLA\n\u{25d2}  Waiting for authorization",
                "https://app.kilo.ai/device-auth?code=V2YJ-KXLA",
                Some("V2YJ-KXLA"),
            ),
            (
                "kilo",
                "\u{250c}  Add credential\n\u{2502}\n\u{25cf}  Go to: https://app.kilo.ai/device-auth?code=BB7N-AMDP\n\u{2502}\n\u{25cf}  Open https://app.kilo.ai/device-auth?code=BB7N-AMDP and enter code: ncEA3B4lW_jQ_XnKq0sYj4MBcFhRTdooY-J1aNPaI8E\n",
                "https://app.kilo.ai/device-auth?code=BB7N-AMDP",
                Some("ncEA3B4lW_jQ_XnKq0sYj4MBcFhRTdooY-J1aNPaI8E"),
            ),
            (
                "kimi",
                "Opening browser for Kimi device login: https://www.kimi.com/code/authorize_device?user_code=BD7D-E10Q\nIf the browser did not open, paste the URL above and enter code: BD7D-E10Q\nCode expires in 1800s.\n",
                "https://www.kimi.com/code/authorize_device?user_code=BD7D-E10Q",
                Some("BD7D-E10Q"),
            ),
            (
                "opencode",
                "\u{250c}  Connect an integration\n\u{1b}[?25l\u{2502}\n\u{25d2}  Starting authorization\u{1b}[999D\u{1b}[J\u{25c7}  Authorization started\n\u{1b}[?25h\u{2502}\n\u{25cf}  Enter code: RQOV-QIQIE\n\u{2502}\n\u{25cf}  https://auth.openai.com/codex/device\n\u{2502}\n\u{25c7}  Waiting for authorization...\n",
                "https://auth.openai.com/codex/device",
                Some("RQOV-QIQIE"),
            ),
            (
                "jcode",
                "Jcode Account Login\n  Opening the secure account approval page:\n  https://jcode.sh/account?flow=c6578cb7-4fc5-4dff-aa1b-095c2818c5d1\n  Waiting for browser approval. Press Ctrl-C to cancel...\n",
                "https://jcode.sh/account?flow=c6578cb7-4fc5-4dff-aa1b-095c2818c5d1",
                None,
            ),
        ] {
            let text = plain_output(output.as_bytes());
            assert_eq!(
                prompt(login(id), &text),
                Some((url.to_string(), code.map(str::to_string))),
                "{id}"
            );
            assert_eq!(login(id).flow, LoginFlow::DeviceCode, "{id}");
        }
    }

    #[test]
    fn opencode_account_only_accepts_its_own_prompt_and_stored_connection() {
        let management = agent_preset_by_id("opencode")
            .unwrap()
            .management
            .as_ref()
            .unwrap();
        let account = management.account_login.as_ref().unwrap();
        let url = "https://opencode.ai/console/auth/device?user_code=DEMO-1234";
        let output = format!("Enter code: DEMO-1234\n{url}\nWaiting for authorization...");
        assert_eq!(
            prompt(account, &output),
            Some((url.into(), Some("DEMO-1234".into())))
        );
        assert!(prompt(login("opencode"), &output).is_none());
        assert!(
            prompt(
                account,
                &output.replace(url, "https://auth.openai.com/codex/device")
            )
            .is_none()
        );
        let id = account
            .status
            .as_ref()
            .unwrap()
            .stored_integration
            .as_deref()
            .unwrap();
        assert!(!stored_integration(
            r#"[{"id":"openai","connections":[{"type":"credential"}]}]"#,
            id
        ));
        assert!(!stored_integration(
            r#"[{"id":"opencode","connections":[{"type":"environment"}]}]"#,
            id
        ));
        assert!(stored_integration(
            r#"[{"id":"opencode","connections":[{"type":"credential"}]}]"#,
            id
        ));
    }

    #[test]
    fn opencode_status_reads_credential_rows_of_auth_list() {
        // `opencode auth list` prints one row per connection, ending in its
        // kind, or one line when nothing is connected.
        let pattern = login("opencode")
            .status
            .as_ref()
            .and_then(|status| status.signed_in_regex.as_deref())
            .unwrap();
        let signed_in = Regex::new(pattern).unwrap();
        assert!(signed_in.is_match("OpenAI  ChatGPT Pro/Plus            stored\n"));
        assert!(signed_in.is_match("Anthropic  ANTHROPIC_API_KEY           environment\n"));
        assert!(!signed_in.is_match("No authenticated integrations\n"));
    }

    #[test]
    fn cursor_status_does_not_treat_not_logged_in_as_signed_in() {
        let pattern = login("cursor")
            .status
            .as_ref()
            .and_then(|status| status.signed_in_regex.as_deref())
            .unwrap();
        let signed_in = Regex::new(pattern).unwrap();
        assert!(signed_in.is_match("✓ Logged in as bob@example.com\n"));
        assert!(!signed_in.is_match("Not logged in\n"));
        assert!(
            !signed_in.is_match("Tip: You can start the Cursor CLI with `agent`.\nNot logged in\n")
        );
    }

    #[test]
    fn paste_code_sign_ins_are_read_from_their_real_output() {
        // Devin's prompt reads only from a terminal; omp reads the code or the
        // full redirect URL from stdin.
        let devin = plain_output(
            "Visit https://app.devin.ai/auth/cli/continue?state=ef17&code_challenge=VHQS to sign in, then copy the code and paste it below.\n\nCode:\n\u{276d} Paste the code from the sign-in page\n".as_bytes(),
        );
        assert_eq!(
            prompt(login("devin"), &devin),
            Some((
                "https://app.devin.ai/auth/cli/continue?state=ef17&code_challenge=VHQS".to_string(),
                None
            ))
        );
        assert!(login("devin").terminal);
        let omp = plain_output(
            "Open this URL in your browser:\nhttps://auth.openai.com/oauth/authorize?client_id=app_E&response_type=code\nLocal shortcut (this machine only): http://localhost:1455/launch\nPaste the authorization code (or full redirect URL): ".as_bytes(),
        );
        assert_eq!(
            prompt(login("omp"), &omp),
            Some((
                "https://auth.openai.com/oauth/authorize?client_id=app_E&response_type=code"
                    .to_string(),
                None
            ))
        );
        assert!(!login("omp").terminal);
        for id in ["devin", "omp"] {
            assert_eq!(login(id).flow, LoginFlow::UrlPasteCode, "{id}");
        }
    }

    /// A sign-in whose prompt refuses a pipe runs in a terminal: it sees one,
    /// prints its link, and reads the pasted code as a typed line.
    #[cfg(unix)]
    #[tokio::test]
    async fn a_terminal_sign_in_reads_the_pasted_code_as_a_typed_line() {
        let login: HarnessLogin = serde_json::from_value(serde_json::json!({
            "flow": "url_paste_code",
            "terminal": true,
            "start": { "command": "sh", "args": [
                "-c",
                "test -t 0 || exit 3; echo 'Visit https://sign.example/in to sign in'; read code; echo \"got:$code\"; exit 0"
            ] },
            "urlRegex": "Visit (https://\\S+)"
        }))
        .unwrap();
        let output = Arc::new(Mutex::new(Vec::new()));
        let (exit_tx, mut exited) = watch::channel(None);
        let (_stop, stopped) = oneshot::channel::<()>();
        let ends = Ends {
            output: output.clone(),
            exit_tx,
            stopped,
        };
        let mut input = spawn_in_terminal(std::path::Path::new("/bin/sh"), &login, ends).unwrap();
        let deadline = tokio::time::Instant::now() + Duration::from_secs(10);
        while prompt(&login, &plain_output(&snapshot(&output))).is_none() {
            assert!(tokio::time::Instant::now() < deadline, "no link printed");
            tokio::time::sleep(POLL).await;
        }
        input.send_line("abc-123").await.unwrap();
        let code = tokio::time::timeout(Duration::from_secs(10), exited.wait_for(Option::is_some))
            .await
            .unwrap()
            .map(|value| *value)
            .unwrap();
        assert_eq!(code, Some(Some(0)));
        let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
        while !plain_output(&snapshot(&output)).contains("got:abc-123") {
            assert!(tokio::time::Instant::now() < deadline, "code not read");
            tokio::time::sleep(POLL).await;
        }
    }

    #[test]
    fn only_https_urls_are_offered() {
        let mut login = login("claude").clone();
        login.url_regex = r"visit: (\S+)".into();
        assert_eq!(prompt(&login, "visit: http://evil.example/"), None);
        assert_eq!(prompt(&login, "visit: javascript:alert(1)"), None);
    }

    #[tokio::test]
    async fn presets_without_a_sign_in_are_unsupported() {
        for id in ["custom", "no-such-harness"] {
            let answer = execute(id, HarnessAction::LoginStart, None).await;
            assert_eq!(answer.status, HarnessActionStatus::Unsupported, "{id}");
            assert!(answer.login.is_none());
        }
    }

    /// Runs the installed harness's real sign-in up to its prompt. Point its
    /// config at a throwaway directory first (CODEX_HOME, CLAUDE_CONFIG_DIR).
    #[tokio::test]
    #[ignore = "runs an installed harness"]
    async fn live_sign_in_reaches_its_prompt_and_cancels() {
        let id = xmatrix_cli_core::run_env::var("XMATRIX_LIVE_LOGIN_PRESET")
            .unwrap_or_else(|_| "codex".into());
        let started = execute(&id, HarnessAction::LoginStart, None).await;
        eprintln!("{started:#?}");
        let login = started.login.expect("progress");
        assert_eq!(login.state, HarnessLoginState::AwaitingUser);
        assert!(login.verification_uri.unwrap().starts_with("https://"));
        if login.flow.as_deref() == Some("url_paste_code") {
            // A wrong code ends the sign-in as failed instead of hanging.
            let wrong = execute(&id, HarnessAction::LoginFinish, Some("not-a-real-code")).await;
            eprintln!("{wrong:#?}");
            assert_eq!(wrong.status, HarnessActionStatus::Failed);
            // A harness that reports the refusal keeps its sign-in waiting;
            // one that exits on it (devin, omp) ends it as failed.
            let state = wrong.login.unwrap().state;
            if state == HarnessLoginState::AwaitingUser {
                let cancelled = execute(&id, HarnessAction::LoginCancel, None).await;
                assert_eq!(cancelled.login.unwrap().state, HarnessLoginState::Cancelled);
            } else {
                assert_eq!(state, HarnessLoginState::Failed);
            }
            return;
        }
        let cancelled = execute(&id, HarnessAction::LoginCancel, None).await;
        assert_eq!(cancelled.login.unwrap().state, HarnessLoginState::Cancelled);
    }

    #[test]
    fn every_registry_sign_in_compiles() {
        for preset in xmatrix_cli_agent::agent_presets() {
            let Some(login) = preset.management.as_ref().and_then(|m| m.login.as_ref()) else {
                continue;
            };
            Regex::new(&login.url_regex).unwrap_or_else(|_| panic!("{} url", preset.id));
            if let Some(code) = &login.code_regex {
                Regex::new(code).unwrap_or_else(|_| panic!("{} code", preset.id));
            }
            // A paste flow reads its code from the owner; a device flow may
            // carry its code inside the URL instead of printing it.
            assert!(
                login.flow == LoginFlow::DeviceCode || login.code_regex.is_none(),
                "{}",
                preset.id
            );
            assert!(
                login.start.command == preset.runtime
                    || preset.launcher_names.contains(&login.start.command),
                "{}: a sign-in runs the harness's own launcher",
                preset.id
            );
            if let Some(logout) = &login.logout {
                assert!(
                    logout.command == preset.runtime
                        || preset.launcher_names.contains(&logout.command),
                    "{}: a sign-out runs the harness's own launcher",
                    preset.id
                );
                assert!(!logout.args.is_empty(), "{}: logout args", preset.id);
            }
            if let Some(pattern) = login
                .status
                .as_ref()
                .and_then(|s| s.signed_in_regex.as_ref())
            {
                Regex::new(pattern).unwrap_or_else(|_| panic!("{} status", preset.id));
            }
        }
    }

    #[tokio::test]
    async fn logout_is_unsupported_without_a_recipe_and_stops_a_waiting_session() {
        let unsupported = execute("antigravity", HarnessAction::Logout, None).await;
        assert_eq!(unsupported.status, HarnessActionStatus::Unsupported);
        assert!(unsupported.login.is_none());

        let mut preset = agent_preset_by_id("codex").unwrap().clone();
        preset.id = "test-logout-stops-session".into();
        let mut login = login("codex").clone();
        login.logout = Some(xmatrix_cli_agent::management::HarnessCommand {
            command: "xmatrix-definitely-missing-logout-binary".into(),
            args: vec!["logout".into()],
        });
        let (_exit_tx, exited) = watch::channel(None);
        let (stop, stopped) = oneshot::channel();
        SESSIONS.lock().unwrap().insert(
            preset.id.clone(),
            Session {
                login: login.clone(),
                prompt: (String::new(), None),
                input: None,
                output: Arc::new(Mutex::new(Vec::new())),
                exited,
                stop: Some(stop),
            },
        );
        let outcome = logout(&preset, &login).await;
        assert_eq!(outcome.status, HarnessActionStatus::Failed);
        assert!(outcome.login.is_none());
        assert!(
            stopped.await.is_ok(),
            "logout ends any waiting sign-in session for that preset"
        );
    }

    #[test]
    fn status_probe_distinguishes_signed_out_from_network_timeout() {
        let agy_status = login("antigravity").status.as_ref().expect("antigravity status");
        assert_eq!(
            classify_status_output(
                false,
                agy_status,
                "Error: Please sign in to view available models. Launch the CLI without arguments to sign in.",
            ),
            Some((false, None)),
            "explicit sign-in refusal remains signed_out"
        );
        assert_eq!(
            classify_status_output(
                false,
                agy_status,
                "Error: timed out waiting for available models",
            ),
            None,
            "RPC timeout while fetching models is inconclusive (unknown), not signed_out"
        );
        assert_eq!(
            classify_status_output(
                true,
                agy_status,
                "gemini-4-neon-high\tGemini 4 Neon (High)\n",
            ),
            Some((true, None)),
        );
    }

    #[test]
    fn login_finish_accepts_inconclusive_status_probe_after_zero_exit() {
        assert!(login_finish_succeeded(Some(Some(0)), Some(true)));
        assert!(
            login_finish_succeeded(Some(Some(0)), None),
            "timed-out status probe after exit 0 must not fail sign-in"
        );
        assert!(
            !login_finish_succeeded(Some(Some(0)), Some(false)),
            "explicit signed-out observation still rejects sign-in"
        );
        assert!(!login_finish_succeeded(Some(Some(1)), None));
        assert!(!login_finish_succeeded(Some(None), Some(true)));
    }

    #[test]
    fn grok_and_devin_status_recipes_classify_signed_in_and_signed_out() {
        let grok_status = login("grok").status.as_ref().expect("grok status");
        assert_eq!(
            classify_status_output(true, grok_status, "You are logged in with grok.com.\n\nDefault model: grok-4.7\n"),
            Some((true, None)),
        );
        assert_eq!(
            classify_status_output(true, grok_status, "You are using XAI_API_KEY.\n\nDefault model: grok-4.6\n"),
            Some((true, None)),
        );
        assert_eq!(
            classify_status_output(true, grok_status, "You are not authenticated.\n\nDefault model: grok-4.6\n"),
            Some((false, None)),
        );

        let devin_status = login("devin").status.as_ref().expect("devin status");
        assert_eq!(
            classify_status_output(true, devin_status, "Logged in as dev@example.com\n"),
            Some((true, Some("dev@example.com".to_string()))),
        );
        assert_eq!(
            classify_status_output(true, devin_status, "Not logged in.\nRun `devin auth login` to authenticate.\n"),
            Some((false, None)),
        );
    }

    #[test]
    fn inventory_status_requires_provider_evidence_and_distinguishes_failure_from_logout() {
        for (id, ok, output, expected) in [
            ("commandcode", true, r#"{"authenticated":true}"#, Some(true)),
            (
                "commandcode",
                false,
                r#"{"authenticated":false}"#,
                Some(false),
            ),
            (
                "commandcode",
                false,
                r#"{"authenticated":false,"error":"timeout"}"#,
                None,
            ),
            ("dimcode", true, "Authenticated\n", Some(true)),
            ("dimcode", false, "Not authenticated\n", Some(false)),
            ("trae", true, "Warning\nLogged in using Trae\n", Some(true)),
            ("trae", false, "Not logged in\n", Some(false)),
            (
                "omp",
                true,
                r#"{"accounts":[{"provider":"example","identityKey":null}]}"#,
                Some(true),
            ),
            ("omp", true, r#"{"accounts":[]}"#, None),
            (
                "openclaw",
                true,
                r#"{"resolvedDefault":"p/m","auth":{"missingProvidersInUse":[]}}"#,
                Some(true),
            ),
            (
                "openclaw",
                false,
                r#"{"resolvedDefault":"p/m","auth":{"missingProvidersInUse":[]}}"#,
                None,
            ),
        ] {
            assert_eq!(inventory_status_answer(id, ok, output), expected, "{id}");
            assert_eq!(inventory_status_answer(id, true, "unknown option"), None);
        }
    }

    #[test]
    fn partial_login_sources_never_infer_logout_or_disclose_a_key() {
        let home = xmatrix_test_support::TempDir::new("local-login");
        for (id, key) in [
            ("junie", "JUNIE_API_KEY"),
            ("amp", "AMP_API_KEY"),
            ("droid", "FACTORY_API_KEY"),
            ("cline", "CLINE_API_KEY"),
            ("prime", "PRIME_API_KEY"),
            ("codebuddy", "CODEBUDDY_API_KEY"),
            ("vibe", "MISTRAL_API_KEY"),
        ] {
            let observe = |value: &str| {
                local_login_observation_with(id, Some(&home), &|name| {
                    (name == key).then(|| value.to_string())
                })
            };
            assert_eq!(observe("  "), None, "{id}");
            assert_eq!(observe("example"), Some(("signed_in", None)), "{id}");
        }
        assert!(!configured_login("goose", None, &|name| (name
            == "GOOSE_PROVIDER__API_KEY")
            .then(|| "example".into())));
        assert!(configured_login("goose", None, &|name| match name {
            "GOOSE_PROVIDER" | "GOOSE_MODEL" | "GOOSE_PROVIDER__API_KEY" => Some("example".into()),
            _ => None,
        }));
    }

    #[test]
    fn local_provider_evidence_is_scoped_to_the_active_configuration() {
        let dir = xmatrix_test_support::TempDir::new("provider-config");
        let env = |_: &str| None;
        let file = |name: &str, data: &str| std::fs::write(dir.join(name), data).unwrap();
        file("settings.json", r#"{"defaultProvider":"work"}"#);
        file(
            "auth.json",
            r#"{"other":{"type":"api_key","key":"example"},"work":{"type":"api_key","key":"!command"}}"#,
        );
        assert!(!pi_configured(&dir));
        file(
            "auth.json",
            r#"{"work":{"type":"api_key","key":"example"}}"#,
        );
        assert!(pi_configured(&dir));
        file(
            "auth.json",
            r#"{"work":{"type":"oauth","access":"old","refresh":"example","expires":1}}"#,
        );
        assert!(!pi_configured(&dir));

        let mut settings = serde_json::json!({
            "security": {"auth": {"selectedType":"openai"}},
            "model": {"name":"active"},
            "modelProviders": {"openai":[{"id":"active","envKey":"DASHSCOPE_API_KEY"}]},
            "env": {"OPENAI_API_KEY":"other"}
        });
        assert!(!qwen_configured(&settings, &env));
        settings["env"]["DASHSCOPE_API_KEY"] = "example".into();
        assert!(qwen_configured(&settings, &env));

        file(
            "config.toml",
            "default_model = 'p/model'\n[[providers]]\nname = 'p'\napi_key_env = 'P_KEY'\n",
        );
        file(
            ".env",
            "OTHER_KEY=example\nP_KEY= # missing\nMISTRAL_API_KEY='  '",
        );
        assert_eq!(reasonix_configured(&dir), Some(false));
        let override_dir = |_: &str| Some(dir.display().to_string());
        let vibe_env = |name: &str| (name == "VIBE_HOME").then(|| dir.display().to_string());
        assert!(!configured_login("vibe", None, &vibe_env));
        file(".env", "P_KEY=example\nMISTRAL_API_KEY=example");
        assert!(configured_login("reasonix", None, &override_dir));
        assert!(configured_login("vibe", None, &vibe_env));

        std::fs::remove_file(dir.join("config.toml")).unwrap();
        file(
            "config.json",
            r#"{"auth":{"token":"example","expiresAt":"2000-01-01T00:00:00Z"}}"#,
        );
        assert!(!configured_login("autohand", None, &override_dir));
        file(
            "config.json",
            r#"{"auth":{"token":"example","expiresAt":"2999-01-01T00:00:00Z"}}"#,
        );
        assert!(configured_login("autohand", None, &override_dir));
    }

    #[test]
    fn local_login_observers_detect_signed_in_and_signed_out_without_spawning() {
        let no_env = |_: &str| None;
        let home = std::env::temp_dir().join(format!(
            "xmatrix-local-login-test-{}",
            uuid::Uuid::new_v4()
        ));
        std::fs::create_dir_all(&home).unwrap();

        // Empty home + empty env -> all five observers report signed_out cleanly.
        for id in ["gemini", "deepseek", "copilot", "kimi", "auggie"] {
            assert_eq!(
                local_login_observation_with(id, Some(&home), &no_env),
                Some(("signed_out", None)),
                "{id} should report signed_out in an empty home"
            );
        }

        // Gemini: google_accounts.json active account
        std::fs::create_dir_all(home.join(".gemini")).unwrap();
        std::fs::write(
            home.join(".gemini/google_accounts.json"),
            r#"{"active": "alice@example.com", "old": []}"#,
        )
        .unwrap();
        assert_eq!(
            local_login_observation_with("gemini", Some(&home), &no_env),
            Some(("signed_in", Some("alice@example.com".to_string()))),
        );

        // DeepSeek: ~/.dsh/.credentials.yaml refs
        std::fs::create_dir_all(home.join(".dsh")).unwrap();
        std::fs::write(
            home.join(".dsh/.credentials.yaml"),
            "version: 1\nrefs:\n  DEEPSEEK_API_KEY: \"sk-test\"\n",
        )
        .unwrap();
        assert_eq!(
            local_login_observation_with("deepseek", Some(&home), &no_env),
            Some(("signed_in", None)),
        );

        // Copilot: ~/.copilot/config.json last_logged_in_user
        std::fs::create_dir_all(home.join(".copilot")).unwrap();
        std::fs::write(
            home.join(".copilot/config.json"),
            r#"{"last_logged_in_user":{"host":"https://github.com","login":"octocat"}}"#,
        )
        .unwrap();
        assert_eq!(
            local_login_observation_with("copilot", Some(&home), &no_env),
            Some(("signed_in", Some("octocat".to_string()))),
        );

        // Kimi: ~/.kimi-code/credentials/kimi-code.json
        std::fs::create_dir_all(home.join(".kimi-code/credentials")).unwrap();
        std::fs::write(
            home.join(".kimi-code/credentials/kimi-code.json"),
            r#"{"access_token": "tok-123"}"#,
        )
        .unwrap();
        assert_eq!(
            local_login_observation_with("kimi", Some(&home), &no_env),
            Some(("signed_in", None)),
        );

        // Auggie: ~/.augment/session.json
        std::fs::create_dir_all(home.join(".augment")).unwrap();
        std::fs::write(
            home.join(".augment/session.json"),
            r#"{"accessToken": "aug-123"}"#,
        )
        .unwrap();
        assert_eq!(
            local_login_observation_with("auggie", Some(&home), &no_env),
            Some(("signed_in", None)),
        );

        // Env-based auth works even with an empty home
        let empty = std::env::temp_dir().join(format!(
            "xmatrix-local-login-empty-{}",
            uuid::Uuid::new_v4()
        ));
        std::fs::create_dir_all(&empty).unwrap();
        let with_env = |name: &str| match name {
            "GEMINI_API_KEY" | "DEEPSEEK_API_KEY" | "COPILOT_GITHUB_TOKEN" | "KIMI_API_KEY" | "AUGMENT_SESSION_AUTH" => {
                Some("present".to_string())
            }
            _ => None,
        };
        for id in ["gemini", "deepseek", "copilot", "kimi", "auggie"] {
            assert_eq!(
                local_login_observation_with(id, Some(&empty), &with_env),
                Some(("signed_in", None)),
                "{id} should recognize env auth"
            );
        }
        let _ = std::fs::remove_dir_all(&home);
        let _ = std::fs::remove_dir_all(&empty);
    }
}
