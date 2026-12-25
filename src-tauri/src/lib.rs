mod commands;
mod models;
mod services;

use commands::{
    mod_commands::{
        check_mod_updates, delete_load_order_file, delete_mod_file, export_order_to_text,
        build_editor_project_pak, export_order_to_zip, extract_mod, import_mod_from_file, import_order_from_zip, inspect_import_archive, inspect_import_pak, launch_game,
        launch_game_with_options, load_mods, open_game_folder, open_logs_folder, open_mod_folder,
        rename_load_order_file, scan_load_orders,
    },
    profile_commands::{
        backup_mod_settings, copy_profile, create_profile, delete_profile, get_profiles, import_order_from_save,
        load_load_order, parse_mod_settings, list_mod_settings_backups, rename_profile,
        restore_mod_settings_backup, save_load_order, rename_save, write_mod_settings,
    },
    settings_commands::{
        auto_detect_paths, check_script_extender_installation, clear_app_cache,
        export_script_extender_config, fetch_script_extender_updates, get_app_version, get_default_load_order_path,
        get_app_config, get_executable_version,
        get_workshop_path,
        install_script_extender, open_file, open_folder, open_url, run_diagnostics,
        reveal_file, delete_mod_crash_sanity_check, update_launcher_preferences,
    },
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            // mod
            load_mods,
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
            // settings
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
            clear_app_cache,
            check_script_extender_installation,
            install_script_extender,
            fetch_script_extender_updates,
            export_script_extender_config,
            run_diagnostics,
        ])
        .run(tauri::generate_context!())
        .expect("运行 Tauri 应用时出错");
}
