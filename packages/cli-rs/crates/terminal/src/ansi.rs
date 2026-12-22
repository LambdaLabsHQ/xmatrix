/// VT100 ANSI escape sequence parser / stripper.
///
/// Implements a finite state machine that strips ANSI control sequences
/// from terminal output, yielding clean plaintext suitable for forwarding
/// to LLMs or structured logs.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum State {
    Ground,
    Escape,
    CsiEntry,
    CsiParam,
    OscString,
    DcsPassthrough,
    /// Collecting continuation bytes of a multi-byte UTF-8 character.
    Utf8 {
        remaining: u8,
    },
}

#[derive(Debug)]
pub struct AnsiParser {
    state: State,
    /// Accumulator for multi-byte UTF-8 sequences.
    utf8_buf: [u8; 4],
    utf8_len: u8,
}

impl Default for AnsiParser {
    fn default() -> Self {
        Self::new()
    }
}

impl AnsiParser {
    pub fn new() -> Self {
        Self {
            state: State::Ground,
            utf8_buf: [0; 4],
            utf8_len: 0,
        }
    }

    /// Feed raw bytes from PTY stdout; returns cleaned plaintext.
    pub fn feed(&mut self, input: &[u8]) -> String {
        let mut out = String::with_capacity(input.len());
        for &byte in input {
            match self.state {
                State::Utf8 { remaining } => {
                    if byte & 0xC0 == 0x80 {
                        self.utf8_buf[self.utf8_len as usize] = byte;
                        self.utf8_len += 1;
                        if remaining == 1 {
                            if let Ok(s) =
                                std::str::from_utf8(&self.utf8_buf[..self.utf8_len as usize])
                            {
                                out.push_str(s);
                            }
                            self.utf8_len = 0;
                            self.state = State::Ground;
                        } else {
                            self.state = State::Utf8 {
                                remaining: remaining - 1,
                            };
                        }
                    } else {
                        self.utf8_len = 0;
                        self.state = State::Ground;
                        self.feed_ground_byte(byte, &mut out);
                    }
                }
                State::Ground => self.feed_ground_byte(byte, &mut out),
                State::Escape => {
                    self.state = match byte {
                        b'[' => State::CsiEntry,
                        b']' => State::OscString,
                        b'P' => State::DcsPassthrough,
                        _ => State::Ground,
                    };
                }
                State::CsiEntry => match byte {
                    0x20..=0x3f => self.state = State::CsiParam,
                    0x40..=0x7e => self.state = State::Ground,
                    _ => {}
                },
                State::CsiParam if (0x40..=0x7e).contains(&byte) => self.state = State::Ground,
                State::OscString | State::DcsPassthrough => match byte {
                    0x07 => self.state = State::Ground,
                    0x1b => self.state = State::Escape,
                    _ => {}
                },
                State::CsiParam => {}
            }
        }
        out
    }

    fn feed_ground_byte(&mut self, byte: u8, out: &mut String) {
        match byte {
            0x1b => self.state = State::Escape,
            b'\n' | b'\r' | b'\t' | 0x20..=0x7e => out.push(byte as char),
            b if b & 0xE0 == 0xC0 => self.start_utf8(b, 1),
            b if b & 0xF0 == 0xE0 => self.start_utf8(b, 2),
            b if b & 0xF8 == 0xF0 => self.start_utf8(b, 3),
            _ => {}
        }
    }

    fn start_utf8(&mut self, byte: u8, remaining: u8) {
        self.utf8_buf[0] = byte;
        self.utf8_len = 1;
        self.state = State::Utf8 { remaining };
    }

    #[cfg(test)]
    pub(crate) fn feed_str(&mut self, input: &str) -> String {
        self.feed(input.as_bytes())
    }
}

// ── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ansi_stripping_and_utf8_passthrough() {
        for (input, expected) in [
            ("hello world", "hello world"),
            ("\x1b[31mERROR\x1b[0m: something", "ERROR: something"),
            ("\x1b[2J\x1b[Hhello", "hello"),
            ("\x1b]0;my terminal\x07prompt$ ", "prompt$ "),
            ("line1\nline2\ttab", "line1\nline2\ttab"),
            ("hel\x08\x08lo", "hello"),
            ("\x1b[1;38;5;202mORANGE\x1b[0m", "ORANGE"),
            (
                "\x1b]0;user@host:~\x07\x1b[32muser\x1b[0m@\x1b[34mhost\x1b[0m:~$ ls\n\x1b[1;34mdir1\x1b[0m  file.txt\n",
                "user@host:~$ ls\ndir1  file.txt\n",
            ),
            ("\x1bPsome data\x1b\\hello", "hello"),
            ("❯ ", "❯ "),
            ("\x1b[32m❯\x1b[0m prompt", "❯ prompt"),
            ("🚀 launch", "🚀 launch"),
        ] {
            let mut p = AnsiParser::new();
            assert_eq!(p.feed_str(input), expected, "input={input:?}");
        }
    }

    #[test]
    fn handles_split_escape_and_multibyte_chunks() {
        let mut p = AnsiParser::new();
        assert_eq!(p.feed_str("\x1b["), "");
        assert_eq!(p.feed_str("31mhello\x1b[0m"), "hello");
        // Split ❯ (U+276F: E2 9D AF) across chunks.
        assert_eq!(p.feed(&[0xE2]), "");
        assert_eq!(p.feed(&[0x9D]), "");
        assert_eq!(p.feed(&[0xAF, b' ']), "❯ ");
    }
}
