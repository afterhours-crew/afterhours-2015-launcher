//! A killed WebView2 renderer can show a browser error page without writing a dump.
//! Probe the mounted launcher document, and record only changes in its availability.
use std::{sync::mpsc, time::Duration};
use tauri::{AppHandle, Manager};

const INTERVAL: Duration = Duration::from_secs(10);
const DEADLINE: Duration = Duration::from_secs(3);

#[derive(Default)]
struct Availability {
    misses: u8,
    unavailable: bool,
}

impl Availability {
    fn sample(&mut self, answered: Option<bool>) -> Option<&'static str> {
        match answered {
            Some(false) => {
                self.misses = self.misses.saturating_add(1);
                if self.misses >= 2 && !self.unavailable {
                    self.unavailable = true;
                    return Some("webview.unavailable");
                }
            }
            Some(true) => {
                self.misses = 0;
                if std::mem::take(&mut self.unavailable) {
                    return Some("webview.recovered");
                }
            }
            None => self.misses = 0,
        }
        None
    }
}

pub(crate) fn watch(app: AppHandle) {
    std::thread::spawn(move || {
        let mut availability = Availability::default();
        loop {
            std::thread::sleep(INTERVAL);
            let Some(window) = app.get_webview_window("main") else {
                break;
            };
            if window.is_visible().ok() != Some(true) || window.is_minimized().ok() != Some(false) {
                availability.sample(None);
                continue;
            }
            let (send, receive) = mpsc::channel();
            let dispatched = window.eval_with_callback(
                "Boolean(document.getElementById('app')?.firstElementChild)",
                move |result| {
                    let _ = send.send(result == "true");
                },
            );
            let answered = dispatched.is_ok() && receive.recv_timeout(DEADLINE) == Ok(true);
            if let Some(event) = availability.sample(Some(answered)) {
                super::stage(event, "launcher document");
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn two_visible_misses_report_one_outage_until_the_document_answers() {
        let mut view = Availability::default();
        for sample in [Some(false), None, Some(false), Some(true), Some(false)] {
            assert_eq!(view.sample(sample), None);
        }
        assert_eq!(view.sample(Some(false)), Some("webview.unavailable"));
        assert_eq!(view.sample(Some(false)), None);
        assert_eq!(view.sample(None), None);
        assert_eq!(view.sample(Some(true)), Some("webview.recovered"));
        assert_eq!(view.sample(Some(true)), None);
    }
}
