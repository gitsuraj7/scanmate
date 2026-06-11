#![deny(clippy::all)]

#[macro_use]
extern crate napi_derive;

use napi::bindgen_prelude::*;
use std::collections::HashMap;
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;

#[napi(object)]
pub struct ScannedFile {
  pub path: String,
  pub size: i64,
  pub ext: String,
}

#[napi(object)]
pub struct ScanProgress {
  pub files_scanned: u64,
  pub folders_scanned: u64,
  pub total_size: u64,
  pub message: String,
}

#[napi]
pub fn scan_mft(drive_letter: String) -> Result<Vec<ScannedFile>> {
  let drive = drive_letter.trim_end_matches(':').to_uppercase();
  let volume_path = format!("\\\\.\\{}:", drive);

  let mut file = File::open(&volume_path)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to open volume {} (requires Administrator privileges): {}", volume_path, e)))?;

  let mut reader = BufReader::new(&mut file);

  let ntfs = ntfs::Ntfs::new(&mut reader)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to parse NTFS: {}", e)))?;

  let root_dir = ntfs.root_directory(&mut reader)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to get root directory: {}", e)))?;

  let mut results = Vec::new();
  let mut path_cache: HashMap<u64, String> = HashMap::new();
  path_cache.insert(root_dir.mft_index(), format!("{}:\\", drive));

  collect_files_recursive(&ntfs, &mut reader, &root_dir, &mut path_cache, &mut results, 0)?;

  Ok(results)
}

fn collect_files_recursive(
  ntfs: &ntfs::Ntfs,
  reader: &mut BufReader<&mut File>,
  dir: &ntfs::Directory,
  path_cache: &mut HashMap<u64, String>,
  results: &mut Vec<ScannedFile>,
  depth: usize,
) -> Result<()> {
  if depth > 1000 {
    return Ok(());
  }

  let current_path = path_cache.get(&dir.mft_index())
    .cloned()
    .unwrap_or_else(|| format!("{}:\\", dir.mft_index()));

  for entry in dir.entries() {
    match entry {
      Ok(entry) => {
        let file_name = entry.name();
        if file_name == "." || file_name == ".." {
          continue;
        }

        let full_path = if current_path.ends_with('\\') {
          format!("{}{}", current_path, file_name)
        } else {
          format!("{}\\{}", current_path, file_name)
        };

        let ext = Path::new(&file_name)
          .extension()
          .and_then(|s| s.to_str())
          .unwrap_or("")
          .to_lowercase();

        if let Some(size) = entry.size() {
          results.push(ScannedFile {
            path: full_path.clone(),
            size: size as i64,
            ext: if ext.is_empty() { "unknown".to_string() } else { format!(".{}", ext) },
          });
        }

        if entry.is_directory() {
          if let Ok(sub_dir) = entry.as_directory(ntfs, reader) {
            path_cache.insert(sub_dir.mft_index(), full_path);
            collect_files_recursive(ntfs, reader, &sub_dir, path_cache, results, depth + 1)?;
          }
        }
      }
      Err(_) => continue,
    }
  }

  Ok(())
}

#[napi]
pub fn scan_mft_streaming(drive_letter: String, max_files: u32) -> Result<Vec<ScannedFile>> {
  let drive = drive_letter.trim_end_matches(':').to_uppercase();
  let volume_path = format!("\\\\.\\{}:", drive);

  let mut file = File::open(&volume_path)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to open volume {} (requires Administrator privileges): {}", volume_path, e)))?;

  let mut reader = BufReader::new(&mut file);

  let ntfs = ntfs::Ntfs::new(&mut reader)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to parse NTFS: {}", e)))?;

  let root_dir = ntfs.root_directory(&mut reader)
    .map_err(|e| Error::new(Status::GenericFailure, format!("Failed to get root directory: {}", e)))?;

  let mut results = Vec::with_capacity(max_files as usize);
  let mut path_cache: HashMap<u64, String> = HashMap::new();
  path_cache.insert(root_dir.mft_index(), format!("{}:\\", drive));

  collect_files_recursive_limited(&ntfs, &mut reader, &root_dir, &mut path_cache, &mut results, 0, max_files)?;

  Ok(results)
}

fn collect_files_recursive_limited(
  ntfs: &ntfs::Ntfs,
  reader: &mut BufReader<&mut File>,
  dir: &ntfs::Directory,
  path_cache: &mut HashMap<u64, String>,
  results: &mut Vec<ScannedFile>,
  depth: usize,
  max_files: u32,
) -> Result<()> {
  if depth > 1000 || results.len() >= max_files as usize {
    return Ok(());
  }

  let current_path = path_cache.get(&dir.mft_index())
    .cloned()
    .unwrap_or_else(|| format!("{}:\\", dir.mft_index()));

  for entry in dir.entries() {
    if results.len() >= max_files as usize {
      break;
    }

    match entry {
      Ok(entry) => {
        let file_name = entry.name();
        if file_name == "." || file_name == ".." {
          continue;
        }

        let full_path = if current_path.ends_with('\\') {
          format!("{}{}", current_path, file_name)
        } else {
          format!("{}\\{}", current_path, file_name)
        };

        let ext = Path::new(&file_name)
          .extension()
          .and_then(|s| s.to_str())
          .unwrap_or("")
          .to_lowercase();

        if let Some(size) = entry.size() {
          results.push(ScannedFile {
            path: full_path.clone(),
            size: size as i64,
            ext: if ext.is_empty() { "unknown".to_string() } else { format!(".{}", ext) },
          });
        }

        if entry.is_directory() {
          if let Ok(sub_dir) = entry.as_directory(ntfs, reader) {
            path_cache.insert(sub_dir.mft_index(), full_path);
            collect_files_recursive_limited(ntfs, reader, &sub_dir, path_cache, results, depth + 1, max_files)?;
          }
        }
      }
      Err(_) => continue,
    }
  }

  Ok(())
}