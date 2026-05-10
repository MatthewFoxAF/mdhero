<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { workspaceStore, type FolderTree } from "$lib/stores/workspace";
  import { pinnedFolders } from "$lib/stores/pinned";
  import { tabStore } from "$lib/stores/tabs";
  import { document as docStore } from "$lib/stores/document";
  import { openFolder, openFolderDialog } from "$lib/tauri/files";
  import FileTreeNode from "./FileTreeNode.svelte";

  let loadInflight = false;

  // Reactively load the tree whenever the root changes.
  $effect(() => {
    const root = $workspaceStore.rootPath;
    if (!root) return;
    if (loadInflight) return;
    loadInflight = true;
    invoke<FolderTree>("list_folder_tree", { folder: root, maxDepth: 8 })
      .then((tree) => workspaceStore.setTree(tree))
      .catch((err) => workspaceStore.setError(String(err)))
      .finally(() => { loadInflight = false; });
  });

  function chooseFolder() {
    openFolderDialog();
  }

  function refresh() {
    const root = $workspaceStore.rootPath;
    if (!root || loadInflight) return;
    loadInflight = true;
    invoke<FolderTree>("list_folder_tree", { folder: root, maxDepth: 8 })
      .then((tree) => workspaceStore.setTree(tree))
      .catch((err) => workspaceStore.setError(String(err)))
      .finally(() => { loadInflight = false; });
  }

  function getFolderName(path: string): string {
    const parts = path.split(/[/\\]/).filter(Boolean);
    return parts[parts.length - 1] ?? path;
  }

  // Active path = the currently-displayed document.
  let activePath = $derived($docStore.filePath);

  // Set of paths with unsaved changes.
  const { tabs } = tabStore;
  let dirtyPaths = $derived(new Set($tabs.filter((t) => t.dirty).map((t) => t.filePath)));
</script>

<div class="files-pane">
  {#if !$workspaceStore.rootPath}
    <div class="pane-empty">
      <p class="empty-msg">No folder open.</p>
      <button class="empty-btn" onclick={chooseFolder}>Open Folder…</button>
      {#if $pinnedFolders.length > 0}
        <div class="recent-list">
          <div class="recent-label">Pinned folders</div>
          {#each $pinnedFolders as r (r)}
            <button class="recent-item" onclick={() => openFolder(r)} title={r}>
              {getFolderName(r)}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="pane-header">
      <button class="root-btn" onclick={chooseFolder} title={$workspaceStore.rootPath}>
        <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1.5 4.5l3-2.5h8v9H1.5V4.5z"/>
          <line x1="1.5" y1="4.5" x2="4.5" y2="4.5"/>
        </svg>
        <span class="root-name">{getFolderName($workspaceStore.rootPath)}</span>
        <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-left: auto; opacity: 0.5;">
          <polyline points="3,4 5,6 7,4"/>
        </svg>
      </button>
      <button class="icon-btn" onclick={refresh} title="Refresh">
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 7a5 5 0 1 1-1.5-3.5"/>
          <polyline points="12,2 12,4 10,4"/>
        </svg>
      </button>
    </div>

    <div class="pane-body">
      {#if $workspaceStore.loading}
        <div class="state-msg pulse">Loading…</div>
      {:else if $workspaceStore.error}
        <div class="state-msg error">{$workspaceStore.error}</div>
      {:else if $workspaceStore.tree}
        {@const root = $workspaceStore.tree.root}
        {#if root.children.length === 0}
          <div class="state-msg">No markdown files in this folder.</div>
        {:else}
          {#each root.children as child (child.path)}
            <FileTreeNode node={child} depth={0} {activePath} {dirtyPaths} />
          {/each}
          {#if $workspaceStore.tree.truncated}
            <div class="state-msg subtle">Tree truncated — folder is very large.</div>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .files-pane {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
  }

  .pane-header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 8px 6px;
    border-bottom: 1px solid #ececec;
    flex-shrink: 0;
  }
  :global(html.dark) .pane-header {
    border-bottom-color: #2c2c2e;
  }

  .root-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    font-size: 12px;
    font-weight: 600;
    color: #1c1c1e;
    background: none;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s;
  }
  :global(html.dark) .root-btn {
    color: #e5e5e7;
  }
  .root-btn:hover {
    background: rgba(0,0,0,0.04);
    border-color: #e5e5ea;
  }
  :global(html.dark) .root-btn:hover {
    background: rgba(255,255,255,0.05);
    border-color: #3a3a3c;
  }
  .root-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
    text-align: left;
  }

  .icon-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    background: none;
    border: 1px solid transparent;
    border-radius: 5px;
    color: #8e8e93;
    cursor: pointer;
    flex-shrink: 0;
    transition: color 0.12s, background 0.12s;
  }
  .icon-btn:hover {
    color: #1c1c1e;
    background: rgba(0,0,0,0.04);
  }
  :global(html.dark) .icon-btn:hover {
    color: #e5e5e7;
    background: rgba(255,255,255,0.05);
  }

  .pane-body {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 4px 0 12px;
  }

  .pane-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 32px 16px;
    text-align: center;
  }

  .empty-msg {
    margin: 0;
    font-size: 12px;
    color: #8e8e93;
  }

  .empty-btn {
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 500;
    color: #1c1c1e;
    background: white;
    border: 1px solid #d1d1d6;
    border-radius: 6px;
    cursor: pointer;
    transition: background 0.12s;
  }
  :global(html.dark) .empty-btn {
    color: #e5e5e7;
    background: #1c1c1e;
    border-color: #3a3a3c;
  }
  .empty-btn:hover {
    background: #f2f2f7;
  }
  :global(html.dark) .empty-btn:hover {
    background: #2c2c2e;
  }

  .recent-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    margin-top: 8px;
  }

  .recent-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    font-weight: 600;
    color: #aeaeb2;
    padding: 0 8px;
    margin-bottom: 4px;
    text-align: left;
  }

  .recent-item {
    display: block;
    width: 100%;
    padding: 4px 10px;
    font-size: 12px;
    color: #636366;
    background: none;
    border: none;
    border-radius: 4px;
    cursor: pointer;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :global(html.dark) .recent-item {
    color: #aeaeb2;
  }
  .recent-item:hover {
    background: rgba(0,0,0,0.04);
    color: #1c1c1e;
  }
  :global(html.dark) .recent-item:hover {
    background: rgba(255,255,255,0.05);
    color: #e5e5e7;
  }

  .state-msg {
    padding: 16px;
    font-size: 12px;
    color: #8e8e93;
    text-align: center;
  }
  .state-msg.error { color: #ff3b30; }
  .state-msg.subtle { color: #aeaeb2; font-size: 11px; padding: 8px 16px; }
  .pulse { animation: pulse 1.5s ease-in-out infinite; }
  @keyframes pulse {
    0%, 100% { opacity: 0.5; }
    50% { opacity: 1; }
  }
</style>
