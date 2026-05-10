<script lang="ts">
  import type { TreeNode } from "$lib/stores/workspace";
  import { workspaceStore } from "$lib/stores/workspace";
  import { tabStore } from "$lib/stores/tabs";
  import { openFile, openFileInActiveTab } from "$lib/tauri/files";
  import FileTreeNode from "./FileTreeNode.svelte";

  interface Props {
    node: TreeNode;
    depth: number;
    activePath: string | null;
    dirtyPaths: Set<string>;
  }

  let { node, depth, activePath, dirtyPaths }: Props = $props();

  let isExpanded = $derived.by(() => {
    return ($workspaceStore.expanded[node.path] ?? depth === 0) === true;
  });

  let isActive = $derived(node.kind === "file" && activePath === node.path);
  let isDirty = $derived(node.kind === "file" && dirtyPaths.has(node.path));

  let rowEl: HTMLDivElement | undefined = $state();

  // When this row becomes the active file, scroll it into view inside the sidebar.
  $effect(() => {
    if (isActive && rowEl) {
      rowEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  });

  function handleClick(e: MouseEvent) {
    e.stopPropagation();
    if (node.kind === "dir") {
      workspaceStore.toggleExpanded(node.path);
      return;
    }
    // File: cmd/ctrl click → new tab; otherwise replace active tab.
    if (e.metaKey || e.ctrlKey) {
      openFile(node.path);
    } else {
      openFileInActiveTab(node.path);
    }
  }

  function handleAuxClick(e: MouseEvent) {
    // Middle-click → open in background tab.
    if (e.button === 1 && node.kind === "file") {
      e.preventDefault();
      openFile(node.path);
    }
  }
</script>

<div bind:this={rowEl} class="row" class:active={isActive} style="padding-left: {8 + depth * 14}px;">
  <button
    type="button"
    class="row-btn"
    class:dir={node.kind === "dir"}
    onclick={handleClick}
    onauxclick={handleAuxClick}
    title={node.path}
  >
    {#if node.kind === "dir"}
      <span class="chevron" class:open={isExpanded}>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3.5,2.5 6.5,5 3.5,7.5"/>
        </svg>
      </span>
      <span class="name dir-name">{node.name}</span>
    {:else}
      <span class="leaf-spacer"></span>
      <span class="name">
        {node.name}{#if isDirty}<span class="dirty-marker"> •</span>{/if}
      </span>
    {/if}
  </button>
</div>

{#if node.kind === "dir" && isExpanded}
  {#each node.children as child (child.path)}
    <FileTreeNode node={child} depth={depth + 1} {activePath} {dirtyPaths} />
  {/each}
{/if}

<style>
  .row {
    display: flex;
    align-items: center;
    width: 100%;
  }

  .row-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 3px 8px 3px 0;
    background: none;
    border: none;
    text-align: left;
    cursor: pointer;
    color: #1c1c1e;
    font-size: 13px;
    line-height: 1.4;
    border-radius: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :global(html.dark) .row-btn {
    color: #e5e5e7;
  }

  .row-btn:hover {
    background: rgba(0,0,0,0.04);
  }
  :global(html.dark) .row-btn:hover {
    background: rgba(255,255,255,0.05);
  }

  .row.active .row-btn {
    background: rgba(8, 145, 178, 0.12);
    color: #0891B2;
    font-weight: 500;
  }
  :global(html.dark) .row.active .row-btn {
    background: rgba(34, 211, 238, 0.14);
    color: #22D3EE;
  }

  .chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    color: #8e8e93;
    transition: transform 0.12s;
    flex-shrink: 0;
  }
  .chevron.open {
    transform: rotate(90deg);
  }

  .leaf-spacer {
    display: inline-block;
    width: 14px;
    flex-shrink: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dir-name {
    font-weight: 500;
    color: #636366;
  }
  :global(html.dark) .dir-name {
    color: #aeaeb2;
  }

  .dirty-marker {
    color: #0891B2;
    font-weight: 700;
  }
  :global(html.dark) .dirty-marker {
    color: #22D3EE;
  }
</style>
