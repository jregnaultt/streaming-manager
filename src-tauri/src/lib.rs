mod commands;
mod db;
mod models;

use db::{open_and_init, AppState};
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("No se pudo obtener carpeta de datos: {e}"))?;
            let db_path = data_dir.join("streaming_manager.db");
            let conn = open_and_init(&db_path)?;
            app.manage(AppState {
                db: Mutex::new(conn),
                db_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_dashboard_summary,
            commands::list_services,
            commands::save_service,
            commands::delete_service,
            commands::list_customers,
            commands::save_customer,
            commands::delete_customer,
            commands::list_provider_accounts,
            commands::save_provider_account,
            commands::delete_provider_account,
            commands::list_subscriptions,
            commands::save_subscription,
            commands::renew_subscription,
            commands::delete_subscription,
            commands::list_recharge_items,
            commands::save_recharge_item,
            commands::delete_recharge_item,
            commands::list_payment_methods,
            commands::save_payment_method,
            commands::delete_payment_method,
            commands::list_transactions,
            commands::add_transaction,
            commands::delete_transaction,
            commands::get_finance_summary,
            commands::get_settings,
            commands::update_settings,
            commands::get_db_path,
            commands::export_db_backup,
            commands::import_db_backup,
            commands::import_excel_data,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
