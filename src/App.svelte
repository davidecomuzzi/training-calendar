<script lang="ts">
  import { tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import CycleDialog from './components/CycleDialog.svelte'
  import DayPanel from './components/DayPanel.svelte'
  import Icon from './components/Icon.svelte'
  import LibraryDialog from './components/LibraryDialog.svelte'
  import SelectionBar from './components/SelectionBar.svelte'
  import YearGrid from './components/YearGrid.svelte'
  import { addDays, dayOf, todayISO, weeksOfMonth } from './lib/dates'
  import { ACTIVITIES, countPlans, removePlansOn, restorePlans, yearStats } from './lib/store.svelte'

  const today = todayISO()
  const thisYear = dayOf(today).year

  let year = $state(thisYear)
  let focusIso = $state(today)
  /** Day shown in the side panel. */
  let selected = $state(today)
  let planning = $state(false)
  let library = $state(false)
  let grid: ReturnType<typeof YearGrid> | undefined = $state()

  // Multi-day selection
  let selecting = $state(false)
  const picked = new SvelteSet<string>()
  let anchor: string | null = null
  let undo = $state<{ text: string; run: () => void } | null>(null)
  let undoTimer: ReturnType<typeof setTimeout> | undefined

  const stats = $derived(yearStats(year))

  function setYear(y: number) {
    year = y
    focusIso = y === thisYear ? today : `${y}-01-01`
  }

  function open(iso: string) {
    focusIso = iso
    selected = iso
  }

  function navigate(iso: string) {
    year = dayOf(iso).year
    focusIso = iso
    selected = iso
  }

  function pick(iso: string, range: boolean) {
    selecting = true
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

  function pickMonth(month: number) {
    const days = weeksOfMonth(year, month).flatMap((w) => w.days.filter((d) => d !== null).map((d) => d!.iso))
    const all = days.every((d) => picked.has(d))
    for (const d of days) {
      if (all) picked.delete(d)
      else picked.add(d)
    }
    anchor = null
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
        <button
          type="button"
          class="btn"
          aria-pressed={selecting}
          onclick={() => (selecting ? stopSelecting() : (selecting = true))}
        >
          Select days
        </button>
        <button type="button" class="btn" onclick={() => (library = true)}>Library</button>
        <button type="button" class="btn btn-primary plan-cycle" onclick={() => (planning = true)}>
          Plan cycle
        </button>
      </div>
    </div>

    <dl class="stats" aria-label={`${year} totals`}>
      {#each ACTIVITIES as a (a.type)}
        <div class="stat">
          <dt><span class="swatch" style:background={`var(--color-${a.type})`}></span>{a.label}</dt>
          <dd>{stats.counts[a.type]}</dd>
        </div>
      {/each}
    </dl>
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
      onpickmonth={pickMonth}
    />
  </main>
</div>

<DayPanel iso={selected} onnavigate={navigate} onundoable={(text, run) => showUndo(run, text)} />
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
    margin: 0 0 var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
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
    margin: 0 var(--space-2) 0 0;
    font-size: var(--text-2xl);
    font-weight: var(--weight-bold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-tight);
    font-variant-numeric: tabular-nums;
  }

  .year-nav .btn {
    margin-inline-start: var(--space-2);
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    min-width: var(--size-stat);
    padding: var(--space-2) var(--space-4);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
  }

  dt {
    display: flex;
    align-items: center;
    gap: var(--space-1-5);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  dd {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-tight);
    font-variant-numeric: tabular-nums;
  }

  .swatch {
    width: var(--size-swatch);
    height: var(--size-swatch);
    border-radius: var(--radius-full);
  }

  .main {
    min-height: 0;
  }

  .btn[aria-pressed='true'] {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-on-primary);
  }

  .toast {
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
    font-size: var(--text-sm);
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
