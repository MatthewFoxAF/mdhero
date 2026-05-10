import { writable } from "svelte/store";

export type SidebarPane = "files" | "outline";

export interface SidebarState {
  visible: boolean;
  pane: SidebarPane;
  width: number;
}

const STORAGE_KEY = "mdhero-sidebar";
const DEFAULT_WIDTH = 260;
const MIN_WIDTH = 180;
const MAX_WIDTH = 480;

function load(): SidebarState {
  const defaults: SidebarState = {
    visible: false,
    pane: "files",
    width: DEFAULT_WIDTH,
  };
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      visible: typeof parsed.visible === "boolean" ? parsed.visible : defaults.visible,
      pane: parsed.pane === "outline" ? "outline" : "files",
      width: clampWidth(typeof parsed.width === "number" ? parsed.width : defaults.width),
    };
  } catch {
    return defaults;
  }
}

function save(state: SidebarState) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function clampWidth(w: number): number {
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(w)));
}

const store = writable<SidebarState>(load());
store.subscribe(save);

export const sidebarStore = {
  subscribe: store.subscribe,

  toggle() {
    store.update((s) => ({ ...s, visible: !s.visible }));
  },

  show(pane?: SidebarPane) {
    store.update((s) => ({ ...s, visible: true, pane: pane ?? s.pane }));
  },

  hide() {
    store.update((s) => ({ ...s, visible: false }));
  },

  setPane(pane: SidebarPane) {
    store.update((s) => ({ ...s, pane, visible: true }));
  },

  togglePane(pane: SidebarPane) {
    // If sidebar is hidden → open on this pane.
    // If visible on this pane → hide.
    // If visible on a different pane → switch to this pane.
    store.update((s) => {
      if (!s.visible) return { ...s, visible: true, pane };
      if (s.pane === pane) return { ...s, visible: false };
      return { ...s, pane };
    });
  },

  setWidth(w: number) {
    store.update((s) => ({ ...s, width: clampWidth(w) }));
  },
};
