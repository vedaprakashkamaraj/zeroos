//! Two preferences, stored as a tiny JSON file in the user's config directory.
//!
//! The file is deliberately outside the install directory: OS installers and
//! the auto-updater can replace the app without touching these settings.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const SETTINGS_FILE: &str = "settings.json";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// Start (and remember) the full-screen TV experience.
    pub start_fullscreen: bool,
    /// Ask the OS to launch ZeroOS when the user logs in.
    pub launch_at_startup: bool,
}

impl Default for Settings {
    fn default() -> Self {
        // A full-screen first run is the entire point of ZeroOS.
        Self {
            start_fullscreen: true,
            launch_at_startup: false,
        }
    }
}

pub fn path_in(dir: &Path) -> PathBuf {
    dir.join(SETTINGS_FILE)
}

/// Missing, unreadable, or corrupt files fall back to defaults instead of
/// blocking startup. Unknown JSON fields are ignored for forward compatibility.
pub fn load(dir: &Path) -> Settings {
    load_from(&path_in(dir))
}

pub fn load_from(path: &Path) -> Settings {
    fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// Write via a temporary file, then rename. On Windows, rename-over-existing is
/// unavailable, so fall back to remove + rename.
pub fn save(dir: &Path, settings: &Settings) -> Result<(), String> {
    save_to(&path_in(dir), settings)
}

fn save_to(path: &Path, settings: &Settings) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "Settings path has no parent directory".to_string())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("Could not create settings folder: {error}"))?;

    let bytes = serde_json::to_vec_pretty(settings)
        .map_err(|error| format!("Could not serialize settings: {error}"))?;
    let temp = path.with_extension(format!("json.tmp-{}", std::process::id()));

    fs::write(&temp, bytes).map_err(|error| format!("Could not write settings: {error}"))?;

    match fs::rename(&temp, path) {
        Ok(()) => Ok(()),
        Err(rename_error) => {
            // Windows cannot atomically replace an existing file with rename.
            if cfg!(windows) {
                let _ = fs::remove_file(path);
                fs::rename(&temp, path)
                    .map_err(|error| format!("Could not replace settings: {error}"))
            } else {
                let _ = fs::remove_file(&temp);
                Err(format!("Could not replace settings: {rename_error}"))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(label: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("zeroos-test-{label}-{}-{stamp}", std::process::id()))
    }

    #[test]
    fn defaults_are_elder_friendly() {
        let settings = Settings::default();
        assert!(settings.start_fullscreen);
        assert!(!settings.launch_at_startup);
    }

    #[test]
    fn round_trips_and_leaves_no_temp_files() {
        let dir = temp_dir("roundtrip");
        let settings = Settings {
            start_fullscreen: false,
            launch_at_startup: true,
        };
        save(&dir, &settings).unwrap();
        assert_eq!(load(&dir), settings);

        let leftovers: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().contains(".tmp-"))
            .collect();
        assert!(leftovers.is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn missing_or_corrupt_files_use_defaults() {
        let dir = temp_dir("corrupt");
        assert_eq!(load(&dir), Settings::default());

        fs::create_dir_all(&dir).unwrap();
        fs::write(path_in(&dir), b"{this is not json").unwrap();
        assert_eq!(load(&dir), Settings::default());

        // Partial files keep sensible defaults for omitted fields.
        fs::write(path_in(&dir), br#"{"startFullscreen":false}"#).unwrap();
        let settings = load(&dir);
        assert!(!settings.start_fullscreen);
        assert!(!settings.launch_at_startup);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn ignores_unknown_fields_from_newer_versions() {
        let path = temp_dir("unknown").join(SETTINGS_FILE);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(
            &path,
            br#"{"startFullscreen":true,"launchAtStartup":true,"futureOption":"x"}"#,
        )
        .unwrap();
        let settings = load_from(&path);
        assert!(settings.start_fullscreen);
        assert!(settings.launch_at_startup);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn save_error_is_reported_not_panicked() {
        // A regular file used as the parent directory cannot be created.
        let dir = temp_dir("not-a-dir");
        fs::create_dir_all(dir.parent().unwrap()).unwrap();
        fs::write(&dir, b"x").unwrap();
        assert!(save(&dir, &Settings::default()).is_err());
        let _ = fs::remove_file(dir);
    }
}
