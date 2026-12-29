use tauri_plugin_dialog::DialogExt;

#[tauri::command]
async fn save_export_json(
  app: tauri::AppHandle,
  default_name: String,
  content: String,
) -> Result<Option<String>, String> {
  let (tx, rx) = std::sync::mpsc::channel();
  app
    .dialog()
    .file()
    .set_title("Save Catalog-Ya Backup")
    .set_file_name(&default_name)
    .add_filter("Catalog-Ya JSON Backup", &["json"])
    .save_file(move |file_path| {
      let _ = tx.send(file_path);
    });

  let picked = tauri::async_runtime::spawn_blocking(move || rx.recv())
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;

  let Some(file_path) = picked else {
    return Ok(None);
  };

  let path = file_path
    .into_path()
    .map_err(|e| format!("Invalid destination path: {e}"))?;

  std::fs::write(&path, content.as_bytes())
    .map_err(|e| format!("Failed to write backup file: {e}"))?;

  Ok(Some(path.display().to_string()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![save_export_json])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
