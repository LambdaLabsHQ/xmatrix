/// Output detector for prompt completion detection.
///
/// Analyzes cleaned (ANSI-stripped) terminal output to determine whether the
/// wrapped CLI has settled at an interactive prompt.
use std::time::{Duration, Instant};

use regex::Regex;

#[derive(Debug, Clone)]
pub enum DetectResult {
    Ongoing,
    Done,
}

pub struct OutputDetector {
    prompt_patterns: Vec<Regex>,
    last_output_at: Instant,
    silence_threshold: Duration,
    buffer: String,
}

impl Default for OutputDetector {
    fn default() -> Self {
        Self::new()
    }
}

impl OutputDetector {
    pub fn new() -> Self {
        const PATTERNS: &[&str] = &[
            r"[$#>%]\s*$",
            r"❯\s*$",
            r"(?i)claude[>\s]*$",
            r"(?i)aider[>\s]*$",
            r"^>\s*_?\s*$",
            r"(?i)Tip:\s+Paste an image with Ctrl\+V",
            r">{1,3}\s*$",
        ];
        Self {
            prompt_patterns: PATTERNS.iter().map(|p| Regex::new(p).unwrap()).collect(),
            last_output_at: Instant::now(),
            silence_threshold: Duration::from_millis(500),
            buffer: String::new(),
        }
    }

    pub fn feed(&mut self, text: &str) -> DetectResult {
        if text.is_empty() {
            if self.last_output_at.elapsed() >= self.silence_threshold && self.has_prompt_tail() {
                self.buffer.clear();
                return DetectResult::Done;
            }
        } else {
            self.last_output_at = Instant::now();
            self.buffer.push_str(text);
        }
        DetectResult::Ongoing
    }

    pub fn has_prompt_tail(&self) -> bool {
        self.buffer
            .lines()
            .rev()
            .take(6)
            .map(str::trim_end)
            .filter(|line| !line.is_empty())
            .any(|line| self.prompt_patterns.iter().any(|pat| pat.is_match(line)))
    }
}

// ── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_prompts_after_idle_and_stays_ongoing_on_output() {
        let mut ongoing = OutputDetector::new();
        for chunk in ["building project...", "compiling module 1"] {
            assert!(matches!(ongoing.feed(chunk), DetectResult::Ongoing));
        }

        let mut detectors: Vec<_> = [
            "some output\nuser@host:~$ ",
            "Done editing file.\nclaude> ",
            "Welcome back!\n❯ \n◐ medium · /effort",
        ]
        .into_iter()
        .map(|text| {
            let mut d = OutputDetector::new();
            d.feed(text);
            assert!(d.has_prompt_tail(), "{text:?}");
            d
        })
        .collect();
        std::thread::sleep(Duration::from_millis(600));
        for d in &mut detectors {
            assert!(matches!(d.feed(""), DetectResult::Done));
        }

        for tail in [
            "Tip: Paste an image with Ctrl+V to attach it to your next message.\n\n>_",
            "Tip: Paste an image with Ctrl+V to attach it to your next message.",
        ] {
            let mut d = OutputDetector::new();
            d.feed(tail);
            assert!(d.has_prompt_tail(), "{tail:?}");
        }
    }
}
