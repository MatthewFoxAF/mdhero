import { writable, get } from "svelte/store";
import { pinnedFolders } from "./pinned";

export interface TreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  modified: number;
  children: TreeNode[];
}

export interface FolderTree {
  root: TreeNode;
  truncated: boolean;
  node_count: number;
}

export interface WorkspaceState {
  rootPath: string | null;
  expanded: Record<string, boolean>;     // folder path → expanded
  selectedPath: string | null;            // for keyboard nav (v2)
  tree: FolderTree | null;                // last-loaded tree (not persisted)
  loading: boolean;
  error: string | null;
}

const STORAGE_KEY = "mdhero-workspace";

interface PersistedShape {
  rootPath: string | null;
  expandedByRoot: Record<string, Record<string, boolean>>;
}

function loadPersisted(): PersistedShape {
  const defaults: PersistedShape = {
    rootPath: null,
    expandedByRoot: {},
  };
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      rootPath: typeof parsed.rootPath === "string" ? parsed.rootPath : null,
      expandedByRoot: typeof parsed.expandedByRoot === "object" && parsed.expandedByRoot
        ? parsed.expandedByRoot
        : {},
    };
  } catch {
    return defaults;
  }
}

function savePersisted(state: WorkspaceState, expandedByRoot: Record<string, Record<string, boolean>>) {
  if (typeof localStorage === "undefined") return;
  const shape: PersistedShape = {
    rootPath: state.rootPath,
    expandedByRoot,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shape));
  } catch {}
}

const persisted = loadPersisted();
const expandedByRoot: Record<string, Record<string, boolean>> = persisted.expandedByRoot;

const initial: WorkspaceState = {
  rootPath: persisted.rootPath,
  expanded: persisted.rootPath ? expandedByRoot[persisted.rootPath] ?? {} : {},
  selectedPath: null,
  tree: null,
  loading: false,
  error: null,
};

const store = writable<WorkspaceState>(initial);

function persist() {
  const s = get(store);
  if (s.rootPath) {
    expandedByRoot[s.rootPath] = s.expanded;
  }
  savePersisted(s, expandedByRoot);
}

export const workspaceStore = {
  subscribe: store.subscribe,

  /**
   * Set the workspace root. Also pins the folder so it appears in
   * the unified "Folders" list across the home tab and sidebar.
   * Does *not* change sidebar visibility (the caller decides).
   */
  setRoot(rootPath: string) {
    pinnedFolders.add(rootPath);
    store.update((s) => {
      const expanded = expandedByRoot[rootPath] ?? {};
      return {
        ...s,
        rootPath,
        expanded,
        tree: null,
        loading: true,
        error: null,
      };
    });
    persist();
  },

  setTree(tree: FolderTree | null) {
    store.update((s) => ({ ...s, tree, loading: false, error: null }));
  },

  setError(err: string) {
    store.update((s) => ({ ...s, tree: null, loading: false, error: err }));
  },

  toggleExpanded(path: string) {
    store.update((s) => ({
      ...s,
      expanded: { ...s.expanded, [path]: !s.expanded[path] },
    }));
    persist();
  },

  setExpanded(path: string, expanded: boolean) {
    store.update((s) => ({
      ...s,
      expanded: { ...s.expanded, [path]: expanded },
    }));
    persist();
  },

  /** Expand multiple paths in one update, to avoid flicker as ancestors are unfolded one by one. */
  setExpandedMany(paths: string[], expanded: boolean) {
    if (paths.length === 0) return;
    store.update((s) => {
      const next = { ...s.expanded };
      for (const p of paths) next[p] = expanded;
      return { ...s, expanded: next };
    });
    persist();
  },

  setSelected(path: string | null) {
    store.update((s) => ({ ...s, selectedPath: path }));
  },

  clear() {
    store.update((s) => ({
      ...s,
      rootPath: null,
      tree: null,
      expanded: {},
      loading: false,
      error: null,
    }));
    persist();
  },
};
