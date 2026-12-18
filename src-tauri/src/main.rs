#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // WebKitGTK's DMA-BUF renderer can fail before the window appears on some
    // Wayland/GPU combinations. The shared-memory fallback is more than enough
    // for this lightweight UI. Keep an explicit user override intact.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    zeroos_lib::run()
}
