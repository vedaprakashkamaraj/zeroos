//! ZeroOS backend: five streaming services, two preferences, signed updates.

pub mod apps;
pub mod config;
pub mod launch;
mod updates;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

use launch::SystemOpener;

pub struct AppState {
    settings: Mutex<config::Settings>,
    settings_path: PathBuf,
    update_busy: AtomicBool,
    notified_version: Mutex<Option<String>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SettingsPayload {
    settings: config::Settings,
    version: String,
    /// The OS is the source of truth for whether autostart is actually active.
    autostart: bool,
}

fn settings_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(dir) = std::env::var("ZEROOS_CONFIG_DIR") {
        if !dir.trim().is_empty() {
            return Ok(PathBuf::from(dir));
        }
    }
    app.path()
        .app_config_dir()
        .map_err(|error| format!("Could not find the settings folder: {error}"))
}

fn lock_settings(state: &AppState) -> std::sync::MutexGuard<'_, config::Settings> {
    state
        .settings
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn current_settings(state: &AppState) -> config::Settings {
    *lock_settings(state)
}

fn payload(app: &AppHandle, state: &AppState) -> SettingsPayload {
    let settings = current_settings(state);
    let autostart = app
        .autolaunch()
        .is_enabled()
        .unwrap_or(settings.launch_at_startup);
    SettingsPayload {
        settings,
        version: app.package_info().version.to_string(),
        autostart,
    }
}

fn persist(app: &AppHandle, state: &AppState, settings: config::Settings) -> Result<(), String> {
    config::save(
        state.settings_path.parent().unwrap_or(&state.settings_path),
        &settings,
    )?;
    *lock_settings(state) = settings;
    let _ = app.emit("zeroos:settings-changed", payload(app, state));
    Ok(())
}

#[tauri::command]
fn get_settings(app: AppHandle, state: State<'_, AppState>) -> SettingsPayload {
    payload(&app, &state)
}

#[tauri::command]
fn set_start_fullscreen(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<SettingsPayload, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window is not available".to_string())?;
    window
        .set_fullscreen(enabled)
        .map_err(|error| format!("Could not change full-screen mode: {error}"))?;

    let mut settings = current_settings(&state);
    settings.start_fullscreen = enabled;
    persist(&app, &state, settings)?;
    let _ = app.emit("zeroos:fullscreen-changed", enabled);
    Ok(payload(&app, &state))
}

#[tauri::command]
fn set_launch_at_startup(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<SettingsPayload, String> {
    let manager = app.autolaunch();
    let result = if enabled {
        manager.enable()
    } else {
        manager.disable()
    };
    result.map_err(|error| format!("Could not change launch-at-startup: {error}"))?;

    let mut settings = current_settings(&state);
    settings.launch_at_startup = enabled;
    persist(&app, &state, settings)?;
    Ok(payload(&app, &state))
}

#[tauri::command]
fn launch_app(app_id: String) -> Result<String, String> {
    launch::launch_with(&SystemOpener, &app_id)
}

#[tauri::command]
async fn check_for_update(app: AppHandle) -> Result<Option<updates::UpdateInfo>, String> {
    updates::check(&app).await
}

#[tauri::command]
async fn install_update(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    if state.update_busy.swap(true, Ordering::SeqCst) {
        return Err("An update is already downloading.".to_string());
    }
    let result = updates::install(&app).await;
    state.update_busy.store(false, Ordering::SeqCst);
    result
}

#[tauri::command]
fn restart_app(app: AppHandle) {
    app.restart();
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn apply_startup_preferences(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let dir = settings_dir(app).unwrap_or_else(|_| PathBuf::from("."));
    let mut settings = config::load(&dir);
    let path = config::path_in(&dir);

    // Reconcile with the OS. If autostart was removed externally, reflect that.
    if let Ok(actual) = app.autolaunch().is_enabled() {
        if actual != settings.launch_at_startup {
            settings.launch_at_startup = actual;
            let _ = config::save(&dir, &settings);
        }
    }

    let window = app
        .get_webview_window("main")
        .ok_or("Main window missing from configuration")?;

    window.set_fullscreen(settings.start_fullscreen)?;
    window.show()?;
    window.set_focus()?;

    app.manage(AppState {
        settings: Mutex::new(settings),
        settings_path: path,
        update_busy: AtomicBool::new(false),
        notified_version: Mutex::new(None),
    });

    updates::spawn_auto_check(app.clone());
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // Must be first: a second launch focuses the existing window.
    builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));

    builder
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            apply_startup_preferences(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                if let Ok(fullscreen) = window.is_fullscreen() {
                    let state = window.state::<AppState>();
                    let mut settings = lock_settings(&state);
                    if settings.start_fullscreen != fullscreen {
                        settings.start_fullscreen = fullscreen;
                        let path = state.settings_path.clone();
                        if let Some(dir) = path.parent() {
                            let _ = config::save(dir, &settings);
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_start_fullscreen,
            set_launch_at_startup,
            launch_app,
            check_for_update,
            install_update,
            restart_app,
            quit_app
        ])
        .build(tauri::generate_context!())
        .expect("error while building ZeroOS")
        .run(|app, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }

            #[cfg(not(target_os = "macos"))]
            {
                let _ = (app, event);
            }
        });
}
