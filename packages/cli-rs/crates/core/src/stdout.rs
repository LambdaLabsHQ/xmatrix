use std::fmt::Arguments;
use std::io::{self, Write};

/// Writes formatted text to `out` and flushes it.
///
/// Returns `Ok(false)` when a downstream pipe reader (such as `head`) closes
/// early so read/list commands can exit cleanly with status `0` under
/// `pipefail`. Non-`BrokenPipe` write failures (such as `ENOSPC` / `WriteZero`)
/// are returned to the caller.
pub fn write_chunk(out: &mut impl Write, text: Arguments<'_>) -> io::Result<bool> {
    match out.write_fmt(text).and_then(|()| out.flush()) {
        Ok(()) => Ok(true),
        Err(err) if err.kind() == io::ErrorKind::BrokenPipe => Ok(false),
        Err(err) => Err(err),
    }
}

/// Writes `text` to `out` and flushes it, returning `Ok(false)` on broken pipe.
pub fn write_str(out: &mut impl Write, text: &str) -> io::Result<bool> {
    match out.write_all(text.as_bytes()).and_then(|()| out.flush()) {
        Ok(()) => Ok(true),
        Err(err) if err.kind() == io::ErrorKind::BrokenPipe => Ok(false),
        Err(err) => Err(err),
    }
}

/// Writes a single line (with trailing `\n`) to `out`, returning `Ok(false)` on
/// broken pipe.
pub fn write_line(out: &mut impl Write, text: Arguments<'_>) -> io::Result<bool> {
    write_chunk(out, format_args!("{text}\n"))
}

/// Writes `text` to stdout, returning `Ok(false)` if the pipe reader closed.
pub fn write_stdout_str(text: &str) -> io::Result<bool> {
    let mut out = io::stdout().lock();
    write_str(&mut out, text)
}

/// Writes a single line (with trailing `\n`) to stdout, returning `Ok(false)`
/// if the pipe reader closed.
pub fn write_stdout_line(text: Arguments<'_>) -> io::Result<bool> {
    let mut out = io::stdout().lock();
    write_line(&mut out, text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_helpers_stop_on_broken_pipe_and_surface_other_errors() {
        let mut output = Vec::new();
        assert!(write_line(&mut output, format_args!("header")).unwrap());
        assert!(write_str(&mut output, "row\n").unwrap());
        assert_eq!(output, b"header\nrow\n");

        let (reader, mut writer) = io::pipe().unwrap();
        drop(reader);
        assert!(!write_line(&mut writer, format_args!("row")).unwrap());
        assert!(!write_str(&mut writer, "row\n").unwrap());
        assert!(!write_chunk(&mut writer, format_args!("row\n")).unwrap());

        let mut short = [0u8; 1];
        let err = write_line(&mut &mut short[..], format_args!("row")).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::WriteZero);
        let err = write_str(&mut &mut short[..], "row\n").unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::WriteZero);
    }
}
