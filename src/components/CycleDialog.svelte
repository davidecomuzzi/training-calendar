<script lang="ts">
  import { ACTIVITIES, ACTIVITY_LABEL, type ActivityType } from '../lib/activities'
  import { canPlan, fromISO, todayISO } from '../lib/dates'
  import { copyEntries, type EntryPatch } from '../lib/exercises'
  import { blankWeek, cycleEnd, expandCycle, nextMonday, type Pattern } from '../lib/plan'
  import { applyCycle, entryForDay, exerciseType, exercisesFor } from '../lib/store.svelte'
  import ExerciseList from './ExerciseList.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** Called after the cycle is written, with its first planned day. */
    onapplied: (firstDay: string) => void
  }

  let { open, onclose, onapplied }: Props = $props()

  const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const SHORT: Record<ActivityType, string> = { strength: 'S', endurance: 'E', climb: 'C' }
  const MAX_WEEKS = 8
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  let dialog: HTMLDialogElement | undefined = $state()
  let name = $state('')
  const today = todayISO()
  let start = $state(nextMonday(today))
  let weeks = $state(1)
  let repeats = $state(4)
  let replace = $state(true)
  let pattern = $state<Pattern>([blankWeek()])
  let tab = $state(0)

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  })

  function setWeeks(n: number) {
    weeks = n
    while (pattern.length < n) pattern.push(blankWeek())
    if (pattern.length > n) pattern.splice(n)
    if (tab >= n) tab = n - 1
  }

  function toggle(day: number, type: ActivityType) {
    const d = pattern[tab][day]
    if (d.types.includes(type)) {
      d.types = d.types.filter((t) => t !== type)
      // Turning an activity off drops its exercises from that day.
      d.exercises = d.exercises.filter((e) => exerciseType(e) !== type)
    } else {
      d.types = [...d.types, type]
    }
  }

  /** Library exercises for the activities switched on that day. */
  function optionsFor(types: ActivityType[]) {
    return types.flatMap((t) => exercisesFor(t))
  }

  function addExercise(day: number, exerciseId: string): string | undefined {
    // Start from the last logged values before the cycle starts, else library defaults.
    const entry = entryForDay(exerciseId, validStart ? start : today)
    if (!entry) return undefined
    pattern[tab][day].exercises.push(entry)
    return entry.id
  }

  function updateExercise(day: number, entryId: string, patch: EntryPatch) {
    const e = pattern[tab][day].exercises.find((x) => x.id === entryId)
    if (e) Object.assign(e, patch)
  }

  function removeExercise(day: number, entryId: string) {
    const d = pattern[tab][day]
    d.exercises = d.exercises.filter((x) => x.id !== entryId)
  }

  function onTabKey(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step || !(e.target instanceof HTMLElement) || e.target.getAttribute('role') !== 'tab') return
    e.preventDefault()
    tab = (tab + step + weeks) % weeks
    dialog?.querySelector<HTMLButtonElement>(`#cycle-tab-${tab}`)?.focus()
  }

  function copyPrevious() {
    if (tab === 0) return
    pattern[tab] = pattern[tab - 1].map((d) => ({
      types: [...d.types],
      note: d.note,
      exercises: copyEntries(d.exercises),
    }))
  }

  /** A cycle can only start today or later (planning is never in the past). */
  const validStart = $derived(/^\d{4}-\d{2}-\d{2}$/.test(start) && canPlan(start, today))
  const safeRepeats = $derived(Math.min(52, Math.max(1, Math.floor(repeats) || 1)))
  const days = $derived(validStart ? expandCycle(start, pattern, safeRepeats) : [])
  const end = $derived(validStart ? cycleEnd(start, weeks, safeRepeats) : '')
  const sessionCount = $derived(days.reduce((n, d) => n + d.types.length, 0))
  const totalWeeks = $derived(weeks * safeRepeats)

  function apply(e: SubmitEvent) {
    e.preventDefault()
    if (!validStart || sessionCount === 0) return
    applyCycle(days, { from: start, to: end, replace, name: name.trim() || undefined })
    const first = days[0].iso
    dialog?.close()
    onapplied(first)
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="cycle" aria-labelledby="cycle-title" {onclose} onclick={onBackdropClick}>
  <form class="inner" onsubmit={apply}>
    <header class="head">
      <div>
        <h2 id="cycle-title">Plan a cycle</h2>
        <p class="sub">Set a weekly pattern, then repeat it from a start date.</p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      <div class="fields">
        <label class="field wide">
          <span class="field-label">Name (optional)</span>
          <input type="text" bind:value={name} placeholder="e.g. Winter base block" />
        </label>
        <label class="field">
          <span class="field-label">Starts</span>
          <input type="date" min={today} bind:value={start} required />
        </label>
        <label class="field">
          <span class="field-label">Pattern length</span>
          <select value={weeks} onchange={(e) => setWeeks(Number(e.currentTarget.value))}>
            {#each Array.from({ length: MAX_WEEKS }, (_, i) => i + 1) as n (n)}
              <option value={n}>{n} {n === 1 ? 'week' : 'weeks'}</option>
            {/each}
          </select>
        </label>
        <label class="field">
          <span class="field-label">Repeat</span>
          <span class="with-unit">
            <input type="number" min="1" max="52" bind:value={repeats} required />
            <span class="unit">times</span>
          </span>
        </label>
      </div>

      {#if weeks > 1}
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div class="tabs" role="tablist" aria-label="Pattern weeks" tabindex="-1" onkeydown={onTabKey}>
          {#each pattern as _, w (w)}
            <button
              type="button"
              role="tab"
              class="tab"
              id={`cycle-tab-${w}`}
              aria-selected={tab === w}
              aria-controls="cycle-week"
              tabindex={tab === w ? 0 : -1}
              onclick={() => (tab = w)}
            >
              Week {w + 1}
            </button>
          {/each}
          {#if tab > 0}
            <button type="button" class="text-btn copy" onclick={copyPrevious}>Copy week {tab}</button>
          {/if}
        </div>
      {/if}

      <div class="week" id="cycle-week" role={weeks > 1 ? 'tabpanel' : undefined} aria-labelledby={weeks > 1 ? `cycle-tab-${tab}` : undefined}>
        {#each WEEKDAYS as weekday, d (weekday)}
          {@const day = pattern[tab][d]}
          {@const options = optionsFor(day.types)}
          <div class="day-row" class:rest={day.types.length === 0}>
            <span class="weekday">{weekday}</span>
            <div class="toggles" role="group" aria-label={`${weekday} activities`}>
              {#each ACTIVITIES as a (a.type)}
                <button
                  type="button"
                  class="toggle"
                  style:--accent={`var(--color-${a.type})`}
                  aria-pressed={day.types.includes(a.type)}
                  aria-label={`${ACTIVITY_LABEL[a.type]} on ${weekday}`}
                  title={a.label}
                  onclick={() => toggle(d, a.type)}
                >
                  {SHORT[a.type]}
                </button>
              {/each}
            </div>
            {#if options.length || day.exercises.length}
              <div class="day-exercises">
                <ExerciseList
                  entries={day.exercises}
                  {options}
                  context={`on ${weekday}`}
                  before={validStart ? start : undefined}
                  onadd={(x) => addExercise(d, x)}
                  onupdate={(id, patch) => updateExercise(d, id, patch)}
                  onremove={(id) => removeExercise(d, id)}
                />
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    <footer class="foot">
      <div class="summary" aria-live="polite">
        {#if validStart}
          <p class="summary-main">
            {dateFmt.format(fromISO(start))} – {dateFmt.format(fromISO(end))}
          </p>
          <p class="summary-sub">
            {totalWeeks} {totalWeeks === 1 ? 'week' : 'weeks'} · {sessionCount}
            {sessionCount === 1 ? 'session' : 'sessions'}
          </p>
        {:else}
          <p class="summary-sub">Pick a start date from today on.</p>
        {/if}
      </div>
      <label class="check">
        <input type="checkbox" bind:checked={replace} />
        Replace existing plans in these dates
      </label>
      <div class="actions">
        <button type="button" class="btn" onclick={() => dialog?.close()}>Cancel</button>
        <button type="submit" class="btn btn-primary" disabled={!validStart || sessionCount === 0}>Add to calendar</button>
      </div>
    </footer>
  </form>
</dialog>

<style>
  .cycle {
    width: min(var(--size-dialog), calc(100vw - 2 * var(--space-4)));
    max-width: none;
    max-height: calc(100dvh - 2 * var(--space-6));
    padding: 0;
    border: 0;
    border-radius: var(--radius-xl);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-drawer);
  }

  .cycle[open] {
    animation: rise var(--dur-slow) var(--ease-out);
  }

  .cycle::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .cycle[open] {
      animation: none;
    }
  }

  .inner {
    display: grid;
    grid-template-rows: auto 1fr auto;
    max-height: inherit;
  }

  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-6) var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-tight);
  }

  .sub {
    margin: var(--space-1) 0 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: 0 var(--space-6) var(--space-4);
    overflow-y: auto;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-3);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .field.wide {
    grid-column: 1 / -1;
  }

  .field-label {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  input[type='text'],
  input[type='date'],
  input[type='number'],
  select {
    height: var(--size-control);
    width: 100%;
    padding: 0 var(--space-3);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-md);
  }

  input::placeholder {
    color: var(--color-text-muted);
  }

  input:hover:not(:disabled),
  select:hover {
    border-color: var(--color-text-muted);
  }

  input:focus-visible,
  select:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .with-unit {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .unit {
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  .tab {
    height: var(--size-control-sm);
    padding-inline: var(--space-3);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-full);
    background: var(--color-control);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    cursor: pointer;
  }

  .tab:hover {
    background: var(--color-control-hover);
  }

  .tab:active {
    background: var(--color-control-pressed);
  }

  .tab[aria-selected='true'] {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-on-primary);
    font-weight: var(--weight-semibold);
  }

  .tab:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .copy {
    margin-inline-start: auto;
  }

  .week {
    display: flex;
    flex-direction: column;
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  .day-row {
    display: grid;
    grid-template-columns: var(--size-weekday-col) 1fr;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
  }

  .day-exercises {
    grid-column: 2 / -1;
    max-width: var(--size-drawer);
  }

  .day-row + .day-row {
    border-top: var(--space-px) solid var(--color-border);
  }

  .weekday {
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
  }

  .day-row.rest .weekday {
    color: var(--color-text-muted);
  }

  .toggles {
    display: flex;
    gap: var(--space-1);
  }

  .toggle {
    display: grid;
    place-items: center;
    width: var(--size-control);
    height: var(--size-control);
    padding: 0;
    border: var(--size-plan-bar) solid var(--accent);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    cursor: pointer;
    transition: background-color var(--dur-fast) var(--ease-standard);
  }

  .toggle:hover {
    background: var(--color-control-hover);
  }

  .toggle:active {
    background: var(--color-control-pressed);
  }

  .toggle[aria-pressed='true'] {
    background: var(--accent);
    color: var(--color-on-activity);
  }

  .toggle:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-4);
    padding: var(--space-4) var(--space-6) var(--space-6);
    border-top: var(--space-px) solid var(--color-border);
  }

  .summary p {
    margin: 0;
  }

  .summary-main {
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
  }

  .summary-sub {
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  .check {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .check input {
    width: var(--space-4);
    height: var(--space-4);
    accent-color: var(--color-primary);
  }

  .check input:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    margin-inline-start: auto;
  }

  /* sm breakpoint */
  @media (max-width: 36rem) {
    .fields {
      grid-template-columns: 1fr;
    }
    .day-row {
      grid-template-columns: 1fr auto;
    }
    .day-exercises {
      grid-column: 1 / -1;
    }
  }
</style>
