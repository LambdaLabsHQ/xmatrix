//! Page image reference translation (`xmatrix:page-media/<sha256>.<ext>` <-> local cache path).

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use crate::attachment_cache::attachment_cache_dir;

pub(crate) const PAGE_MEDIA_SCHEME: &str = "xmatrix:page-media/";
const LOCAL_DIR: &str = "page-media";
const MAX_HELD_IMAGE: usize = 4096;

pub use crate::media_types::page_media_type;

fn page_media_file_name(file: &str) -> Option<&str> {
    let (hash, ext) = file.split_once('.')?;
    (hash.len() == 64
        && hash.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
        && page_media_type(ext).is_some())
    .then_some(file)
}

pub(crate) fn page_media_file(reference: &str) -> Option<&str> {
    page_media_file_name(reference.strip_prefix(PAGE_MEDIA_SCHEME)?)
}

pub fn local_page_media_path(file: &str) -> PathBuf {
    attachment_cache_dir().join(LOCAL_DIR).join(file)
}

fn reference_for_local(destination: &str) -> Option<String> {
    let path = destination.replace('\\', "/");
    let marker = format!("attachment-cache/{LOCAL_DIR}/");
    let at = path.rfind(&marker)?;
    if at > 0 && !path[..at].ends_with('/') {
        return None;
    }
    page_media_file_name(&path[at + marker.len()..]).map(|f| format!("{PAGE_MEDIA_SCHEME}{f}"))
}

fn local_file(destination: &str) -> bool {
    let d = destination.trim();
    if d.is_empty() || d.starts_with('#') || d.starts_with("//") {
        return false;
    }
    if d.starts_with(['/', '~', '\\']) {
        return true;
    }
    match d.find(':') {
        Some(c)
            if c > 1
                && d.as_bytes()[0].is_ascii_alphabetic()
                && d[..c]
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'.' | b'-')) =>
        {
            d[..c].eq_ignore_ascii_case("file")
        }
        _ => true,
    }
}

enum Destination {
    Keep,
    Replace(String),
    Drop,
}

struct Image {
    len: usize,
    alt: std::ops::Range<usize>,
    destination: std::ops::Range<usize>,
    tail: std::ops::Range<usize>,
}

enum Scan {
    Image(Image),
    NotImage,
    Incomplete,
}

fn scan_image(text: &str) -> Scan {
    let Some(close) = text[2..].find([']', '\n']).map(|at| at + 2) else {
        return Scan::Incomplete;
    };
    if text.as_bytes()[close] == b'\n' {
        return Scan::NotImage;
    }
    match text.as_bytes().get(close + 1) {
        None => return Scan::Incomplete,
        Some(b'(') => {}
        Some(_) => return Scan::NotImage,
    }
    let start = close + 2;
    let (destination, after) = if text[start..].starts_with('<') {
        match text[start..].find(['>', '\n']).map(|at| at + start) {
            None => return Scan::Incomplete,
            Some(end) if text.as_bytes()[end] == b'\n' => return Scan::NotImage,
            Some(end) => (start + 1..end, end + 1),
        }
    } else {
        match text[start..].find(|ch: char| ch.is_whitespace() || ch == ')') {
            None => return Scan::Incomplete,
            Some(end) => (start..start + end, start + end),
        }
    };
    match text[after..].find([')', '\n']).map(|at| at + after) {
        None => Scan::Incomplete,
        Some(end) if text.as_bytes()[end] == b'\n' => Scan::NotImage,
        Some(end) => Scan::Image(Image {
            len: end + 1,
            alt: 2..close,
            destination,
            tail: after..end,
        }),
    }
}

#[derive(Default)]
struct ImageScanner {
    held: String,
}

impl ImageScanner {
    fn push(
        &mut self,
        text: &str,
        end: bool,
        decide: &mut dyn FnMut(&str) -> Destination,
    ) -> String {
        self.held.push_str(text);
        let held = std::mem::take(&mut self.held);
        let mut out = String::with_capacity(held.len());
        let mut at = 0;
        while at < held.len() {
            let rest = &held[at..];
            let Some(start) = rest.find("![") else {
                let keep = usize::from(!end && rest.ends_with('!'));
                out.push_str(&rest[..rest.len() - keep]);
                at = held.len() - keep;
                break;
            };
            out.push_str(&rest[..start]);
            at += start;
            let rest = &held[at..];
            match scan_image(rest) {
                Scan::Image(image) => {
                    match decide(&rest[image.destination.clone()]) {
                        Destination::Keep => out.push_str(&rest[..image.len]),
                        Destination::Drop => {}
                        Destination::Replace(dest) => {
                            let dest = if dest.contains(char::is_whitespace) {
                                format!("<{dest}>")
                            } else {
                                dest
                            };
                            out.push_str(&format!(
                                "![{}]({dest}{})",
                                &rest[image.alt.clone()],
                                &rest[image.tail.clone()]
                            ));
                        }
                    }
                    at += image.len;
                }
                Scan::Incomplete if !end && rest.len() <= MAX_HELD_IMAGE => break,
                Scan::NotImage | Scan::Incomplete => {
                    out.push('!');
                    at += 1;
                }
            }
        }
        self.held = held[at..].to_string();
        out
    }
}

pub fn image_destinations(text: &str) -> Vec<String> {
    let mut found = Vec::new();
    ImageScanner::default().push(text, true, &mut |dest| {
        found.push(dest.to_string());
        Destination::Keep
    });
    found
}

pub fn page_media_images(text: &str) -> Vec<String> {
    let mut files: Vec<String> = Vec::new();
    for dest in image_destinations(text) {
        if let Some(file) = page_media_file(&dest)
            && !files.iter().any(|s| s == file)
        {
            files.push(file.to_string());
        }
    }
    files
}

pub fn to_local(text: &str, saved: &HashMap<String, PathBuf>) -> String {
    ImageScanner::default().push(text, true, &mut |dest| {
        page_media_file(dest)
            .and_then(|file| saved.get(file))
            .map_or(Destination::Keep, |p| {
                Destination::Replace(p.display().to_string())
            })
    })
}

#[derive(Default)]
pub struct ToPage {
    scanner: ImageScanner,
    existing: HashSet<String>,
    refused: Vec<String>,
}

#[derive(Default)]
pub struct PageReferences {
    scanner: ImageScanner,
}

impl PageReferences {
    pub fn push(&mut self, text: &str) -> String {
        self.step(text, false)
    }

    pub fn finish(&mut self) -> String {
        self.step("", true)
    }

    fn step(&mut self, text: &str, end: bool) -> String {
        self.scanner.push(text, end, &mut |dest| {
            reference_for_local(dest).map_or(Destination::Keep, Destination::Replace)
        })
    }
}

impl ToPage {
    pub fn new(existing: HashSet<String>) -> Self {
        Self {
            existing,
            ..Self::default()
        }
    }

    pub fn push(&mut self, text: &str) -> String {
        self.step(text, false)
    }

    pub fn finish(&mut self) -> String {
        self.step("", true)
    }

    pub fn refused(&self) -> &[String] {
        &self.refused
    }

    fn step(&mut self, text: &str, end: bool) -> String {
        let Self {
            scanner,
            existing,
            refused,
        } = self;
        scanner.push(text, end, &mut |dest| {
            if let Some(reference) = reference_for_local(dest) {
                Destination::Replace(reference)
            } else if local_file(dest) && !existing.contains(dest) {
                refused.push(dest.to_string());
                Destination::Drop
            } else {
                Destination::Keep
            }
        })
    }
}

pub fn to_page(text: &str, existing: HashSet<String>) -> (String, Vec<String>) {
    let mut writing = ToPage::new(existing);
    let mut out = writing.push(text);
    out.push_str(&writing.finish());
    (out, writing.refused)
}

pub fn refused_images_note(refused: &[String]) -> String {
    format!(
        "local images must be uploaded first with `xmatrix page upload <page> <file>`; insert the returned Markdown: {}",
        refused.join(", ")
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::SplitMix64;

    fn hash(ch: char) -> String {
        ch.to_string().repeat(64)
    }

    #[test]
    fn page_media_roundtrip_foreign_paths_and_refusals() {
        let image = format!("{}.png", hash('a'));
        let video = format!("{}.mp4", hash('b'));
        let page = format!(
            "# Notes\n\n![shot.png](xmatrix:page-media/{image} \"Before\") and `![x](xmatrix:page-media/{video})`\n\n![clip](xmatrix:page-media/{video})\n"
        );
        assert_eq!(page_media_images(&page), vec![image.clone(), video.clone()]);
        let local =
            PathBuf::from("/home/me/.config/xmatrix/attachment-cache/page-media").join(&image);
        let read = to_local(&page, &HashMap::from([(image.clone(), local.clone())]));
        assert!(read.contains(&format!("![shot.png]({} \"Before\")", local.display())));
        assert!(read.contains(&format!("![clip](xmatrix:page-media/{video})")));
        assert_eq!(to_page(&read, HashSet::new()), (page, Vec::new()));

        let webp = format!("{}.webp", hash('c'));
        let cross = format!(
            "![a](<C:\\Users\\Jo Ann\\.config\\xmatrix\\attachment-cache\\page-media\\{webp}>) ![b](file:///Users/jo/.config/xmatrix/attachment-cache/page-media/{webp})"
        );
        assert_eq!(
            to_page(&cross, HashSet::new()).0,
            format!("![a](xmatrix:page-media/{webp}) ![b](xmatrix:page-media/{webp})")
        );

        let mixed = "Before ![chart](/tmp/chart.png) ![me](~/me.jpg) ![d](C:\\x.png) ![r](./diagram.png) \
            ![f](file:///tmp/a.png) ![ok](https://example.com/a.png) ![data](data:image/png;base64,AA) [link](/tmp/x.txt) after";
        assert_eq!(
            to_page(mixed, HashSet::new()),
            (
                "Before      ![ok](https://example.com/a.png) ![data](data:image/png;base64,AA) [link](/tmp/x.txt) after".into(),
                vec!["/tmp/chart.png".into(), "~/me.jpg".into(), "C:\\x.png".into(), "./diagram.png".into(), "file:///tmp/a.png".into()]
            )
        );
        assert_eq!(
            to_page(
                "![r](./diagram.png)",
                HashSet::from(["./diagram.png".into()])
            ),
            ("![r](./diagram.png)".into(), Vec::new())
        );
    }

    #[test]
    fn streaming_to_page_holds_partial_images_across_arbitrary_splits() {
        let gif = format!("{}.gif", hash('d'));
        let text = format!(
            "one ![a](/x/attachment-cache/page-media/{gif}) two ![b](/tmp/b.png) three! ![c](https://e.com/c.png)"
        );
        let expected =
            format!("one ![a](xmatrix:page-media/{gif}) two  three! ![c](https://e.com/c.png)");

        let mut rng = SplitMix64::new(0x9a6e_0001);
        for trial in 0..24 {
            let mut writing = ToPage::default();
            let mut out = String::new();
            let mut rest = text.as_str();
            while !rest.is_empty() {
                let take = if trial < 6 {
                    trial + 1
                } else {
                    1 + rng.range(16)
                };
                let end = rest.char_indices().nth(take).map_or(rest.len(), |(i, _)| i);
                out.push_str(&writing.push(&rest[..end]));
                rest = &rest[end..];
            }
            out.push_str(&writing.finish());
            assert_eq!(out, expected, "trial {trial}");
            assert_eq!(writing.refused(), ["/tmp/b.png"]);
        }

        let mut writing = ToPage::default();
        assert_eq!(writing.push("words and ![an"), "words and ");
        assert_eq!(writing.push(" unfinished image"), "");
        assert_eq!(writing.finish(), "![an unfinished image");
    }
}
