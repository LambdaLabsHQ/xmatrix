use super::*;

fn scenario_script(
    root: &Path,
    restart: bool,
    has_task: bool,
    fail_cand: bool,
    fail_rb: bool,
    conhost: bool,
) -> String {
    let (install, staged, log) = (
        root.join("xmatrix.exe"),
        root.join("candidate.exe"),
        root.join("daemon-update.log"),
    );
    let q = |p: &Path| powershell_single_quoted(&p.display().to_string());
    let script = windows_update_handoff_script(
        &staged, &install, "0.16.295", 99999, "xmatrix-update-handoff-fixture",
        WindowsUpdateHandoff {
            extra_wait_ms: 0, restart_daemon: restart, hub_url: None, token_assignment: String::new(),
            wait_log: String::new(), commit_log: "\"committed fixture\"".into(), failure_log: "$failureMessage".into(),
        },
    )
    .replace(&q(&windows_daemon_update_log_path()), &q(&log))
    .replace(
        "$previousVersionOutput = @(& $installPath --version 2>$null) | Select-Object -First 1",
        if conhost { "$previousVersionOutput = 'xmatrix 0.16.289-beta.3'" } else { "$previousVersionOutput = 'xmatrix 0.16.289'" },
    )
    .replace(
        "$installBackupPath = $installPath +",
        &format!("{}\n$installBackupPath = $installPath +", include_str!("../test-support/windows-handoff.ps1")),
    )
    .replace(
        "Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue",
        "# self-cleanup is outside this fixture",
    );
    let b = |v| if v { "$true" } else { "$false" };
    let starts = if !restart {
        0
    } else if fail_cand {
        2
    } else {
        1
    };
    let status = if fail_rb {
        "failed"
    } else if fail_cand {
        "rolled-back"
    } else {
        "committed"
    };
    let bin = if fail_cand { "previous" } else { "candidate" };
    let conhost_check = if conhost {
        r#"foreach ($hp in @($script:healthPaths)) {
  if ([System.IO.Path]::GetFileName([string]$hp) -ieq 'conhost.exe') { throw "health check waited on $hp" }
  if ([System.IO.Path]::GetFullPath([string]$hp) -ine [System.IO.Path]::GetFullPath({install})) { throw "health check waited on $hp" }
}
if (@($script:healthPaths).Count -lt 2) { throw 'conhost rollback did not check previous daemon' }
if ($script:healthVersions[1] -ne '0.16.289-beta.3') { throw "lost prerelease: $($script:healthVersions[1])" }
if ($receipt.version -ne '0.16.289-beta.3') { throw "receipt lost prerelease: $($receipt.version)" }"#
            .replace("{install}", &q(&install))
    } else {
        String::new()
    };
    format!(
        "$ErrorActionPreference = 'Stop'\n$script:hasTask = {ht}; $script:conhostTask = {ct}; $script:failCandidate = {fc}; $script:failRollback = {fr}\n\
         New-Item -ItemType Directory -Force -Path {root} | Out-Null\n\
         [System.IO.File]::WriteAllText({install}, 'previous'); [System.IO.File]::WriteAllText({staged}, 'candidate')\n\
         $caught = $false\ntry {{ & {{\n{script}\n}} }} catch {{ $caught = $true; Write-Output $_.Exception.Message }}\n\
         if ($caught -ne {fc}) {{ throw 'unexpected handoff outcome' }}\n\
         if ($script:starts -ne {starts} -or $script:healthChecks -ne {starts}) {{ throw \"counts: $script:starts/$script:healthChecks\" }}\n\
         if ($script:stopped -contains 101 -or $script:stopped -contains 102 -or $script:stopped -contains 103) {{ throw 'killed unrelated process' }}\n\
         if ([System.IO.File]::ReadAllText({install}) -ne '{bin}') {{ throw 'wrong installed binary' }}\n\
         $receipt = Get-Content -Raw {receipt} | ConvertFrom-Json\n\
         if ($receipt.status -ne '{status}') {{ throw \"receipt status: $($receipt.status)\" }}\n{conhost_check}\n",
        ht = b(has_task),
        ct = b(conhost),
        fc = b(fail_cand),
        fr = b(fail_rb),
        root = q(root),
        install = q(&install),
        staged = q(&staged),
        receipt = q(&root.join("daemon-update-receipt.json")),
    )
}

#[test]
fn windows_handoff_restart_and_rollback_preserve_agents() {
    let scenarios = [
        (true, true, false, false, false),
        (true, true, true, false, false),
        (true, true, true, true, false),
        (false, true, false, false, false),
        (true, false, false, false, false),
        (true, false, true, false, false),
        (true, true, true, false, true),
    ];
    for (idx, (restart, has_task, fail_cand, fail_rb, conhost)) in scenarios.into_iter().enumerate()
    {
        let name = if conhost {
            format!("xmatrix handoff {} {idx}", std::process::id())
        } else {
            format!("xmatrix-handoff-{}-{idx}", std::process::id())
        };
        let root = std::env::temp_dir().join(name);
        std::fs::create_dir_all(&root).unwrap();
        let path = root.join("test.ps1");
        std::fs::write(
            &path,
            scenario_script(&root, restart, has_task, fail_cand, fail_rb, conhost),
        )
        .unwrap();
        let out = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
            ])
            .arg(&path)
            .output()
            .expect("run native Windows handoff regression");
        assert!(
            out.status.success(),
            "scenario {idx}: {}\n{}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        );
        std::fs::remove_dir_all(root).unwrap();
    }
}
