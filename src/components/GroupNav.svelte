<script lang="ts">
  /*
   * Training, Climbing and Assessment as three tabs in the add box (no background), the
   * selected group's categories shown below them (Training at first). While a draft
   * is being written, the tabs give way to it (its Cancel button drops it). Shared by the
   * day panel and the bulk panel; the parent keeps which tab is selected and renders
   * what goes inside.
   */
  import { tick, type Snippet } from 'svelte'
  import { GROUPS, type GroupId } from '../lib/activities'
  import { focusTo } from '../lib/focus'

  interface Props {
    kind: 'plan' | 'session'
    /** Selected group. */
    current: GroupId
    /** A draft is open in the group: it replaces the tabs and categories. */
    drafting?: boolean
    /** Name of the tab list and the draft box, e.g. "Log" or "Plan on 3 days". */
    label: string
    onselect: (group: GroupId) => void
    /** What the selected group shows: its categories, or the draft. */
    children: Snippet<[GroupId]>
  }

  let { kind, current, drafting = false, label, onselect, children }: Props = $props()

  const uid = $props.id()
  let root: HTMLElement | undefined = $state()
  const group = $derived(GROUPS.find((g) => g.id === current) ?? GROUPS[0])
  const tabId = (id: GroupId) => `${uid}-tab-${id}`
  const panelId = `${uid}-panel`

  /** Arrow keys, Home and End move between tabs and select them (automatic activation). */
  async function onkeydown(e: KeyboardEvent) {
    const i = GROUPS.findIndex((g) => g.id === group.id)
    const n = GROUPS.length
    const to =
      e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onselect(GROUPS[to].id)
    await tick()
    focusTo(root?.querySelector<HTMLElement>(`#${CSS.escape(tabId(GROUPS[to].id))}`))
  }
</script>

<div class="add-block group-nav" class:composing={drafting} data-kind={kind} data-group={group.id} bind:this={root}>
  {#if drafting}
    <!-- The draft replaces the tabs; its Cancel drops it and brings them back. -->
    {@render children(group.id)}
  {:else}
    <!-- A bar around the tabs, so the day panel can stick them under its section title on phones. -->
    <div class="tab-bar">
    <div class="tabs" role="tablist" aria-label={label}>
      {#each GROUPS as g (g.id)}
        {@const selected = g.id === group.id}
        <button
          type="button"
          role="tab"
          class="tab"
          id={tabId(g.id)}
          aria-selected={selected}
          aria-controls={panelId}
          tabindex={selected ? 0 : -1}
          onclick={() => onselect(g.id)}
          {onkeydown}
        >
          {g.label}
        </button>
      {/each}
    </div>
    </div>
    <div class="tab-panel" id={panelId} role="tabpanel" aria-labelledby={tabId(group.id)}>
      {@render children(group.id)}
    </div>
  {/if}
</div>

<style>
  /* The segmented tabs (`.tabs`, `.tab`) are shared: see global.css. */

  /* Tabs and their panel are blocks of one container: gap-group apart, like the categories
     inside the panel. */
  .group-nav:not(.composing) {
    gap: var(--gap-group);
  }

  .tab-panel {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
  }

</style>
