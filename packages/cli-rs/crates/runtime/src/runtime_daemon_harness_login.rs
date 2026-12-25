/// The owner's remote sign-in to a harness (`login_*` harness actions).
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

use crate::JsonExt;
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
            obj.insert(
                "login".into(),
                serde_json::Value::String("signed_in".into()),
            );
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

fn append_note_line(text: &str, note: &str) -> String {
    if text.trim().is_empty() {
        note.to_string()
    } else {
        format!("{}\n{note}", text.trim_end())
    }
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
                    append_note_line(
                        &text,
                        "The sign-in command exited without printing a sign-in link.",
                    )
                } else {
                    text
                };
                let mut outcome = failed(&detail);
                outcome.exit_code = exit_code.map(i64::from);
                return outcome;
            }
            return failed(&append_note_line(
                &text,
                &format!("No sign-in link after {} seconds.", START_TIMEOUT.as_secs()),
            ));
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
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()?
        .str_field("active")
        .and_then(sanitize_login_account)
}

fn grok_account_from_auth_json(raw: &str) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()?
        .as_object()?
        .values()
        .find_map(|entry| entry.str_field("email").and_then(sanitize_login_account))
}

fn antigravity_account_from_json(raw: &str) -> Option<String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()?
        .first_str(&["id_token_email", "email"])
        .and_then(sanitize_login_account)
}

const MAX_LOGIN_FILE_BYTES: usize = 256 * 1024;

fn read_bounded_login_file(path: &std::path::Path) -> Option<String> {
    let metadata = std::fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_LOGIN_FILE_BYTES as u64 {
        return None;
    }
    let mut text = String::new();
    std::fs::File::open(path)
        .ok()?
        .take(MAX_LOGIN_FILE_BYTES as u64 + 1)
        .read_to_string(&mut text)
        .ok()?;
    (text.len() <= MAX_LOGIN_FILE_BYTES).then_some(text)
}

fn non_empty_env(env: &dyn Fn(&str) -> Option<String>, name: &str) -> bool {
    env(name).is_some_and(|value| !value.trim().is_empty())
}

fn expand_tilde_path(raw: &str, home: Option<&std::path::Path>) -> Option<std::path::PathBuf> {
    let trimmed = crate::non_empty_trimmed(raw)?;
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

fn file_has_json_key(path: &std::path::Path, keys: &[&str]) -> bool {
    read_login_json(path).is_some_and(|value| value.first_trimmed_str(keys).is_some())
}

fn unquoted_line_value(raw: &str) -> Option<&str> {
    let trimmed = raw.trim();
    let value = match trimmed.chars().next()? {
        quote @ ('"' | '\'') => trimmed[1..].split(quote).next()?,
        _ => trimmed.split(" #").next()?.trim(),
    };
    (!value.is_empty()).then_some(value)
}

fn any_non_empty_env(env: &dyn Fn(&str) -> Option<String>, names: &[&str]) -> bool {
    names.iter().any(|name| non_empty_env(env, name))
}

fn env_dir(
    env: &dyn Fn(&str) -> Option<String>,
    home: Option<&std::path::Path>,
    name: &str,
) -> Option<std::path::PathBuf> {
    env(name).and_then(|value| expand_tilde_path(&value, home))
}

fn env_dir_or_home(
    env: &dyn Fn(&str) -> Option<String>,
    home: Option<&std::path::Path>,
    name: &str,
    default: &str,
) -> Option<std::path::PathBuf> {
    env_dir(env, home, name).or_else(|| home.map(|base| base.join(default)))
}

fn gemini_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    let vertex_enabled = env("GOOGLE_GENAI_USE_VERTEXAI")
        .is_some_and(|v| matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes"))
        && non_empty_env(env, "GOOGLE_CLOUD_PROJECT");
    if vertex_enabled
        || any_non_empty_env(
            env,
            &[
                "GEMINI_API_KEY",
                "GOOGLE_API_KEY",
                "GOOGLE_APPLICATION_CREDENTIALS",
            ],
        )
    {
        return ("signed_in", None);
    }
    if let Some(dir) = home.map(|base| base.join(".gemini")) {
        if let Some(account) = read_bounded_login_file(&dir.join("google_accounts.json"))
            .and_then(|raw| gemini_account_from_json(&raw))
        {
            return ("signed_in", Some(account));
        }
        if file_has_json_key(
            &dir.join("oauth_creds.json"),
            &["access_token", "refresh_token", "id_token"],
        ) {
            return ("signed_in", None);
        }
    }
    ("signed_out", None)
}

fn visit_yaml_section_entries(raw: &str, mut on_entry: impl FnMut(&str, &str, &str) -> bool) {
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
    if let Some(dir) = env_dir_or_home(env, home, "DSH_HOME", ".dsh")
        && (read_bounded_login_file(&dir.join(".credentials.yaml"))
            .is_some_and(|raw| dsh_credentials_yaml_has_secret(&raw))
            || read_bounded_login_file(&dir.join(".env"))
                .is_some_and(|raw| dotenv_has_non_empty_key(&raw, "DEEPSEEK_API_KEY")))
    {
        return ("signed_in", None);
    }
    ("signed_out", None)
}

fn copilot_config_account(raw: &str) -> Option<Option<String>> {
    let value: serde_json::Value = serde_json::from_str(raw).ok()?;
    if let Some(login) = value
        .str_at("/last_logged_in_user/login")
        .and_then(sanitize_login_account)
    {
        return Some(Some(login));
    }
    let users = value
        .arr_field("logged_in_users")
        .filter(|u| !u.is_empty())?;
    Some(
        users
            .iter()
            .find_map(|entry| entry.str_field("login").and_then(sanitize_login_account)),
    )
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
    if any_non_empty_env(env, &["COPILOT_GITHUB_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"]) {
        return ("signed_in", None);
    }
    let xdg = env_dir(env, home, "XDG_CONFIG_HOME");
    let config_paths = xdg
        .as_ref()
        .map(|dir| dir.join("copilot/config.json"))
        .into_iter()
        .chain(home.map(|base| base.join(".copilot/config.json")));
    for path in config_paths {
        if let Some(account) =
            read_bounded_login_file(&path).and_then(|raw| copilot_config_account(&raw))
        {
            return ("signed_in", account);
        }
    }
    let gh_hosts = env_dir(env, home, "GH_CONFIG_DIR")
        .or_else(|| xdg.map(|dir| dir.join("gh")))
        .or_else(|| home.map(|base| base.join(".config/gh")))
        .map(|dir| dir.join("hosts.yml"));
    if let Some(account) = gh_hosts
        .as_deref()
        .and_then(read_bounded_login_file)
        .and_then(|raw| gh_hosts_github_account(&raw))
    {
        return ("signed_in", account);
    }
    ("signed_out", None)
}

fn kimi_config_toml_has_credential(raw: &str) -> bool {
    raw.lines().any(|line| {
        let trimmed = line.trim();
        !trimmed.is_empty()
            && !trimmed.starts_with('#')
            && trimmed.split_once('=').is_some_and(|(key, value)| {
                matches!(key.trim(), "api_key" | "access_token" | "refresh_token")
                    && unquoted_line_value(value).is_some()
            })
    })
}

fn kimi_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    if any_non_empty_env(env, &["KIMI_API_KEY", "MOONSHOT_API_KEY"]) {
        return ("signed_in", None);
    }
    let roots = env_dir(env, home, "KIMI_CODE_HOME").into_iter().chain(
        home.into_iter()
            .flat_map(|base| [base.join(".kimi-code"), base.join(".kimi")]),
    );
    for root in roots {
        if let Ok(entries) = std::fs::read_dir(root.join("credentials")) {
            for path in entries.flatten().map(|entry| entry.path()) {
                if path.extension().and_then(|ext| ext.to_str()) == Some("json")
                    && file_has_json_key(&path, &["access_token", "refresh_token", "token"])
                {
                    return ("signed_in", None);
                }
            }
        }
        if read_bounded_login_file(&root.join("config.toml"))
            .is_some_and(|raw| kimi_config_toml_has_credential(&raw))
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
    if any_non_empty_env(env, &["AUGMENT_SESSION_AUTH", "AUGMENT_API_TOKEN"])
        || home.is_some_and(|base| {
            file_has_json_key(
                &base.join(".augment/session.json"),
                &["accessToken", "access_token", "token"],
            )
        })
    {
        return ("signed_in", None);
    }
    ("signed_out", None)
}

fn codebuddy_env_disabled(env: &dyn Fn(&str) -> Option<String>, name: &str) -> bool {
    env(name)
        .is_some_and(|value| matches!(value.trim().to_ascii_lowercase().as_str(), "1" | "true"))
}

fn codebuddy_settings_configured(
    path: &std::path::Path,
    api_key_disabled: bool,
    helper_disabled: bool,
) -> bool {
    let Some(settings) = read_login_json(path) else {
        return false;
    };
    configured_string(&settings["env"]["CODEBUDDY_AUTH_TOKEN"])
        || (!api_key_disabled && configured_string(&settings["env"]["CODEBUDDY_API_KEY"]))
        || (!helper_disabled && configured_string(&settings["apiKeyHelper"]))
}

fn codebuddy_auth_info_account(path: &std::path::Path) -> Option<Option<String>> {
    let value = read_login_json(path)?;
    let has_token = value["auth"]
        .first_trimmed_str(&[
            "accessToken",
            "refreshToken",
            "token",
            "authToken",
            "apiKey",
        ])
        .is_some()
        || value
            .first_trimmed_str(&["accessToken", "refreshToken", "token", "authToken"])
            .is_some();
    if !has_token {
        return None;
    }
    let account = value["account"]
        .first_trimmed_str(&["email", "nickname", "name", "uid", "id"])
        .or_else(|| value.first_trimmed_str(&["email", "nickname", "uid"]))
        .and_then(sanitize_login_account);
    Some(account)
}

fn codebuddy_local_login(
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> (&'static str, Option<String>) {
    let api_key_disabled = codebuddy_env_disabled(env, "CODEBUDDY_API_KEY_DISABLED");
    let helper_disabled = codebuddy_env_disabled(env, "CODEBUDDY_API_KEY_HELPER_DISABLED");
    if non_empty_env(env, "CODEBUDDY_AUTH_TOKEN")
        || (!api_key_disabled && non_empty_env(env, "CODEBUDDY_API_KEY"))
    {
        return ("signed_in", None);
    }

    let config_dirs = env_dir(env, home, "CODEBUDDY_CONFIG_DIR")
        .into_iter()
        .chain(home.map(|base| base.join(".codebuddy")));
    for dir in config_dirs {
        for file in ["settings.json", "settings.local.json"] {
            if codebuddy_settings_configured(&dir.join(file), api_key_disabled, helper_disabled) {
                return ("signed_in", None);
            }
        }
    }

    let auth_dirs = env_dir(env, home, "LOCALAPPDATA")
        .into_iter()
        .chain(env_dir(env, home, "XDG_DATA_HOME"))
        .map(|dir| dir.join("CodeBuddyExtension/Data/Public/auth"))
        .chain(home.into_iter().flat_map(|base| {
            [
                base.join("Library/Application Support/CodeBuddyExtension/Data/Public/auth"),
                base.join("AppData/Local/CodeBuddyExtension/Data/Public/auth"),
                base.join(".local/share/CodeBuddyExtension/Data/Public/auth"),
            ]
        }));
    for dir in auth_dirs {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        let mut paths: Vec<std::path::PathBuf> = entries
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| path.extension().and_then(|ext| ext.to_str()) == Some("info"))
            .collect();
        paths.sort();
        for path in paths {
            if let Some(account) = codebuddy_auth_info_account(&path) {
                return ("signed_in", account);
            }
        }
    }
    ("signed_out", None)
}

fn configured_login(
    preset_id: &str,
    home: Option<&std::path::Path>,
    env: &dyn Fn(&str) -> Option<String>,
) -> bool {
    let has = |name| non_empty_env(env, name);
    let root = |name: &str, default: &str| {
        env_dir_or_home(env, home, name, default).filter(|dir| dir.is_absolute())
    };
    if let Some((_, key)) = [
        ("amp", "AMP_API_KEY"),
        ("junie", "JUNIE_API_KEY"),
        ("cline", "CLINE_API_KEY"),
        ("droid", "FACTORY_API_KEY"),
        ("prime", "PRIME_API_KEY"),
    ]
    .iter()
    .find(|(id, _)| *id == preset_id)
    {
        return has(key);
    }
    match preset_id {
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
        "codebuddy" => Some(codebuddy_local_login(home, env)),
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
    if preset.id == "opencode" {
        command
            .env("OPENCODE_FILEWATCHER_DISABLE", "1")
            .env("OPENCODE_DISABLE_FILEWATCHER", "1");
    }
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

pub(crate) async fn inventory_login(
    preset: &AgentPreset,
) -> (Option<&'static str>, Option<String>) {
    let management = preset.management.as_ref();
    if let Some(recipe) = management.and_then(|m| m.inventory_status.as_ref()) {
        let state = match status_output(preset, &recipe.command, &recipe.args, preset.id != "trae")
            .await
            .and_then(|(ok, text)| inventory_status_answer(&preset.id, ok, &text))
        {
            Some(true) => "signed_in",
            Some(false) => "signed_out",
            None => "unknown",
        };
        return (Some(state), None);
    }
    let (state, account, allow_unknown_fallback) =
        if let Some(recipe) = management.and_then(|m| m.login.as_ref()?.status.as_ref()) {
            match check_status(preset, recipe).await {
                Some((true, account)) => ("signed_in", account, true),
                Some((false, _)) => return (Some("signed_out"), None),
                None => ("unknown", None, true),
            }
        } else {
            let Some((state, account)) = local_login_observation(preset) else {
                return (Some("unknown"), None);
            };
            (state, account, false)
        };
    let account = if state == "signed_in" || allow_unknown_fallback {
        match account {
            Some(account) => Some(account),
            None => fallback_login_account(preset).await,
        }
    } else {
        None
    };
    (Some(state), account)
}

#[cfg(test)]
mod tests {
    use super::*;
    use xmatrix_cli_agent::agent_preset_by_id;
    use xmatrix_test_support::TempDir;

    fn login(id: &str) -> &'static HarnessLogin {
        agent_preset_by_id(id)
            .and_then(|preset| preset.management.as_ref()?.login.as_ref())
            .unwrap_or_else(|| panic!("{id} has a sign-in"))
    }

    fn mock_session(
        recipe: HarnessLogin,
        prompt: (&str, Option<&str>),
        bytes: &[u8],
        exit: Option<Option<i32>>,
    ) -> (Session, Arc<Mutex<Vec<u8>>>, oneshot::Receiver<()>) {
        let output = Arc::new(Mutex::new(bytes.to_vec()));
        let (_exit_tx, exited) = watch::channel(exit);
        let (stop, stopped) = oneshot::channel();
        let session = Session {
            login: recipe,
            prompt: (prompt.0.into(), prompt.1.map(str::to_string)),
            input: None,
            output: output.clone(),
            exited,
            stop: Some(stop),
        };
        (session, output, stopped)
    }

    fn write_rel(dir: &std::path::Path, rel: &str, data: &str) {
        let p = dir.join(rel);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, data).unwrap();
    }

    #[tokio::test]
    async fn session_lifecycle_cancel_clean_exit_finish_and_logout() {
        // 1. Cancellation before prompt stops supervisor and ignores late output.
        let mut p1 = agent_preset_by_id("codex").unwrap().clone();
        p1.id = "test-cancel-before-prompt".into();
        let (session, output, stopped) =
            mock_session(login("codex").clone(), ("", None), b"", None);
        let mut waiting = Box::pin(wait_for_prompt(&p1, HarnessAction::LoginStart, session));
        tokio::select! {
            o = &mut waiting => panic!("settled early: {:?}", o.status),
            _ = tokio::time::sleep(Duration::from_millis(1)) => {}
        }
        take_session(&p1.id).unwrap().end();
        assert!(stopped.await.is_ok());
        keep(
            &output,
            b"https://auth.openai.com/codex/device\nI3YY-8QZ91\n",
        );
        assert_eq!(
            waiting.await.login.unwrap().state,
            HarnessLoginState::Cancelled
        );
        assert!(take_session(&p1.id).is_none());

        // 2. Clean exit without a sign-in link reports exit code + clear tail.
        let mut p2 = agent_preset_by_id("antigravity").unwrap().clone();
        p2.id = "test-clean-exit-without-link".into();
        let (s2, _, _) = mock_session(
            login("antigravity").clone(),
            ("", None),
            b"/usage (quota)\n",
            Some(Some(0)),
        );
        let o2 = wait_for_prompt(&p2, HarnessAction::LoginStart, s2).await;
        assert_eq!(
            (o2.status, o2.exit_code),
            (HarnessActionStatus::Failed, Some(0))
        );
        assert_eq!(
            o2.output_tail.as_deref().and_then(|t| t.lines().last()),
            Some("The sign-in command exited without printing a sign-in link.")
        );

        // 3. Nonzero exit fails finish() even if status command returns true.
        let mut p3 = agent_preset_by_id("antigravity").unwrap().clone();
        p3.id = "test-finish-nonzero-status".into();
        let recipe: HarnessLogin = serde_json::from_value(serde_json::json!({
            "flow": "device_code",
            "start": { "command": "agy", "args": ["acp", "--login"] },
            "urlRegex": "(https://accounts\\.google\\.com/\\S+)",
            "status": { "command": "true", "args": [] }
        }))
        .unwrap();
        let (s3, _, _) = mock_session(
            recipe.clone(),
            ("https://accounts.google.com/o/oauth2/auth", None),
            b"invalid_grant\n",
            Some(Some(1)),
        );
        SESSIONS.lock().unwrap().insert(p3.id.clone(), s3);
        let o3 = finish(&p3, &recipe, None).await;
        assert_eq!(o3.status, HarnessActionStatus::Failed);
        assert_eq!(o3.exit_code, Some(1));
        assert_eq!(o3.login.map(|p| p.state), Some(HarnessLoginState::Failed));

        // 4. Unsupported presets and logout stop waiting sessions.
        for id in ["custom", "no-such-harness"] {
            let a = execute(id, HarnessAction::LoginStart, None).await;
            assert_eq!(a.status, HarnessActionStatus::Unsupported);
            assert!(a.login.is_none());
        }
        let u = execute("antigravity", HarnessAction::Logout, None).await;
        assert_eq!(u.status, HarnessActionStatus::Unsupported);
        let mut p4 = agent_preset_by_id("codex").unwrap().clone();
        p4.id = "test-logout-stops-session".into();
        let mut l4 = login("codex").clone();
        l4.logout = Some(xmatrix_cli_agent::management::HarnessCommand {
            command: "xmatrix-definitely-missing-logout-binary".into(),
            args: vec!["logout".into()],
        });
        let (s4, _, stopped4) = mock_session(l4.clone(), ("", None), b"", None);
        SESSIONS.lock().unwrap().insert(p4.id.clone(), s4);
        let o4 = logout(&p4, &l4).await;
        assert_eq!(o4.status, HarnessActionStatus::Failed);
        assert!(o4.login.is_none());
        assert!(stopped4.await.is_ok());
    }

    #[test]
    fn account_sanitization_and_extractors_never_leak_tokens() {
        assert_eq!(
            sanitize_login_account("  <dev@example.com>, ").as_deref(),
            Some("dev@example.com")
        );
        assert_eq!(sanitize_login_account("daniel").as_deref(), Some("daniel"));
        let long = "a".repeat(161);
        for bad in [
            "",
            "   ",
            "dev@example.com\nsecret",
            "sk-1234567890abcdef",
            "ghp_secret123456",
            "eyJhbGciOiJIUzI1NiJ9.payload.sig",
            "Bearer token-value",
            "xai-abcdef123456",
            "0123456789abcdef0123456789abcdef",
            long.as_str(),
        ] {
            assert_eq!(sanitize_login_account(bad), None, "{bad}");
        }
        assert_eq!(
            account_from_status_output(
                login("claude").status.as_ref().unwrap(),
                r#"{"loggedIn":true,"email":"alice@example.com"}"#
            )
            .as_deref(),
            Some("alice@example.com")
        );
        assert_eq!(
            account_from_status_output(
                login("cursor").status.as_ref().unwrap(),
                "✓ Logged in as bob@example.com\n"
            )
            .as_deref(),
            Some("bob@example.com")
        );
        assert_eq!(
            gemini_account_from_json(r#"{"active":"carol@example.com","old":["o@e.com"]}"#)
                .as_deref(),
            Some("carol@example.com")
        );
        assert_eq!(
            grok_account_from_auth_json(
                r#"{"https://auth.x.ai::client":{"key":"xai-secret","email":"dan@example.com"}}"#
            )
            .as_deref(),
            Some("dan@example.com")
        );
        assert_eq!(
            antigravity_account_from_json(
                r#"{"access_token":"ya29.s","id_token_email":"eve@example.com"}"#
            )
            .as_deref(),
            Some("eve@example.com")
        );
        assert_eq!(
            grok_account_from_auth_json(r#"{"https://auth.x.ai::client":{"key":"xai-secret"}}"#),
            None
        );
        assert_eq!(
            antigravity_account_from_json(r#"{"access_token":"ya29.s"}"#),
            None
        );
    }

    #[test]
    fn prompt_extraction_flows_https_only_and_registry_recipes() {
        let codex_ansi = b"Follow these steps to sign in with ChatGPT using device code authorization:\n\n\
1. Open this link in your browser and sign in to your account\n   \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m\n\n\
2. Enter this one-time code \x1b[90m(expires in 15 minutes)\x1b[0m\n   \x1b[94mI3YY-8QZ91\x1b[0m\n";
        assert_eq!(
            prompt(
                login("codex"),
                &plain_output(&codex_ansi[..codex_ansi.len() / 2])
            ),
            None
        );

        let cases: &[(&str, LoginFlow, bool, &str, &str, Option<&str>)] = &[
            (
                "codex",
                LoginFlow::DeviceCode,
                false,
                std::str::from_utf8(codex_ansi).unwrap(),
                "https://auth.openai.com/codex/device",
                Some("I3YY-8QZ91"),
            ),
            (
                "claude",
                LoginFlow::UrlPasteCode,
                false,
                "visit: https://claude.com/cai/oauth/authorize?code=true&state=U8\nPaste code > ",
                "https://claude.com/cai/oauth/authorize?code=true&state=U8",
                None,
            ),
            (
                "antigravity",
                LoginFlow::UrlPasteCode,
                false,
                "Open this link in a browser to log in with Google:\n\n  https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071&code_challenge=AWsM&code_challenge_method=S256&prompt=consent&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid&state=99Xa\n\nThen paste the authorization code, or the full URL of the page you land on, and press Enter:\n",
                "https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071&code_challenge=AWsM&code_challenge_method=S256&prompt=consent&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid&state=99Xa",
                None,
            ),
            (
                "qoder",
                LoginFlow::DeviceCode,
                false,
                "  https://qoder.com/device/selectAccounts?challenge=ySHQ\nWaiting...",
                "https://qoder.com/device/selectAccounts?challenge=ySHQ",
                None,
            ),
            (
                "cline",
                LoginFlow::DeviceCode,
                false,
                "[auth] Enter this code in your browser: VXJH-ZKMH\n[auth] https://authkit.cline.bot/device?user_code=VXJH-ZKMH\n",
                "https://authkit.cline.bot/device?user_code=VXJH-ZKMH",
                Some("VXJH-ZKMH"),
            ),
            (
                "kilo",
                LoginFlow::DeviceCode,
                false,
                "\u{250c}  Add credential\n\u{2502}\n\u{25cf}  Go to: https://app.kilo.ai/device-auth?code=V2YJ-KXLA\n\u{2502}\n\u{25cf}  Open https://app.kilo.ai/device-auth?code=V2YJ-KXLA and enter code: V2YJ-KXLA\n\u{25d2}  Waiting for authorization",
                "https://app.kilo.ai/device-auth?code=V2YJ-KXLA",
                Some("V2YJ-KXLA"),
            ),
            (
                "kilo",
                LoginFlow::DeviceCode,
                false,
                "\u{250c}  Add credential\n\u{2502}\n\u{25cf}  Go to: https://app.kilo.ai/device-auth?code=BB7N-AMDP\n\u{2502}\n\u{25cf}  Open https://app.kilo.ai/device-auth?code=BB7N-AMDP and enter code: ncEA3B4lW_jQ_XnKq0sYj4MBcFhRTdooY-J1aNPaI8E\n",
                "https://app.kilo.ai/device-auth?code=BB7N-AMDP",
                Some("ncEA3B4lW_jQ_XnKq0sYj4MBcFhRTdooY-J1aNPaI8E"),
            ),
            (
                "kimi",
                LoginFlow::DeviceCode,
                false,
                "Opening browser for Kimi device login: https://www.kimi.com/code/authorize_device?user_code=BD7D-E10Q\nIf the browser did not open, paste the URL above and enter code: BD7D-E10Q\nCode expires in 1800s.\n",
                "https://www.kimi.com/code/authorize_device?user_code=BD7D-E10Q",
                Some("BD7D-E10Q"),
            ),
            (
                "opencode",
                LoginFlow::DeviceCode,
                false,
                "\u{250c}  Connect an integration\n\u{1b}[?25l\u{2502}\n\u{25d2}  Starting authorization\u{1b}[999D\u{1b}[J\u{25c7}  Authorization started\n\u{1b}[?25h\u{2502}\n\u{25cf}  Enter code: RQOV-QIQIE\n\u{2502}\n\u{25cf}  https://auth.openai.com/codex/device\n\u{2502}\n\u{25c7}  Waiting for authorization...\n",
                "https://auth.openai.com/codex/device",
                Some("RQOV-QIQIE"),
            ),
            (
                "jcode",
                LoginFlow::DeviceCode,
                false,
                "Jcode Account Login\n  Opening the secure account approval page:\n  https://jcode.sh/account?flow=c6578cb7-4fc5-4dff-aa1b-095c2818c5d1\n  Waiting for browser approval. Press Ctrl-C to cancel...\n",
                "https://jcode.sh/account?flow=c6578cb7-4fc5-4dff-aa1b-095c2818c5d1",
                None,
            ),
            (
                "devin",
                LoginFlow::UrlPasteCode,
                true,
                "Visit https://app.devin.ai/auth/cli/continue?state=ef17&code_challenge=VHQS to sign in, then copy the code and paste it below.\n\nCode:\n\u{276d} Paste the code from the sign-in page\n",
                "https://app.devin.ai/auth/cli/continue?state=ef17&code_challenge=VHQS",
                None,
            ),
            (
                "omp",
                LoginFlow::UrlPasteCode,
                false,
                "Open this URL in your browser:\nhttps://auth.openai.com/oauth/authorize?client_id=app_E&response_type=code\nLocal shortcut (this machine only): http://localhost:1455/launch\nPaste the authorization code (or full redirect URL): ",
                "https://auth.openai.com/oauth/authorize?client_id=app_E&response_type=code",
                None,
            ),
        ];
        for &(id, flow, terminal, raw, url, code) in cases {
            let recipe = login(id);
            assert_eq!(
                prompt(recipe, &plain_output(raw.as_bytes())),
                Some((url.into(), code.map(str::to_string))),
                "{id}"
            );
            assert_eq!(recipe.flow, flow, "{id}");
            if flow == LoginFlow::UrlPasteCode {
                assert_eq!(recipe.terminal, terminal, "{id}");
            }
        }

        // Only https URLs allowed; opencode account login isolates its own URL & integration.
        let mut custom = login("claude").clone();
        custom.url_regex = r"visit: (\S+)".into();
        assert_eq!(prompt(&custom, "visit: http://evil.example/"), None);
        assert_eq!(prompt(&custom, "visit: javascript:alert(1)"), None);

        let account = agent_preset_by_id("opencode")
            .unwrap()
            .management
            .as_ref()
            .unwrap()
            .account_login
            .as_ref()
            .unwrap();
        for recipe in [account, login("opencode")] {
            assert!(
                recipe.start.args.iter().any(|arg| arg == "--standalone"),
                "opencode sign-in must bypass a stuck background service: {:?}",
                recipe.start.args
            );
            assert_eq!(
                recipe
                    .start
                    .env
                    .get("OPENCODE_FILEWATCHER_DISABLE")
                    .map(String::as_str),
                Some("1")
            );
            assert!(
                recipe
                    .status
                    .as_ref()
                    .unwrap()
                    .args
                    .iter()
                    .any(|arg| arg == "--standalone"),
                "opencode auth status must bypass a stuck background service"
            );
        }
        let url = "https://opencode.ai/console/auth/device?user_code=DEMO-1234";
        let out = format!("Enter code: DEMO-1234\n{url}\nWaiting...");
        assert_eq!(
            prompt(account, &out),
            Some((url.into(), Some("DEMO-1234".into())))
        );
        assert!(prompt(login("opencode"), &out).is_none());
        assert!(
            prompt(
                account,
                &out.replace(url, "https://auth.openai.com/codex/device")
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

        // Every registry login compiles and uses its own launcher.
        for preset in xmatrix_cli_agent::agent_presets() {
            let Some(l) = preset.management.as_ref().and_then(|m| m.login.as_ref()) else {
                continue;
            };
            Regex::new(&l.url_regex).unwrap();
            if let Some(c) = &l.code_regex {
                Regex::new(c).unwrap();
            }
            assert!(l.flow == LoginFlow::DeviceCode || l.code_regex.is_none());
            assert!(
                l.start.command == preset.runtime
                    || preset.launcher_names.contains(&l.start.command)
            );
            if let Some(lo) = &l.logout {
                assert!(
                    (lo.command == preset.runtime || preset.launcher_names.contains(&lo.command))
                        && !lo.args.is_empty()
                );
            }
            if let Some(p) = l.status.as_ref().and_then(|s| s.signed_in_regex.as_ref()) {
                Regex::new(p).unwrap();
            }
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn a_terminal_sign_in_reads_the_pasted_code_as_a_typed_line() {
        let login: HarnessLogin = serde_json::from_value(serde_json::json!({
            "flow": "url_paste_code",
            "terminal": true,
            "start": { "command": "sh", "args": ["-c", "test -t 0 || exit 3; echo 'Visit https://sign.example/in to sign in'; read code; echo \"got:$code\"; exit 0"] },
            "urlRegex": "Visit (https://\\S+)"
        }))
        .unwrap();
        let output = Arc::new(Mutex::new(Vec::new()));
        let (exit_tx, mut exited) = watch::channel(None);
        let (_stop, stopped) = oneshot::channel::<()>();
        let mut input = spawn_in_terminal(
            std::path::Path::new("/bin/sh"),
            &login,
            Ends {
                output: output.clone(),
                exit_tx,
                stopped,
            },
        )
        .unwrap();
        let deadline = tokio::time::Instant::now() + Duration::from_secs(10);
        while prompt(&login, &plain_output(&snapshot(&output))).is_none() {
            assert!(tokio::time::Instant::now() < deadline);
            tokio::time::sleep(POLL).await;
        }
        input.send_line("abc-123").await.unwrap();
        let code = tokio::time::timeout(Duration::from_secs(10), exited.wait_for(Option::is_some))
            .await
            .unwrap()
            .map(|v| *v)
            .unwrap();
        assert_eq!(code, Some(Some(0)));
        let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
        while !plain_output(&snapshot(&output)).contains("got:abc-123") {
            assert!(tokio::time::Instant::now() < deadline);
            tokio::time::sleep(POLL).await;
        }
    }

    #[test]
    fn status_classification_inventory_answers_and_local_observers() {
        // Status regexes and classification (signed_in / signed_out / inconclusive network timeout).
        for (id, ok, text, expected) in [
            (
                "opencode",
                true,
                "OpenAI ChatGPT stored\n",
                Some((true, None)),
            ),
            (
                "opencode",
                true,
                "Anthropic ANTHROPIC_API_KEY environment\n",
                Some((true, None)),
            ),
            (
                "opencode",
                true,
                "No authenticated integrations\n",
                Some((false, None)),
            ),
            (
                "cursor",
                true,
                "✓ Logged in as bob@example.com\n",
                Some((true, Some("bob@example.com"))),
            ),
            (
                "cursor",
                true,
                "Tip: start with agent.\nNot logged in\n",
                Some((false, None)),
            ),
            (
                "antigravity",
                false,
                "Error: Please sign in to view available models.",
                Some((false, None)),
            ),
            (
                "antigravity",
                false,
                "Error: timed out waiting for available models",
                None,
            ),
            (
                "antigravity",
                true,
                "gemini-4-neon-high\tGemini 4 Neon\n",
                Some((true, None)),
            ),
            (
                "grok",
                true,
                "You are logged in with grok.com.\n",
                Some((true, None)),
            ),
            (
                "grok",
                true,
                "You are using XAI_API_KEY.\n",
                Some((true, None)),
            ),
            (
                "grok",
                true,
                "You are not authenticated.\n",
                Some((false, None)),
            ),
            (
                "devin",
                true,
                "Logged in as dev@example.com\n",
                Some((true, Some("dev@example.com"))),
            ),
            ("devin", true, "Not logged in.\n", Some((false, None))),
        ] {
            assert_eq!(
                classify_status_output(ok, login(id).status.as_ref().unwrap(), text),
                expected.map(|(s, a)| (s, a.map(str::to_string))),
                "{id}: {text:?}"
            );
        }
        for (exit, status, expected) in [
            (Some(Some(0)), Some(true), true),
            (Some(Some(0)), None, true),
            (Some(Some(0)), Some(false), false),
            (Some(Some(1)), None, false),
            (Some(None), Some(true), false),
        ] {
            assert_eq!(login_finish_succeeded(exit, status), expected);
        }

        for (id, ok, out, exp) in [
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
            assert_eq!(inventory_status_answer(id, ok, out), exp, "{id}");
            assert_eq!(inventory_status_answer(id, true, "unknown option"), None);
        }

        // Partial env-only providers never infer logout.
        let home = TempDir::new("local-login");
        for (id, key) in [
            ("junie", "JUNIE_API_KEY"),
            ("amp", "AMP_API_KEY"),
            ("droid", "FACTORY_API_KEY"),
            ("cline", "CLINE_API_KEY"),
            ("prime", "PRIME_API_KEY"),
            ("vibe", "MISTRAL_API_KEY"),
        ] {
            assert_eq!(
                local_login_observation_with(id, Some(&home), &|k| (k == key).then(|| "  ".into())),
                None
            );
            assert_eq!(
                local_login_observation_with(id, Some(&home), &|k| (k == key).then(|| "ok".into())),
                Some(("signed_in", None))
            );
        }

        // CodeBuddy reports signed_out cleanly until env token/key, settings, or
        // persisted OAuth `.info` session credentials exist.
        let cb_home = TempDir::new("codebuddy-login");
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|_| None),
            Some(("signed_out", None))
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|k| {
                (k == "CODEBUDDY_AUTH_TOKEN").then(|| "tok".into())
            }),
            Some(("signed_in", None))
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|k| {
                (k == "CODEBUDDY_API_KEY").then(|| "key".into())
            }),
            Some(("signed_in", None))
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|k| match k {
                "CODEBUDDY_API_KEY" => Some("key".into()),
                "CODEBUDDY_API_KEY_DISABLED" => Some("1".into()),
                _ => None,
            }),
            Some(("signed_out", None))
        );
        write_rel(
            &cb_home,
            ".codebuddy/settings.json",
            r#"{"apiKeyHelper":"get-key"}"#,
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|_| None),
            Some(("signed_in", None))
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|k| {
                (k == "CODEBUDDY_API_KEY_HELPER_DISABLED").then(|| "true".into())
            }),
            Some(("signed_out", None))
        );
        let _ = std::fs::remove_file(cb_home.join(".codebuddy/settings.json"));
        write_rel(
            &cb_home,
            "AppData/Local/CodeBuddyExtension/Data/Public/auth/empty.info",
            r#"{"auth":{},"account":{"email":"ignored@example.com"}}"#,
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|_| None),
            Some(("signed_out", None))
        );
        write_rel(
            &cb_home,
            "AppData/Local/CodeBuddyExtension/Data/Public/auth/session.info",
            r#"{"auth":{"accessToken":"secret"},"account":{"email":"dev@example.com"}}"#,
        );
        assert_eq!(
            local_login_observation_with("codebuddy", Some(&cb_home), &|_| None),
            Some(("signed_in", Some("dev@example.com".into())))
        );
        assert!(!configured_login("goose", None, &|k| (k
            == "GOOSE_PROVIDER__API_KEY")
            .then(|| "x".into())));
        assert!(configured_login("goose", None, &|k| matches!(
            k,
            "GOOSE_PROVIDER" | "GOOSE_MODEL" | "GOOSE_PROVIDER__API_KEY"
        )
        .then(|| "x".into())));

        // Scoped local config checks: pi, qwen, reasonix, vibe, autohand.
        let dir = TempDir::new("provider-config");
        let no_env = |_: &str| None;
        write_rel(&dir, "settings.json", r#"{"defaultProvider":"work"}"#);
        write_rel(
            &dir,
            "auth.json",
            r#"{"other":{"type":"api_key","key":"x"},"work":{"type":"api_key","key":"!cmd"}}"#,
        );
        assert!(!pi_configured(&dir));
        write_rel(
            &dir,
            "auth.json",
            r#"{"work":{"type":"api_key","key":"x"}}"#,
        );
        assert!(pi_configured(&dir));
        write_rel(
            &dir,
            "auth.json",
            r#"{"work":{"type":"oauth","access":"a","refresh":"r","expires":1}}"#,
        );
        assert!(!pi_configured(&dir));

        let mut qwen = serde_json::json!({
            "security": {"auth": {"selectedType":"openai"}},
            "model": {"name":"active"},
            "modelProviders": {"openai":[{"id":"active","envKey":"DASHSCOPE_API_KEY"}]},
            "env": {"OPENAI_API_KEY":"other"}
        });
        assert!(!qwen_configured(&qwen, &no_env));
        qwen["env"]["DASHSCOPE_API_KEY"] = "ok".into();
        assert!(qwen_configured(&qwen, &no_env));

        write_rel(
            &dir,
            "config.toml",
            "default_model = 'p/model'\n[[providers]]\nname = 'p'\napi_key_env = 'P_KEY'\n",
        );
        write_rel(
            &dir,
            ".env",
            "OTHER_KEY=x\nP_KEY= # missing\nMISTRAL_API_KEY='  '",
        );
        assert_eq!(reasonix_configured(&dir), Some(false));
        let override_dir = |_: &str| Some(dir.display().to_string());
        let vibe_env = |k: &str| (k == "VIBE_HOME").then(|| dir.display().to_string());
        assert!(!configured_login("vibe", None, &vibe_env));
        write_rel(&dir, ".env", "P_KEY=x\nMISTRAL_API_KEY=x");
        assert!(configured_login("reasonix", None, &override_dir));
        assert!(configured_login("vibe", None, &vibe_env));
        std::fs::remove_file(dir.join("config.toml")).unwrap();
        write_rel(
            &dir,
            "config.json",
            r#"{"auth":{"token":"x","expiresAt":"2000-01-01T00:00:00Z"}}"#,
        );
        assert!(!configured_login("autohand", None, &override_dir));
        write_rel(
            &dir,
            "config.json",
            r#"{"auth":{"token":"x","expiresAt":"2999-01-01T00:00:00Z"}}"#,
        );
        assert!(configured_login("autohand", None, &override_dir));

        // Local observers for gemini, deepseek, copilot, kimi, auggie: empty -> file -> env.
        for id in ["gemini", "deepseek", "copilot", "kimi", "auggie"] {
            assert_eq!(
                local_login_observation_with(id, Some(&home), &no_env),
                Some(("signed_out", None))
            );
        }
        write_rel(
            &home,
            ".gemini/google_accounts.json",
            r#"{"active":"alice@example.com","old":[]}"#,
        );
        write_rel(
            &home,
            ".dsh/.credentials.yaml",
            "version: 1\nrefs:\n  DEEPSEEK_API_KEY: \"sk-t\"\n",
        );
        write_rel(
            &home,
            ".copilot/config.json",
            r#"{"last_logged_in_user":{"login":"octocat"}}"#,
        );
        write_rel(
            &home,
            ".kimi-code/credentials/kimi-code.json",
            r#"{"access_token":"tok"}"#,
        );
        write_rel(&home, ".augment/session.json", r#"{"accessToken":"aug"}"#);
        for (id, acct) in [
            ("gemini", Some("alice@example.com")),
            ("deepseek", None),
            ("copilot", Some("octocat")),
            ("kimi", None),
            ("auggie", None),
        ] {
            assert_eq!(
                local_login_observation_with(id, Some(&home), &no_env),
                Some(("signed_in", acct.map(str::to_string))),
                "{id}"
            );
        }
        let empty = TempDir::new("local-login-empty");
        let with_env = |k: &str| {
            matches!(
                k,
                "GEMINI_API_KEY"
                    | "DEEPSEEK_API_KEY"
                    | "COPILOT_GITHUB_TOKEN"
                    | "KIMI_API_KEY"
                    | "AUGMENT_SESSION_AUTH"
            )
            .then(|| "ok".into())
        };
        for id in ["gemini", "deepseek", "copilot", "kimi", "auggie"] {
            assert_eq!(
                local_login_observation_with(id, Some(&empty), &with_env),
                Some(("signed_in", None)),
                "{id}"
            );
        }
    }
}
