<script lang="ts">
  import { addDays, clampToYear, dayOf, weeksOfMonth, type Day } from '../lib/dates'
  import { ACTIVITY_LABEL, openPlanTypes, sessionsOn, typesOn, type ActivityType } from '../lib/store.svelte'

  interface Props {
    year: number
    today: string
    /** Day holding the grid's single tab stop. */
    focusIso: string
    /** Selection mode: clicks pick days instead of opening them. */
    selecting: boolean
    picked: ReadonlySet<string>
    /** Day shown in the side panel. */
    current: string
    onopen: (iso: string) => void
    /** Pick a day; `range` extends from the last picked day. */
    onpick: (iso: string, range: boolean) => void
    /** Pick (or unpick, if all picked) every day of a month. */
    onpickmonth: (month: number) => void
  }

  let { year, today, focusIso = $bindable(), selecting, picked, current, onopen, onpick, onpickmonth }: Props = $props()

  const MONTH_NAMES = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' })

  const COLUMNS = 4
  const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  // Fixed three-letter labels: en-GB Intl gives "Sept", which breaks the rhythm.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

  // One column per quarter, three month blocks stacked in each.
  const columns = $derived(
    Array.from({ length: COLUMNS }, (_, q) =>
      Array.from({ length: 3 }, (_, i) => ({ month: q * 3 + i, weeks: weeksOfMonth(year, q * 3 + i) })),
    ),
  )
  /** Every month reserves 6 week rows so months line up across columns. */
  const MONTH_ROWS = 6
  const rows = 3 * MONTH_ROWS

  let root: HTMLElement | undefined = $state()

  /** Solid colour, or a diagonal split for several types. Always an image so it can layer. */
  function paint(types: ActivityType[]): string | undefined {
    if (types.length === 0) return undefined
    if (types.length === 1) return `linear-gradient(var(--color-${types[0]}), var(--color-${types[0]}))`
    const step = 100 / types.length
    const stops = types.map((t, i) => `var(--color-${t}) ${i * step}% ${(i + 1) * step}%`)
    return `linear-gradient(135deg, ${stops.join(', ')})`
  }

  /** Horizontal segments, one per planned type, for the bar along the bottom of the cell. */
  function bar(types: ActivityType[]): string | undefined {
    if (types.length === 0) return undefined
    const step = 100 / types.length
    const stops = types.map((t, k) => `var(--color-${t}) ${k * step}% ${(k + 1) * step}%`)
    return `linear-gradient(90deg, ${stops.join(', ')})`
  }

  const names = (types: ActivityType[]) => types.map((t) => ACTIVITY_LABEL[t]).join(', ')

  function label(day: Day, done: ActivityType[], planned: ActivityType[]): string {
    const date = longDate.format(new Date(Date.UTC(day.year, day.month, day.date)))
    const parts: string[] = []
    if (done.length) {
      const count = sessionsOn(day.iso).length
      parts.push(`done: ${names(done)}${count > done.length ? ` (${count} sessions)` : ''}`)
    }
    if (planned.length) parts.push(`${day.iso < today ? 'missed' : 'planned'}: ${names(planned)}`)
    return `${date}, ${parts.length ? parts.join('; ') : 'nothing logged'}`
  }

  function onDayClick(iso: string, e: MouseEvent) {
    // Shift extends a range, Cmd/Ctrl toggles one day; both start selecting.
    if (selecting || e.shiftKey || e.metaKey || e.ctrlKey) onpick(iso, e.shiftKey)
    else onopen(iso)
  }

  export function focusDay(iso: string) {
    focusIso = iso
    root?.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`)?.focus()
  }

  const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

  function onkeydown(e: KeyboardEvent) {
    if (!(e.target instanceof HTMLElement) || !e.target.dataset.iso) return
    const weekday = dayOf(focusIso).weekday
    let next: string
    if (e.key in MOVES) next = addDays(focusIso, MOVES[e.key])
    else if (e.key === 'Home') next = addDays(focusIso, -weekday)
    else if (e.key === 'End') next = addDays(focusIso, 6 - weekday)
    else return
    e.preventDefault()
    const target = clampToYear(next, year)
    focusDay(target)
    // Shift+arrow extends the selection while selecting.
    if (selecting && e.shiftKey && e.key in MOVES) onpick(target, true)
  }
</script>

<div class="year">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="columns"
    class:selecting
    style:--rows={rows}
    bind:this={root}
    role="group"
    aria-label={selecting
      ? `${year}, selecting days: Enter or Space picks a day, Shift with arrows picks a range`
      : `${year}, use arrow keys to move between days`}
    {onkeydown}
  >
    {#each columns as column, c (c)}
      <div class="column">
        <div class="row head" aria-hidden="true">
          <span></span>
          {#each WEEKDAYS as w, i (i)}
            <span class="weekday" class:weekend={i > 4}>{w}</span>
          {/each}
        </div>

        {#each column as { month, weeks } (month)}
          <div class="row month">
            <!-- One vertical label per month, spanning its rows in the narrow first column. -->
            {#if selecting}
              <button
                type="button"
                class="month-label month-pick"
                style:grid-row={`1 / span ${weeks.length}`}
                aria-label={`Pick all of ${MONTH_NAMES.format(new Date(Date.UTC(2000, month, 1)))}`}
                onclick={() => onpickmonth(month)}
              >
                {MONTHS[month]}
              </button>
            {:else}
              <span class="month-label" style:grid-row={`1 / span ${weeks.length}`} aria-hidden="true">{MONTHS[month]}</span>
            {/if}
            {#each weeks as week (week.number)}
              {#each week.days as day, i (i)}
                {#if day}
                  {@const types = typesOn(day.iso)}
                  {@const planned = openPlanTypes(day.iso)}
                  <button
                    type="button"
                    class="day"
                    class:active={types.length > 0}
                    class:planned={planned.length > 0}
                    class:today={day.iso === today}
                    class:picked={picked.has(day.iso)}
                    class:current={day.iso === current}
                    style:--fill={paint(types)}
                    style:--bar={bar(planned)}
                    data-iso={day.iso}
                    tabindex={day.iso === focusIso ? 0 : -1}
                    aria-label={label(day, types, planned) + (day.iso === current ? ', shown in details' : '')}
                    aria-current={day.iso === today ? 'date' : undefined}
                    aria-pressed={selecting ? picked.has(day.iso) : undefined}
                    onfocus={() => (focusIso = day.iso)}
                    onclick={(e) => onDayClick(day.iso, e)}
                  >
                    {day.date}
                  </button>
                {:else}
                  <span class="pad"></span>
                {/if}
              {/each}
            {/each}
          </div>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .year {
    container-type: size;
    height: 100%;
    min-height: 0;
  }

  .columns {
    --gap: var(--space-1);
    --plan-bar-inset: calc(var(--cell) * 0.18);
    --plan-bar-bottom: calc(var(--cell) * 0.1);
    --month-gap: var(--space-4);
    --col-gap: var(--space-4);
    --card-pad: var(--space-2);
    /* Everything in a month card's width except its 7 cells. */
    --gutter: calc(var(--size-month-label) + 2 * var(--card-pad));
    --head: 0.7;
    --cell-by-width: calc(
      (100cqw - 3 * var(--col-gap) - 4 * (var(--gutter) + 7 * var(--gap))) / 28
    );
    --cell-by-height: calc(
      (100cqh - 3 * var(--month-gap) - 6 * var(--card-pad) - var(--rows) * var(--gap)) / (var(--rows) + var(--head))
    );
    --cell: min(3.5rem, var(--cell-by-width), var(--cell-by-height));

    display: grid;
    grid-template-columns: repeat(4, auto);
    justify-content: center;
    /* Sit right under the header; spare height goes below. */
    align-content: start;
    column-gap: var(--col-gap);
    height: 100%;
  }

  .column {
    display: flex;
    flex-direction: column;
    gap: var(--month-gap);
  }

  .row {
    display: grid;
    grid-template-columns: var(--size-month-label) repeat(7, var(--cell));
    grid-auto-rows: var(--cell);
    gap: var(--gap);
  }

  /*
   * Each month is a card of fixed height (6 week rows), so months line up
   * across columns and every gap between cards is the same.
   */
  .row.month {
    grid-template-rows: repeat(6, var(--cell));
    padding: var(--card-pad);
    border-radius: var(--radius-lg);
    background: var(--color-month-card);
  }

  .row.head {
    grid-auto-rows: calc(var(--cell) * var(--head));
    padding-inline: var(--card-pad);
    margin-block-end: calc(var(--space-1) - var(--month-gap));
  }

  .weekday {
    display: grid;
    place-items: center;
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    user-select: none;
  }

  /* Reads bottom to top along the left edge of the month, starting at its first row. */
  .month-label {
    grid-column: 1;
    align-self: start;
    justify-self: center;
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    line-height: 1;
    font-size: var(--text-xs);
    font-weight: var(--weight-bold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text);
    user-select: none;
  }

  .weekday.weekend {
    color: var(--color-text);
  }

  .day {
    position: relative;
    display: grid;
    place-items: center;
    width: var(--cell);
    height: var(--cell);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    --cell-bg: var(--color-cell);
    background: var(--cell-bg);
    color: var(--color-text-muted);
    font: inherit;
    font-size: max(var(--text-xs), calc(var(--cell) * 0.34));
    font-weight: var(--weight-medium);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    cursor: pointer;
    transition:
      transform var(--dur-fast) var(--ease-standard),
      background-color var(--dur-fast) var(--ease-standard),
      filter var(--dur-fast) var(--ease-standard);
  }

  .day.active {
    background: var(--fill);
    color: var(--color-on-activity);
    font-weight: var(--weight-semibold);
  }

  /* Planned, not done yet: a bar in the activity colour along the bottom. */
  .day.planned::before {
    content: '';
    position: absolute;
    inset-inline: var(--plan-bar-inset);
    bottom: var(--plan-bar-bottom);
    height: var(--size-plan-bar);
    border-radius: var(--radius-full);
    background: var(--bar);
    pointer-events: none;
  }

  /* On a filled (done) day the bar gets a page-coloured outline to stand apart from the fill. */
  .day.active.planned::before {
    box-shadow: 0 0 0 var(--size-plan-bar-outline) var(--color-bg);
  }

  .day:hover {
    z-index: 1;
    --cell-bg: var(--color-cell-hover);
    color: var(--color-text);
  }

  .day.active:hover {
    color: var(--color-on-activity);
    filter: saturate(1.15) brightness(1.06);
  }

  .day:active {
    transform: scale(0.94);
  }

  /* Day shown in the side panel, and days picked while selecting: dark ring on the darker cell shade. */
  .day.current,
  .day.picked {
    z-index: 1;
    --cell-bg: var(--color-cell-hover);
    color: var(--color-text);
    box-shadow: inset 0 0 0 var(--size-today-ring) var(--color-text);
  }

  /* On a coloured (done) day, a thin page-coloured gap keeps the ring apart from the fill. */
  .day.today.active,
  .day.current.active,
  .day.picked.active {
    box-shadow:
      inset 0 0 0 var(--size-today-ring) var(--color-text),
      inset 0 0 0 calc(var(--size-today-ring) * 2) var(--color-bg);
  }

  .day.current.active,
  .day.picked.active {
    color: var(--color-on-activity);
  }

  .day:focus-visible {
    z-index: 2;
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .day.today {
    color: var(--color-text);
    font-weight: var(--weight-bold);
    box-shadow: inset 0 0 0 var(--size-today-ring) var(--color-text);
  }

  .day.today.active {
    color: var(--color-on-activity);
  }

  .selecting .day {
    cursor: cell;
  }

  /* While selecting, the label fills the whole column height so it is an easy target. */
  .month-pick {
    align-self: stretch;
    justify-self: stretch;
    display: flex;
    justify-content: flex-end;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xs);
    background: none;
    font-family: inherit;
    text-decoration: underline;
    text-underline-offset: var(--space-0-5);
    cursor: pointer;
  }

  .month-pick:hover {
    text-decoration-thickness: var(--space-0-5);
  }

  .month-pick:active {
    color: var(--color-text-muted);
  }

  .month-pick:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  @media (prefers-reduced-motion: reduce) {
    .day {
      transition: none;
    }
    .day:active {
      transform: none;
    }
  }

  /* md breakpoint (tokens: primitive.breakpoint.md) */
  @media (max-width: 64rem) {
    .year {
      container-type: inline-size;
      height: auto;
    }
    .columns {
      --cell: min(3rem, calc((100cqw - var(--col-gap) - 2 * (var(--gutter) + 7 * var(--gap))) / 14));
      grid-template-columns: repeat(2, auto);
      row-gap: var(--month-gap);
      height: auto;
    }
  }

  /* sm breakpoint (tokens: primitive.breakpoint.sm) */
  @media (max-width: 36rem) {
    .columns {
      --cell: min(3rem, calc((100cqw - var(--gutter) - 7 * var(--gap)) / 7));
      grid-template-columns: auto;
    }
  }
</style>
