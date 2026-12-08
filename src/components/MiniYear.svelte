<script lang="ts">
  import { focusTo } from '../lib/focus'
  import { bar, monthSummary, paint } from '../lib/cells'
  import { dayOf, weeksOfMonth } from '../lib/dates'
  import { openPlanTypes, typesOn } from '../lib/store.svelte'

  interface Props {
    year: number
    today: string
    /** Day shown in the panel: its month is outlined. */
    current: string
    /** Open a month (0-11) in the month view. */
    onmonth: (month: number) => void
  }

  let { year, today, current, onmonth }: Props = $props()

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const months = $derived(MONTHS.map((name, m) => ({ name, m, weeks: weeksOfMonth(year, m) })))
  const shown = $derived(dayOf(current))

  let root: HTMLElement | undefined = $state()

  export function focusMonth(month: number) {
    focusTo(root?.querySelector<HTMLButtonElement>(`[data-month="${month}"]`))
  }
</script>

<!-- The phone's year at a glance: twelve small months, each one button that opens it. -->
<div class="year" bind:this={root} role="group" aria-label={`${year}, months`}>
  {#each months as { name, m, weeks } (m)}
    <button
      type="button"
      class="mini"
      class:current={shown.year === year && shown.month === m}
      data-month={m}
      aria-label={monthSummary(year, m, today)}
      onclick={() => onmonth(m)}
    >
      <span class="label" aria-hidden="true">{name}</span>
      <span class="days" aria-hidden="true">
        {#each weeks as week (week.number)}
          {#each week.days as day, i (i)}
            {#if day}
              {@const types = typesOn(day.iso)}
              {@const planned = openPlanTypes(day.iso)}
              <span
                class="cell"
                class:active={types.length > 0}
                class:planned={planned.length > 0}
                class:today={day.iso === today}
                style:--fill={paint(types)}
                style:--bar={bar(planned)}
              ></span>
            {:else}
              <span></span>
            {/if}
          {/each}
        {/each}
      </span>
    </button>
  {/each}
</div>

<style>
  /* Three months across, four down: the whole year on one iPhone 16 screen. */
  .year {
    --col-gap: var(--space-2);
    --gap: var(--space-0-5);
    --pad: var(--space-1-5);
    /* Seven cells and their gaps fill a third of the width, inside each month's padding. */
    --cell: min(
      var(--size-cell-mini),
      calc(((100cqw - 2 * var(--col-gap)) / 3 - 2 * var(--pad) - 6 * var(--gap)) / 7)
    );
    container-type: inline-size;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-3) var(--col-gap);
  }

  .mini {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1-5);
    padding: var(--pad) var(--pad) var(--space-2);
    border: 0;
    border-radius: var(--radius-lg);
    background: var(--color-month-card);
    color: var(--color-text);
    cursor: pointer;
    transition: background-color var(--dur-fast) var(--ease-standard);
  }

  @media (hover: hover) {
    .mini:hover {
      background: var(--color-control-hover);
    }
  }

  .mini:active {
    background: var(--color-control-pressed);
  }

  .mini:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  /* The month of the day shown in the month view: the same ring as the shown day. */
  .mini.current {
    box-shadow: inset 0 0 0 var(--size-today-ring) var(--color-text);
  }

  .label {
    font: var(--font-overline);
    align-self: flex-start;
    padding-inline-start: var(--space-0-5);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
  }

  /* Always six week rows, so months line up across each row of the grid. */
  .days {
    display: grid;
    grid-template-columns: repeat(7, var(--cell));
    grid-template-rows: repeat(6, var(--cell));
    gap: var(--gap);
  }

  .cell {
    position: relative;
    border-radius: var(--radius-xs);
    background: var(--color-cell);
  }

  .cell.active {
    background: var(--fill);
  }

  /* Planned, not done: a thin bar in the activity colour along the bottom. */
  .cell.planned::before {
    content: '';
    position: absolute;
    inset-inline: var(--space-0-5);
    bottom: var(--space-0-5);
    height: var(--size-plan-bar-mini);
    border-radius: var(--radius-full);
    background: var(--bar);
  }

  .cell.active.planned::before {
    box-shadow: 0 0 0 var(--space-px) var(--color-bg);
  }

  .cell.today {
    box-shadow: inset 0 0 0 var(--size-today-ring) var(--color-text);
  }

  .cell.today.active {
    box-shadow:
      inset 0 0 0 var(--size-today-ring) var(--color-text),
      inset 0 0 0 calc(var(--size-today-ring) * 2) var(--color-bg);
  }

  @media (prefers-reduced-motion: reduce) {
    .mini {
      transition: none;
    }
  }
</style>
