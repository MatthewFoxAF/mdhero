import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { get } from "svelte/store";
import { document } from "../stores/document";
import { tabStore, HOME_TAB_ID } from "../stores/tabs";
import { renderFull } from "../renderer/pipeline";
import { addRecentFile } from "../stores/recents";
import { pinnedFolders } from "../stores/pinned";
import { workspaceStore } from "../stores/workspace";
import { sidebarStore } from "../stores/sidebar";

/* ---------- path helpers (cross-platform) ---------- */

function lastSepIdx(p: string): number {
  return Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
}

function trimTrailingSep(p: string): string {
  return p.replace(/[\\/]+$/, "");
}

function isUnder(child: string, parent: string): boolean {
  // Case-insensitive on Windows; harmless on macOS HFS+ (case-insensitive there too).
  const c = child.toLowerCase();
  const p = trimTrailingSep(parent).toLowerCase();
  if (c === p) return true;
  if (!c.startsWith(p)) return false;
  const next = c[p.length];
  return next === "/" || next === "\\";
}

/** Among pinned folders, return the most-specific (deepest) one containing this path. */
function findPinnedAncestor(filePath: string, pinned: string[]): string | null {
  const matches = pinned.filter((p) => isUnder(filePath, p));
  if (matches.length === 0) return null;
  return matches.sort((a, b) => b.length - a.length)[0];
}

/** Folder paths between (exclusive) `root` and (exclusive) `filePath`'s file name, top-down. */
function ancestorFolders(filePath: string, rootPath: string): string[] {
  const root = trimTrailingSep(rootPath);
  const lastSep = lastSepIdx(filePath);
  if (lastSep === -1) return [];
  let dir = filePath.substring(0, lastSep);
  const result: string[] = [];
  while (dir.length > root.length && dir.toLowerCase().startsWith(root.toLowerCase())) {
    result.push(dir);
    const parentSep = lastSepIdx(dir);
    if (parentSep === -1) break;
    dir = dir.substring(0, parentSep);
  }
  return result.reverse();
}

/**
 * If the just-opened `filePath` lives inside one of the pinned folders, set
 * that folder as the workspace root and expand all ancestor folders so the
 * file is visible in the tree. No-op if the file isn't under any pinned root.
 */
function autoAnchorWorkspace(filePath: string) {
  if (!filePath || filePath.startsWith("paste://") || filePath.startsWith("url://")) return;

  const pinned = get(pinnedFolders);
  const match = findPinnedAncestor(filePath, pinned);
  if (!match) return;

  const ws = get(workspaceStore);
  if (ws.rootPath !== match) {
    workspaceStore.setRoot(match);
  }
  const ancestors = ancestorFolders(filePath, match);
  if (ancestors.length > 0) {
    workspaceStore.setExpandedMany(ancestors, true);
  }
}

export async function readMarkdownFile(path: string): Promise<string> {
  return invoke<string>("read_markdown_file", { path });
}

export async function saveFile(path: string, content: string): Promise<void> {
  await invoke("write_markdown_file", { path, content });
}

export async function openFile(path: string): Promise<void> {
  const fileName = path.split("/").pop() ?? path;

  document.set({
    filePath: path,
    fileName,
    content: "",
    renderedHtml: "",
    frontmatter: null,
    wordCount: 0,
    loading: true,
    error: null,
  });

  try {
    const content = await readMarkdownFile(path);
    const baseDir = path.includes("/") ? path.substring(0, path.lastIndexOf("/")) : undefined;
    const result = renderFull(content, baseDir);

    tabStore.addTab(path, fileName, content, result.html, result.frontmatter, result.wordCount);

    document.set({
      filePath: path,
      fileName,
      content,
      renderedHtml: result.html,
      frontmatter: result.frontmatter,
      wordCount: result.wordCount,
      loading: false,
      error: null,
    });

    addRecentFile(path, fileName);
    getCurrentWindow().setTitle(`${fileName} — MDHero`).catch(() => {});
    invoke("start_watching", { path }).catch(() => {});
    autoAnchorWorkspace(path);
  } catch (err) {
    document.set({
      filePath: path,
      fileName,
      content: "",
      renderedHtml: "",
      frontmatter: null,
      wordCount: 0,
      loading: false,
      error: `Failed to open file: ${err}`,
    });
  }
}

/**
 * Open a folder as the workspace root: pins it, sets it as root, and shows
 * the sidebar focused on the Files pane. Used by the home page "Open Folder"
 * button and the sidebar's "Open Folder" button. Does not open any file.
 */
export async function openFolder(path: string): Promise<void> {
  // setRoot already pins the folder.
  workspaceStore.setRoot(path);
  sidebarStore.show("files");
}

/** Show a folder picker dialog, then open the chosen folder as the workspace. */
export async function openFolderDialog(): Promise<void> {
  try {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") {
      await openFolder(selected);
    }
  } catch (err) {
    console.error("Folder dialog error:", err);
  }
}

/**
 * Open a file in the *active* tab (replace its contents in place).
 * Falls back to opening in a new tab when:
 *   - The active tab is the home tab.
 *   - The active tab has unsaved changes and the user opts to keep them.
 *
 * Returns true on success, false if the user cancelled the dirty prompt.
 */
export async function openFileInActiveTab(path: string): Promise<boolean> {
  const active = tabStore.getActiveTab();
  const activeId = get(tabStore.activeTabId);

  // No active file tab → fall back to standard new-tab open.
  if (!active || activeId === HOME_TAB_ID) {
    await openFile(path);
    return true;
  }

  // Already on this file → nothing to do.
  if (active.filePath === path) return true;

  // If dirty, prompt before destroying in-progress edits.
  if (active.dirty) {
    const choice = confirm(
      `${active.fileName} has unsaved changes. Discard them and open ${path.split(/[/\\]/).pop()}?`
    );
    if (!choice) return false;
  }

  const fileName = path.split(/[/\\]/).pop() ?? path;

  document.set({
    filePath: path,
    fileName,
    content: "",
    renderedHtml: "",
    frontmatter: null,
    wordCount: 0,
    loading: true,
    error: null,
  });

  try {
    const content = await readMarkdownFile(path);
    const baseDir = path.includes("/") || path.includes("\\")
      ? path.substring(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")))
      : undefined;
    const result = renderFull(content, baseDir);

    const replaced = tabStore.replaceActiveTabContent(
      path,
      fileName,
      content,
      result.html,
      result.frontmatter,
      result.wordCount
    );

    if (!replaced) {
      // Edge case: active tab vanished between get() and update.
      await openFile(path);
      return true;
    }

    document.set({
      filePath: path,
      fileName,
      content,
      renderedHtml: result.html,
      frontmatter: result.frontmatter,
      wordCount: result.wordCount,
      loading: false,
      error: null,
    });

    addRecentFile(path, fileName);
    getCurrentWindow().setTitle(`${fileName} — MDHero`).catch(() => {});
    invoke("start_watching", { path }).catch(() => {});
    autoAnchorWorkspace(path);
    return true;
  } catch (err) {
    document.set({
      filePath: path,
      fileName,
      content: "",
      renderedHtml: "",
      frontmatter: null,
      wordCount: 0,
      loading: false,
      error: `Failed to open file: ${err}`,
    });
    return true;
  }
}

export async function openFileDialog(): Promise<void> {
  try {
    const selected = await open({
      multiple: false,
      filters: [
        {
          name: "Markdown",
          extensions: ["md", "markdown", "mdown", "mkd", "txt"],
        },
      ],
    });

    if (selected) {
      // selected can be string or string[] depending on version
      const path = typeof selected === "string" ? selected : (selected as any)?.path ?? String(selected);
      await openFile(path);
    }
  } catch (err) {
    console.error("File dialog error:", err);
  }
}

export async function reloadCurrentFile(path: string): Promise<void> {
  try {
    const content = await readMarkdownFile(path);
    const baseDir = path.substring(0, path.lastIndexOf("/"));
    const result = renderFull(content, baseDir);
    const fileName = path.split("/").pop() ?? path;

    tabStore.updateTabContent(path, content, result.html, result.frontmatter, result.wordCount);

    document.set({
      filePath: path,
      fileName,
      content,
      renderedHtml: result.html,
      frontmatter: result.frontmatter,
      wordCount: result.wordCount,
      loading: false,
      error: null,
    });
  } catch (err) {
    console.error("Failed to reload file:", err);
  }
}
