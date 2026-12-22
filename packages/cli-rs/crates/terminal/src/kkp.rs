//! Kitty Keyboard Protocol (KKP) helpers.
//!
//! xmat wraps other TUIs in a PTY. Some of them — notably codex — push KKP
//! (`\x1b[>Nu`) on startup and then expect Enter to arrive as `\x1b[13u`
//! instead of raw `\r`. We need to (a) observe downstream push/pop/set so we
//! know the active flags, (b) parse KKP key CSIs that the user's terminal
//! sends back, and (c) encode Enter correctly when we inject text ourselves.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KkpControl {
    Push(u32),
    Pop(u16),
    Set(u32),
}

#[derive(Default)]
pub struct KkpScanner {
    pending: Vec<u8>,
}

impl KkpScanner {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn scan(&mut self, bytes: &[u8]) -> Vec<KkpControl> {
        let (mut out, mut i) = (Vec::new(), 0);
        while i < bytes.len() {
            let b = bytes[i];
            if self.pending.is_empty() {
                if b == 0x1b {
                    self.pending.push(b);
                }
                i += 1;
            } else if self.pending.len() == 1 {
                if b == b'[' {
                    self.pending.push(b);
                    i += 1;
                } else {
                    self.pending.clear();
                }
            } else {
                self.pending.push(b);
                i += 1;
                if matches!(b, 0x40..=0x7e) {
                    if b == b'u' {
                        out.extend(parse_kkp_control(&self.pending));
                    }
                    self.pending.clear();
                } else if self.pending.len() > 256 {
                    self.pending.clear();
                }
            }
        }
        out
    }
}

fn parse_kkp_control(csi: &[u8]) -> Option<KkpControl> {
    fn parse_str(b: &[u8]) -> Option<&str> {
        std::str::from_utf8(b).ok().map(str::trim)
    }
    let params = csi.strip_prefix(b"\x1b[")?.strip_suffix(b"u")?;
    let (&op, rest) = params.split_first()?;
    match op {
        b'>' => Some(KkpControl::Push(parse_str(rest)?.parse().ok()?)),
        b'=' => {
            let first = rest.split(|&b| b == b';').next().unwrap_or(rest);
            Some(KkpControl::Set(parse_str(first)?.parse().ok()?))
        }
        b'<' if rest.is_empty() => Some(KkpControl::Pop(1)),
        b'<' => Some(KkpControl::Pop(parse_str(rest)?.parse().ok()?)),
        _ => None,
    }
}

/// Encode an Enter press for the current downstream KKP state. flags==0 (KKP
/// disabled) yields raw `\r`; any non-zero flags yield the KKP-encoded form.
#[cfg_attr(windows, allow(dead_code))]
pub fn encode_enter(flags: u32) -> &'static [u8] {
    if flags == 0 { b"\r" } else { b"\x1b[13u" }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_kkp_sequences_and_ignores_other_csi() {
        let cases: &[(&[u8], &[KkpControl])] = &[
            (
                b"hello \x1b[>7u world \x1b[<u tail \x1b[=5;1u end",
                &[KkpControl::Push(7), KkpControl::Pop(1), KkpControl::Set(5)],
            ),
            (b"\x1b[<3u", &[KkpControl::Pop(3)]),
            (b"\x1b[>0c\x1b[H\x1b[?25h", &[]),
            (b"\x1bZ\x1b[>7u", &[KkpControl::Push(7)]),
        ];
        for (input, expected) in cases {
            assert_eq!(KkpScanner::new().scan(input), *expected);
        }
    }

    #[test]
    fn continues_partial_sequences_and_encodes_enter() {
        let mut s = KkpScanner::new();
        assert!(s.scan(b"\x1b").is_empty());
        assert!(s.scan(b"[>").is_empty());
        assert_eq!(s.scan(b"7u"), vec![KkpControl::Push(7)]);
        assert!(s.scan(b"\x1b[>1").is_empty());
        assert_eq!(s.scan(b"2u"), vec![KkpControl::Push(12)]);
        assert_eq!(encode_enter(0), b"\r");
        assert_eq!(encode_enter(1), b"\x1b[13u");
        assert_eq!(encode_enter(7), b"\x1b[13u");
    }
}
