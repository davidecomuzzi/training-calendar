<script lang="ts">
  import { focusTo } from './lib/focus'
  import { onMount, tick } from 'svelte'
  import { MediaQuery, SvelteSet } from 'svelte/reactivity'
  import AssessmentsDialog from './components/AssessmentsDialog.svelte'
  import BackupDialog from './components/BackupDialog.svelte'
  import CycleDialog from './components/CycleDialog.svelte'
  import BulkPanel from './components/BulkPanel.svelte'
  import DayPanel from './components/DayPanel.svelte'
  import Icon from './components/Icon.svelte'
  import LibraryDialog from './components/LibraryDialog.svelte'
  import MiniYear from './components/MiniYear.svelte'
  import MonthGrid from './components/MonthGrid.svelte'
  import MoreSheet, { type MoreAction } from './components/MoreSheet.svelte'
  import SelectionBar from './components/SelectionBar.svelte'
  import SettingsDialog from './components/SettingsDialog.svelte'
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
  let settings = $state(false)
  let grid: ReturnType<typeof YearGrid> | undefined = $state()

  /** Phone layout below the sm breakpoint (tokens: primitive.breakpoint.sm; same query as the CSS). */
  const phone = new MediaQuery('max-width: 36rem')
  /** Phone views: one month with the day below it, or the whole year. */
  let view = $state<'month' | 'year'>('month')
  /** Month shown in the phone's month view (0-11), in `year`. */
  let month = $state(dayOf(today).month)
  let more = $state(false)
  let monthGrid: ReturnType<typeof MonthGrid> | undefined = $state()
  const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  function showMonthOf(iso: string) {
    const d = dayOf(iso)
    year = d.year
    month = d.month
  }

  /** Previous or next month in the phone's month view, across years. */
  function shiftMonth(step: -1 | 1) {
    const m = month + step
    year += Math.floor(m / 12)
    month = (m + 12) % 12
  }

  function moreAction(action: MoreAction) {
    if (action === 'cycle') planning = true
    else if (action === 'select') {
      // Pick by tapping; the month view is where days can be picked.
      selecting = true
      anchor = null
      view = 'month'
    } else if (action === 'library') library = true
    else if (action === 'assessments') assessments = true
    else settings = true
  }

  /** From the phone's year view: show that month, on the shown day if it is there, else today, else the 1st. */
  function openMonth(m: number) {
    const inIt = (iso: string) => dayOf(iso).year === year && dayOf(iso).month === m
    const first = `${year}-${String(m + 1).padStart(2, '0')}-01`
    const day = [selected, today].find(inIt) ?? first
    open(day)
    view = 'month'
    void focusShown(day)
  }

  /** Focus a day in whichever grid is showing. */
  async function focusShown(iso: string) {
    await tick()
    if (phone.current && view === 'month') monthGrid?.focusDay(iso)
    else grid?.focusDay(iso)
  }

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
    showMonthOf(iso)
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

  /** Long press on a phone: starts selecting with that day, or picks the range up to it. */
  function pressDay(iso: string) {
    if (!selecting) {
      selecting = true
      picked.clear()
      picked.add(iso)
      anchor = iso
      return
    }
    pick(iso, !!anchor)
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
    view = 'month'
    await focusShown(iso)
  }

  function restored(previous: Backup, text: string) {
    stopSelecting()
    showUndo(() => replaceData(previous), text)
  }

  /** Backup opens from Settings, which is closed by then: focus would fall to the page, so put
      it back on the button that opens Settings (the gear, or More on a phone). */
  async function backupClosed() {
    backup = false
    await tick()
    if (document.activeElement && document.activeElement !== document.body) return
    focusTo(document.querySelector<HTMLButtonElement>('button.settings, button.more'))
  }

  // Dropbox sync: on start, show the Backup dialog when sign-in failed or a copy must be chosen.
  onMount(() => {
    void startSync().then(() => {
      if (sync.conflict || sync.error) backup = true
    })
  })

  const syncAlert = $derived(sync.status === 'conflict' || sync.status === 'error')

  /** Short sync state for Settings (its Backup row, the More sheet's Settings row), while connected. */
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
    if (phone.current) {
      showMonthOf(first)
      view = 'month'
    }
    await focusShown(first)
  }
</script>

{#if phone.current}
<!-- Phone: a top bar over one month and the day below it, or over the whole year. -->
<div class="phone" class:selecting>
  <!-- The top bar sticks only over the month (or year): the day panel pushes it away and its section heads stick instead. -->
  <div class="phone-top">
  <header class="topbar">
    <button
      type="button"
      class="icon-btn"
      aria-label={view === 'month' ? 'Previous month' : 'Previous year'}
      onclick={() => (view === 'month' ? shiftMonth(-1) : setYear(year - 1))}
    >
      <Icon name="chevron-left" />
    </button>
    <h1 class="bar-title">{view === 'month' ? monthFmt.format(new Date(Date.UTC(year, month, 1))) : year}</h1>
    <button
      type="button"
      class="icon-btn"
      aria-label={view === 'month' ? 'Next month' : 'Next year'}
      onclick={() => (view === 'month' ? shiftMonth(1) : setYear(year + 1))}
    >
      <Icon name="chevron-right" />
    </button>
    <span class="spacer"></span>
    {#if !selecting}
    <button
      type="button"
      class="text-btn view-switch"
      aria-label={view === 'month' ? 'Show the year' : 'Show the month'}
      onclick={() => (view = view === 'month' ? 'year' : 'month')}
    >
      {view === 'month' ? 'Year' : 'Month'}
    </button>
    {/if}
    <button
      type="button"
      class="icon-btn more"
      aria-label={syncAlert ? `More, ${syncLabel.toLowerCase()}` : 'More'}
      aria-haspopup="dialog"
      onclick={() => (more = true)}
    >
      <Icon name="more" />
      {#if syncAlert}<span class="alert-dot" aria-hidden="true"></span>{/if}
    </button>
  </header>

  {#if view === 'month'}
    <main class="phone-month">
      <MonthGrid
        bind:this={monthGrid}
        {year}
        {month}
        {today}
        current={selected}
        {selecting}
        {picked}
        onopen={open}
        onpick={pick}
        onshow={showMonthOf}
        onswipe={shiftMonth}
        onlongpress={pressDay}
      />
    </main>
  {:else}
    <main class="phone-year">
      <MiniYear {year} {today} current={selected} onmonth={openMonth} />
    </main>
  {/if}
  </div>

  {#if view === 'month'}
    {#if selecting}
      <BulkPanel {picked} onundoable={(text, run) => showUndo(run, text)} />
    {:else}
      <DayPanel iso={selected} onundoable={(text, run) => showUndo(run, text)} compact />
    {/if}
  {/if}
</div>
{:else}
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
        <button type="button" class="btn btn-primary plan-cycle" onclick={() => (planning = true)}>
          Plan training cycle
        </button>
      </div>
    </div>
    <!-- Top right corner, level with the buttons. Backup lives in Settings, so a sync problem shows here. -->
    <button
      type="button"
      class="icon-btn settings"
      aria-label={syncAlert ? `Settings, ${syncLabel.toLowerCase()}` : 'Settings'}
      aria-haspopup="dialog"
      onclick={() => (settings = true)}
    >
      <Icon name="settings" />
      {#if syncAlert}<span class="alert-dot" aria-hidden="true"></span>{/if}
    </button>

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
{/if}

<svelte:window onkeydown={onWindowKey} />

{#if selecting}
  <SelectionBar
    {picked}
    ondelete={deletePlanned}
    onclear={clearPicked}
    ondone={stopSelecting}
    hint={phone.current ? 'tap days, or long-press for a range' : undefined}
  />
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
<LibraryDialog open={library} onclose={() => (library = false)} onopenday={showDay} />
<AssessmentsDialog open={assessments} onclose={() => (assessments = false)} onopenday={showDay} />
<MoreSheet open={more} {syncLabel} {syncAlert} onclose={() => (more = false)} onpick={moreAction} />
<BackupDialog open={backup} onclose={backupClosed} onrestored={restored} />
<SettingsDialog open={settings} {syncLabel} {syncAlert} onclose={() => (settings = false)} onbackup={() => (backup = true)} />

<style>
  /* Year view on the left, day panel always visible on the right. */
  .shell {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--size-panel);
    height: 100dvh;
    /* Clear of the notch or Dynamic Island and the home indicator (viewport-fit=cover; 0 on desktop). */
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  .app {
    display: grid;
    grid-template-rows: auto 1fr;
    gap: var(--gap-group);
    min-width: 0;
    min-height: 0;
    padding: var(--inset-panel);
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
    margin: 0 0 var(--gap-related);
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

  .toast {
    font: var(--font-body-sm);
    position: fixed;
    /* Centred over the year view, clear of the side panel. */
    inset-inline: 0 var(--size-panel);
    /* Sits above the selection bar (control height + its padding) when both show. */
    bottom: calc(var(--space-5) + var(--size-control) + 2 * var(--space-2) + var(--space-3) + env(safe-area-inset-bottom));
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
    bottom: calc(var(--space-5) + env(safe-area-inset-bottom));
  }

  .toast .text-btn,
  .toast .icon-btn {
    color: var(--color-on-primary);
    font-weight: var(--weight-semibold);
  }

  @media (hover: hover) {
    .toast .text-btn:hover,
    .toast .icon-btn:hover {
      background: var(--color-primary-hover);
    }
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

  /* Phone shell (below sm). The top bar sticks over the month, padded clear of the Dynamic Island; then the day panel's section heads take over (global.css). */
  .phone {
    --sticky-top: calc(var(--size-topbar) + env(safe-area-inset-top));
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  /* While picking days the bar sticks over the whole page, the bulk panel's header under it. */
  .phone.selecting .phone-top {
    display: contents;
  }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: var(--sticky-top);
    padding: env(safe-area-inset-top) var(--space-2) 0;
    background: var(--color-bg);
  }

  /* As wide as the longest month ("September 2026"), centred, so the › arrow never moves between months. */
  .bar-title {
    font: var(--font-heading);
    flex: 0 1 var(--size-bar-title);
    min-width: 0;
    text-align: center;
    margin: 0;
    padding-inline: var(--space-1);
    letter-spacing: normal;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .spacer {
    flex: 1;
  }

  .view-switch {
    height: var(--size-control);
    padding-inline: var(--space-3);
  }

  .more,
  .settings {
    position: relative;
  }

  /* The dots read as one glyph at this size only with a heavier stroke. */
  .more :global(.icon) {
    stroke-width: 3;
  }

  /* Sync needs attention (also in the button's name). */
  .alert-dot {
    position: absolute;
    top: var(--space-2);
    right: var(--space-2);
    width: var(--size-swatch);
    height: var(--size-swatch);
    border: var(--space-0-5) solid var(--color-bg);
    border-radius: var(--radius-full);
    background: var(--color-danger);
  }

  .phone-month {
    padding: var(--space-2) var(--inset-card) var(--inset-card);
  }

  .phone-year {
    padding: var(--space-2) var(--inset-card) var(--gap-section);
  }

  /* Room at the bottom for the docked selection bar. */
  .phone.selecting {
    padding-bottom: calc(var(--size-selection-bar) + env(safe-area-inset-bottom));
  }

  /* The toast sits above the docked selection bar. */
  @media (max-width: 36rem) {
    .toast:not(.alone) {
      bottom: calc(var(--size-selection-bar) + env(safe-area-inset-bottom) + var(--space-3));
    }
  }

  /* The day panel fills the rest of the screen below the month. */
  .phone > :global(.panel) {
    flex: 1;
  }
</style>
