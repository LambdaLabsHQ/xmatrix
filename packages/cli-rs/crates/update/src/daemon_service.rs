//! Daemon startup-service installation: the one definition of how the xMatrix
//! daemon is registered with the user's login-session manager.
//!
//! `install.sh` / `install.ps1` and the Desktop App's bundled seed all call
//! `xmatrix setup daemon` after placing the binary, so the launchd plist, the
//! systemd user unit, and the Windows login Scheduled Task are generated here
//! and nowhere else.

use std::path::{Path, PathBuf};

use xmatrix_cli_core::error::{self, CliError};

pub const LAUNCHD_LABEL: &str = "sh.xmatrix.daemon";
pub const SYSTEMD_UNIT: &str = "xmatrix-daemon.service";
pub const WINDOWS_DAEMON_TASK_NAME: &str = "xmatrix-daemon";
pub const WINDOWS_DAEMON_LEGACY_TASK_NAME: &str = "xMatrix Daemon";
/// Per-user task registered when the login task cannot be modified.
pub const WINDOWS_DAEMON_WATCHDOG_TASK_NAME: &str = "xmatrix-daemon-watchdog";
/// Used when `xmatrix-daemon-watchdog` already exists and is owned by an
/// administrator, so a standard user cannot replace it.
pub const WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME: &str = "xmatrix-daemon-user-watchdog";
pub const WINDOWS_DAEMON_RUN_KEY_PATH: &str =
    r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Run";
pub const WINDOWS_DAEMON_RUN_VALUE_NAME: &str = "xMatrixDaemon";
pub const WINDOWS_RUN_KEY_MANAGER: &str = "windows-run-key";
pub const DAEMON_SERVICE_MANAGER_FILE: &str = "daemon-service-manager";
pub const DAEMON_WATCHDOG_FILE: &str = "daemon-watchdog";
/// Receipt, log, and setup warning when neither watchdog path is active.
pub const WATCHDOG_RESTART_ABSENT: &str =
    "This computer will not restart the daemon after it exits.";

/// What `install_daemon_service` registered, for the caller's report.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DaemonServiceInstall {
    pub manager: &'static str,
    pub definition_path: PathBuf,
    /// Whether a daemon that exits is started again within a minute.
    /// Independent of `manager`: an elevated login task can still have no
    /// watchdog, and the HKCU Run fallback can still have the per-user task.
    pub watchdog: bool,
}

impl DaemonServiceInstall {
    /// Whether the registration restarts a daemon that exits unexpectedly.
    pub fn has_watchdog(&self) -> bool {
        self.watchdog
    }
}

pub fn daemon_service_manager_state_path() -> PathBuf {
    xmatrix_cli_core::config::config_dir().join(DAEMON_SERVICE_MANAGER_FILE)
}

fn write_daemon_state_file(path: &std::path::Path, contents: &str) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let temporary = xmatrix_cli_core::config::unique_temporary_path(path);
    if std::fs::write(&temporary, contents).is_ok()
        && xmatrix_cli_core::config::replace_file_atomically(&temporary, path).is_err()
    {
        let _ = std::fs::remove_file(&temporary);
    }
}

fn record_daemon_service_manager(manager: &str) {
    write_daemon_state_file(
        &daemon_service_manager_state_path(),
        &format!("{manager}\n"),
    );
}

fn clear_daemon_service_manager() {
    let _ = std::fs::remove_file(daemon_service_manager_state_path());
}

/// Last daemon service manager recorded on this machine (for example
/// `"scheduled-task"` or `"windows-run-key"`), if any.
pub fn recorded_daemon_service_manager() -> Option<String> {
    std::fs::read_to_string(daemon_service_manager_state_path())
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

pub fn daemon_watchdog_state_path() -> PathBuf {
    xmatrix_cli_core::config::config_dir().join(DAEMON_WATCHDOG_FILE)
}

fn record_daemon_watchdog(active: bool) {
    let contents = if active { "true\n" } else { "false\n" };
    write_daemon_state_file(&daemon_watchdog_state_path(), contents);
}

fn clear_daemon_watchdog() {
    let _ = std::fs::remove_file(daemon_watchdog_state_path());
}

/// Whether this machine's daemon is actually restarted after it exits, as
/// recorded by setup or by the Windows self-update handoff. `None` means the
/// running install has not recorded an outcome yet.
pub fn recorded_daemon_watchdog() -> Option<bool> {
    match std::fs::read_to_string(daemon_watchdog_state_path())
        .ok()
        .map(|value| value.trim().to_string())
        .as_deref()
    {
        Some("true") => Some(true),
        Some("false") => Some(false),
        _ => None,
    }
}

/// The PATH a login-session daemon sees. A service manager starts the daemon
/// with a bare system PATH, so the common user bin directories are added
/// explicitly; the binary's own directory comes first so the daemon can find
/// the copy that registered it.
pub fn daemon_path_unix(binary: &Path, home: &Path) -> String {
    let bin_dir = binary.parent().unwrap_or_else(|| Path::new("."));
    let home = home.display();
    format!(
        "{}:{home}/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:{home}/.local/bin:{home}/bin:/usr/bin:/bin:/usr/sbin:/sbin",
        bin_dir.display()
    )
}

pub fn launchd_plist_path(home: &Path) -> PathBuf {
    home.join("Library")
        .join("LaunchAgents")
        .join(format!("{LAUNCHD_LABEL}.plist"))
}

pub fn systemd_unit_path(home: &Path) -> PathBuf {
    home.join(".config")
        .join("systemd")
        .join("user")
        .join(SYSTEMD_UNIT)
}

/// launchd user agent: starts at login, is kept alive, and leaves the Agent
/// processes it spawned alive across its own restarts (`AbandonProcessGroup`).
/// launchd hands a job the C locale, which every spawned Agent inherits; under
/// it PostgreSQL refuses to start ("postmaster became multithreaded").
pub fn launchd_plist(binary: &Path, home: &Path) -> String {
    let binary = xml_escape(&binary.display().to_string());
    let path = xml_escape(&daemon_path_unix(Path::new(&binary), home));
    let logs = home.join("Library").join("Logs");
    let stdout = xml_escape(&logs.join("xmatrix-daemon.log").display().to_string());
    let stderr = xml_escape(&logs.join("xmatrix-daemon.err.log").display().to_string());
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LAUNCHD_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{binary}</string>
    <string>daemon</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>AbandonProcessGroup</key>
  <true/>
  <key>EnvironmentVariables</key>
  <dict>
    <key>LANG</key>
    <string>en_US.UTF-8</string>
    <key>LC_ALL</key>
    <string>en_US.UTF-8</string>
    <key>PATH</key>
    <string>{path}</string>
    <key>XMATRIX_DAEMON_RESTART_WAIT_LOCK</key>
    <string>1</string>
  </dict>
  <key>StandardOutPath</key>
  <string>{stdout}</string>
  <key>StandardErrorPath</key>
  <string>{stderr}</string>
</dict>
</plist>
"#
    )
}

/// systemd user unit; `KillMode=process` keeps spawned Agents alive across a
/// daemon restart, matching launchd's `AbandonProcessGroup`.
pub fn systemd_unit(binary: &Path, home: &Path) -> String {
    let path = daemon_path_unix(binary, home);
    format!(
        r#"[Unit]
Description=xMatrix daemon
After=network-online.target

[Service]
ExecStart="{}" daemon
Environment=PATH={path}
Restart=always
RestartSec=5
KillMode=process

[Install]
WantedBy=default.target
"#,
        binary.display()
    )
}

fn xml_escape(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len());
    for character in value.chars() {
        match character {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            other => escaped.push(other),
        }
    }
    escaped
}

fn resolve_binary(binary: Option<&Path>) -> error::Result<PathBuf> {
    let candidate = match binary {
        Some(path) => path.to_path_buf(),
        None => xmatrix_cli_core::fs::resolve_installed_executable_path(std::env::current_exe()?),
    };
    let absolute = if candidate.is_absolute() {
        candidate
    } else {
        std::env::current_dir()?.join(candidate)
    };
    if !absolute.is_file() {
        return Err(CliError::Launch(format!(
            "daemon binary {} is not a file",
            absolute.display()
        )));
    }
    Ok(absolute)
}

#[cfg(any(target_os = "macos", target_os = "linux"))]
fn home_dir() -> error::Result<PathBuf> {
    dirs::home_dir()
        .ok_or_else(|| CliError::Launch("HOME is unavailable for the daemon service".into()))
}

#[cfg(any(target_os = "macos", target_os = "linux"))]
fn write_definition(path: &Path, contents: &str) -> error::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let temporary = xmatrix_cli_core::config::unique_temporary_path(path);
    std::fs::write(&temporary, contents)?;
    xmatrix_cli_core::config::replace_file_atomically(&temporary, path).map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        CliError::Io(error)
    })
}

/// Registers the daemon with the login-session manager and starts it now.
///
/// `binary` defaults to the running executable. Re-running is safe: the
/// definition is rewritten and the service is re-bootstrapped in place.
pub fn install_daemon_service(binary: Option<&Path>) -> error::Result<DaemonServiceInstall> {
    let binary = resolve_binary(binary)?;
    let installed = install_resolved_daemon_service(&binary)?;
    record_daemon_service_manager(installed.manager);
    record_daemon_watchdog(installed.watchdog);
    Ok(installed)
}

/// Removes the daemon startup registration (including any Windows HKCU Run
/// fallback value) and stops the managed daemon.
pub fn uninstall_daemon_service() -> error::Result<()> {
    uninstall_resolved_daemon_service()?;
    clear_daemon_service_manager();
    clear_daemon_watchdog();
    Ok(())
}

#[cfg(target_os = "macos")]
fn install_resolved_daemon_service(binary: &Path) -> error::Result<DaemonServiceInstall> {
    use std::process::{Command, Stdio};

    let home = home_dir()?;
    let plist_path = launchd_plist_path(&home);
    write_definition(&plist_path, &launchd_plist(binary, &home))?;

    let uid = unsafe { libc::getuid() };
    let domain = format!("gui/{uid}");
    let service = format!("{domain}/{LAUNCHD_LABEL}");
    let plist = plist_path.to_string_lossy().to_string();
    let quiet = |command: &mut Command| {
        command
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
    };
    // A previous registration may still be loaded; bootout is best effort.
    let _ = quiet(Command::new("launchctl").args(["bootout", &domain, &plist]));
    // launchd releases the old registration asynchronously; retry briefly
    // instead of failing the install on the first attempt.
    crate::retry_launchctl_bootstrap("launchctl bootstrap", || {
        quiet(Command::new("launchctl").args(["bootstrap", &domain, &plist]))
    })?;
    let _ = quiet(Command::new("launchctl").args(["enable", &service]));
    let _ = quiet(Command::new("launchctl").args(["kickstart", "-k", &service]));
    Ok(DaemonServiceInstall {
        manager: "launchd",
        definition_path: plist_path,
        watchdog: true,
    })
}

#[cfg(target_os = "linux")]
fn install_resolved_daemon_service(binary: &Path) -> error::Result<DaemonServiceInstall> {
    use std::process::{Command, Stdio};

    let home = home_dir()?;
    let unit_path = systemd_unit_path(&home);
    write_definition(&unit_path, &systemd_unit(binary, &home))?;
    let run = |args: &[&str]| -> error::Result<()> {
        let status = Command::new("systemctl")
            .args(args)
            .stdin(Stdio::null())
            .status()
            .map_err(|error| {
                CliError::Launch(format!(
                    "systemctl is required to install the xMatrix daemon service: {error}"
                ))
            })?;
        if status.success() {
            Ok(())
        } else {
            Err(CliError::Launch(format!(
                "systemctl {} failed with {status}",
                args.join(" ")
            )))
        }
    };
    run(&["--user", "daemon-reload"])?;
    run(&["--user", "enable", "--now", SYSTEMD_UNIT])?;
    enable_linux_user_linger()?;
    Ok(DaemonServiceInstall {
        manager: "systemd",
        definition_path: unit_path,
        watchdog: true,
    })
}

/// A user manager without lingering dies with the login session, which stops
/// the daemon even when the unit is enabled. Enable lingering for the current
/// user so the unit keeps running after logout.
#[cfg(target_os = "linux")]
fn enable_linux_user_linger() -> error::Result<()> {
    use std::process::{Command, Stdio};

    let status = Command::new("loginctl")
        .args(linux_user_linger_args())
        .stdin(Stdio::null())
        .status()
        .map_err(|error| {
            CliError::Launch(format!(
                "loginctl is required so the user daemon keeps running after logout: {error}"
            ))
        })?;
    if status.success() {
        Ok(())
    } else {
        Err(CliError::Launch(format!(
            "loginctl enable-linger failed with {status}. The daemon unit is installed, but it stops when this login ends."
        )))
    }
}

#[cfg(any(target_os = "linux", test))]
fn linux_user_linger_args() -> &'static [&'static str] {
    &["enable-linger"]
}

fn windows_stop_daemon_processes_snippet() -> &'static str {
    r#"function Stop-XMatrixDaemonProcesses {
  Get-CimInstance Win32_Process -Filter "Name = 'xmatrix.exe'" -ErrorAction SilentlyContinue |
    Where-Object {
      $_.ProcessId -ne $callerPid -and
      $_.CommandLine -match 'xmatrix\.exe"?\s+daemon(\s|$)'
    } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}"#
}

/// Whether a Windows Scheduled Task registration failure was caused by missing
/// Task Scheduler permissions (`Access is denied`, `PermissionDenied`,
/// `0x80070005`, or localized `拒绝访问`).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn is_windows_task_permission_denied(detail: &str) -> bool {
    let lower = detail.to_ascii_lowercase();
    lower.contains("access is denied")
        || lower.contains("permissiondenied")
        || lower.contains("0x80070005")
        || detail.contains("拒绝访问")
}

fn windows_run_key_prelude(caller_pid: u32) -> String {
    format!(
        "$ErrorActionPreference = 'Stop'\n\
         $runKey = {run_key}\n\
         $runValueName = {run_value}\n\
         $callerPid = {caller_pid}\n",
        run_key = powershell_single_quoted(WINDOWS_DAEMON_RUN_KEY_PATH),
        run_value = powershell_single_quoted(WINDOWS_DAEMON_RUN_VALUE_NAME),
    )
}

fn windows_daemon_script_prelude(binary: &Path, caller_pid: u32) -> String {
    let mut script = windows_run_key_prelude(caller_pid);
    script.push_str(&format!(
        "$InstallPath = {install_path}\n\
         $installDirectory = Split-Path -Parent $InstallPath\n",
        install_path = powershell_single_quoted(&binary.display().to_string()),
    ));
    script
}

/// Removes every Windows daemon startup entry (both Scheduled Tasks and any
/// HKCU Run fallback value) and stops running daemon processes.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_daemon_uninstall_script(caller_pid: u32) -> String {
    let mut script = windows_run_key_prelude(caller_pid);
    script.push_str(&format!(
        "$taskName = {}\n$legacyTaskName = {}\n",
        powershell_single_quoted(WINDOWS_DAEMON_TASK_NAME),
        powershell_single_quoted(WINDOWS_DAEMON_LEGACY_TASK_NAME),
    ));
    script.push_str(windows_stop_daemon_processes_snippet());
    script.push_str(
        r#"
Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
Stop-ScheduledTask -TaskName $legacyTaskName -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $legacyTaskName -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $watchdogTaskName -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $watchdogUserTaskName -Confirm:$false -ErrorAction SilentlyContinue
Remove-ItemProperty -Path $runKey -Name $runValueName -ErrorAction SilentlyContinue
Stop-XMatrixDaemonProcesses
"#,
    );
    script = script.replace(
        "$watchdogUserTaskName",
        &powershell_single_quoted(WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME),
    );
    script = script.replace(
        "$watchdogTaskName",
        &powershell_single_quoted(WINDOWS_DAEMON_WATCHDOG_TASK_NAME),
    );
    script
}

/// Per-user HKCU Run-key fallback when Windows policy or an elevated prior task
/// refuses `Register-ScheduledTask` (`0x80070005`): registers login startup
/// under the current user's hive, stops leftover daemon processes, and starts
/// the daemon directly without requiring Task Scheduler access.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_daemon_run_key_fallback_script(binary: &Path, caller_pid: u32) -> String {
    let mut script = windows_daemon_script_prelude(binary, caller_pid);
    script.push_str(
        r#"if (-not (Test-Path -Path $runKey)) {
  New-Item -Path $runKey -Force | Out-Null
}
New-ItemProperty -Path $runKey -Name $runValueName -Value ('"' + $InstallPath + '" daemon') -PropertyType String -Force | Out-Null
"#,
    );
    script.push_str(windows_stop_daemon_processes_snippet());
    script.push_str(
        r#"
Stop-XMatrixDaemonProcesses
Start-Process -FilePath $InstallPath -ArgumentList 'daemon' -WorkingDirectory $installDirectory -WindowStyle Hidden
"#,
    );
    script
}

/// PowerShell that builds the windowless Scheduled Task action.
///
/// `conhost.exe --headless` stays the parent for the life of the daemon, so
/// Task Scheduler's job does not close the daemon when a launcher exits, and
/// it does not open a console. One copy of this text is shared by setup and
/// the self-update handoff. ASCII only.
fn windows_conhost_daemon_action_ps() -> &'static str {
    r#"function New-ConhostDaemonAction {
  $conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
  if (-not (Test-Path -LiteralPath $conhost)) {
    throw 'conhost.exe was not found; refusing to schedule a console daemon'
  }
  $argument = '--headless "' + $InstallPath + '" daemon'
  $directory = Split-Path -Parent $InstallPath
  return New-ScheduledTaskAction -Execute $conhost -Argument $argument -WorkingDirectory $directory
}
function Test-ConhostDaemonAction($action) {
  if (-not $action) { return $false }
  $conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
  $execute = ''
  try { $execute = [System.IO.Path]::GetFullPath([string]$action.Execute) } catch { return $false }
  $argument = '--headless "' + $InstallPath + '" daemon'
  return (
    ($execute -ieq [System.IO.Path]::GetFullPath($conhost)) -and
    (([string]$action.Arguments).Trim() -eq $argument)
  )
}
"#
}

/// Per-user login Scheduled Task that runs the stable CLI as `daemon`
/// through `conhost.exe --headless`.
///
/// Keep an already-correct task. Replace anything else, including a direct
/// `xmatrix.exe daemon` action and a historical WScript bridge, then stop
/// leftover daemon processes and start the task. Pure so every host can
/// assert the shape; only Windows runs it.
///
/// `caller_pid` is the `xmatrix setup daemon` process that spawned this
/// script. The stop filter must skip it: its command line contains
/// ` setup daemon `, which used to match a looser `\sdaemon` pattern and kill
/// the installer mid-run.
pub fn windows_daemon_scheduled_task_script(binary: &Path, caller_pid: u32) -> String {
    let mut script = windows_daemon_script_prelude(binary, caller_pid);
    script.push_str(&format!(
        "$taskName = {}\n$legacyTaskName = {}\n",
        powershell_single_quoted(WINDOWS_DAEMON_TASK_NAME),
        powershell_single_quoted(WINDOWS_DAEMON_LEGACY_TASK_NAME),
    ));
    script.push_str(windows_conhost_daemon_action_ps());
    script.push_str(
        r#"$action = New-ConhostDaemonAction
# A logon trigger without -User fires for every user, and registering one
# needs an elevated shell; a standard user gets "Access is denied".
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
# The restart settings below only cover a task that fails to start; Task
# Scheduler never restarts a daemon that exits later. This trigger asks for the
# task every minute, and IgnoreNew makes that a no-op while the daemon runs, so
# an exited daemon is back within a minute, as launchd/systemd do elsewhere.
$watchdogTrigger = New-ScheduledTaskTrigger -Once -At ([DateTime]::Today) -RepetitionInterval (New-TimeSpan -Minutes 1)
$settings = New-ScheduledTaskSettingsSet `
  -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Days 0)

if (Get-ScheduledTask -TaskName $legacyTaskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $legacyTaskName -Confirm:$false
}

$existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$keepExistingTask = $false
if ($existingTask) {
  $existingAction = $existingTask.Actions | Select-Object -First 1
  $keepExistingTask = (
    $existingAction -and
    (Test-ConhostDaemonAction $existingAction) -and
    ([System.IO.Path]::GetFullPath([string]$existingAction.WorkingDirectory) -ieq [System.IO.Path]::GetFullPath($installDirectory)) -and
    (@($existingTask.Triggers | Where-Object { $_.Repetition -and $_.Repetition.Interval -eq 'PT1M' }).Count -gt 0)
  )
}

if (-not $keepExistingTask) {
  Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger @($trigger, $watchdogTrigger) `
    -Settings $settings `
    -Description "Starts the xMatrix daemon at user login." `
    -Force | Out-Null
}

# Remove any earlier HKCU Run fallback once the Scheduled Task owns logon start.
Remove-ItemProperty -Path $runKey -Name $runValueName -ErrorAction SilentlyContinue
# The login task now has the minute trigger. Drop the standalone task so the
# two do not both start the daemon.
Unregister-ScheduledTask -TaskName $watchdogTaskName -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName $watchdogUserTaskName -Confirm:$false -ErrorAction SilentlyContinue

"#,
    );
    script = script.replace(
        "$watchdogUserTaskName",
        &powershell_single_quoted(WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME),
    );
    script = script.replace(
        "$watchdogTaskName",
        &powershell_single_quoted(WINDOWS_DAEMON_WATCHDOG_TASK_NAME),
    );
    script.push_str(windows_stop_daemon_processes_snippet());
    script.push_str(
        r#"

Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Stop-XMatrixDaemonProcesses
Start-ScheduledTask -TaskName $taskName
"#,
    );
    script
}

fn powershell_single_quoted(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

/// PowerShell functions shared by setup and the self-update handoff.
///
/// The login task and the standalone watchdog both run
/// `conhost.exe --headless "<cli>" daemon`. A self-update that can modify
/// the login task sets that action and adds a missing minute trigger
/// without stopping the task. A denial leaves the login task alone.
/// ASCII only, including the Chinese access-denied marker built from
/// code points: the handoff script is written without a BOM, and Windows
/// PowerShell 5.1 would otherwise read it in the ANSI code page.
pub(crate) fn windows_daemon_watchdog_helpers_ps() -> String {
    let mut script = String::new();
    script.push_str(windows_conhost_daemon_action_ps());
    script.push_str(&format!(
        r#"
$watchdogTaskName = {task_name}
$watchdogUserTaskName = {user_task_name}
$daemonServiceManagerFileName = {manager_file}
$daemonWatchdogFileName = {watchdog_file}
$watchdogRestartAbsent = {absent_message}
function Test-WindowsTaskPermissionDenied([string]$message) {{
  if (-not $message) {{ return $false }}
  $lower = $message.ToLowerInvariant()
  $denied = -join @([char]0x62D2, [char]0x7EDD, [char]0x8BBF, [char]0x95EE)
  return ($lower.Contains('access is denied') -or $lower.Contains('permissiondenied') -or $lower.Contains('0x80070005') -or $message.Contains($denied))
}}
function Remove-StandaloneDaemonWatchdog {{
  Unregister-ScheduledTask -TaskName $watchdogTaskName -Confirm:$false -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $watchdogUserTaskName -Confirm:$false -ErrorAction SilentlyContinue
}}
function Register-StandaloneDaemonWatchdog {{
  $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $watchdogAction = New-ConhostDaemonAction
  $watchdogLogon = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
  $watchdogMinute = New-ScheduledTaskTrigger -Once -At ([DateTime]::Today) -RepetitionInterval (New-TimeSpan -Minutes 1)
  $watchdogSettings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 0)
  function Test-ReadyWatchdogTask($task) {{
    if (-not $task -or -not $task.Settings.Enabled) {{ return $false }}
    $action = $task.Actions | Select-Object -First 1
    return (
      (Test-ConhostDaemonAction $action) -and
      (@($task.Triggers | Where-Object {{ $_.Repetition -and $_.Repetition.Interval -eq 'PT1M' }}).Count -gt 0)
    )
  }}
  function Register-WatchdogTask([string]$name) {{
    $existing = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    if (Test-ReadyWatchdogTask $existing) {{
      $script:registeredWatchdogTaskName = $name
      return
    }}
    $null = Register-ScheduledTask -TaskName $name -Action $watchdogAction -Trigger @($watchdogLogon, $watchdogMinute) -Settings $watchdogSettings -Description "Restarts the xMatrix daemon if it exits." -Force -ErrorAction Stop
    $created = Get-ScheduledTask -TaskName $name -ErrorAction Stop
    if (-not (Test-ReadyWatchdogTask $created)) {{
      throw ($name + ' was registered without a PT1M trigger')
    }}
    $script:registeredWatchdogTaskName = $name
  }}
  $canonical = Get-ScheduledTask -TaskName $watchdogTaskName -ErrorAction SilentlyContinue
  if (Test-ReadyWatchdogTask $canonical) {{
    $script:registeredWatchdogTaskName = $watchdogTaskName
    Unregister-ScheduledTask -TaskName $watchdogUserTaskName -Confirm:$false -ErrorAction SilentlyContinue
    return
  }}
  try {{
    Register-WatchdogTask $watchdogTaskName
    Unregister-ScheduledTask -TaskName $watchdogUserTaskName -Confirm:$false -ErrorAction SilentlyContinue
  }} catch {{
    if (-not (Test-WindowsTaskPermissionDenied $_.Exception.Message)) {{ throw }}
    Register-WatchdogTask $watchdogUserTaskName
  }}
}}
function Write-DaemonWatchdogState {{
  if ($null -eq $script:daemonWatchdogActive) {{ return }}
  if (-not $daemonUpdateLog) {{ return }}
  try {{
    $watchdogStateDirectory = Split-Path -Parent $daemonUpdateLog
    $watchdogManager = 'scheduled-task'
    if (-not $task) {{ $watchdogManager = 'windows-run-key' }}
    $watchdogFlag = 'false'
    if ($script:daemonWatchdogActive) {{ $watchdogFlag = 'true' }}
    Write-AtomicTextFile (Join-Path $watchdogStateDirectory $daemonServiceManagerFileName) ($watchdogManager + [Environment]::NewLine) $null | Out-Null
    Write-AtomicTextFile (Join-Path $watchdogStateDirectory $daemonWatchdogFileName) ($watchdogFlag + [Environment]::NewLine) $null | Out-Null
  }} catch {{
    Write-DaemonUpdateLog ('daemon watchdog state was not recorded: ' + $_.Exception.Message)
  }}
}}
function Add-DaemonWatchdogTrigger {{
  $script:daemonWatchdogActive = $false
  $updatedMainTask = $false
  try {{
    $current = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
    $existingAction = $current.Actions | Select-Object -First 1
    $actionReady = Test-ConhostDaemonAction $existingAction
    $hasMinuteTrigger = @($current.Triggers | Where-Object {{ $_.Repetition -and $_.Repetition.Interval -eq 'PT1M' }}).Count -gt 0
    if ((-not $actionReady) -or (-not $hasMinuteTrigger)) {{
      $loginAction = New-ConhostDaemonAction
      $triggers = @($current.Triggers)
      if (-not $hasMinuteTrigger) {{
        $watchdogTrigger = New-ScheduledTaskTrigger -Once -At ([DateTime]::Today) -RepetitionInterval (New-TimeSpan -Minutes 1)
        $triggers = @($current.Triggers) + $watchdogTrigger
      }}
      $null = Set-ScheduledTask -TaskName $taskName -Action $loginAction -Trigger $triggers -ErrorAction Stop
      if (-not $hasMinuteTrigger) {{
        Write-DaemonUpdateLog 'added the daemon watchdog trigger to the scheduled task'
      }}
      if (-not $actionReady) {{
        Write-DaemonUpdateLog 'updated the login task action to conhost --headless'
      }}
    }}
    Remove-StandaloneDaemonWatchdog
    $script:daemonWatchdogActive = $true
    $updatedMainTask = $true
  }} catch {{
    $watchdogDetail = $_.Exception.Message
    if (Test-WindowsTaskPermissionDenied $watchdogDetail) {{
      Write-DaemonUpdateLog ('scheduled task watchdog update was denied: ' + $watchdogDetail)
    }} else {{
      Write-DaemonUpdateLog ('daemon watchdog trigger was not added: ' + $watchdogDetail)
    }}
  }}
  if (-not $updatedMainTask) {{
    try {{
      Register-StandaloneDaemonWatchdog
      $script:daemonWatchdogActive = $true
      Write-DaemonUpdateLog ('registered the per-user ' + $script:registeredWatchdogTaskName + ' task')
    }} catch {{
      $script:daemonWatchdogActive = $false
      Write-DaemonUpdateLog ($watchdogRestartAbsent + ': ' + $_.Exception.Message)
    }}
  }}
  Write-DaemonWatchdogState
}}
"#,
        task_name = powershell_single_quoted(WINDOWS_DAEMON_WATCHDOG_TASK_NAME),
        user_task_name = powershell_single_quoted(WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME),
        manager_file = powershell_single_quoted(DAEMON_SERVICE_MANAGER_FILE),
        watchdog_file = powershell_single_quoted(DAEMON_WATCHDOG_FILE),
        absent_message = powershell_single_quoted(WATCHDOG_RESTART_ABSENT),
    ));
    script
}

/// Registers only the per-user watchdog task. Does not stop a running daemon
/// and does not modify `xmatrix-daemon`.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_daemon_watchdog_register_script(binary: &Path) -> String {
    let mut script = windows_daemon_script_prelude(binary, 0);
    script.push_str(&windows_daemon_watchdog_helpers_ps());
    script.push_str("\nRegister-StandaloneDaemonWatchdog\n");
    script
}

/// Runs a generated setup script with Windows PowerShell and returns its
/// failure text when it exits unsuccessfully.
///
/// The failure text must reach the CLI as UTF-8 in every Windows locale.
/// Left alone, Windows PowerShell writes through the OEM code page (CP936 on
/// Chinese Windows), so an error such as `拒绝访问。` arrives as U+FFFD. The
/// prelude switches the console output encoding to UTF-8, and the catch
/// writes through `[Console]::Error`, which .NET recreates with that
/// encoding, rather than through the host's own error formatter.
#[cfg(windows)]
fn run_windows_setup_script(body: &str) -> error::Result<Result<(), String>> {
    use std::process::{Command, Stdio};

    let script_path = std::env::temp_dir().join(format!(
        "xmatrix-setup-daemon-{}-{}.ps1",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0)
    ));
    // Windows PowerShell reads a BOM-less script in the ANSI code page, which
    // would garble a non-ASCII install path such as a Chinese user name.
    let script = format!(
        "\u{feff}$OutputEncoding = [System.Text.UTF8Encoding]::new($false)\n\
         try {{ [Console]::OutputEncoding = $OutputEncoding }} catch {{ }}\n\
         try {{\n{body}\n}} catch {{\n\
           [Console]::Error.WriteLine(($_ | Out-String -Width 4096).Trim())\n\
           exit 1\n\
         }}\n"
    );
    std::fs::write(&script_path, script)?;
    let mut command = Command::new("powershell");
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let output = command
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            &script_path.display().to_string(),
        ])
        .stdin(Stdio::null())
        .output();
    let _ = std::fs::remove_file(&script_path);
    let output = output.map_err(|error| {
        CliError::Launch(format!(
            "powershell is required to install the xMatrix daemon Scheduled Task: {error}"
        ))
    })?;
    if output.status.success() {
        return Ok(Ok(()));
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(Err([stderr.trim(), stdout.trim()]
        .into_iter()
        .find(|part| !part.is_empty())
        .unwrap_or("no output")
        .to_string()))
}

/// Windows' own switch for Win32 paths past MAX_PATH (260). Without it no
/// process can open them, whatever its manifest says; Git, Node and every
/// harness an Agent runs read it when they start.
#[cfg_attr(not(windows), allow(dead_code))]
pub const WINDOWS_LONG_PATHS_KEY: &str = r"HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem";

/// The administrator command that turns Windows long paths on.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_long_paths_enable_command() -> String {
    format!(
        "New-ItemProperty -Path '{WINDOWS_LONG_PATHS_KEY}' -Name LongPathsEnabled -Value 1 -PropertyType DWord -Force"
    )
}

/// Turns Windows long paths on when they are off. Setting a machine-wide
/// value needs an administrator, so a standard user approves one UAC prompt;
/// an already-enabled machine is left alone without one.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn windows_long_paths_script() -> String {
    let key = powershell_single_quoted(WINDOWS_LONG_PATHS_KEY);
    let enable = powershell_single_quoted(&windows_long_paths_enable_command());
    format!(
        r#"$key = {key}
function Test-LongPaths {{
  (Get-ItemProperty -Path $key -Name LongPathsEnabled -ErrorAction SilentlyContinue).LongPathsEnabled -eq 1
}}
if (-not (Test-LongPaths)) {{
  Start-Process -FilePath powershell -Verb RunAs -Wait -WindowStyle Hidden `
    -ArgumentList @('-NoProfile', '-NonInteractive', '-Command', {enable})
  if (-not (Test-LongPaths)) {{
    throw 'LongPathsEnabled is still 0 after the administrator command ran'
  }}
}}"#
    )
}

#[cfg(windows)]
fn install_resolved_daemon_service(binary: &Path) -> error::Result<DaemonServiceInstall> {
    // Before the daemon starts: a process reads the switch once, at start.
    if let Err(detail) = run_windows_setup_script(&windows_long_paths_script())? {
        eprintln!(
            "Windows long paths are off ({WINDOWS_LONG_PATHS_KEY}\\LongPathsEnabled is not 1), so Agents cannot use paths longer than 260 characters. Turning them on needs an administrator: {detail}\nRun this in an administrator PowerShell, then restart the xMatrix daemon:\n  {}",
            windows_long_paths_enable_command()
        );
    }
    let script = windows_daemon_scheduled_task_script(binary, std::process::id());
    if let Err(detail) = run_windows_setup_script(&script)? {
        if is_windows_task_permission_denied(&detail) {
            let fallback = windows_daemon_run_key_fallback_script(binary, std::process::id());
            if let Err(fallback_detail) = run_windows_setup_script(&fallback)? {
                return Err(CliError::Launch(format!(
                    "Registering Scheduled Task {WINDOWS_DAEMON_TASK_NAME} failed: {detail}\n\
                     Fallback HKCU Run registration also failed: {fallback_detail}"
                )));
            }
            eprintln!(
                "Windows denied registering Scheduled Task {WINDOWS_DAEMON_TASK_NAME}; \
                 installed per-user login startup under {WINDOWS_DAEMON_RUN_KEY_PATH}\\{WINDOWS_DAEMON_RUN_VALUE_NAME} and started the daemon directly."
            );
            let watchdog_script = windows_daemon_watchdog_register_script(binary);
            let watchdog = match run_windows_setup_script(&watchdog_script)? {
                Ok(()) => true,
                Err(watchdog_detail) => {
                    eprintln!("Warning: {WATCHDOG_RESTART_ABSENT} ({watchdog_detail})");
                    false
                }
            };
            if watchdog {
                eprintln!(
                    "Registered per-user Scheduled Task {WINDOWS_DAEMON_WATCHDOG_TASK_NAME} to restart the daemon if it exits."
                );
            }
            return Ok(DaemonServiceInstall {
                manager: WINDOWS_RUN_KEY_MANAGER,
                definition_path: PathBuf::from(WINDOWS_DAEMON_RUN_KEY_PATH),
                watchdog,
            });
        }
        return Err(CliError::Launch(format!(
            "Registering Scheduled Task {WINDOWS_DAEMON_TASK_NAME} failed: {detail}"
        )));
    }
    Ok(DaemonServiceInstall {
        manager: "scheduled-task",
        definition_path: PathBuf::from(WINDOWS_DAEMON_TASK_NAME),
        watchdog: true,
    })
}

#[cfg(target_os = "macos")]
fn uninstall_resolved_daemon_service() -> error::Result<()> {
    use std::process::{Command, Stdio};

    let home = home_dir()?;
    let plist_path = launchd_plist_path(&home);
    let uid = unsafe { libc::getuid() };
    let domain = format!("gui/{uid}");
    let plist = plist_path.to_string_lossy().to_string();
    let _ = Command::new("launchctl")
        .args(["bootout", &domain, &plist])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    if plist_path.exists() {
        std::fs::remove_file(&plist_path)?;
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn uninstall_resolved_daemon_service() -> error::Result<()> {
    use std::process::{Command, Stdio};

    let home = home_dir()?;
    let unit_path = systemd_unit_path(&home);
    let _ = Command::new("systemctl")
        .args(["--user", "disable", "--now", SYSTEMD_UNIT])
        .stdin(Stdio::null())
        .status();
    if unit_path.exists() {
        std::fs::remove_file(&unit_path)?;
    }
    let _ = Command::new("systemctl")
        .args(["--user", "daemon-reload"])
        .stdin(Stdio::null())
        .status();
    Ok(())
}

#[cfg(windows)]
fn uninstall_resolved_daemon_service() -> error::Result<()> {
    let script = windows_daemon_uninstall_script(std::process::id());
    if let Err(detail) = run_windows_setup_script(&script)? {
        return Err(CliError::Launch(format!(
            "Removing Windows daemon startup entries failed: {detail}"
        )));
    }
    Ok(())
}

#[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
fn uninstall_resolved_daemon_service() -> error::Result<()> {
    Err(CliError::Launch(
        "`xmatrix setup uninstall` supports launchd, systemd --user, and Windows only".into(),
    ))
}

#[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
fn install_resolved_daemon_service(binary: &Path) -> error::Result<DaemonServiceInstall> {
    let _ = binary;
    Err(CliError::Launch(
        "`xmatrix setup daemon` supports launchd, systemd --user, and Windows Scheduled Tasks only"
            .into(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn has(haystack: &str, needles: &[&str]) {
        for n in needles {
            assert!(haystack.contains(n), "missing `{n}`");
        }
    }

    fn lacks(haystack: &str, needles: &[&str]) {
        for n in needles {
            assert!(!haystack.contains(n), "unexpected `{n}`");
        }
    }

    #[test]
    fn unix_path_linger_and_missing_binary_refusal() {
        let home = PathBuf::from("/Users/tester");
        let path = daemon_path_unix(Path::new("/opt/xm/bin/xmatrix"), &home);
        assert!(path.starts_with("/opt/xm/bin:"));
        for req in [
            "/Users/tester/.cargo/bin",
            "/opt/homebrew/bin",
            "/usr/local/bin",
            "/Users/tester/.local/bin",
            "/Users/tester/bin",
            "/usr/bin",
        ] {
            assert!(path.split(':').any(|s| s == req), "{req}");
        }
        assert_eq!(linux_user_linger_args(), ["enable-linger"]);
        let err = install_daemon_service(Some(Path::new("/definitely/missing/xmatrix")))
            .unwrap_err()
            .to_string();
        assert!(err.contains("is not a file"), "{err}");
    }

    // Unix artifacts: `Path::join` puts backslashes in these on Windows.
    #[cfg(unix)]
    #[test]
    fn unix_launchd_and_systemd_definitions_keep_agents_alive_and_escape_paths() {
        let home = Path::new("/Users/tester");
        let plist = launchd_plist(Path::new("/Users/tester/.local/bin/xmatrix"), home);
        has(&plist, &[
            "<string>sh.xmatrix.daemon</string>",
            "<array>\n    <string>/Users/tester/.local/bin/xmatrix</string>\n    <string>daemon</string>\n  </array>",
            "<key>AbandonProcessGroup</key>\n  <true/>",
            "<key>KeepAlive</key>\n  <true/>",
            "<key>XMATRIX_DAEMON_RESTART_WAIT_LOCK</key>\n    <string>1</string>",
            "<key>LANG</key>\n    <string>en_US.UTF-8</string>",
            "<key>LC_ALL</key>\n    <string>en_US.UTF-8</string>",
            "<string>/Users/tester/.local/bin:/Users/tester/.cargo/bin:",
            "<string>/Users/tester/Library/Logs/xmatrix-daemon.log</string>",
            "<string>/Users/tester/Library/Logs/xmatrix-daemon.err.log</string>",
        ]);
        let esc = launchd_plist(Path::new("/Users/a&b/<bin>/\"x\"/xmatrix"), home);
        assert!(esc.contains("<string>/Users/a&amp;b/&lt;bin&gt;/&quot;x&quot;/xmatrix</string>"));
        assert!(!esc.contains("a&b"));

        let lhome = Path::new("/home/tester");
        let unit = systemd_unit(Path::new("/home/tester/.local/bin/xmatrix"), lhome);
        has(&unit, &[
            "ExecStart=\"/home/tester/.local/bin/xmatrix\" daemon\n",
            "Environment=PATH=/home/tester/.local/bin:/home/tester/.cargo/bin:",
            "KillMode=process\n",
            "Restart=always\n",
            "WantedBy=default.target\n",
        ]);
        let lp = PathBuf::from("/Users/tester/Library/LaunchAgents/sh.xmatrix.daemon.plist");
        let sp = PathBuf::from("/home/tester/.config/systemd/user/xmatrix-daemon.service");
        assert_eq!(launchd_plist_path(home), lp);
        assert_eq!(systemd_unit_path(lhome), sp);
    }

    #[test]
    fn windows_service_and_watchdog_scripts_enforce_conhost_quoting_and_cleanup() {
        let lp = windows_long_paths_script();
        assert!(lp.starts_with(r"$key = 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'"));
        has(&lp, &[
            "-Verb RunAs",
            r"'New-ItemProperty -Path ''HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'' -Name LongPathsEnabled -Value 1 -PropertyType DWord -Force'",
            "throw 'LongPathsEnabled is still 0",
        ]);

        let task = format!("$taskName = '{WINDOWS_DAEMON_TASK_NAME}'");
        let legacy = format!("$legacyTaskName = '{WINDOWS_DAEMON_LEGACY_TASK_NAME}'");
        let unreg_wd = format!("Unregister-ScheduledTask -TaskName '{WINDOWS_DAEMON_WATCHDOG_TASK_NAME}'");
        let unreg_u = format!("Unregister-ScheduledTask -TaskName '{WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME}'");
        let install = Path::new(r"C:\Users\tester\.local\bin\xmatrix.exe");
        let script = windows_daemon_scheduled_task_script(install, 4242);
        let wd = windows_daemon_watchdog_register_script(install);

        for s in [&script, &wd] {
            has(s, &[
                r"$InstallPath = 'C:\Users\tester\.local\bin\xmatrix.exe'",
                r"System32\conhost.exe",
                "'--headless \"' + $InstallPath + '\" daemon'",
                "-Execute $conhost",
                "conhost.exe was not found; refusing to schedule a console daemon",
                "Test-ConhostDaemonAction $existingAction",
                "New-ScheduledTaskTrigger -AtLogOn -User $currentUser",
                "New-ScheduledTaskTrigger -Once -At ([DateTime]::Today) -RepetitionInterval (New-TimeSpan -Minutes 1)",
                "$_.Repetition.Interval -eq 'PT1M'",
            ]);
            lacks(s, &["Install-DaemonLaunchHelper"]);
            lacks(&s.to_ascii_lowercase(), &["csc.exe", "wscript"]);
        }

        has(&script, &[
            &task,
            &legacy,
            "function New-ConhostDaemonAction",
            "function Test-ConhostDaemonAction",
            "$action = New-ConhostDaemonAction",
            "-RestartCount 999",
            "-Trigger @($trigger, $watchdogTrigger)",
            "$keepExistingTask = (",
            "if (-not $keepExistingTask)",
            "Register-ScheduledTask",
            "Start-ScheduledTask -TaskName $taskName",
            &unreg_wd,
            &unreg_u,
            "$callerPid = 4242",
            "$_.ProcessId -ne $callerPid",
            r#"xmatrix\.exe"?\s+daemon(\s|$)"#,
        ]);
        lacks(&script, &["-Execute $InstallPath", "-Argument \"daemon\"", r"\sdaemon(\s|$)"]);
        lacks(&script.to_ascii_lowercase(), &["launch-hidden", "active-generation"]);

        let qpath = Path::new(r"C:\Users\O'Brien\.local\bin\xmatrix.exe");
        let quoted = windows_daemon_scheduled_task_script(qpath, 1);
        has(&quoted, &[
            r"$InstallPath = 'C:\Users\O''Brien\.local\bin\xmatrix.exe'",
            "Remove-ItemProperty -Path $runKey -Name $runValueName",
        ]);

        let fb = windows_daemon_run_key_fallback_script(qpath, 4242);
        has(&fb, &[
            r"$InstallPath = 'C:\Users\O''Brien\.local\bin\xmatrix.exe'",
            WINDOWS_DAEMON_RUN_KEY_PATH,
            WINDOWS_DAEMON_RUN_VALUE_NAME,
            "New-ItemProperty -Path $runKey -Name $runValueName",
            "$_.ProcessId -ne $callerPid",
            "Start-Process -FilePath $InstallPath -ArgumentList 'daemon' -WorkingDirectory $installDirectory -WindowStyle Hidden",
        ]);
        lacks(&fb, &["Register-ScheduledTask"]);

        let un = windows_daemon_uninstall_script(4242);
        has(&un, &[
            &task,
            &legacy,
            WINDOWS_DAEMON_RUN_KEY_PATH,
            WINDOWS_DAEMON_RUN_VALUE_NAME,
            "Unregister-ScheduledTask -TaskName $taskName",
            "Unregister-ScheduledTask -TaskName $legacyTaskName",
            &unreg_wd,
            &unreg_u,
            "Remove-ItemProperty -Path $runKey -Name $runValueName",
            "$callerPid = 4242",
            "Stop-XMatrixDaemonProcesses",
        ]);
        lacks(&un, &["xmatrix-daemon-launch.exe"]);

        let wd_name = format!("$watchdogTaskName = '{WINDOWS_DAEMON_WATCHDOG_TASK_NAME}'");
        let wd_user = format!("$watchdogUserTaskName = '{WINDOWS_DAEMON_USER_WATCHDOG_TASK_NAME}'");
        has(&wd, &[
            &wd_name,
            &wd_user,
            "added the daemon watchdog trigger to the scheduled task",
            "updated the login task action to conhost --headless",
            "Set-ScheduledTask -TaskName $taskName -Action $loginAction -Trigger $triggers",
            "Test-ReadyWatchdogTask",
            "Register-WatchdogTask $watchdogUserTaskName",
            "-MultipleInstances IgnoreNew",
            "Register-StandaloneDaemonWatchdog",
            "[char]0x62D2",
            WATCHDOG_RESTART_ABSENT,
        ]);
        assert!(wd.contains("$existingWatchdog.Settings.Enabled") || wd.contains("$task.Settings.Enabled"));
        lacks(&wd, &["Stop-XMatrixDaemonProcesses", "Stop-ScheduledTask"]);
    }

    #[cfg(windows)]
    #[test]
    fn windows_setup_script_reports_utf8_failures_and_success() {
        let s = "$path = 'C:\\Users\\张三\\.local\\bin\\xmatrix.exe'\nthrow \"拒绝访问。 $path\"";
        let detail = run_windows_setup_script(s).unwrap().unwrap_err();
        let want = r"拒绝访问。 C:\Users\张三\.local\bin\xmatrix.exe";
        assert!(detail.contains(want) && !detail.contains('\u{fffd}'), "{detail}");
        assert_eq!(run_windows_setup_script("Write-Output 'ok'").unwrap(), Ok(()));
    }

    #[test]
    fn windows_permission_errors_and_watchdog_flags_classify_accurately() {
        for (msg, exp) in [
            ("Register-ScheduledTask : Access is denied.\n+ CategoryInfo : PermissionDenied", true),
            ("FullyQualifiedErrorId : HRESULT 0x80070005,Register-ScheduledTask", true),
            ("Register-ScheduledTask : 拒绝访问。", true),
            ("The system cannot find the file specified.", false),
        ] {
            assert_eq!(is_windows_task_permission_denied(msg), exp, "{msg}");
        }
        for (manager, path, watchdog) in [
            (WINDOWS_RUN_KEY_MANAGER, WINDOWS_DAEMON_RUN_KEY_PATH, false),
            (WINDOWS_RUN_KEY_MANAGER, WINDOWS_DAEMON_RUN_KEY_PATH, true),
            ("scheduled-task", WINDOWS_DAEMON_TASK_NAME, true),
            ("scheduled-task", WINDOWS_DAEMON_TASK_NAME, false),
        ] {
            let inst = DaemonServiceInstall { manager, definition_path: path.into(), watchdog };
            assert_eq!(inst.has_watchdog(), watchdog);
        }
    }
}
