//! The fixed, hard-coded catalog of streaming services.
//!
//! Keeping the catalog in one place means a tile can never open an arbitrary URL:
//! the command layer only accepts these IDs.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AppEntry {
    pub id: &'static str,
    pub name: &'static str,
    pub url: &'static str,
}

pub const APPS: &[AppEntry] = &[
    AppEntry {
        id: "netflix",
        name: "Netflix",
        url: "https://www.netflix.com",
    },
    AppEntry {
        id: "primevideo",
        name: "Prime Video",
        url: "https://www.primevideo.com",
    },
    AppEntry {
        id: "jiohotstar",
        name: "JioHotstar",
        url: "https://www.jiohotstar.com",
    },
    AppEntry {
        id: "zee5",
        name: "ZEE5",
        url: "https://www.zee5.com",
    },
    AppEntry {
        id: "youtube",
        name: "YouTube",
        url: "https://www.youtube.com",
    },
];

pub fn find(id: &str) -> Option<&'static AppEntry> {
    APPS.iter().find(|app| app.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn catalog_has_the_five_expected_services() {
        let names: Vec<&str> = APPS.iter().map(|app| app.name).collect();
        assert_eq!(
            names,
            vec!["Netflix", "Prime Video", "JioHotstar", "ZEE5", "YouTube"]
        );
    }

    #[test]
    fn ids_are_unique_and_urls_are_official_https() {
        let mut ids = HashSet::new();
        for app in APPS {
            assert!(ids.insert(app.id), "duplicate id: {}", app.id);
            assert!(
                app.url.starts_with("https://"),
                "{} must use https",
                app.name
            );
            assert!(
                app.url.ends_with(".com") || app.url.ends_with(".com/"),
                "{} has an unexpected host: {}",
                app.name,
                app.url
            );
        }
        assert_eq!(ids.len(), 5);
    }

    #[test]
    fn lookup_is_strict() {
        assert_eq!(find("netflix").unwrap().url, "https://www.netflix.com");
        assert!(find("Netflix").is_none());
        assert!(find("").is_none());
        assert!(find("https://evil.example").is_none());
    }
}
