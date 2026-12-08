<script lang="ts">
  /*
   * Training, Climbing and Assessment as three tabs in the add box (no background), the
   * selected group's categories shown below them (Training at first). While a draft
   * is being written the tabs stay, with Back above the draft in the tab panel (the draft
   * card carries the title); another tab drops the draft and shows its categories. Shared by the
   * day panel and the bulk panel; the parent keeps which tab is selected and renders
   * what goes inside.
   */
  import { tick, type Snippet } from 'svelte'
  import { GROUPS, type GroupId } from '../lib/activities'
  import { focusTo } from '../lib/focus'
  import Icon from './Icon.svelte'

  interface Props {
    kind: 'plan' | 'session'
    /** Selected group. */
    current: GroupId
    /** A draft is open in the group: Back (or another tab) discards it and shows the categories again. */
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

  /** Selects a group; while drafting, another group drops the draft first (as Back does). */
  function select(id: GroupId) {
    if (id === group.id) return
    if (drafting) ondiscard?.()
    onselect(id)
  }

  /** Arrow keys, Home and End move between tabs and select them (automatic activation). */
  async function onkeydown(e: KeyboardEvent) {
    const i = GROUPS.findIndex((g) => g.id === group.id)
    const n = GROUPS.length
    const to =
      e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    select(GROUPS[to].id)
    await tick()
    focusTo(root?.querySelector<HTMLElement>(`#${CSS.escape(tabId(GROUPS[to].id))}`))
  }

  async function back() {
    ondiscard?.()
    await tick()
    focusTo(root?.querySelector<HTMLElement>('.add-btn'))
  }
</script>

<div class="add-block group-nav" class:composing={drafting} data-kind={kind} data-group={group.id} bind:this={root}>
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
        onclick={() => select(g.id)}
        {onkeydown}
      >
        {g.label}
      </button>
    {/each}
  </div>
  <div class="tab-panel" id={panelId} role="tabpanel" aria-labelledby={tabId(group.id)}>
    {#if drafting}
      <!-- Back above the draft drops it and brings the categories back. -->
      <div class="draft-head">
        <button type="button" class="text-btn back" aria-label={`Back, discards this ${kind === 'plan' ? 'plan' : 'log'}`} onclick={back}>
          <Icon name="arrow-left" />
          Back
        </button>
      </div>
    {/if}
    {@render children(group.id)}
  </div>
</div>

<style>
  /* The segmented tabs (`.tabs`, `.tab`) are shared: see global.css. */

  /* Tabs and their panel are blocks of one container: gap-group apart, like the categories
     inside the panel. Back and its draft stay an item apart. */
  .add-block.group-nav {
    gap: var(--gap-group);
  }

  .composing .tab-panel {
    gap: var(--gap-item);
  }

  .tab-panel {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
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

</style>
