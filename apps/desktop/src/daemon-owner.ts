import type { DesktopDaemonStatus } from "./desktop-ipc-types";

export type ExistingDaemonProcess = {
  /** Unknown when only the daemon's held lock says it runs (Windows). */
  pid?: number;
  command: string;
  source: "lock" | "process-scan";
};

export function parseDaemonLockPid(contents: string): number | null {
  const match = contents.match(/(?:^|\n)\s*pid=(\d+)\s*(?:\n|$)/);
  if (!match) return null;

  const pid = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}

function splitFirstCommandToken(command: string): { token: string; remainder: string } {
  const trimmed = command.trim();
  if (trimmed.startsWith('"')) {
    const end = trimmed.indexOf('"', 1);
    if (end > 1) {
      return { token: trimmed.slice(1, end), remainder: trimmed.slice(end + 1).trim() };
    }
  }
  const spaceIndex = trimmed.search(/\s/);
  if (spaceIndex === -1) {
    return { token: trimmed.replace(/^"|"$/g, ""), remainder: "" };
  }
  return {
    token: trimmed.slice(0, spaceIndex).replace(/^"|"$/g, ""),
    remainder: trimmed.slice(spaceIndex + 1).trim(),
  };
}

function executableBasename(command: string) {
  const { token: executable } = splitFirstCommandToken(command);
  return executable.split(/[\\/]/).pop() || executable;
}

export function commandLooksLikeXmatrixDaemon(command: string) {
  const executable = executableBasename(command).replace(/\.exe$/i, "");
  if (executable !== "xmatrix" && executable !== "xmatrix-real") {
    return false;
  }

  const { remainder } = splitFirstCommandToken(command);
  if (!remainder) return false;
  const firstSubcommand = remainder.split(/\s+/).find((token) => !token.startsWith("-"));
  return firstSubcommand === "daemon";
}

export function parsePsDaemonProcesses(
  stdout: string,
  currentPid: number
): (ExistingDaemonProcess & { pid: number })[] {
  return stdout
    .split(/\r?\n/)
    .map((line): (ExistingDaemonProcess & { pid: number }) | null => {
      const match = line.trimStart().match(/^(\d+)\s+(.+)$/);
      if (!match) return null;

      const pid = Number.parseInt(match[1], 10);
      const command = match[2] || "";
      if (!Number.isFinite(pid) || pid === currentPid) return null;
      if (!commandLooksLikeXmatrixDaemon(command)) return null;

      return { pid, command, source: "process-scan" as const };
    })
    .filter((item): item is ExistingDaemonProcess & { pid: number } => Boolean(item))
    .sort((left, right) => left.pid - right.pid);
}

/**
 * Whether a running daemon holds `daemon.lock`. The daemon takes it
 * exclusively for its whole life; on Windows that lock also refuses other
 * processes' reads (ERROR_LOCK_VIOLATION, which Node reports as EBUSY), so a
 * refused read is the daemon itself saying it runs. Elsewhere the lock is
 * advisory and the file reads normally, so this says nothing there.
 */
export function daemonLockReadRefused(read: () => unknown): boolean {
  try {
    read();
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException)?.code === "EBUSY";
  }
}

/**
 * Hidden PowerShell invocation for background daemon checks on Windows.
 * Without `windowsHide`, each periodic heartbeat pops a transient console
 * window that steals foreground focus and drops hover state in the desktop UI.
 */
export function windowsPowerShellCommand(args: string[], timeout: number) {
  return {
    file: "powershell" as const,
    args: ["-NoProfile", "-NonInteractive", ...args],
    options: { timeout, windowsHide: true as const },
  };
}

/**
 * Stops the `xmatrix-daemon` scheduled task and any `xmatrix.exe daemon`
 * process before a forced restart. `Stop-ScheduledTask` ends the `conhost.exe`
 * wrapper without ending its child `xmatrix.exe daemon`, so stopping only the
 * task leaves the old daemon holding `daemon.lock` while the restarted copy
 * exits immediately.
 */
export function windowsDaemonTaskForceStopScript(taskName: string): string {
  const quotedTaskName = `'${taskName.replace(/'/g, "''")}'`;
  return [
    "$ErrorActionPreference='SilentlyContinue'",
    `Stop-ScheduledTask -TaskName ${quotedTaskName}`,
    "Get-CimInstance Win32_Process -Filter \"Name = 'xmatrix.exe'\" | Where-Object { $_.CommandLine -match '^(?:\"[^\"]*xmatrix\\.exe\"|\\S*xmatrix\\.exe)\\s+daemon(?:\\s|$)' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }",
    `$deadline=[DateTime]::UtcNow.AddSeconds(3); while ([DateTime]::UtcNow -lt $deadline -and (Get-ScheduledTask -TaskName ${quotedTaskName}).State -eq 'Running') { Start-Sleep -Milliseconds 100 }`,
  ].join("; ");
}

/**
 * Whether a daemon status update changed anything visible beyond `updatedAt`.
 * Heartbeats that find the same running daemon leave the renderer alone.
 */
export function daemonStatusChanged(previous: DesktopDaemonStatus, next: DesktopDaemonStatus): boolean {
  return (
    previous.state !== next.state ||
    previous.phase !== next.phase ||
    previous.pid !== next.pid ||
    previous.message !== next.message ||
    previous.failure?.stage !== next.failure?.stage ||
    previous.failure?.detail !== next.failure?.detail ||
    previous.failure?.exitCode !== next.failure?.exitCode
  );
}
