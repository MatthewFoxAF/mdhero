use std::fs;
use std::path::Path;

#[tauri::command]
pub fn read_markdown_file(path: String) -> Result<String, String> {
    let p = Path::new(&path);

    if !p.exists() {
        return Err(format!("File not found: {}", path));
    }

    if !p.is_file() {
        return Err(format!("Not a file: {}", path));
    }

    fs::read_to_string(p).map_err(|e| format!("Failed to read file: {}", e))
}

#[tauri::command]
pub fn write_markdown_file(path: String, content: String) -> Result<(), String> {
    let p = Path::new(&path);

    if p.exists() && !p.is_file() {
        return Err(format!("Not a file: {}", path));
    }

    fs::write(p, content).map_err(|e| format!("Failed to write file: {}", e))
}

#[tauri::command]
pub fn list_claude_plans() -> Result<Vec<PlanFile>, String> {
    let home = std::env::var("HOME").map_err(|_| "Cannot determine home directory".to_string())?;
    let plans_dir = Path::new(&home).join(".claude").join("plans");

    if !plans_dir.exists() {
        return Ok(Vec::new());
    }

    let mut plans: Vec<PlanFile> = Vec::new();

    let entries = fs::read_dir(&plans_dir).map_err(|e| format!("Failed to read plans directory: {}", e))?;

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension() {
                if ext == "md" || ext == "markdown" {
                    let name = path.file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();
                    let modified = entry.metadata()
                        .ok()
                        .and_then(|m| m.modified().ok())
                        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|d| d.as_millis() as u64)
                        .unwrap_or(0);
                    plans.push(PlanFile {
                        name,
                        path: path.to_string_lossy().to_string(),
                        modified,
                    });
                }
            }
        }
    }

    // Sort by most recent first
    plans.sort_by(|a, b| b.modified.cmp(&a.modified));

    Ok(plans)
}

#[derive(serde::Serialize)]
pub struct PlanFile {
    pub name: String,
    pub path: String,
    pub modified: u64,
}

#[tauri::command]
pub fn list_folder_md_files(folder: String, max_depth: Option<u32>) -> Result<Vec<MdFile>, String> {
    let root = Path::new(&folder);
    if !root.exists() || !root.is_dir() {
        return Ok(Vec::new());
    }

    let depth_limit = max_depth.unwrap_or(3);
    let mut files: Vec<MdFile> = Vec::new();
    collect_md_files(root, root, depth_limit, 0, &mut files);

    // Sort by most recent first
    files.sort_by(|a, b| b.modified.cmp(&a.modified));

    // Cap at 50 files to keep UI fast
    files.truncate(50);

    Ok(files)
}

fn collect_md_files(root: &Path, dir: &Path, max_depth: u32, current_depth: u32, files: &mut Vec<MdFile>) {
    if current_depth > max_depth {
        return;
    }

    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        let path = entry.path();

        // Skip hidden directories/files
        if let Some(name) = path.file_name() {
            if name.to_string_lossy().starts_with('.') {
                continue;
            }
        }

        // Skip common non-content directories
        if path.is_dir() {
            if let Some(name) = path.file_name() {
                let n = name.to_string_lossy();
                if matches!(n.as_ref(), "node_modules" | "target" | "dist" | "build" | ".git" | "__pycache__" | "vendor") {
                    continue;
                }
            }
            collect_md_files(root, &path, max_depth, current_depth + 1, files);
            continue;
        }

        if path.is_file() {
            if let Some(ext) = path.extension() {
                if ext == "md" || ext == "markdown" || ext == "mdown" || ext == "mkd" {
                    let name = path.file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();

                    // Relative path from the root folder
                    let rel_path = path.strip_prefix(root)
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_default();

                    let modified = entry.metadata()
                        .ok()
                        .and_then(|m| m.modified().ok())
                        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                        .map(|d| d.as_millis() as u64)
                        .unwrap_or(0);

                    files.push(MdFile {
                        name,
                        path: path.to_string_lossy().to_string(),
                        rel_path,
                        modified,
                    });
                }
            }
        }
    }
}

#[derive(serde::Serialize)]
pub struct MdFile {
    pub name: String,
    pub path: String,
    pub rel_path: String,
    pub modified: u64,
}

#[derive(serde::Serialize)]
pub struct TreeNode {
    pub name: String,
    pub path: String,
    pub kind: &'static str, // "dir" | "file"
    pub modified: u64,
    pub children: Vec<TreeNode>,
}

#[derive(serde::Serialize)]
pub struct FolderTree {
    pub root: TreeNode,
    pub truncated: bool,
    pub node_count: u32,
}

const TREE_NODE_CAP: u32 = 5000;

#[tauri::command]
pub fn list_folder_tree(folder: String, max_depth: Option<u32>) -> Result<FolderTree, String> {
    let root = Path::new(&folder);
    if !root.exists() {
        return Err(format!("Folder not found: {}", folder));
    }
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", folder));
    }

    let depth_limit = max_depth.unwrap_or(8);
    let mut count: u32 = 0;
    let mut truncated = false;

    let root_name = root
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| folder.clone());

    let root_modified = fs::metadata(root)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let children = build_tree_children(root, depth_limit, 0, &mut count, &mut truncated);

    Ok(FolderTree {
        root: TreeNode {
            name: root_name,
            path: folder,
            kind: "dir",
            modified: root_modified,
            children,
        },
        truncated,
        node_count: count,
    })
}

fn build_tree_children(
    dir: &Path,
    max_depth: u32,
    current_depth: u32,
    count: &mut u32,
    truncated: &mut bool,
) -> Vec<TreeNode> {
    if current_depth >= max_depth || *truncated {
        return Vec::new();
    }

    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return Vec::new(),
    };

    let mut dirs: Vec<TreeNode> = Vec::new();
    let mut files: Vec<TreeNode> = Vec::new();

    for entry in entries.flatten() {
        if *truncated {
            break;
        }
        let path = entry.path();

        // Skip hidden entries (Unix-style dotfiles) and known noise dirs
        if let Some(name) = path.file_name() {
            let n = name.to_string_lossy();
            if n.starts_with('.') {
                continue;
            }
            if path.is_dir()
                && matches!(
                    n.as_ref(),
                    "node_modules"
                        | "target"
                        | "dist"
                        | "build"
                        | "__pycache__"
                        | "vendor"
                )
            {
                continue;
            }
        }

        let modified = entry
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();

        if path.is_dir() {
            *count += 1;
            if *count > TREE_NODE_CAP {
                *truncated = true;
                break;
            }
            let children = build_tree_children(&path, max_depth, current_depth + 1, count, truncated);
            // Only include this dir if it (or its descendants) contain markdown,
            // so we don't render countless empty branches.
            if !children.is_empty() {
                dirs.push(TreeNode {
                    name,
                    path: path.to_string_lossy().to_string(),
                    kind: "dir",
                    modified,
                    children,
                });
            }
        } else if path.is_file() {
            if let Some(ext) = path.extension() {
                let e = ext.to_string_lossy();
                if matches!(e.as_ref(), "md" | "markdown" | "mdown" | "mkd") {
                    *count += 1;
                    if *count > TREE_NODE_CAP {
                        *truncated = true;
                        break;
                    }
                    files.push(TreeNode {
                        name,
                        path: path.to_string_lossy().to_string(),
                        kind: "file",
                        modified,
                        children: Vec::new(),
                    });
                }
            }
        }
    }

    // Folders first, then files; both alphabetical (case-insensitive).
    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    let mut combined = Vec::with_capacity(dirs.len() + files.len());
    combined.extend(dirs);
    combined.extend(files);
    combined
}
