<script lang="ts">
  import { sidebarStore } from "$lib/stores/sidebar";
  import { tocEntries, activeHeadingId, setActiveHeading } from "$lib/stores/toc";
  import FileTree from "./FileTree.svelte";

  function scrollToHeading(id: string) {
    setActiveHeading(id);
    const el = document.getElementById(id);
    if (el) {
      const offset = 70;
      const y = el.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
  }

  function tocIndent(level: number): string {
    return `${(level - 1) * 12}px`;
  }
</script>

{#if $sidebarStore.visible}
  <aside class="sidebar" style="width: {$sidebarStore.width}px;">
    <div class="pane-tabs">
      <button
        class="pane-tab"
        class:active={$sidebarStore.pane === "files"}
        onclick={() => sidebarStore.setPane("files")}
        title="Files (Cmd/Ctrl+Shift+E)"
      >
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1.5 4.5l3-2.5h8v9H1.5V4.5z"/>
          <line x1="1.5" y1="4.5" x2="4.5" y2="4.5"/>
        </svg>
        Files
      </button>
      <button
        class="pane-tab"
        class:active={$sidebarStore.pane === "outline"}
        onclick={() => sidebarStore.setPane("outline")}
        title="Outline (Cmd/Ctrl+Shift+O)"
      >
        <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="4" x2="11" y2="4"/>
          <line x1="3" y1="7" x2="9" y2="7"/>
          <line x1="3" y1="10" x2="10" y2="10"/>
        </svg>
        Outline
      </button>
      <button
        class="close-btn"
        onclick={() => sidebarStore.hide()}
        title="Hide sidebar (Cmd/Ctrl+B)"
      >
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
          <line x1="3" y1="3" x2="8" y2="8"/>
          <line x1="8" y1="3" x2="3" y2="8"/>
        </svg>
      </button>
    </div>

    <div class="pane-content">
      {#if $sidebarStore.pane === "files"}
        <FileTree />
      {:else}
        {#if $tocEntries.length === 0}
          <div class="empty-state">No headings in this document.</div>
        {:else}
          <div class="toc-header">On this page</div>
          <nav class="toc-nav">
            {#each $tocEntries as entry (entry.id)}
              <button
                class="toc-item"
                class:active={$activeHeadingId === entry.id}
                style="padding-left: calc(12px + {tocIndent(entry.level)})"
                onclick={() => scrollToHeading(entry.id)}
              >
                {entry.text}
              </button>
            {/each}
          </nav>
        {/if}
      {/if}
    </div>
  </aside>
{/if}

<style>
  .sidebar {
    position: fixed;
    left: 0;
    top: 80px;
    bottom: 0;
    background: #fafafa;
    border-right: 1px solid #e5e5e5;
    box-shadow: 2px 0 8px rgba(0,0,0,0.04);
    z-index: 14;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  :global(html.dark) .sidebar {
    background: #1c1c1e;
    border-right-color: #2c2c2e;
    box-shadow: 2px 0 8px rgba(0,0,0,0.2);
  }

  .pane-tabs {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 6px 6px 4px;
    border-bottom: 1px solid #ececec;
    flex-shrink: 0;
  }
  :global(html.dark) .pane-tabs {
    border-bottom-color: #2c2c2e;
  }

  .pane-tab {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #8e8e93;
    background: none;
    border: none;
    border-radius: 5px;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
  }
  .pane-tab:hover {
    color: #1c1c1e;
    background: rgba(0,0,0,0.04);
  }
  :global(html.dark) .pane-tab:hover {
    color: #e5e5e7;
    background: rgba(255,255,255,0.05);
  }
  .pane-tab.active {
    color: #0891B2;
    background: rgba(8,145,178,0.08);
  }
  :global(html.dark) .pane-tab.active {
    color: #22D3EE;
    background: rgba(34,211,238,0.10);
  }

  .close-btn {
    margin-left: auto;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    background: none;
    border: none;
    border-radius: 4px;
    color: #aeaeb2;
    cursor: pointer;
    transition: color 0.12s, background 0.12s;
  }
  .close-btn:hover {
    color: #1c1c1e;
    background: rgba(0,0,0,0.05);
  }
  :global(html.dark) .close-btn:hover {
    color: #e5e5e7;
    background: rgba(255,255,255,0.06);
  }

  .pane-content {
    flex: 1;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  /* Outline pane */
  .toc-header {
    padding: 12px 16px 8px;
    font-size: 11px;
    font-weight: 600;
    color: #aeaeb2;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    flex-shrink: 0;
  }

  .toc-nav {
    padding: 0 8px 16px;
    overflow-y: auto;
    flex: 1;
  }

  .toc-item {
    display: block;
    width: 100%;
    text-align: left;
    padding: 4px 12px;
    font-size: 13px;
    color: #636366;
    background: none;
    border: none;
    border-left: 2px solid transparent;
    border-radius: 0;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: color 0.15s, border-color 0.15s;
    line-height: 1.6;
  }
  :global(html.dark) .toc-item { color: #8e8e93; }
  .toc-item:hover { color: #1c1c1e; }
  :global(html.dark) .toc-item:hover { color: #e5e5e7; }
  .toc-item.active {
    color: #0891B2;
    border-left-color: #0891B2;
    border-left-width: 3px;
    font-weight: 500;
    background: rgba(88, 86, 214, 0.06);
    border-radius: 0 4px 4px 0;
  }
  :global(html.dark) .toc-item.active {
    color: #22D3EE;
    border-left-color: #22D3EE;
    background: rgba(136, 134, 229, 0.1);
  }

  .empty-state {
    padding: 24px 16px;
    font-size: 12px;
    color: #aeaeb2;
    text-align: center;
  }

  @media print {
    .sidebar { display: none !important; }
  }
</style>
