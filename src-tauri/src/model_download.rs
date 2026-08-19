//! On-demand download of the local GGUF fallback model into app data.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use reqwest::blocking::Client;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

pub const MODEL_FILE: &str = "Qwen2.5-1.5B-Instruct-Q4_K_M.gguf";
pub const EXPECTED_BYTES: u64 = 986_048_768;
const MODEL_URL: &str =
  "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf";

pub struct ModelDownloadState {
  active: Mutex<bool>,
}

impl ModelDownloadState {
  pub fn new() -> Self {
    Self {
      active: Mutex::new(false),
    }
  }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ModelDownloadProgressPayload {
  downloaded: u64,
  total: u64,
}

pub fn model_dir(app: &AppHandle) -> Result<PathBuf, String> {
  app
    .path()
    .resolve("models", tauri::path::BaseDirectory::AppData)
    .map_err(|e| format!("App data path failed: {e}"))
}

pub fn model_file_path(app: &AppHandle) -> Result<PathBuf, String> {
  Ok(model_dir(app)?.join(MODEL_FILE))
}

fn dev_model_path() -> PathBuf {
  PathBuf::from(env!("CARGO_MANIFEST_DIR"))
    .join("resources")
    .join("models")
    .join(MODEL_FILE)
}

fn valid_model_file(path: &Path) -> bool {
  fs::metadata(path)
    .map(|m| m.is_file() && m.len() == EXPECTED_BYTES)
    .unwrap_or(false)
}

/// Resolved path when a complete model file exists (app data or dev tree).
pub fn local_model_path(app: &AppHandle) -> Option<PathBuf> {
  if let Ok(path) = model_file_path(app) {
    if valid_model_file(&path) {
      return Some(path);
    }
  }

  let dev = dev_model_path();
  if valid_model_file(&dev) {
    return Some(dev);
  }

  None
}

fn emit_progress(app: &AppHandle, downloaded: u64, total: u64) {
  let _ = app.emit(
    "llm-model-download-progress",
    ModelDownloadProgressPayload { downloaded, total },
  );
}

fn download_to(app: &AppHandle, dest: &Path) -> Result<(), String> {
  if let Some(parent) = dest.parent() {
    fs::create_dir_all(parent).map_err(|e| format!("Could not create model folder: {e}"))?;
  }

  let client = Client::builder()
    .user_agent("uebrig/1.0")
    .build()
    .map_err(|e| format!("HTTP client failed: {e}"))?;

  let response = client
    .get(MODEL_URL)
    .send()
    .map_err(|e| format!("Model download failed: {e}"))?;

  if !response.status().is_success() {
    return Err(format!(
      "Model download failed: HTTP {}",
      response.status()
    ));
  }

  let total = response.content_length().unwrap_or(EXPECTED_BYTES);
  let tmp = dest.with_extension("gguf.partial");
  if tmp.exists() {
    let _ = fs::remove_file(&tmp);
  }

  let mut reader = response;
  let mut file = File::create(&tmp).map_err(|e| format!("Could not write model file: {e}"))?;
  let mut downloaded = 0u64;
  let mut buf = [0u8; 256 * 1024];

  emit_progress(app, 0, total);

  loop {
    let read = reader
      .read(&mut buf)
      .map_err(|e| format!("Model download interrupted: {e}"))?;
    if read == 0 {
      break;
    }
    file.write_all(&buf[..read])
      .map_err(|e| format!("Could not write model file: {e}"))?;
    downloaded += read as u64;
    emit_progress(app, downloaded, total);
  }

  file.sync_all()
    .map_err(|e| format!("Could not finalize model file: {e}"))?;
  drop(file);

  let size = fs::metadata(&tmp)
    .map_err(|e| format!("Could not verify model file: {e}"))?
    .len();
  if size != EXPECTED_BYTES {
    let _ = fs::remove_file(&tmp);
    return Err(format!(
      "Downloaded model size {size} does not match expected {EXPECTED_BYTES}"
    ));
  }

  fs::rename(&tmp, dest).map_err(|e| format!("Could not save model file: {e}"))?;
  emit_progress(app, EXPECTED_BYTES, EXPECTED_BYTES);
  Ok(())
}

#[tauri::command]
pub async fn download_llm_model(
  app: AppHandle,
  state: State<'_, ModelDownloadState>,
) -> Result<(), String> {
  if local_model_path(&app).is_some() {
    return Ok(());
  }

  {
    let mut active = state
      .active
      .lock()
      .map_err(|_| "Model download state lock poisoned".to_string())?;
    if *active {
      return Err("A model download is already in progress".into());
    }
    *active = true;
  }

  let result = tauri::async_runtime::spawn_blocking({
    let app = app.clone();
    move || {
      let dest = model_file_path(&app)?;
      download_to(&app, &dest)
    }
  })
  .await
  .map_err(|e| format!("Model download worker failed: {e}"))?;

  {
    let mut active = state
      .active
      .lock()
      .map_err(|_| "Model download state lock poisoned".to_string())?;
    *active = false;
  }

  result
}
