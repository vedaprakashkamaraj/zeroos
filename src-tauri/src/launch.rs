//! Opening an app URL through the operating system's default handler.
//!
//! The opener is abstracted behind a tiny trait so the allow-list and error
//! paths can be tested without launching a real browser.

use crate::apps;

pub trait UrlOpener {
    fn open(&self, url: &str) -> Result<(), String>;
}

pub struct SystemOpener;

impl UrlOpener for SystemOpener {
    fn open(&self, url: &str) -> Result<(), String> {
        // `that_detached` returns immediately; it does not wait for the browser
        // (or a native streaming app) to exit.
        open::that_detached(url).map_err(|error| error.to_string())
    }
}

/// Validate the app ID, then hand the fixed official URL to the OS.
/// Returns the human-readable service name on success.
pub fn launch_with(opener: &dyn UrlOpener, app_id: &str) -> Result<String, String> {
    let app = apps::find(app_id).ok_or_else(|| format!("Unknown application: {app_id}"))?;
    opener
        .open(app.url)
        .map_err(|error| format!("Could not open {}: {error}", app.name))?;
    Ok(app.name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    struct MockOpener {
        opened: Mutex<Vec<String>>,
        error: Option<String>,
    }

    impl MockOpener {
        fn ok() -> Self {
            Self {
                opened: Mutex::new(Vec::new()),
                error: None,
            }
        }

        fn failing() -> Self {
            Self {
                opened: Mutex::new(Vec::new()),
                error: Some("no browser".into()),
            }
        }

        fn opened(&self) -> Vec<String> {
            self.opened.lock().unwrap().clone()
        }
    }

    impl UrlOpener for MockOpener {
        fn open(&self, url: &str) -> Result<(), String> {
            self.opened.lock().unwrap().push(url.to_string());
            match &self.error {
                Some(error) => Err(error.clone()),
                None => Ok(()),
            }
        }
    }

    #[test]
    fn opens_the_exact_official_url_for_each_service() {
        let cases = [
            ("netflix", "https://www.netflix.com"),
            ("primevideo", "https://www.primevideo.com"),
            ("jiohotstar", "https://www.jiohotstar.com"),
            ("zee5", "https://www.zee5.com"),
            ("youtube", "https://www.youtube.com"),
        ];

        for (id, expected_url) in cases {
            let opener = MockOpener::ok();
            let name = launch_with(&opener, id).unwrap();
            assert!(!name.is_empty());
            assert_eq!(opener.opened(), vec![expected_url.to_string()]);
        }
    }

    #[test]
    fn rejects_unknown_ids_without_calling_the_opener() {
        let opener = MockOpener::ok();
        let error = launch_with(&opener, "not-a-service").unwrap_err();
        assert!(error.contains("Unknown application"));
        assert!(opener.opened().is_empty());
    }

    #[test]
    fn surfaces_opener_errors_with_the_service_name() {
        let opener = MockOpener::failing();
        let error = launch_with(&opener, "youtube").unwrap_err();
        assert!(error.contains("YouTube"));
        assert!(error.contains("no browser"));
        assert_eq!(opener.opened(), vec!["https://www.youtube.com"]);
    }
}
