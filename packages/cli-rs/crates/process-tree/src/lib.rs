//! Process trees for the CLI: start children in their own tree (a Job object
//! on Windows, a process group on Unix), bind a tree's lifetime to its
//! guard, and terminate or probe processes by pid.
#![deny(warnings)]

use std::io;

#[cfg(any(unix, windows, test))]
fn collect_descendants(
    root_pid: u32,
    children: &std::collections::HashMap<u32, Vec<u32>>,
) -> std::collections::HashSet<u32> {
    let mut visited = std::collections::HashSet::new();
    let mut queue = std::collections::VecDeque::from([root_pid]);
    while let Some(parent) = queue.pop_front() {
        for &child in children.get(&parent).into_iter().flatten() {
            if child != root_pid && visited.insert(child) {
                queue.push_back(child);
            }
        }
    }
    visited
}

#[cfg(any(windows, test))]
fn process_birth_within_parent_lifetime(
    parent_created: u64,
    parent_exited: Option<u64>,
    child_created: u64,
) -> bool {
    parent_created > 0
        && child_created >= parent_created
        && parent_exited.is_none_or(|exit| exit >= parent_created && child_created <= exit)
}

#[cfg(test)]
mod lineage_tests {
    use std::io::{Error, ErrorKind};

    use super::{
        collect_descendants, missing_fresh_child_exited as exited,
        process_birth_within_parent_lifetime as related,
    };

    #[test]
    fn lineage_birth_descendants_and_exit_classification() {
        for (start, end, child_birth, ok) in [
            (900, None, 100, false),
            (900, None, 901, true),
            (0, None, 100, false),
            (100, Some(200), 150, true),
            (100, Some(200), 201, false),
            (100, Some(50), 125, false),
        ] {
            assert_eq!(related(start, end, child_birth), ok);
        }

        let children = std::collections::HashMap::from([
            (10, vec![20, 30]),
            (20, vec![40]),
            (40, vec![10, 50]),
            (99, vec![100]),
        ]);
        assert_eq!(
            collect_descendants(10, &children),
            std::collections::HashSet::from([20, 30, 40, 50])
        );

        assert!(exited(Ok(())).unwrap());
        assert!(!exited(Err(Error::new(ErrorKind::TimedOut, "alive"))).unwrap());
        assert_eq!(
            exited(Err(Error::new(ErrorKind::PermissionDenied, "denied")))
                .unwrap_err()
                .kind(),
            ErrorKind::PermissionDenied
        );
    }
}

/// Decide how to handle a child handle that disappeared from the re-verification
/// snapshot: an already-exited child (`Ok(())`) is dead and safe to skip without
/// recursing into its PID; a still-live process (`TimedOut`) indicates PID
/// recycling or ancestry drift and must abort fail-closed.
#[cfg_attr(not(windows), allow(dead_code))]
fn missing_fresh_child_exited(exit_wait: std::io::Result<()>) -> std::io::Result<bool> {
    match exit_wait {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::TimedOut => Ok(false),
        Err(error) => Err(error),
    }
}

#[cfg(windows)]
mod platform {
    use std::collections::{HashMap, HashSet, VecDeque};
    use std::io;
    use std::mem::size_of;
    use std::os::windows::ffi::OsStrExt as _;
    use std::os::windows::io::{AsHandle, AsRawHandle, FromRawHandle, OwnedHandle, RawHandle};
    use std::time::{Duration, Instant};

    use tokio::process::Child;
    use windows_sys::Win32::Foundation::{
        ERROR_ACCESS_DENIED, ERROR_ALREADY_EXISTS, ERROR_INVALID_HANDLE, ERROR_INVALID_PARAMETER,
        ERROR_NO_MORE_FILES, FILETIME, GetLastError, HANDLE, INVALID_HANDLE_VALUE, LocalFree,
        WAIT_FAILED, WAIT_OBJECT_0, WAIT_TIMEOUT,
    };
    use windows_sys::Win32::Security::Authorization::{
        ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1,
    };
    use windows_sys::Win32::Security::{PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW,
        TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, IsProcessInJob,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JobObjectExtendedLimitInformation, OpenJobObjectW, SetInformationJobObject,
        TerminateJobObject,
    };
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, GetProcessId, GetProcessTimes, IsProcessCritical, OpenProcess,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE,
        TerminateProcess, WaitForSingleObject,
    };

    const TREE_EXIT_CODE: u32 = 1;
    const TERMINATION_WAIT: Duration = Duration::from_secs(3);

    #[derive(Debug)]
    pub struct ProcessTreeGuard {
        job: Option<OwnedHandle>,
        root_process: Option<OwnedHandle>,
        detached_process: Option<io::Result<OwnedHandle>>,
        terminate_on_drop: bool,
    }

    impl ProcessTreeGuard {
        fn bind_handle(process: HANDLE) -> io::Result<Self> {
            Self::bind_handle_named(process, None)
        }

        fn bind_handle_named(process: HANDLE, name: Option<&[u16]>) -> io::Result<Self> {
            let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
            let mut security = SECURITY_ATTRIBUTES {
                nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
                lpSecurityDescriptor: std::ptr::null_mut(),
                bInheritHandle: 0,
            };
            if name.is_some() {
                let sddl = "D:P(A;;GA;;;OW)\0".encode_utf16().collect::<Vec<_>>();
                if unsafe {
                    ConvertStringSecurityDescriptorToSecurityDescriptorW(
                        sddl.as_ptr(),
                        SDDL_REVISION_1,
                        &mut descriptor,
                        std::ptr::null_mut(),
                    )
                } == 0
                {
                    return Err(io::Error::last_os_error());
                }
                security.lpSecurityDescriptor = descriptor;
            }
            let raw_job = unsafe {
                CreateJobObjectW(
                    if name.is_some() {
                        &security
                    } else {
                        std::ptr::null()
                    },
                    name.map_or(std::ptr::null(), |value| value.as_ptr()),
                )
            };
            if !descriptor.is_null() {
                unsafe { LocalFree(descriptor.cast()) };
            }
            if raw_job.is_null() {
                return Err(io::Error::last_os_error());
            }
            // A named create that finds the name taken opens that other Job
            // instead; never join a Job this process did not create.
            let already_exists =
                name.is_some() && unsafe { GetLastError() } == ERROR_ALREADY_EXISTS;
            let job = unsafe { OwnedHandle::from_raw_handle(raw_job as RawHandle) };
            if already_exists {
                return Err(io::Error::from(io::ErrorKind::AlreadyExists));
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { std::mem::zeroed() };
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let configured = unsafe {
                SetInformationJobObject(
                    raw_job,
                    JobObjectExtendedLimitInformation,
                    (&raw const info).cast(),
                    size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                )
            };
            if configured == 0 {
                return Err(io::Error::last_os_error());
            }
            if unsafe { AssignProcessToJobObject(raw_job, process) } == 0 {
                return Err(io::Error::last_os_error());
            }
            let pid = unsafe { GetProcessId(process) };
            let root_process = if pid != 0 {
                let opened = unsafe {
                    OpenProcess(PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid)
                };
                if opened.is_null() {
                    None
                } else {
                    Some(unsafe { OwnedHandle::from_raw_handle(opened as RawHandle) })
                }
            } else {
                None
            };
            Ok(Self {
                job: Some(job),
                root_process,
                detached_process: None,
                terminate_on_drop: true,
            })
        }

        pub fn bind_tokio_child(child: &Child) -> io::Result<Self> {
            let handle = child
                .raw_handle()
                .ok_or_else(|| io::Error::other("child process handle is unavailable"))?;
            Self::bind_handle(handle as HANDLE)
        }

        pub(crate) fn bind_std_child(child: &std::process::Child) -> io::Result<Self> {
            Self::bind_handle(child.as_raw_handle() as HANDLE)
        }

        pub(crate) fn bind_raw_handle(handle: RawHandle) -> io::Result<Self> {
            Self::bind_handle(handle as HANDLE)
        }

        pub(crate) fn noop() -> Self {
            Self {
                job: None,
                root_process: None,
                detached_process: None,
                terminate_on_drop: false,
            }
        }

        pub(crate) fn track_detached_child(child: &std::process::Child) -> Self {
            Self {
                job: None,
                root_process: None,
                detached_process: Some(child.as_handle().try_clone_to_owned()),
                terminate_on_drop: false,
            }
        }

        pub fn terminate(&mut self) -> io::Result<()> {
            if let Some(job) = self.job.take() {
                if unsafe { TerminateJobObject(job.as_raw_handle() as HANDLE, TREE_EXIT_CODE) } == 0
                {
                    let err = io::Error::last_os_error();
                    let already_exited = err.raw_os_error() == Some(ERROR_ACCESS_DENIED as i32)
                        && self.root_process.as_ref().is_some_and(|root| {
                            (unsafe { WaitForSingleObject(root.as_raw_handle() as HANDLE, 0) })
                                == WAIT_OBJECT_0
                        });
                    if !already_exited {
                        self.job = Some(job);
                        return Err(err);
                    }
                }
                // Wait (bounded) for the root Job process to actually exit so immediate
                // post-terminate worktree cleanup does not hit Windows sharing violations (`D5-16`).
                if let Some(root) = self.root_process.take() {
                    let _ = unsafe {
                        WaitForSingleObject(
                            root.as_raw_handle() as HANDLE,
                            TERMINATION_WAIT.as_millis() as u32,
                        )
                    };
                }
                return Ok(());
            }
            let Some(process) = self.detached_process.as_ref() else {
                return Ok(());
            };
            let handle = match process {
                Ok(handle) => handle.try_clone()?,
                Err(error) => return Err(io::Error::new(error.kind(), error.to_string())),
            };
            let stopped = terminate_owned_process_tree(handle);
            if stopped.is_ok() {
                self.detached_process = None;
            }
            stopped
        }
    }

    impl Drop for ProcessTreeGuard {
        fn drop(&mut self) {
            if self.terminate_on_drop {
                let _ = self.terminate();
            }
        }
    }

    pub fn configure_tokio_process_tree(_command: &mut tokio::process::Command) {}

    pub fn configure_std_process_tree(_command: &mut std::process::Command) {}

    fn wide_name(name: &str) -> Vec<u16> {
        let mut wide = std::ffi::OsStr::new(name).encode_wide().collect::<Vec<_>>();
        wide.push(0);
        wide
    }

    pub fn bind_current_process_lifetime() -> io::Result<()> {
        // The Job is named after this wrapper's pid so a command started
        // anywhere inside it can prove that membership from the pid alone
        // (see `current_process_in_run_job`). The name is taken only if free.
        let mut job_name = super::run_job_name(std::process::id());
        let guard = match ProcessTreeGuard::bind_handle_named(
            unsafe { GetCurrentProcess() },
            Some(&wide_name(&job_name)),
        ) {
            Err(err) if err.kind() == io::ErrorKind::AlreadyExists => {
                job_name = format!("Local\\xmatrix-run-{}", uuid::Uuid::new_v4().simple());
                ProcessTreeGuard::bind_handle_named(
                    unsafe { GetCurrentProcess() },
                    Some(&wide_name(&job_name)),
                )?
            }
            other => other?,
        };
        unsafe { std::env::set_var("XMATRIX_RUN_JOB_NAME", &job_name) };
        // The wrapper itself is a member of this kill-on-close job. Keep the
        // handle open until process teardown; the OS then closes it atomically
        // even for forced termination and kills every inherited descendant.
        std::mem::forget(guard);
        Ok(())
    }

    /// Whether this process belongs to the kill-on-close Job of the Agent
    /// wrapper `wrapper_pid`. Job membership is inherited by every descendant,
    /// cannot be left, and survives both a stripped environment and an
    /// intermediate process exiting, so it identifies an Agent's commands
    /// where the parent-pid chain no longer can.
    pub fn current_process_in_run_job(wrapper_pid: u32) -> bool {
        let name = wide_name(&super::run_job_name(wrapper_pid));
        const JOB_OBJECT_QUERY: u32 = 0x0004;
        let raw_job = unsafe { OpenJobObjectW(JOB_OBJECT_QUERY, 0, name.as_ptr()) };
        if raw_job.is_null() {
            return false;
        }
        let job = unsafe { OwnedHandle::from_raw_handle(raw_job as RawHandle) };
        let mut member = 0;
        let queried = unsafe {
            IsProcessInJob(
                GetCurrentProcess(),
                job.as_raw_handle() as HANDLE,
                &mut member,
            )
        };
        queried != 0 && member != 0
    }

    fn process_handle(pid: u32, access: u32) -> io::Result<OwnedHandle> {
        let handle = unsafe { OpenProcess(access, 0, pid) };
        if handle.is_null() {
            Err(io::Error::last_os_error())
        } else {
            Ok(unsafe { OwnedHandle::from_raw_handle(handle as RawHandle) })
        }
    }

    pub fn process_alive(pid: u32) -> bool {
        let Ok(handle) =
            process_handle(pid, PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE)
        else {
            return false;
        };
        unsafe { WaitForSingleObject(handle.as_raw_handle() as HANDLE, 0) == WAIT_TIMEOUT }
    }

    fn visit_process_entries(mut visit: impl FnMut(&PROCESSENTRY32W)) -> io::Result<()> {
        let raw_snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
        if raw_snapshot == INVALID_HANDLE_VALUE {
            return Err(io::Error::last_os_error());
        }
        let snapshot = unsafe { OwnedHandle::from_raw_handle(raw_snapshot as RawHandle) };
        let mut entry: PROCESSENTRY32W = unsafe { std::mem::zeroed() };
        entry.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        if unsafe { Process32FirstW(snapshot.as_raw_handle() as HANDLE, &mut entry) } == 0 {
            return Err(io::Error::last_os_error());
        }
        loop {
            visit(&entry);
            if unsafe { Process32NextW(snapshot.as_raw_handle() as HANDLE, &mut entry) } == 0 {
                let error = unsafe { GetLastError() };
                if error != ERROR_NO_MORE_FILES {
                    return Err(io::Error::from_raw_os_error(error as i32));
                }
                break;
            }
        }
        Ok(())
    }

    fn snapshot_process_parents() -> io::Result<HashMap<u32, Vec<u32>>> {
        let mut parents: HashMap<u32, Vec<u32>> = HashMap::new();
        visit_process_entries(|entry| {
            parents
                .entry(entry.th32ParentProcessID)
                .or_default()
                .push(entry.th32ProcessID);
        })?;
        Ok(parents)
    }

    pub fn parent_process_ids() -> Option<HashMap<u32, u32>> {
        let mut parents = HashMap::new();
        visit_process_entries(|entry| {
            parents.insert(entry.th32ProcessID, entry.th32ParentProcessID);
        })
        .ok()?;
        Some(parents)
    }

    /// Live descendant PIDs of `root_pid`, following parent-PID links across
    /// all sessions and job boundaries.
    pub fn live_descendant_pids(root_pid: u32) -> HashSet<u32> {
        let Ok(children) = snapshot_process_parents() else {
            return HashSet::new();
        };
        super::collect_descendants(root_pid, &children)
    }

    fn process_times(handle: &OwnedHandle) -> io::Result<(u64, Option<u64>)> {
        // The handle identifies an object even after its PID has been recycled.
        // Sample its exit state before GetProcessTimes; live exit times are undefined.
        let exited = match unsafe { WaitForSingleObject(handle.as_raw_handle() as HANDLE, 0) } {
            WAIT_OBJECT_0 => true,
            WAIT_TIMEOUT => false,
            WAIT_FAILED => return Err(io::Error::last_os_error()),
            _ => return Err(io::Error::other("unexpected process wait result")),
        };
        let (created, exit) = process_file_times(handle)?;
        if created == 0 {
            return Err(io::Error::other("process creation time is unavailable"));
        }
        Ok((created, exited.then_some(exit)))
    }

    /// Raw OS times for an owned process handle; callers decide whether zero is meaningful.
    pub fn process_file_times(handle: &OwnedHandle) -> io::Result<(u64, u64)> {
        let mut created: FILETIME = unsafe { std::mem::zeroed() };
        let mut exit: FILETIME = unsafe { std::mem::zeroed() };
        let mut kernel: FILETIME = unsafe { std::mem::zeroed() };
        let mut user: FILETIME = unsafe { std::mem::zeroed() };
        if unsafe {
            GetProcessTimes(
                handle.as_raw_handle() as HANDLE,
                &mut created,
                &mut exit,
                &mut kernel,
                &mut user,
            )
        } == 0
        {
            return Err(io::Error::last_os_error());
        }
        let ticks = |value: FILETIME| {
            (u64::from(value.dwHighDateTime) << 32) | u64::from(value.dwLowDateTime)
        };
        Ok((ticks(created), ticks(exit)))
    }

    fn ensure_noncritical(handle: &OwnedHandle) -> io::Result<()> {
        let mut critical = 0;
        if unsafe { IsProcessCritical(handle.as_raw_handle() as HANDLE, &mut critical) } == 0 {
            return Err(io::Error::last_os_error());
        }
        if critical != 0 {
            return Err(io::Error::new(
                io::ErrorKind::PermissionDenied,
                "refusing to terminate a Windows critical process",
            ));
        }
        Ok(())
    }

    fn stop_handle(pid: u32) -> io::Result<OwnedHandle> {
        process_handle(
            pid,
            PROCESS_TERMINATE | PROCESS_SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION,
        )
    }

    /// ParentProcessId is a historical numeric value, not ownership. Open and
    /// retain each object, verify its creation falls within its parent's lifetime,
    /// and re-read its parent after opening it. Never traverse a recycled edge.
    fn owned_tree_handles(root: OwnedHandle) -> io::Result<Vec<OwnedHandle>> {
        owned_tree_handles_with_snapshot(root, snapshot_process_parents)
    }

    fn owned_tree_handles_with_snapshot(
        root: OwnedHandle,
        mut snapshot: impl FnMut() -> io::Result<HashMap<u32, Vec<u32>>>,
    ) -> io::Result<Vec<OwnedHandle>> {
        let root_pid = unsafe { GetProcessId(root.as_raw_handle() as HANDLE) };
        if root_pid == 0 {
            return Err(io::Error::last_os_error());
        }
        ensure_noncritical(&root)?;
        process_times(&root)?;
        let parents = snapshot()?;
        let mut handles = vec![root];
        let mut queue = VecDeque::from([(root_pid, 0usize)]);
        let mut seen = HashSet::from([root_pid]);
        while let Some((parent_pid, parent_index)) = queue.pop_front() {
            for child_pid in parents.get(&parent_pid).into_iter().flatten().copied() {
                if !seen.insert(child_pid) {
                    continue;
                }
                let child = match stop_handle(child_pid) {
                    Ok(child) => child,
                    // It exited before we acquired an identity. No PID-only
                    // recursion into its possible successors is permitted.
                    Err(error) if error.raw_os_error() == Some(ERROR_INVALID_PARAMETER as i32) => {
                        continue;
                    }
                    // An older process we may not terminate can still name a
                    // recycled PID of ours as its parent. Skip it only when its
                    // birth proves it is not a descendant; otherwise fail closed.
                    Err(error) if error.raw_os_error() == Some(ERROR_ACCESS_DENIED as i32) => {
                        if !birth_proves_unrelated(child_pid, &handles[parent_index]) {
                            return Err(error);
                        }
                        continue;
                    }
                    Err(error) => return Err(error),
                };
                let (child_created, _) = process_times(&child)?;
                let (parent_created, parent_exited) = process_times(&handles[parent_index])?;
                if !super::process_birth_within_parent_lifetime(
                    parent_created,
                    parent_exited,
                    child_created,
                ) {
                    continue;
                }
                let fresh = snapshot()?;
                if !fresh
                    .get(&parent_pid)
                    .is_some_and(|children| children.contains(&child_pid))
                {
                    if super::missing_fresh_child_exited(wait_for_process_exit(&child, 0))? {
                        // A short-lived child exited between OpenProcess and the
                        // re-verification snapshot, so CreateToolhelp32Snapshot
                        // no longer lists it. Skip it without recursing into its
                        // PID so stopping the remaining live tree still succeeds.
                        continue;
                    }
                    // A still-live opened object whose parent edge vanished in
                    // the fresh snapshot may be a recycled PID; fail closed.
                    return Err(io::Error::other("process ancestry changed during stop"));
                }
                ensure_noncritical(&child)?;
                let index = handles.len();
                handles.push(child);
                queue.push_back((child_pid, index));
            }
        }
        Ok(handles)
    }

    fn birth_proves_unrelated(child_pid: u32, parent: &OwnedHandle) -> bool {
        let Ok(child) = process_handle(
            child_pid,
            PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE,
        ) else {
            return false;
        };
        let (Ok((child_created, _)), Ok((parent_created, parent_exited))) =
            (process_times(&child), process_times(parent))
        else {
            return false;
        };
        !super::process_birth_within_parent_lifetime(parent_created, parent_exited, child_created)
    }

    #[cfg(test)]
    mod ownership_tests {
        use super::*;
        use std::process::{Child, Command, Stdio};

        struct Fixture(Child);
        impl Fixture {
            fn spawn() -> Self {
                Self(
                    Command::new("ping.exe")
                        .args(["-n", "60", "127.0.0.1"])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .unwrap(),
                )
            }
        }
        impl Drop for Fixture {
            fn drop(&mut self) {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }

        fn run_cmd_exit(code: i32) -> u32 {
            let mut child = Command::new("cmd.exe")
                .args(["/C", &format!("exit {code}")])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .unwrap();
            let pid = child.id();
            assert_eq!(child.wait().unwrap().code(), Some(code));
            pid
        }

        fn older_protected_pid() -> u32 {
            let mut found = None;
            visit_process_entries(|entry| {
                if found.is_none() {
                    let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(0);
                    if String::from_utf16_lossy(&entry.szExeFile[..len])
                        .eq_ignore_ascii_case("csrss.exe")
                    {
                        found = Some(entry.th32ProcessID);
                    }
                }
            })
            .unwrap();
            found.expect("csrss.exe is always running on Windows")
        }

        fn snapshot_handles(
            root: &Fixture,
            snap: impl FnMut() -> io::Result<HashMap<u32, Vec<u32>>>,
        ) -> io::Result<Vec<OwnedHandle>> {
            owned_tree_handles_with_snapshot(stop_handle(root.0.id()).unwrap(), snap)
        }

        #[test]
        fn snapshot_ownership_guards_against_recycled_changed_and_protected_edges() {
            let tick = || std::thread::sleep(Duration::from_millis(25));
            let pair = |p: u32, c: u32| HashMap::from([(p, vec![c])]);

            // Recycled parent edge to an older owned process is skipped.
            let mut unrelated = Fixture::spawn();
            tick();
            let mut root = Fixture::spawn();
            let parents = pair(root.0.id(), unrelated.0.id());
            let handles = snapshot_handles(&root, || Ok(parents.clone())).unwrap();
            assert_eq!(handles.len(), 1);
            terminate_one(&handles[0]).unwrap();
            wait_for_process_exit(&handles[0], 3_000).unwrap();
            assert!(root.0.try_wait().unwrap().is_some() && unrelated.0.try_wait().unwrap().is_none());

            // Unopenable protected older process cannot block cleanup.
            let root = Fixture::spawn();
            let parents = pair(root.0.id(), older_protected_pid());
            assert_eq!(
                snapshot_handles(&root, || Ok(parents.clone()))
                    .unwrap()
                    .len(),
                1
            );

            // Changed parent between snapshots aborts without terminating either process.
            let mut root = Fixture::spawn();
            tick();
            let mut other = Fixture::spawn();
            let mut reads = 0;
            let res = snapshot_handles(&root, || {
                reads += 1;
                Ok(if reads == 1 {
                    pair(root.0.id(), other.0.id())
                } else {
                    HashMap::new()
                })
            });
            assert!(res.is_err());
            assert!(root.0.try_wait().unwrap().is_none() && other.0.try_wait().unwrap().is_none());

            // Exited child missing from re-verification snapshot is skipped cleanly.
            let root = Fixture::spawn();
            tick();
            let mut short_lived = Fixture::spawn();
            let short_pid = short_lived.0.id();
            let mut reads = 0;
            let handles = snapshot_handles(&root, || {
                reads += 1;
                if reads == 1 {
                    Ok(pair(root.0.id(), short_pid))
                } else {
                    let _ = short_lived.0.kill();
                    let _ = short_lived.0.wait();
                    Ok(HashMap::new())
                }
            })
            .unwrap();
            assert_eq!(handles.len(), 1);
        }

        #[test]
        fn exit_status_wait_and_termination_error_classification() {
            assert!(!process_alive(run_cmd_exit(259)));
            terminate_process_tree(run_cmd_exit(0)).expect("gone wrapper is an empty tree");

            assert!(termination_target_is_gone(&io::Error::from_raw_os_error(
                ERROR_INVALID_PARAMETER as i32
            )));
            assert!(!termination_target_is_gone(&io::Error::from(
                io::ErrorKind::PermissionDenied
            )));

            for kind in [io::ErrorKind::PermissionDenied, io::ErrorKind::Other] {
                let mut child = Fixture::spawn();
                let handle = stop_handle(child.0.id()).unwrap();
                let outcome = terminate_one_checked(&handle, |_| Err(io::Error::from(kind)));
                assert_eq!(outcome.unwrap_err().kind(), kind);
                assert!(child.0.try_wait().unwrap().is_none());
            }

            let mut child = Fixture::spawn();
            let handle = process_handle(child.0.id(), PROCESS_SYNCHRONIZE).unwrap();
            assert_eq!(
                wait_for_process_exit(&handle, 0).unwrap_err().kind(),
                io::ErrorKind::TimedOut
            );
            let _ = child.0.kill();
            let _ = child.0.wait();
            wait_for_process_exit(&handle, 0).expect("reaped process handle is signaled");
        }
    }

    fn wait_for_process_exit(handle: &OwnedHandle, timeout_ms: u32) -> io::Result<()> {
        match unsafe { WaitForSingleObject(handle.as_raw_handle() as HANDLE, timeout_ms) } {
            WAIT_OBJECT_0 => Ok(()),
            WAIT_TIMEOUT => Err(io::Error::new(
                io::ErrorKind::TimedOut,
                "process handle is not signaled after termination",
            )),
            WAIT_FAILED => Err(io::Error::last_os_error()),
            _ => Err(io::Error::other("unexpected process wait result")),
        }
    }

    fn terminate_one(handle: &OwnedHandle) -> io::Result<()> {
        terminate_one_checked(handle, ensure_noncritical)
    }

    fn terminate_one_checked(
        handle: &OwnedHandle,
        check: impl FnOnce(&OwnedHandle) -> io::Result<()>,
    ) -> io::Result<()> {
        match wait_for_process_exit(handle, 0) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == io::ErrorKind::TimedOut => {}
            Err(error) => return Err(error),
        }
        // This check uses the same object handle passed to TerminateProcess.
        // Failed classification must never turn into permission to terminate.
        check(handle)?;
        if unsafe { TerminateProcess(handle.as_raw_handle() as HANDLE, TREE_EXIT_CODE) } == 0 {
            let error = io::Error::last_os_error();
            wait_for_process_exit(handle, 0).map_err(|_| error)?;
        }
        Ok(())
    }

    pub fn termination_target_is_gone(err: &io::Error) -> bool {
        matches!(
            err.raw_os_error(),
            Some(code)
                if code == ERROR_INVALID_PARAMETER as i32 || code == ERROR_INVALID_HANDLE as i32
        )
    }

    /// Ends exactly one process. A wrapper is a member of its own
    /// kill-on-close Job, so ending it takes its provider and every other
    /// descendant with it — the Windows counterpart of a wrapper's own
    /// teardown on Unix.
    pub fn terminate_single_process(pid: u32) -> io::Result<()> {
        match stop_handle(pid) {
            Ok(handle) => terminate_one(&handle),
            Err(err) if termination_target_is_gone(&err) => Ok(()),
            Err(err) => Err(err),
        }
    }

    pub fn terminate_process_tree(pid: u32) -> io::Result<()> {
        // Capture the root before reading descendants. If it is unavailable,
        // its historical numeric PID cannot authorize killing another tree.
        match stop_handle(pid) {
            Ok(root) => terminate_owned_process_tree(root),
            // The wrapper already exited. OpenProcess then fails with
            // ERROR_INVALID_PARAMETER; treating that as success lets the daemon
            // drop the registry slot instead of retrying the same dead PID.
            Err(err) if termination_target_is_gone(&err) => Ok(()),
            Err(err) => Err(err),
        }
    }

    fn terminate_owned_process_tree(root: OwnedHandle) -> io::Result<()> {
        let mut handles = owned_tree_handles(root)?;
        handles.reverse();
        let mut first_error = None;
        for handle in &handles {
            if let Err(error) = terminate_one(handle) {
                first_error.get_or_insert(error);
            }
        }

        // TerminateProcess is asynchronous. Retain the original handles until
        // they signal; GetExitCodeProcess/PID lookup is not an exit barrier.
        // Every target shares one bounded wait, not three seconds per process.
        let deadline = Instant::now() + TERMINATION_WAIT;
        for handle in handles {
            let remaining_ms = deadline
                .saturating_duration_since(Instant::now())
                .as_millis()
                .min(u32::MAX as u128) as u32;
            if let Err(err) = wait_for_process_exit(&handle, remaining_ms) {
                first_error.get_or_insert(err);
            }
        }
        match first_error {
            Some(error) => Err(error),
            None => Ok(()),
        }
    }
}

#[cfg(unix)]
mod platform {
    use std::collections::{HashMap, HashSet, VecDeque};
    use std::io;
    use std::os::unix::process::CommandExt;
    use std::time::{Duration, Instant};

    use tokio::process::Child;

    const TERMINATION_WAIT: Duration = Duration::from_secs(3);

    #[derive(Debug)]
    pub struct ProcessTreeGuard {
        process_group: Option<libc::pid_t>,
        terminate_on_drop: bool,
    }

    impl ProcessTreeGuard {
        pub fn bind_tokio_child(child: &Child) -> io::Result<Self> {
            let pid = child
                .id()
                .ok_or_else(|| io::Error::other("child process id is unavailable"))?;
            Ok(Self {
                process_group: Some(pid as libc::pid_t),
                terminate_on_drop: true,
            })
        }

        pub(crate) fn bind_std_child(child: &std::process::Child) -> io::Result<Self> {
            Ok(Self {
                process_group: Some(child.id() as libc::pid_t),
                terminate_on_drop: true,
            })
        }

        pub(crate) fn bind_process_id(pid: u32) -> Self {
            Self {
                process_group: Some(pid as libc::pid_t),
                terminate_on_drop: true,
            }
        }

        pub(crate) fn noop() -> Self {
            Self {
                process_group: None,
                terminate_on_drop: false,
            }
        }

        pub(crate) fn track_detached_child(child: &std::process::Child) -> Self {
            Self {
                process_group: Some(child.id() as libc::pid_t),
                terminate_on_drop: false,
            }
        }

        pub fn terminate(&mut self) -> io::Result<()> {
            self.terminate_with_exclusion(None)
        }

        pub fn terminate_excluding(&mut self, excluded_root: u32) -> io::Result<()> {
            self.terminate_with_exclusion(Some(excluded_root))
        }

        fn terminate_with_exclusion(&mut self, excluded_root: Option<u32>) -> io::Result<()> {
            let Some(process_group) = self.process_group.take() else {
                return Ok(());
            };
            // The daemon starts each Agent wrapper as a session leader, while
            // provider adapters place their own children in separate process
            // groups. Killing only the wrapper's group can therefore leave a
            // Codex app-server (and its thread-writer lock) alive after Reborn.
            // The bounded tree terminator follows descendants in the same
            // session and, for a session leader, every process group that
            // remains in its session, without crossing into a child that
            // detached into its own session via setsid().
            if let Err(err) = terminate_process_tree_excluding(process_group as u32, excluded_root)
            {
                self.process_group = Some(process_group);
                Err(err)
            } else {
                Ok(())
            }
        }
    }

    impl Drop for ProcessTreeGuard {
        fn drop(&mut self) {
            if self.terminate_on_drop {
                let _ = self.terminate();
            }
        }
    }

    pub fn configure_tokio_process_tree(command: &mut tokio::process::Command) {
        command.process_group(0);
    }

    pub fn configure_std_process_tree(command: &mut std::process::Command) {
        command.process_group(0);
    }

    pub fn bind_current_process_lifetime() -> io::Result<()> {
        Ok(())
    }

    pub fn current_process_in_run_job(_wrapper_pid: u32) -> bool {
        false
    }

    pub fn process_alive(pid: u32) -> bool {
        let result = unsafe { libc::kill(pid as libc::pid_t, 0) };
        result == 0 || io::Error::last_os_error().raw_os_error() == Some(libc::EPERM)
    }

    /// Live non-zombie descendant PIDs of `root_pid`, following `ppid` across
    /// session boundaries (including PTY/background shells started via `setsid()`).
    pub fn live_descendant_pids(root_pid: u32) -> HashSet<u32> {
        let Ok(output) = std::process::Command::new("ps")
            .args(["-e", "-o", "pid=", "-o", "ppid=", "-o", "stat="])
            .output()
        else {
            return HashSet::new();
        };
        if !output.status.success() {
            return HashSet::new();
        }
        let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
        for line in String::from_utf8_lossy(&output.stdout).lines() {
            let mut fields = line.split_whitespace();
            let (Some(pid), Some(ppid)) = (
                fields.next().and_then(|s| s.parse::<u32>().ok()),
                fields.next().and_then(|s| s.parse::<u32>().ok()),
            ) else {
                continue;
            };
            let state = fields.next().unwrap_or_default();
            if state.starts_with('Z') {
                continue;
            }
            children.entry(ppid).or_default().push(pid);
        }
        super::collect_descendants(root_pid, &children)
    }

    #[derive(Clone, Copy)]
    pub(super) struct ProcessRecord {
        pub(super) pid: u32,
        pub(super) parent_pid: u32,
        pub(super) process_group: libc::pid_t,
        pub(super) session: libc::pid_t,
    }

    fn process_records() -> io::Result<Vec<ProcessRecord>> {
        let output = std::process::Command::new("ps")
            .args([
                "-e", "-o", "pid=", "-o", "ppid=", "-o", "pgid=", "-o", "stat=",
            ])
            .output()?;
        if !output.status.success() {
            return Err(io::Error::other(format!(
                "ps process-tree snapshot exited with {}",
                output.status
            )));
        }
        Ok(String::from_utf8_lossy(&output.stdout)
            .lines()
            .filter_map(|line| {
                let mut fields = line.split_whitespace();
                let pid = fields.next()?.parse::<u32>().ok()?;
                let parent_pid = fields.next()?.parse::<u32>().ok()?;
                let process_group = fields.next()?.parse::<libc::pid_t>().ok()?;
                let state = fields.next().unwrap_or_default();
                if state.starts_with('Z') {
                    return None;
                }
                let session = unsafe { libc::getsid(pid as libc::pid_t) };
                (session >= 0).then_some(ProcessRecord {
                    pid,
                    parent_pid,
                    process_group,
                    session,
                })
            })
            .collect())
    }

    pub(super) fn excluded_process_pids(
        excluded_root: Option<u32>,
        records: &[ProcessRecord],
        children: &HashMap<u32, Vec<u32>>,
    ) -> HashSet<u32> {
        let Some(excluded) = excluded_root else {
            return HashSet::new();
        };
        let mut queue = VecDeque::from([excluded]);
        let mut excluded_pids = HashSet::from([excluded]);
        for record in records {
            if (record.session == excluded as libc::pid_t
                || record.process_group == excluded as libc::pid_t)
                && excluded_pids.insert(record.pid)
            {
                queue.push_back(record.pid);
            }
        }
        while let Some(parent) = queue.pop_front() {
            for &child in children.get(&parent).into_iter().flatten() {
                if excluded_pids.insert(child) {
                    queue.push_back(child);
                }
            }
        }
        excluded_pids
    }

    pub(super) fn process_tree_records(
        root: u32,
        records: &[ProcessRecord],
        excluded_root: Option<u32>,
    ) -> Vec<ProcessRecord> {
        let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
        let by_pid = records
            .iter()
            .map(|record| {
                children
                    .entry(record.parent_pid)
                    .or_default()
                    .push(record.pid);
                (record.pid, *record)
            })
            .collect::<HashMap<_, _>>();
        let excluded_pids = excluded_process_pids(excluded_root, records, &children);
        let root_session = by_pid
            .get(&root)
            .map(|record| record.session)
            .unwrap_or(root as libc::pid_t);
        let mut queue = VecDeque::new();
        let mut target_pids = HashSet::new();
        if !excluded_pids.contains(&root) {
            queue.push_back(root);
            target_pids.insert(root);
        }
        while let Some(parent) = queue.pop_front() {
            for &child in children.get(&parent).into_iter().flatten() {
                let Some(record) = by_pid.get(&child) else {
                    continue;
                };
                // A child that created its own session via setsid() (such as a
                // live-update replacement wrapper spawned by `xmatrix update-self`
                // inside the retiring wrapper's tree) explicitly detached from
                // root's session. Do not cross into a new session.
                if record.session != root_session || excluded_pids.contains(&child) {
                    continue;
                }
                if target_pids.insert(child) {
                    queue.push_back(child);
                }
            }
        }

        // Daemon-managed wrappers are session leaders. Session membership
        // survives the leader's exit, so it is the recovery key when a fatal
        // wrapper exit has already reparented its descendants.
        for record in records {
            if excluded_pids.contains(&record.pid) {
                continue;
            }
            if record.session == root as libc::pid_t || record.process_group == root as libc::pid_t
            {
                target_pids.insert(record.pid);
            }
        }
        target_pids
            .into_iter()
            .filter_map(|pid| by_pid.get(&pid).copied())
            .collect()
    }

    fn kill_target(target: libc::pid_t) -> io::Result<()> {
        let result = unsafe { libc::kill(target, libc::SIGKILL) };
        if result == 0 || io::Error::last_os_error().raw_os_error() == Some(libc::ESRCH) {
            Ok(())
        } else {
            Err(io::Error::last_os_error())
        }
    }

    pub fn termination_target_is_gone(err: &io::Error) -> bool {
        err.raw_os_error() == Some(libc::ESRCH)
    }

    pub fn terminate_process_tree(pid: u32) -> io::Result<()> {
        terminate_process_tree_excluding(pid, None)
    }

    pub fn terminate_process_tree_excluding(
        pid: u32,
        excluded_root: Option<u32>,
    ) -> io::Result<()> {
        let deadline = Instant::now() + TERMINATION_WAIT;
        let mut first_error = None;
        loop {
            let records = process_records()?;
            let mut targets = process_tree_records(pid, &records, excluded_root);
            if targets.is_empty() {
                return Ok(());
            }

            let own_group = unsafe { libc::getpgrp() };
            let excluded_groups: HashSet<libc::pid_t> = if excluded_root.is_some() {
                let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
                for record in &records {
                    children
                        .entry(record.parent_pid)
                        .or_default()
                        .push(record.pid);
                }
                let excluded_pids = excluded_process_pids(excluded_root, &records, &children);
                records
                    .iter()
                    .filter(|record| excluded_pids.contains(&record.pid))
                    .map(|record| record.process_group)
                    .collect()
            } else {
                HashSet::new()
            };
            let mut groups = targets
                .iter()
                .map(|target| target.process_group)
                .filter(|group| {
                    *group > 0 && *group != own_group && !excluded_groups.contains(group)
                })
                .collect::<Vec<_>>();
            groups.sort_unstable();
            groups.dedup();
            for group in groups {
                if let Err(err) = kill_target(-group) {
                    first_error.get_or_insert(err);
                }
            }

            targets.sort_unstable_by_key(|target| std::cmp::Reverse(target.pid));
            for target in targets {
                if target.pid == std::process::id() {
                    continue;
                }
                if let Err(err) = kill_target(target.pid as libc::pid_t) {
                    first_error.get_or_insert(err);
                }
            }

            if Instant::now() >= deadline {
                let records = process_records()?;
                let survivors = process_tree_records(pid, &records, excluded_root)
                    .into_iter()
                    .map(|record| record.pid)
                    .collect::<Vec<_>>();
                if survivors.is_empty() {
                    return Ok(());
                }
                return Err(first_error.unwrap_or_else(|| {
                    io::Error::other(format!(
                        "process tree still alive after termination: {survivors:?}"
                    ))
                }));
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }
}

#[cfg(not(any(unix, windows)))]
mod platform {
    use std::io;

    use tokio::process::Child;

    #[derive(Debug, Default)]
    pub struct ProcessTreeGuard;

    impl ProcessTreeGuard {
        pub fn bind_tokio_child(_child: &Child) -> io::Result<Self> {
            Ok(Self)
        }

        pub(crate) fn bind_std_child(_child: &std::process::Child) -> io::Result<Self> {
            Ok(Self)
        }

        pub(crate) fn noop() -> Self {
            Self
        }

        pub(crate) fn track_detached_child(_child: &std::process::Child) -> Self {
            Self
        }

        pub(crate) fn terminate(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    impl Drop for ProcessTreeGuard {
        fn drop(&mut self) {
            let _ = self.terminate();
        }
    }

    pub fn configure_tokio_process_tree(_command: &mut tokio::process::Command) {}

    pub fn configure_std_process_tree(_command: &mut std::process::Command) {}

    pub fn bind_current_process_lifetime() -> io::Result<()> {
        Ok(())
    }

    pub fn current_process_in_run_job(_wrapper_pid: u32) -> bool {
        false
    }

    pub fn process_alive(_pid: u32) -> bool {
        false
    }

    pub fn live_descendant_pids(_root_pid: u32) -> std::collections::HashSet<u32> {
        std::collections::HashSet::new()
    }

    pub fn termination_target_is_gone(_err: &io::Error) -> bool {
        false
    }

    pub fn terminate_process_tree(pid: u32) -> io::Result<()> {
        Err(io::Error::new(
            io::ErrorKind::Unsupported,
            format!("process-tree termination is unsupported for pid {pid}"),
        ))
    }
}

/// The name of the kill-on-close Job an Agent wrapper with this pid binds
/// itself to on Windows.
pub fn run_job_name(wrapper_pid: u32) -> String {
    format!("Local\\xmatrix-run-pid-{wrapper_pid}")
}

pub use platform::{
    ProcessTreeGuard, bind_current_process_lifetime, configure_std_process_tree,
    configure_tokio_process_tree, current_process_in_run_job, live_descendant_pids, process_alive,
    terminate_process_tree, termination_target_is_gone,
};
#[cfg(unix)]
pub use platform::terminate_process_tree_excluding;
#[cfg(windows)]
pub use platform::{parent_process_ids, process_file_times, terminate_single_process};

/// Windows `CREATE_NO_WINDOW`: a background child gets no console window.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Keeps a background Tokio child from opening a console window on Windows.
pub fn hide_tokio_console_window(command: &mut tokio::process::Command) {
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    #[cfg(not(windows))]
    let _ = command;
}

/// Keeps a background `std::process` child from opening a console window on Windows.
pub fn hide_std_console_window(command: &mut std::process::Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt as _;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    let _ = command;
}

/// Sends SIGTERM to exactly one process, leaving its descendants alone. Used
/// by `update-self`, which runs inside the target wrapper's own process tree:
/// the wrapper must be asked to shut down gracefully (its own teardown handles
/// the tree) rather than having the tree the caller occupies killed under it.
#[cfg(unix)]
pub fn terminate_single_process(pid: u32) -> io::Result<()> {
    let result = unsafe { libc::kill(pid as libc::pid_t, libc::SIGTERM) };
    if result == 0 || io::Error::last_os_error().raw_os_error() == Some(libc::ESRCH) {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

pub fn guard_tokio_child(child: &mut tokio::process::Child) -> io::Result<ProcessTreeGuard> {
    match ProcessTreeGuard::bind_tokio_child(child) {
        Ok(guard) => Ok(guard),
        Err(err) => {
            if child.try_wait()?.is_some() {
                return Ok(ProcessTreeGuard::noop());
            }
            if let Some(pid) = child.id() {
                let _ = terminate_process_tree(pid);
            }
            let _ = child.start_kill();
            Err(err)
        }
    }
}

pub fn guard_std_child(child: &mut std::process::Child) -> io::Result<ProcessTreeGuard> {
    match ProcessTreeGuard::bind_std_child(child) {
        Ok(guard) => Ok(guard),
        Err(err) => {
            if child.try_wait()?.is_some() {
                return Ok(ProcessTreeGuard::noop());
            }
            let _ = terminate_process_tree(child.id());
            let _ = child.kill();
            Err(err)
        }
    }
}

/// Tracks a daemon-managed wrapper without tying its lifetime to the daemon
/// process. The wrapper owns its own descendant guard; this handle exists only
/// so explicit stop/reborn can still terminate the complete tree. Dropping it
/// during daemon replacement deliberately leaves the wrapper running for the
/// next daemon generation to rehydrate by PID.
pub fn track_detached_std_child(child: &std::process::Child) -> ProcessTreeGuard {
    ProcessTreeGuard::track_detached_child(child)
}

#[cfg(windows)]
pub(crate) fn bind_portable_pty_child(
    child: &dyn portable_pty::Child,
) -> io::Result<ProcessTreeGuard> {
    let handle = child
        .as_raw_handle()
        .ok_or_else(|| io::Error::other("PTY child process handle is unavailable"))?;
    ProcessTreeGuard::bind_raw_handle(handle)
}

#[cfg(unix)]
pub(crate) fn bind_portable_pty_child(
    child: &dyn portable_pty::Child,
) -> io::Result<ProcessTreeGuard> {
    let pid = child
        .process_id()
        .ok_or_else(|| io::Error::other("PTY child process id is unavailable"))?;
    Ok(ProcessTreeGuard::bind_process_id(pid))
}

#[cfg(not(any(unix, windows)))]
pub(crate) fn bind_portable_pty_child(
    _child: &dyn portable_pty::Child,
) -> io::Result<ProcessTreeGuard> {
    Ok(ProcessTreeGuard::noop())
}

pub fn guard_portable_pty_child(
    child: &mut dyn portable_pty::Child,
) -> io::Result<ProcessTreeGuard> {
    match bind_portable_pty_child(child) {
        Ok(guard) => Ok(guard),
        Err(err) => {
            if let Some(pid) = child.process_id() {
                let _ = terminate_process_tree(pid);
            }
            let _ = child.kill();
            Err(err)
        }
    }
}

#[cfg(test)]
mod test_support {
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command, Stdio};
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

    use super::{guard_std_child, process_alive, terminate_process_tree, track_detached_std_child};

    pub(super) struct PidFile(PathBuf);
    impl PidFile {
        pub(super) fn new(label: &str) -> Self {
            let nonce = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            Self(std::env::temp_dir().join(format!(
                "xmatrix-process-tree-{label}-{}-{nonce}.pid",
                std::process::id()
            )))
        }
        pub(super) fn path(&self) -> &Path {
            &self.0
        }
    }
    impl Drop for PidFile {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }

    pub(super) fn read_descendant_pid(pid_file: &Path) -> u32 {
        let wait = Duration::from_secs(if cfg!(windows) { 30 } else { 5 });
        let deadline = Instant::now() + wait;
        loop {
            if let Ok(text) = std::fs::read_to_string(pid_file)
                && let Ok(pid) = text.trim().parse::<u32>()
            {
                return pid;
            }
            assert!(
                Instant::now() < deadline,
                "pid file {} timed out",
                pid_file.display()
            );
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    pub(super) fn configure_fixture_command(command: &mut Command, pid_file: &Path) {
        command
            .env("XMATRIX_TEST_CHILD_PID_FILE", pid_file)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
    }

    pub(super) fn reap_descendant(parent: &mut Child, descendant: u32) {
        let _ = parent.wait();
        assert_process_exits(descendant);
    }

    pub(super) fn guard_terminates_descendants(
        slug: &str,
        explicit: bool,
        spawn: impl FnOnce(&Path) -> Child,
    ) {
        let pf = PidFile::new(slug);
        let mut parent = spawn(pf.path());
        let mut guard = guard_std_child(&mut parent).expect("bind parent guard");
        let desc = read_descendant_pid(pf.path());
        assert!(process_alive(desc));
        if explicit {
            guard.terminate().expect("terminate guarded tree");
        } else {
            drop(guard);
        }
        reap_descendant(&mut parent, desc);
    }

    pub(super) fn detached_tracker_preserves_and_stops_tree(
        slug: &str,
        spawn: impl FnOnce(&Path) -> Child,
    ) {
        let pf = PidFile::new(slug);
        let mut parent = spawn(pf.path());
        let (ppid, desc) = (parent.id(), read_descendant_pid(pf.path()));
        drop(track_detached_std_child(&parent));
        assert!(process_alive(ppid) && process_alive(desc));
        track_detached_std_child(&parent)
            .terminate()
            .expect("stop detached tree");
        reap_descendant(&mut parent, desc);
    }

    pub(super) fn exited_root_terminates_descendants(
        slug: &str,
        spawn: impl FnOnce(&Path) -> Child,
        kill_root: impl FnOnce(&mut Child),
    ) {
        let pf = PidFile::new(slug);
        let mut parent = spawn(pf.path());
        let (ppid, desc) = (parent.id(), read_descendant_pid(pf.path()));
        assert!(process_alive(desc));
        kill_root(&mut parent);
        let _ = parent.wait();
        assert!(process_alive(desc));
        terminate_process_tree(ppid).expect("terminate descendants of exited root");
        assert_process_exits(desc);
    }

    pub(super) fn assert_process_exits(pid: u32) {
        let deadline = Instant::now() + Duration::from_secs(5);
        while process_alive(pid) && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(!process_alive(pid), "process {pid} remained alive");
    }
}

#[cfg(all(test, windows))]
mod tests {
    use std::path::Path;
    use std::process::{Child, Command, Stdio};

    use super::test_support::{
        PidFile, configure_fixture_command, detached_tracker_preserves_and_stops_tree,
        exited_root_terminates_descendants, guard_terminates_descendants, read_descendant_pid,
        reap_descendant,
    };
    use super::{
        bind_current_process_lifetime, current_process_in_run_job, process_alive,
        terminate_process_tree,
    };

    fn spawn_parent_with_descendant(pid_file: &Path) -> Child {
        let script = concat!(
            "$child = Start-Process -FilePath $env:ComSpec ",
            "-ArgumentList '/d','/c','ping -n 60 127.0.0.1 > nul' ",
            "-WindowStyle Hidden -PassThru; ",
            "[IO.File]::WriteAllText($env:XMATRIX_TEST_CHILD_PID_FILE, [string]$child.Id); ",
            "Wait-Process -Id $child.Id"
        );
        let mut command = Command::new("powershell");
        command.args(["-NoProfile", "-Command", script]);
        configure_fixture_command(&mut command, pid_file);
        super::configure_std_process_tree(&mut command);
        command.spawn().expect("spawn process-tree test parent")
    }

    #[test]
    fn windows_job_guard_detached_tracker_and_hard_stop_contracts() {
        bind_current_process_lifetime().expect("bind wrapper lifetime job");
        assert!(current_process_in_run_job(std::process::id()));
        assert!(!current_process_in_run_job(u32::MAX - 7));

        guard_terminates_descendants("job", true, spawn_parent_with_descendant);
        guard_terminates_descendants("job-drop", false, spawn_parent_with_descendant);
        detached_tracker_preserves_and_stops_tree("detached", spawn_parent_with_descendant);

        for _ in 0..16 {
            let mut child = Command::new("ping.exe")
                .args(["-n", "60", "127.0.0.1"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .unwrap();
            let outcome = terminate_process_tree(child.id());
            let exited = child.try_wait().unwrap().is_some();
            let _ = child.kill();
            let _ = child.wait();
            assert!(outcome.is_ok() && exited);
        }

        let pf = PidFile::new("hard-stop");
        let mut parent = spawn_parent_with_descendant(pf.path());
        let desc = read_descendant_pid(pf.path());
        assert!(process_alive(desc));
        terminate_process_tree(parent.id()).expect("terminate unmanaged tree");
        reap_descendant(&mut parent, desc);

        exited_root_terminates_descendants("exited-root", spawn_parent_with_descendant, |p| {
            p.kill().expect("kill root only");
        });
    }
}

#[cfg(all(test, unix))]
mod unix_tests {
    use std::os::unix::process::CommandExt;
    use std::path::Path;
    use std::process::{Child, Command, Stdio};

    use super::test_support::{
        PidFile, assert_process_exits, configure_fixture_command,
        detached_tracker_preserves_and_stops_tree, exited_root_terminates_descendants,
        guard_terminates_descendants, read_descendant_pid, reap_descendant,
    };
    use super::{guard_std_child, process_alive, terminate_process_tree};

    const DESCENDANT_SCRIPT: &str =
        "sleep 30 </dev/null >/dev/null 2>&1 & echo $! > \"$XMATRIX_TEST_CHILD_PID_FILE\"; wait";

    fn configure_fixture_session(command: &mut Command) {
        unsafe {
            command.pre_exec(|| {
                if libc::setsid() == -1 {
                    Err(std::io::Error::last_os_error())
                } else {
                    Ok(())
                }
            });
        }
    }

    fn configure_mode(command: &mut Command, new_session: bool) {
        if new_session {
            configure_fixture_session(command);
        } else {
            super::configure_std_process_tree(command);
        }
    }

    fn spawn_sh(pid_file: &Path, new_session: bool) -> Child {
        let mut command = Command::new("sh");
        command.args(["-c", DESCENDANT_SCRIPT]);
        configure_fixture_command(&mut command, pid_file);
        configure_mode(&mut command, new_session);
        command.spawn().expect("spawn test parent")
    }

    fn spawn_helper(slug: &str, new_session: bool) -> (PidFile, Child, u32) {
        let pf = PidFile::new(slug);
        let mut cmd = Command::new(std::env::current_exe().unwrap());
        cmd.args(["--exact", "unix_tests::sleep_child_helper", "--ignored"])
            .env(
                "XMATRIX_TEST_SLEEP_HELPER",
                if new_session { "session" } else { "group" },
            );
        configure_fixture_command(&mut cmd, pf.path());
        configure_fixture_session(&mut cmd);
        let parent = cmd.spawn().unwrap();
        let desc = read_descendant_pid(pf.path());
        (pf, parent, desc)
    }

    #[test]
    #[ignore = "subprocess helper for separate-group and detached-session regressions"]
    fn sleep_child_helper() {
        let Ok(mode) = std::env::var("XMATRIX_TEST_SLEEP_HELPER") else {
            return;
        };
        let pf = std::env::var_os("XMATRIX_TEST_CHILD_PID_FILE").unwrap();
        let mut cmd = Command::new("sleep");
        cmd.arg("30")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        configure_mode(&mut cmd, mode == "session");
        let mut child = cmd.spawn().unwrap();
        std::fs::write(pf, child.id().to_string()).unwrap();
        let _ = child.wait();
    }

    #[test]
    fn unix_group_session_detached_and_record_boundary_contracts() {
        guard_terminates_descendants("unix-drop", false, |p| spawn_sh(p, false));
        detached_tracker_preserves_and_stops_tree("unix-detached", |p| spawn_sh(p, true));
        exited_root_terminates_descendants(
            "unix-exited-session",
            |p| spawn_sh(p, true),
            |p| {
                assert_eq!(
                    unsafe { libc::kill(p.id() as libc::pid_t, libc::SIGKILL) },
                    0
                );
            },
        );

        // Separate descendant process group inside the same session is terminated.
        let (_pf1, mut parent, desc) = spawn_helper("unix-session-separate-group", false);
        let mut guard = guard_std_child(&mut parent).unwrap();
        assert!(process_alive(desc));
        let pg = |p: u32| unsafe { libc::getpgid(p as libc::pid_t) };
        assert!(pg(parent.id()) > 0 && pg(desc) > 0 && pg(parent.id()) != pg(desc));
        guard.terminate().unwrap();
        reap_descendant(&mut parent, desc);

        // Detached setsid() child session is observed by live_descendant_pids and survives cleanup.
        let (_pf2, mut leader, detached) = spawn_helper("unix-detached-session-isolation", true);
        let mut guard = guard_std_child(&mut leader).unwrap();
        assert!(process_alive(detached));
        assert!(super::live_descendant_pids(leader.id()).contains(&detached));
        let sid = |p: u32| unsafe { libc::getsid(p as libc::pid_t) };
        assert!(sid(leader.id()) > 0 && sid(detached) > 0 && sid(leader.id()) != sid(detached));
        guard.terminate().unwrap();
        let _ = leader.wait();
        assert!(process_alive(detached), "detached session must survive");
        let _ = terminate_process_tree(detached);
        assert_process_exits(detached);
        assert!(!super::live_descendant_pids(leader.id()).contains(&detached));

        // Pure record tree stops at setsid() session boundaries and explicit exclusions.
        use super::platform::{ProcessRecord, process_tree_records};
        let r = |pid, parent_pid, process_group, session| ProcessRecord {
            pid,
            parent_pid,
            process_group,
            session,
        };
        let check = |recs: &[ProcessRecord], exclude, expected: &[u32]| {
            let mut pids: Vec<u32> = process_tree_records(100, recs, exclude)
                .into_iter()
                .map(|p| p.pid)
                .collect();
            pids.sort_unstable();
            assert_eq!(pids, expected);
        };
        check(
            &[
                r(100, 1, 100, 100),
                r(101, 100, 101, 100),
                r(200, 100, 200, 100),
                r(300, 200, 300, 300),
                r(301, 300, 301, 300),
            ],
            None,
            &[100, 101, 200],
        );
        check(
            &[
                r(100, 1, 100, 100),
                r(200, 100, 200, 100),
                r(300, 200, 300, 100),
                r(301, 300, 300, 100),
            ],
            Some(300),
            &[100, 200],
        );
    }
}
