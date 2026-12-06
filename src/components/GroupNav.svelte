<script lang="ts">
  /*
   * Training, Climbing and Assessment as three tabs in the grey add box, the
   * selected group's categories shown below them (Training at first). While a draft
   * is being written, the tabs give way to Back above it (the draft card carries the title). Shared by the
   * day panel and the bulk panel; the parent keeps which tab is selected and renders
   * what goes inside.
   */
  import { tick, type Snippet } from 'svelte'
  import { GROUPS, type GroupId } from '../lib/activities'
  import Icon from './Icon.svelte'

  interface Props {
    kind: 'plan' | 'session'
    /** Selected group. */
    current: GroupId
    /** A draft is open in the group: Back discards it and shows the categories again. */
    drafting?: boolean
    /** Name of the tab list and the draft box, e.g. "Log" or "Plan on 3 days". */
    label: string
    onselect: (group: GroupId) => void
    ondiscard?: () => void
    /** What the selected group shows: its categories, or the draft. */
    children: Snippet<[GroupId]>
  }

  let { kind, current, drafting = false, label, onselect, ondiscard, children }: Props = $props()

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
    root?.querySelector<HTMLElement>(`#${CSS.escape(tabId(GROUPS[to].id))}`)?.focus()
  }

  async function back() {
    ondiscard?.()
    await tick()
    root?.querySelector<HTMLElement>('.add-btn')?.focus()
  }
</script>

<div class="add-block group-nav" class:composing={drafting} data-kind={kind} data-group={group.id} bind:this={root}>
  {#if drafting}
    <!-- The draft replaces the tabs; Back drops it and brings them back. -->
    <div class="draft-head">
      <button type="button" class="text-btn back" aria-label={`Back, discards this ${kind === 'plan' ? 'plan' : 'log'}`} onclick={back}>
        <Icon name="arrow-left" />
        Back
      </button>
    </div>
    {@render children(group.id)}
  {:else}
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
    <div class="tab-panel" id={panelId} role="tabpanel" aria-labelledby={tabId(group.id)}>
      {@render children(group.id)}
    </div>
  {/if}
</div>

<style>
  /* Segmented tabs: a recessed track, the selected tab raised on the surface. */
  /* Each tab as wide as its label plus an equal share of the rest, so "Assessment" fits the narrow panel. */
  .tabs {
    display: flex;
    gap: var(--space-0-5);
    padding: var(--space-0-5);
    border-radius: var(--radius-md);
    background: var(--color-control);
  }

  .tab {
    flex: 1 1 auto;
    min-width: 0;
    height: var(--size-control-sm);
    padding: 0 var(--space-1-5);
    border: var(--space-px) solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
    transition:
      background var(--dur-fast) var(--ease-standard),
      color var(--dur-fast) var(--ease-standard);
  }

  .tab:hover {
    background: var(--color-control-hover);
    color: var(--color-text);
  }

  .tab:active {
    background: var(--color-control-pressed);
  }

  /* Selected: raised, outlined and semibold, so it does not rely on colour alone. */
  .tab[aria-selected='true'] {
    border-color: var(--color-border-strong);
    background: var(--color-surface);
    color: var(--color-text);
    font-weight: var(--weight-semibold);
  }

  .tab:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .tab:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .tab-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  /* Back on its own line above the draft; its arrow lines up with the card's title. */
  .draft-head {
    display: flex;
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    /* The text button's padding is only for its hover area. */
    margin-inline-start: calc(-1 * var(--space-2));
  }

  @media (prefers-reduced-motion: reduce) {
    .tab {
      transition: none;
    }
  }
</style>
