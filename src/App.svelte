<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import AssessmentsDialog from './components/AssessmentsDialog.svelte'
  import BackupDialog from './components/BackupDialog.svelte'
  import CycleDialog from './components/CycleDialog.svelte'
  import BulkPanel from './components/BulkPanel.svelte'
  import DayPanel from './components/DayPanel.svelte'
  import Icon from './components/Icon.svelte'
  import LibraryDialog from './components/LibraryDialog.svelte'
  import SelectionBar from './components/SelectionBar.svelte'
  import YearGrid from './components/YearGrid.svelte'
  import { addDays, dayOf, todayISO } from './lib/dates'
  import { countPlans, removePlansOn, replaceData, restorePlans, type Backup } from './lib/store.svelte'
  import { startSync, sync } from './lib/sync.svelte'

  const today = todayISO()
  const thisYear = dayOf(today).year

  let year = $state(thisYear)
  let focusIso = $state(today)
  /** Day shown in the side panel. */
  let selected = $state(today)
  let planning = $state(false)
  let library = $state(false)
  let assessments = $state(false)
  let backup = $state(false)
  let grid: ReturnType<typeof YearGrid> | undefined = $state()

  // Multi-day selection
  let selecting = $state(false)
  const picked = new SvelteSet<string>()
  let anchor: string | null = null
  let undo = $state<{ text: string; run: () => void } | null>(null)
  let undoTimer: ReturnType<typeof setTimeout> | undefined

  function setYear(y: number) {
    year = y
    focusIso = y === thisYear ? today : `${y}-01-01`
  }

  /** The panel's day was opened by the user (not just today on start), so a new selection includes it. */
  let chosen = false

  function open(iso: string) {
    focusIso = iso
    selected = iso
    chosen = true
  }

  function pick(iso: string, range: boolean) {
    if (!selecting) {
      // Starting a selection keeps the day the user opened in the panel: click one day,
      // then Cmd-click (or Shift-click for a range) another, and both are picked.
      // Today, shown on start without a click, is not picked by itself.
      selecting = true
      anchor = null
      if (chosen) {
        picked.add(selected)
        anchor = selected
        if (iso === selected) return
      }
    }
    if (range && anchor) {
      const [from, to] = anchor < iso ? [anchor, iso] : [iso, anchor]
      for (let d = from; d <= to; d = addDays(d, 1)) picked.add(d)
    } else if (picked.has(iso)) {
      picked.delete(iso)
    } else {
      picked.add(iso)
    }
    anchor = iso
  }

  function clearPicked() {
    picked.clear()
    anchor = null
  }

  function stopSelecting() {
    clearPicked()
    selecting = false
  }

  function deletePlanned() {
    const n = countPlans(picked)
    const dayCount = picked.size
    const removed = removePlansOn(picked)
    clearPicked()
    showUndo(() => restorePlans(removed), `Deleted ${n} planned ${n === 1 ? 'session' : 'sessions'} from ${dayCount} ${dayCount === 1 ? 'day' : 'days'}`)
  }

  function showUndo(run: () => void, text: string) {
    clearTimeout(undoTimer)
    undo = { text, run }
    undoTimer = setTimeout(() => (undo = null), 10_000)
  }

  function runUndo() {
    if (!undo) return
    undo.run()
    clearTimeout(undoTimer)
    undo = null
  }

  function onWindowKey(e: KeyboardEvent) {
    // Esc leaves selection mode unless a dialog is open (it closes the dialog instead).
    if (e.key === 'Escape' && selecting && !document.querySelector('dialog[open]')) stopSelecting()
  }

  /** Shows a day from the Assessments results: its year in the grid and the day in the panel. */
  async function showDay(iso: string) {
    stopSelecting()
    year = dayOf(iso).year
    open(iso)
    await tick()
    grid?.focusDay(iso)
  }

  function restored(previous: Backup, text: string) {
    stopSelecting()
    showUndo(() => replaceData(previous), text)
  }

  // Dropbox sync: on start, show the Backup dialog when sign-in failed or a copy must be chosen.
  onMount(() => {
    void startSync().then(() => {
      if (sync.conflict || sync.error) backup = true
    })
  })

  /** Short sync state on the Backup button, while connected. */
  const syncLabel = $derived.by(() => {
    if (!sync.connected) return ''
    switch (sync.status) {
      case 'syncing':
        return 'Syncing'
      case 'synced':
        return 'Synced'
      case 'pending':
        return 'Not synced yet'
      case 'offline':
        return 'Offline'
      case 'conflict':
        return 'Choose a copy'
      case 'error':
        return 'Sync problem'
      default:
        return ''
    }
  })

  async function cycleApplied(first: string) {
    planning = false
    year = dayOf(first).year
    focusIso = first
    await tick()
    grid?.focusDay(first)
  }
</script>

<div class="shell">
<div class="app">
  <header class="top">
    <div class="title">
      <p class="eyebrow">Training log</p>
      <div class="year-nav">
        <h1>{year}</h1>
        <button type="button" class="icon-btn" aria-label="Previous year" onclick={() => setYear(year - 1)}>
          <Icon name="chevron-left" />
        </button>
        <button type="button" class="icon-btn" aria-label="Next year" onclick={() => setYear(year + 1)}>
          <Icon name="chevron-right" />
        </button>
        <button type="button" class="btn" onclick={() => (library = true)}>Exercise library</button>
        <button type="button" class="btn assessments" onclick={() => (assessments = true)}>Assessments</button>
        <button type="button" class="btn" onclick={() => (backup = true)}>
          Backup
          {#if syncLabel}
            <span class="sync-state" class:alert={sync.status === 'conflict' || sync.status === 'error'}>
              · {syncLabel}
            </span>
          {/if}
        </button>
        <button type="button" class="btn btn-primary plan-cycle" onclick={() => (planning = true)}>
          Plan training cycle
        </button>
      </div>
    </div>

  </header>

  <main class="main">
    <YearGrid
      bind:this={grid}
      bind:focusIso
      {year}
      {today}
      {selecting}
      {picked}
      current={selected}
      onopen={open}
      onpick={pick}
    />
  </main>
</div>

<!-- While picking days, the side panel logs or plans on all of them at once. -->
{#if selecting}
  <BulkPanel {picked} onundoable={(text, run) => showUndo(run, text)} />
{:else}
  <DayPanel iso={selected} onundoable={(text, run) => showUndo(run, text)} />
{/if}
</div>

<svelte:window onkeydown={onWindowKey} />

{#if selecting}
  <SelectionBar {picked} ondelete={deletePlanned} onclear={clearPicked} ondone={stopSelecting} />
{/if}

{#if undo}
  <div class="toast" class:alone={!selecting} role="status">
    <span>{undo.text}</span>
    <button type="button" class="text-btn" onclick={runUndo}>Undo</button>
    <button type="button" class="icon-btn small" aria-label="Dismiss" onclick={() => (undo = null)}>
      <Icon name="close" />
    </button>
  </div>
{/if}

<CycleDialog open={planning} onclose={() => (planning = false)} onapplied={cycleApplied} />
<LibraryDialog open={library} onclose={() => (library = false)} />
<AssessmentsDialog open={assessments} onclose={() => (assessments = false)} onopenday={showDay} />
<BackupDialog open={backup} onclose={() => (backup = false)} onrestored={restored} />

<style>
  /* Year view on the left, day panel always visible on the right. */
  .shell {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--size-panel);
    height: 100dvh;
  }

  .app {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: var(--space-5);
    min-width: 0;
    min-height: 0;
    padding: var(--space-6) var(--space-6);
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4) var(--space-8);
  }

  .eyebrow {
    font: var(--font-overline);
    margin: 0 0 var(--space-1);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .year-nav {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  h1 {
    font: var(--font-display);
    margin: 0 var(--space-2) 0 0;
    letter-spacing: var(--tracking-tight);
    font-variant-numeric: tabular-nums;
  }

  .year-nav .btn {
    margin-inline-start: var(--space-2);
  }

  /* Exercise library and Assessments sit together as one pair. */
  .year-nav .btn.assessments {
    margin-inline-start: 0;
  }

  .main {
    min-height: 0;
  }

  .sync-state {
    color: var(--color-text-muted);
  }

  .sync-state.alert {
    color: var(--color-danger);
  }

  .toast {
    font: var(--font-body-sm);
    position: fixed;
    /* Centred over the year view, clear of the side panel. */
    inset-inline: 0 var(--size-panel);
    /* Sits above the selection bar (control height + its padding) when both show. */
    bottom: calc(var(--space-5) + var(--size-control) + 2 * var(--space-2) + var(--space-3));
    z-index: 11;
    width: max-content;
    max-width: calc(100vw - 2 * var(--space-4));
    margin-inline: auto;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1-5) var(--space-1-5) var(--space-1-5) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-primary);
    color: var(--color-on-primary);
    box-shadow: var(--shadow-drawer);
  }

  .toast.alone {
    bottom: var(--space-5);
  }

  .toast .text-btn,
  .toast .icon-btn {
    color: var(--color-on-primary);
    font-weight: var(--weight-semibold);
  }

  .toast .text-btn:hover,
  .toast .icon-btn:hover {
    background: var(--color-primary-hover);
  }

  .toast .text-btn:active,
  .toast .icon-btn:active {
    background: var(--color-primary-pressed);
  }

  .toast .text-btn:focus-visible,
  .toast .icon-btn:focus-visible {
    outline-color: var(--color-on-primary);
  }

  .icon-btn.small {
    width: var(--size-control-sm);
    height: var(--size-control-sm);
  }

  /* md breakpoint */
  @media (max-width: 64rem) {
    .shell {
      grid-template-columns: 1fr;
      height: auto;
    }
    .app {
      padding: var(--space-5);
    }
    .toast {
      inset-inline: 0;
    }
  }
</style>
