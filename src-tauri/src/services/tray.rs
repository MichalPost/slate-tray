use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};

static MINIMIZE_TO_TRAY: AtomicBool = AtomicBool::new(true);

pub fn set_minimize_to_tray(enabled: bool) {
    MINIMIZE_TO_TRAY.store(enabled, Ordering::Relaxed);
}

pub fn get_minimize_to_tray() -> bool {
    MINIMIZE_TO_TRAY.load(Ordering::Relaxed)
}

pub fn show_and_focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItemBuilder::with_id("tray_show", "显示主窗口").build(app)?;
    let deploy_item =
        MenuItemBuilder::with_id("tray_deploy", "立即部署当前顺序到游戏").build(app)?;
    let launch_dx11_item =
        MenuItemBuilder::with_id("tray_launch_dx11", "启动《博德之门 3》(DX11)").build(app)?;
    let launch_vulkan_item =
        MenuItemBuilder::with_id("tray_launch_vulkan", "启动《博德之门 3》(Vulkan)").build(app)?;
    let open_mods_item =
        MenuItemBuilder::with_id("tray_open_mods", "打开模组目录").build(app)?;
    let check_updates_item =
        MenuItemBuilder::with_id("tray_check_updates", "检查模组更新").build(app)?;
    let quit_item = MenuItemBuilder::with_id("tray_quit", "彻底退出管理器").build(app)?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;

    let menu = MenuBuilder::new(app)
        .items(&[
            &show_item,
            &sep1,
            &deploy_item,
            &launch_dx11_item,
            &launch_vulkan_item,
            &sep2,
            &open_mods_item,
            &check_updates_item,
            &sep3,
            &quit_item,
        ])
        .build()?;

    let mut tray_builder = TrayIconBuilder::with_id("bg3mm-tray")
        .tooltip("BG3模组管理器 v2.1")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_show" => {
                show_and_focus_main_window(app);
            }
            "tray_deploy" => {
                show_and_focus_main_window(app);
                let _ = app.emit("tray:action", "exportToGame");
            }
            "tray_launch_dx11" => {
                let _ = app.emit("tray:action", "launchGameDx11");
            }
            "tray_launch_vulkan" => {
                let _ = app.emit("tray:action", "launchGameVulkan");
            }
            "tray_open_mods" => {
                let _ = app.emit("tray:action", "openModsFolder");
            }
            "tray_check_updates" => {
                show_and_focus_main_window(app);
                let _ = app.emit("tray:action", "checkModUpdates");
            }
            "tray_quit" => {
                crate::services::sidecar::shutdown_sidecar();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false)
                    {
                        let _ = window.hide();
                    } else {
                        show_and_focus_main_window(app);
                    }
                }
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder.build(app)?;
    Ok(())
}

pub fn attach_close_to_tray_guard(window: &tauri::WebviewWindow) {
    let win = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            if get_minimize_to_tray() {
                api.prevent_close();
                let _ = win.hide();
            } else {
                crate::services::sidecar::shutdown_sidecar();
            }
        }
    });
}
