<script lang="ts">
  /*
   * Plan a training cycle: a start and a number of weeks, then a focus (finger
   * strength or endurance). Once those are set, one week appears as a table of
   * days by category; it repeats for every week of the cycle.
   */
  import { ACTIVITY_LABEL, CATEGORIES, orderTypes, type ActivityType } from '../lib/activities'
  import { fromISO, todayISO } from '../lib/dates'
  import type { EntryPatch, ExerciseEntry } from '../lib/exercises'
  import { cycleEnd, expandCycle, nextMonday, type Pattern } from '../lib/plan'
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
  type Focus = Extract<ActivityType, 'strength' | 'endurance'>
  const FOCUSES: Focus[] = ['strength', 'endurance']
  const FOCUS_LABEL: Record<Focus, string> = { strength: 'Strength', endurance: 'Endurance' }
  /** The table's columns: finger training (the focus type) and conditioning (its activities). */
  type Column = 'finger' | 'conditioning'
  const CONDITIONING = CATEGORIES.find((c) => c.id === 'conditioning')!.activities.map((a) => a.type)
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  let dialog: HTMLDialogElement | undefined = $state()
  /** No focus until the user picks one; the week table waits for it. */
  let focus = $state<Focus | null>(null)
  const today = todayISO()
  let start = $state(nextMonday(today))
  let weeks = $state(4)
  let replace = $state(true)
  let rows = $state(WEEKDAYS.map(() => ({ finger: [] as ExerciseEntry[], conditioning: [] as ExerciseEntry[] })))

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  })

  /** Library exercises each column offers in "+ Add exercise". */
  const options = $derived({
    finger: focus ? exercisesFor(focus) : [],
    conditioning: CONDITIONING.flatMap((t) => exercisesFor(t)),
  })

  /** Switching focus drops finger exercises of the other type (they belong to a different plan type). */
  function setFocus(f: Focus) {
    focus = f
    for (const r of rows) r.finger = r.finger.filter((e) => exerciseType(e) === f)
  }

  function addExercise(day: number, column: Column, exerciseId: string): string | undefined {
    // Start from the last logged values before the cycle starts, else library defaults.
    const entry = entryForDay(exerciseId, validStart ? start : today)
    if (!entry) return undefined
    rows[day][column].push(entry)
    return entry.id
  }

  function updateExercise(day: number, column: Column, entryId: string, patch: EntryPatch) {
    const e = rows[day][column].find((x) => x.id === entryId)
    if (e) Object.assign(e, patch)
  }

  function removeExercise(day: number, column: Column, entryId: string) {
    rows[day][column] = rows[day][column].filter((x) => x.id !== entryId)
  }

  /** One week: finger exercises make a plan of the focus type, each conditioning exercise one of its own type. */
  const pattern = $derived<Pattern>([
    rows.map((r) => {
      const types: ActivityType[] = []
      if (r.finger.length && focus) types.push(focus)
      for (const e of r.conditioning) {
        const t = exerciseType(e)
        if (t) types.push(t)
      }
      return { types: orderTypes(types), note: '', exercises: [...r.finger, ...r.conditioning] }
    }),
  ])

  /** A cycle may start on any date, past ones included (e.g. a block already under way). */
  const validStart = $derived(/^\d{4}-\d{2}-\d{2}$/.test(start))
  const safeWeeks = $derived(Math.min(52, Math.max(1, Math.floor(weeks) || 1)))
  /** Start, weeks and focus chosen: the week table can be filled in. */
  const ready = $derived(validStart && weeks >= 1 && focus !== null)
  const days = $derived(ready ? expandCycle(start, pattern, safeWeeks) : [])
  const end = $derived(validStart ? cycleEnd(start, 1, safeWeeks) : '')
  const sessionCount = $derived(days.reduce((n, d) => n + d.types.length, 0))

  function apply(e: SubmitEvent) {
    e.preventDefault()
    if (!ready || !focus || sessionCount === 0) return
    applyCycle(days, { from: start, to: end, replace, name: `${FOCUS_LABEL[focus]} cycle` })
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
        <h2 id="cycle-title">Plan a training cycle</h2>
        <p class="sub">Choose when it starts, how long it lasts and its focus; then set one week, repeated every week.</p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      <div class="fields">
        <label class="field">
          <span class="field-label">Starts</span>
          <input type="date" bind:value={start} required />
        </label>
        <label class="field">
          <span class="field-label">Duration</span>
          <span class="with-unit">
            <input type="number" min="1" max="52" bind:value={weeks} required />
            <span class="unit">weeks</span>
          </span>
        </label>
      </div>

      <fieldset class="focus">
        <legend class="field-label">Focus</legend>
        <div class="focus-options">
          {#each FOCUSES as f (f)}
            <label class="focus-option" style:--accent={`var(--color-${f})`}>
              <input type="radio" name="cycle-focus" value={f} checked={focus === f} onchange={() => setFocus(f)} />
              <span class="marker small solid" aria-hidden="true"></span>
              {FOCUS_LABEL[f]}
            </label>
          {/each}
        </div>
      </fieldset>

      {#if ready && focus}
      <table class="week">
        <thead>
          <tr>
            <th scope="col"><span class="sr-only">Day</span></th>
            <th scope="col">Finger training <span class="col-tag">· {FOCUS_LABEL[focus]}</span></th>
            <th scope="col">Conditioning</th>
          </tr>
        </thead>
        <tbody>
          {#each WEEKDAYS as weekday, d (weekday)}
            {@const row = rows[d]}
            <tr class:rest={!row.finger.length && !row.conditioning.length}>
              <th scope="row" class="weekday">{weekday}</th>
              {#each [['finger', `finger training on ${weekday}`], ['conditioning', `conditioning on ${weekday}`]] as const as [column, context] (column)}
                <td>
                  {#if options[column].length || row[column].length}
                    <ExerciseList
                      entries={row[column]}
                      options={options[column]}
                      {context}
                      before={validStart ? start : undefined}
                      onadd={(x) => addExercise(d, column, x)}
                      onupdate={(id, patch) => updateExercise(d, column, id, patch)}
                      onremove={(id) => removeExercise(d, column, id)}
                    />
                  {:else}
                    <p class="empty">
                      No {column === 'finger' ? ACTIVITY_LABEL[focus].toLowerCase() : 'conditioning'} exercises yet. Add them in the Exercise library.
                    </p>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
      {/if}
    </div>

    <footer class="foot">
      <div class="summary" aria-live="polite">
        {#if ready}
          <p class="summary-main">
            {dateFmt.format(fromISO(start))} – {dateFmt.format(fromISO(end))}
          </p>
          <p class="summary-sub">
            {safeWeeks} {safeWeeks === 1 ? 'week' : 'weeks'} · {sessionCount}
            {sessionCount === 1 ? 'session' : 'sessions'}
          </p>
        {:else}
          <p class="summary-sub">{validStart && weeks >= 1 ? 'Pick a focus to set up the week.' : 'Pick a start date and a duration.'}</p>
        {/if}
      </div>
      <label class="check">
        <input type="checkbox" bind:checked={replace} />
        Replace existing plans in these dates
      </label>
      <div class="actions">
        <button type="button" class="btn" onclick={() => dialog?.close()}>Cancel</button>
        <button type="submit" class="btn btn-primary" disabled={!ready || sessionCount === 0}>Add to calendar</button>
      </div>
    </footer>
  </form>
</dialog>

<style>
  .cycle {
    width: min(var(--size-dialog-wide), calc(100vw - 2 * var(--space-4)));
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
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-3);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .field-label {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  input[type='date'],
  input[type='number'] {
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

  input:hover:not(:disabled) {
    border-color: var(--color-text-muted);
  }

  input:focus-visible {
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

  /* Focus: two pill radios, Strength or Endurance. */
  .focus {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .focus legend {
    padding: 0;
    margin-bottom: var(--space-1-5);
  }

  .focus-options {
    display: flex;
    gap: var(--space-2);
  }

  .focus-option {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--size-control);
    padding-inline: var(--space-3) var(--space-4);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-full);
    background: var(--color-surface);
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    cursor: pointer;
  }

  .focus-option:hover {
    background: var(--color-control-hover);
  }

  .focus-option:active {
    background: var(--color-control-pressed);
  }

  .focus-option:has(input:checked) {
    border-color: var(--color-primary);
    box-shadow: inset 0 0 0 var(--space-px) var(--color-primary);
    font-weight: var(--weight-semibold);
  }

  .focus-option:has(input:focus-visible) {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .focus-option input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  /* The week: days down the side, Finger training and Conditioning across. */
  .week {
    width: 100%;
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }

  .week th,
  .week td {
    padding: var(--space-3);
    text-align: start;
    vertical-align: top;
  }

  .week thead th {
    padding-block: var(--space-2);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
    border-bottom: var(--space-px) solid var(--color-border);
  }

  .week thead th:first-child {
    width: var(--size-weekday-col);
  }

  .col-tag {
    font-weight: var(--weight-medium);
  }

  .week tbody tr + tr > * {
    border-top: var(--space-px) solid var(--color-border);
  }

  .week td + td {
    border-inline-start: var(--space-px) solid var(--color-border);
  }

  .weekday {
    padding-top: calc(var(--space-3) + var(--space-1));
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
  }

  tr.rest .weekday {
    color: var(--color-text-muted);
  }

  .empty {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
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
  }
</style>
