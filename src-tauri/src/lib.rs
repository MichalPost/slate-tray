mod commands;
mod models;
mod services;

use commands::{
    mod_commands::{
        build_editor_project_pak, check_bg3_running, check_mod_updates, delete_load_order_file,
        delete_mod_file, download_nxm_mod, export_order_to_text, export_order_to_zip, extract_mod,
        import_mod_from_file, import_order_from_zip, inspect_import_archive, inspect_import_pak,
        launch_game, launch_game_with_options, load_mods, open_game_folder, open_logs_folder,
        open_mod_folder, rename_load_order_file, scan_load_orders, scan_pak_conflicts,
    },
    profile_commands::{
        backup_mod_settings, copy_profile, create_profile, delete_profile, get_profiles,
        import_order_from_save, list_mod_settings_backups, load_load_order, parse_mod_settings,
        rename_profile, rename_save, restore_mod_settings_backup, save_load_order,
        write_mod_settings,
    },
    settings_commands::{
        auto_detect_paths, check_script_extender_installation, clear_app_cache,
        compute_file_sha256, delete_mod_crash_sanity_check, export_script_extender_config,
        fetch_script_extender_updates, get_app_config, get_app_version,
        get_default_load_order_path, get_executable_version, get_workshop_path,
        install_script_extender, open_file, open_folder, open_url, reveal_file, run_diagnostics,
        set_tray_minimize_preference, unwatch_mods_directory, update_launcher_preferences,
        validate_nexus_api_key, watch_mods_directory,
    },
};
use services::mod_watcher::ModWatcherState;
use tauri::{Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().manage(ModWatcherState::default());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            services::tray::show_and_focus_main_window(app);
            for arg in &argv {
                if arg.trim_matches('"').starts_with("nxm://") {
                    let _ = app.emit("nxm:deep-link", arg.trim_matches('"').to_string());
                }
            }
            if argv.len() > 1 {
                let _ = app.emit("single-instance:args", argv);
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build());

    builder
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let handle = app.handle().clone();

            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                let updater_config = app.config().plugins.0.get("updater");
                if has_valid_updater_config(updater_config) {
                    if let Err(err) = handle.plugin(tauri_plugin_updater::Builder::new().build()) {
                        let message = format!("初始化自动更新插件失败: {err}");
                        eprintln!("{message}");
                        write_startup_error_log(&message);
                    }
                }
            }

            let _ = services::tray::setup_tray(&handle);
            if let Some(main_window) = app.get_webview_window("main") {
                services::tray::attach_close_to_tray_guard(&main_window);
            }

            #[cfg(any(windows, target_os = "linux"))]
            {
                let _ = app.deep_link().register_all();
            }

            let deep_link_handle = handle.clone();
            app.deep_link().on_open_url(move |event| {
                services::tray::show_and_focus_main_window(&deep_link_handle);
                for url in event.urls() {
                    let raw = url.as_str().to_string();
                    if raw.starts_with("nxm://") {
                        let _ = deep_link_handle.emit("nxm:deep-link", raw);
                    }
                }
            });

            if std::env::args().any(|arg| arg == "--minimized")
                && let Some(main_window) = app.get_webview_window("main")
            {
                let _ = main_window.hide();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // mod
            load_mods,
            scan_pak_conflicts,
            check_bg3_running,
            build_editor_project_pak,
            open_mod_folder,
            open_game_folder,
            open_logs_folder,
            launch_game,
            launch_game_with_options,
            delete_mod_file,
            extract_mod,
            import_mod_from_file,
            inspect_import_archive,
            inspect_import_pak,
            export_order_to_zip,
            import_order_from_zip,
            export_order_to_text,
            download_nxm_mod,
            scan_load_orders,
            delete_load_order_file,
            rename_load_order_file,
            check_mod_updates,
            // profile
            get_profiles,
            create_profile,
            copy_profile,
            rename_profile,
            delete_profile,
            parse_mod_settings,
            write_mod_settings,
            backup_mod_settings,
            list_mod_settings_backups,
            restore_mod_settings_backup,
            save_load_order,
            load_load_order,
            import_order_from_save,
            rename_save,
            // settings & system services
            auto_detect_paths,
            open_url,
            open_folder,
            open_file,
            reveal_file,
            delete_mod_crash_sanity_check,
            update_launcher_preferences,
            get_app_version,
            get_app_config,
            get_default_load_order_path,
            get_workshop_path,
            get_executable_version,
            compute_file_sha256,
            watch_mods_directory,
            unwatch_mods_directory,
            clear_app_cache,
            check_script_extender_installation,
            install_script_extender,
            fetch_script_extender_updates,
            export_script_extender_config,
            run_diagnostics,
            validate_nexus_api_key,
            set_tray_minimize_preference,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            let message = format!("运行 Tauri 应用时出错: {err}");
            write_startup_error_log(&message);
            panic!("{message}");
        });
}

fn has_valid_updater_config(updater_config: Option<&serde_json::Value>) -> bool {
    let Some(obj) = updater_config.and_then(|v| v.as_object()) else {
        return false;
    };
    let has_pubkey = obj
        .get("pubkey")
        .and_then(|v| v.as_str())
        .is_some_and(|s| !s.trim().is_empty());
    let has_endpoint = obj
        .get("endpoints")
        .and_then(|v| v.as_array())
        .is_some_and(|arr| {
            arr.iter()
                .filter_map(|item| item.as_str())
                .any(|s| !s.trim().is_empty())
        });
    has_pubkey && has_endpoint
}

fn write_startup_error_log(error_message: &str) {
    use std::io::Write;
    eprintln!("{error_message}");
    let log_path = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .map(|base| base.join("BG3ModManager").join("startup-error.log"))
        .unwrap_or_else(|| std::env::temp_dir().join("BG3ModManager-startup-error.log"));
    if let Some(parent) = log_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
    {
        let _ = writeln!(file, "{error_message}");
    }
}

#[cfg(test)]
mod tests {
    use super::has_valid_updater_config;
    use serde_json::json;

    #[test]
    fn updater_config_requires_non_empty_pubkey_and_endpoints() {
        assert!(!has_valid_updater_config(None));
        assert!(!has_valid_updater_config(Some(&json!({}))));
        assert!(!has_valid_updater_config(Some(&json!({
            "pubkey": "   ",
            "endpoints": ["https://example.com/latest.json"]
        }))));
        assert!(!has_valid_updater_config(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ=",
            "endpoints": []
        }))));
        assert!(!has_valid_updater_config(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ=",
            "endpoints": ["  "]
        }))));
        assert!(has_valid_updater_config(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ=",
            "endpoints": ["https://github.com/MichalPost/slate-tray/releases/latest/download/latest.json"]
        }))));
    }
}
