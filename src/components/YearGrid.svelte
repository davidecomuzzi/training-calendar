<script lang="ts">
  import { focusTo } from '../lib/focus'
  import { addDays, clampToYear, dayOf, weeksOfMonth, type Day } from '../lib/dates'
  import { bar, dayLabel, paint } from '../lib/cells'
  import { openPlanTypes, typesOn } from '../lib/store.svelte'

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
  }

  let { year, today, focusIso = $bindable(), selecting, picked, current, onopen, onpick }: Props = $props()


  const COLUMNS = 4
  const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  // Fixed three-letter labels: en-GB Intl gives "Sept", which breaks the rhythm.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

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

  function onDayClick(iso: string, e: MouseEvent) {
    // Shift extends a range, Cmd/Ctrl toggles one day; both start selecting.
    if (selecting || e.shiftKey || e.metaKey || e.ctrlKey) onpick(iso, e.shiftKey)
    else onopen(iso)
  }

  export function focusDay(iso: string) {
    focusIso = iso
    focusTo(root?.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`))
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
            <span class="month-label" style:grid-row={`1 / span ${weeks.length}`} aria-hidden="true">{MONTHS[month]}</span>
            {#each weeks as week (week.number)}
              {#each week.days as day, i (i)}
                {#if day}
                  {@const types = typesOn(day.iso)}
                  {@const planned = openPlanTypes(day.iso)}
                  <button
                    type="button"
                    class="day-cell"
                    class:active={types.length > 0}
                    class:planned={planned.length > 0}
                    class:today={day.iso === today}
                    class:picked={picked.has(day.iso)}
                    class:current={day.iso === current}
                    style:--fill={paint(types)}
                    style:--bar={bar(planned)}
                    data-iso={day.iso}
                    tabindex={day.iso === focusIso ? 0 : -1}
                    aria-label={dayLabel(day, types, planned, today) + (day.iso === current ? ', shown in details' : '')}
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
    font: var(--font-caption);
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    user-select: none;
  }

  /* Reads bottom to top along the left edge of the month, starting at its first row. */
  .month-label {
    font: var(--font-overline);
    line-height: 1;
    grid-column: 1;
    align-self: start;
    justify-self: center;
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text);
    user-select: none;
  }

  .weekday.weekend {
    color: var(--color-text);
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
