//! Strict UTF-8 decoding and Windows lossy-encoding guards for CLI text inputs.

use std::path::Path;

use crate::error::{self, CliError};

const UTF8_CODE_PAGE: u32 = 65001;
const BYTE_ORDER_MARK: char = '\u{feff}';

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TextSource {
    Argument,
    Stdin,
    File,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum LossyText {
    ReplacementCharacter,
    QuestionMarkRun { code_page: u32 },
    AsciiOnlyQuestionMarks,
}

pub(crate) fn ansi_code_page() -> Option<u32> {
    #[cfg(windows)]
    {
        // SAFETY: GetACP takes no arguments and only reads process state.
        Some(unsafe { windows_sys::Win32::Globalization::GetACP() })
    }
    #[cfg(not(windows))]
    {
        None
    }
}

pub(crate) fn detect_lossy_text(
    text: &str,
    source: TextSource,
    code_page: Option<u32>,
) -> Option<LossyText> {
    if text.contains(char::REPLACEMENT_CHARACTER) {
        return Some(LossyText::ReplacementCharacter);
    }
    let code_page = code_page?;
    if code_page != UTF8_CODE_PAGE && source != TextSource::File && text.contains("??") {
        return Some(LossyText::QuestionMarkRun { code_page });
    }
    (text.is_ascii() && text.contains("???")).then_some(LossyText::AsciiOnlyQuestionMarks)
}

#[derive(Clone, Copy, Debug, Default)]
pub struct TextRoutes<'a> {
    pub stdin: bool,
    pub file_flag: Option<&'a str>,
}

pub fn ensure_text_intact(
    field: &str,
    text: &str,
    source: TextSource,
    routes: TextRoutes<'_>,
) -> error::Result<()> {
    match detect_lossy_text(text, source, ansi_code_page()) {
        None => Ok(()),
        Some(problem) => Err(CliError::Launch(lossy_text_message(field, problem, routes))),
    }
}

fn lossy_text_message(field: &str, problem: LossyText, routes: TextRoutes<'_>) -> String {
    let cause = match problem {
        LossyText::ReplacementCharacter => format!(
            "The {field} contains U+FFFD (\u{fffd}): characters were already lost by an encoding conversion before xmatrix received them."
        ),
        LossyText::QuestionMarkRun { code_page } => format!(
            "The {field} contains \"??\" and this Windows shell uses ANSI code page {code_page}, not UTF-8: non-ASCII characters (for example Chinese) were most likely replaced with `?` before xmatrix received them."
        ),
        LossyText::AsciiOnlyQuestionMarks => format!(
            "The {field} contains \"???\" and not one non-ASCII character: its non-ASCII characters (for example Chinese) were most likely replaced with `?` before xmatrix received them, by a PowerShell pipe that wrote ASCII or by a file saved as ASCII."
        ),
    };
    let mut ways = Vec::new();
    if let Some(flag) = routes.file_flag {
        ways.push(format!(
            "write the text to a UTF-8 file (in PowerShell `Set-Content -Encoding utf8`, never `-Encoding ascii`) and pass `{flag} <path>`"
        ));
    }
    if routes.stdin {
        ways.push(
            "in PowerShell run `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)` (never `New-Object`: Windows PowerShell then pipes ASCII), then pipe the text to the command with `--stdin`"
                .into(),
        );
    }
    if ways.is_empty() {
        ways.push(
            if matches!(problem, LossyText::AsciiOnlyQuestionMarks) {
                "pass it to the command as an argument from a UTF-8 PowerShell, not through an ASCII pipe, file or variable"
            } else {
                "run the command again from a shell whose code page is UTF-8"
            }
            .into(),
        );
    }
    format!(
        "{cause} Nothing was sent. Resend the original text without retyping it into command arguments: {}.",
        ways.join("; or ")
    )
}

pub fn decode_utf8_input(bytes: Vec<u8>, origin: &str) -> error::Result<String> {
    let text = String::from_utf8(bytes).map_err(|error| {
        CliError::Launch(format!(
            "{origin} is not valid UTF-8 (invalid byte at offset {}). Save or pipe the text as UTF-8; in PowerShell set `$OutputEncoding = [System.Text.UTF8Encoding]::new($false)` before piping.",
            error.utf8_error().valid_up_to()
        ))
    })?;
    Ok(match text.strip_prefix(BYTE_ORDER_MARK) {
        Some(rest) => rest.to_string(),
        None => text,
    })
}

pub fn read_stdin_text() -> error::Result<String> {
    let mut bytes = Vec::new();
    std::io::Read::read_to_end(&mut std::io::stdin(), &mut bytes)
        .map_err(|e| CliError::Launch(format!("read stdin: {e}")))?;
    decode_utf8_input(bytes, "stdin")
}

pub fn read_text_file(path: &Path) -> error::Result<String> {
    let bytes = std::fs::read(path)
        .map_err(|e| CliError::Launch(format!("read {}: {e}", path.display())))?;
    decode_utf8_input(bytes, &path.display().to_string())
}

pub fn decode_child_output(bytes: &[u8]) -> String {
    if let Ok(text) = std::str::from_utf8(bytes) {
        return text.to_string();
    }
    #[cfg(windows)]
    {
        // SAFETY: both take no arguments and only read process state.
        let pages = unsafe {
            [
                windows_sys::Win32::Globalization::GetOEMCP(),
                windows_sys::Win32::Globalization::GetACP(),
            ]
        };
        for code_page in pages {
            if let Some(text) = decode_code_page(bytes, code_page) {
                return text;
            }
        }
    }
    String::from_utf8_lossy(bytes).into_owned()
}

#[cfg(windows)]
fn decode_code_page(bytes: &[u8], code_page: u32) -> Option<String> {
    use windows_sys::Win32::Globalization::{MB_ERR_INVALID_CHARS, MultiByteToWideChar};
    if code_page == UTF8_CODE_PAGE || bytes.is_empty() || bytes.len() > i32::MAX as usize {
        return None;
    }
    let len = bytes.len() as i32;
    // SAFETY: `bytes` is valid for `len` bytes; null output queries required length.
    let wide_len = unsafe {
        MultiByteToWideChar(
            code_page,
            MB_ERR_INVALID_CHARS,
            bytes.as_ptr(),
            len,
            std::ptr::null_mut(),
            0,
        )
    };
    if wide_len <= 0 {
        return None;
    }
    let mut wide = vec![0u16; wide_len as usize];
    // SAFETY: `wide` holds `wide_len` units.
    let written = unsafe {
        MultiByteToWideChar(
            code_page,
            MB_ERR_INVALID_CHARS,
            bytes.as_ptr(),
            len,
            wide.as_mut_ptr(),
            wide_len,
        )
    };
    (written == wide_len).then(|| String::from_utf16_lossy(&wide))
}

#[cfg(test)]
mod tests {
    use super::{LossyText::*, TextSource::*, *};
    use xmatrix_test_support::TempDir;

    #[test]
    fn lossy_text_detection_and_utf8_decoding_matrix() {
        assert_eq!(
            decode_child_output("系统找不到指定的路径。\n".as_bytes()),
            "系统找不到指定的路径。\n"
        );
        #[cfg(windows)]
        {
            let gbk = [0xcf, 0xb5, 0xcd, 0xb3, 0xd5, 0xd2, 0xb2, 0xbb, 0xb5, 0xbd];
            assert_eq!(decode_code_page(&gbk, 936).as_deref(), Some("系统找不到"));
        }

        let (gbk, utf8) = (Some(936), Some(UTF8_CODE_PAGE));
        let qm = "??Hub???????????";
        let ascii = "?????????????? guardrails?????????? CLI admin aggregate pool get ? D1";
        for (text, src, cp, want) in [
            (qm, Argument, gbk, Some(QuestionMarkRun { code_page: 936 })),
            (
                qm,
                Stdin,
                Some(1252),
                Some(QuestionMarkRun { code_page: 1252 }),
            ),
            (qm, Argument, None, None),
            (qm, File, None, None),
            (ascii, File, gbk, Some(AsciiOnlyQuestionMarks)),
            (ascii, File, utf8, Some(AsciiOnlyQuestionMarks)),
            (ascii, Stdin, utf8, Some(AsciiOnlyQuestionMarks)),
            (ascii, Argument, utf8, Some(AsciiOnlyQuestionMarks)),
            ("真的吗??? 好", File, utf8, None),
            ("Is it ready? Yes? Ok.", Argument, gbk, None),
            ("really??", File, gbk, None),
            ("a ?? b", Stdin, utf8, None),
            ("频道 About", Argument, gbk, None),
        ] {
            assert_eq!(
                detect_lossy_text(text, src, cp),
                want,
                "{text} {src:?} {cp:?}"
            );
        }
        for src in [Argument, Stdin, File] {
            for cp in [None, utf8, gbk] {
                assert_eq!(
                    detect_lossy_text("broken \u{fffd} text", src, cp),
                    Some(ReplacementCharacter)
                );
            }
        }

        let routes = TextRoutes::default();
        ensure_text_intact("message", "中文 summary", Argument, routes).unwrap();
        assert!(ensure_text_intact("message", "a\u{fffd}b", File, routes).is_err());

        assert_eq!(
            decode_utf8_input("中文".as_bytes().to_vec(), "stdin").unwrap(),
            "中文"
        );
        let err = decode_utf8_input(vec![0xd6, 0xd0, 0xce, 0xc4], "stdin")
            .unwrap_err()
            .to_string();
        assert!(err.contains("stdin is not valid UTF-8") && err.contains("offset 0"));
        let mut bom = vec![0xef, 0xbb, 0xbf];
        bom.extend_from_slice("频道".as_bytes());
        assert_eq!(decode_utf8_input(bom, "file").unwrap(), "频道");

        let dir = TempDir::new("text-input");
        let (good, bad) = (dir.join("good.txt"), dir.join("bad.txt"));
        std::fs::write(&good, "\u{feff}频道简介").unwrap();
        assert_eq!(read_text_file(&good).unwrap(), "频道简介");
        std::fs::write(&bad, [b'a', 0xff]).unwrap();
        assert!(
            read_text_file(&bad)
                .unwrap_err()
                .to_string()
                .contains("not valid UTF-8")
        );
        assert!(read_text_file(&dir.join("missing.txt")).is_err());
    }

    #[test]
    fn refusal_messages_name_field_and_available_utf8_routes() {
        let qm = QuestionMarkRun { code_page: 936 };
        let r = |stdin, file_flag| TextRoutes { stdin, file_flag };
        let cases: &[(&str, LossyText, TextRoutes, &[&str], &[&str])] = &[
            (
                "channel name",
                qm,
                r(false, Some("--body-file")),
                &[
                    "channel name",
                    "code page 936",
                    "Nothing was sent",
                    "`--body-file <path>`",
                ],
                &["--stdin"],
            ),
            (
                "message",
                ReplacementCharacter,
                r(true, None),
                &[
                    "U+FFFD",
                    "$OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
                    "`--stdin`",
                    "never `New-Object`",
                ],
                &["UTF-8 file"],
            ),
            (
                "message",
                AsciiOnlyQuestionMarks,
                r(true, Some("--file")),
                &[
                    "not one non-ASCII character",
                    "Set-Content -Encoding utf8",
                    "Nothing was sent",
                ],
                &[],
            ),
            (
                "channel name",
                qm,
                TextRoutes::default(),
                &["shell whose code page is UTF-8"],
                &[],
            ),
            (
                "command argument",
                AsciiOnlyQuestionMarks,
                TextRoutes::default(),
                &["as an argument from a UTF-8 PowerShell"],
                &[],
            ),
        ];
        for (field, lossy, routes, req, forbid) in cases {
            let msg = lossy_text_message(field, *lossy, *routes);
            for needle in *req {
                assert!(msg.contains(needle), "missing `{needle}` in `{msg}`");
            }
            for needle in *forbid {
                assert!(!msg.contains(needle), "unexpected `{needle}` in `{msg}`");
            }
        }
    }
}
