<script lang="ts">
  import { focusTo } from '../lib/focus'
  import { tick } from 'svelte'
  import { bar, dayLabel, paint } from '../lib/cells'
  import { addDays, dayOf, weeksOfMonth } from '../lib/dates'
  import { openPlanTypes, typesOn } from '../lib/store.svelte'

  interface Props {
    year: number
    /** 0-11 */
    month: number
    today: string
    /** Day shown in the panel below. */
    current: string
    /** Selection mode: taps pick days instead of opening them. */
    selecting: boolean
    picked: ReadonlySet<string>
    onopen: (iso: string) => void
    onpick: (iso: string, range: boolean) => void
    /** Show the month holding this day (arrow keys past the month's edge). */
    onshow: (iso: string) => void
    /** Previous (-1) or next (1) month, from a horizontal swipe. */
    onswipe: (step: -1 | 1) => void
    /** A day held down (touch or pen): starts a selection, or picks a range while selecting. */
    onlongpress: (iso: string) => void
  }

  let { year, month, today, current, selecting, picked, onopen, onpick, onshow, onswipe, onlongpress }: Props = $props()

  const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  const weeks = $derived(weeksOfMonth(year, month))
  const monthName = $derived(monthFmt.format(new Date(Date.UTC(year, month, 1))))
  const first = $derived(weeks.flatMap((w) => w.days).find((d) => d !== null)!.iso)
  const inMonth = (iso: string) => {
    const d = dayOf(iso)
    return d.year === year && d.month === month
  }
  /** Last day focused here, so the tab stop follows the arrow keys. */
  let focused = $state<string | null>(null)
  /** The one tab stop: the last focused day, else the shown day, else today, else the 1st (within this month). */
  const stop = $derived([focused, current, today].find((iso) => iso && inMonth(iso)) ?? first)

  let root: HTMLElement | undefined = $state()

  export async function focusDay(iso: string) {
    await tick()
    focusTo(root?.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`))
  }

  const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

  async function onkeydown(e: KeyboardEvent) {
    const from = e.target instanceof HTMLElement ? e.target.dataset.iso : undefined
    if (!from) return
    const weekday = dayOf(from).weekday
    let next: string
    if (e.key in MOVES) next = addDays(from, MOVES[e.key])
    else if (e.key === 'Home') next = addDays(from, -weekday)
    else if (e.key === 'End') next = addDays(from, 6 - weekday)
    else return
    e.preventDefault()
    // Home / End stay inside the month; arrows may cross into the next or previous one.
    if (!inMonth(next)) {
      if (e.key === 'Home' || e.key === 'End') return
      onshow(next)
    }
    await focusDay(next)
    if (selecting && e.shiftKey && e.key in MOVES) onpick(next, true)
  }

  function onDayClick(iso: string, e: MouseEvent) {
    // The lift after a swipe or a long press is not a tap on a day.
    if (swiped || pressed) {
      pressed = false
      return
    }
    if (selecting || e.shiftKey || e.metaKey || e.ctrlKey) onpick(iso, e.shiftKey)
    else onopen(iso)
  }

  /*
   * Horizontal swipe changes month. The grid keeps vertical panning for the page
   * (touch-action: pan-y), so a sideways drag arrives here as pointer events.
   */
  let start: { x: number; y: number } | null = null
  let swiped = false
  const SWIPE_MIN = 48

  /*
   * Long press (touch or pen): held still on a day for LONG_PRESS_MS. Moving more
   * than PRESS_SLOP, lifting, or the page taking the gesture for a scroll cancels it.
   */
  const LONG_PRESS_MS = 500
  const PRESS_SLOP = 10
  let pressTimer: ReturnType<typeof setTimeout> | undefined
  let pressed = false
  let touching = false

  function cancelPress() {
    clearTimeout(pressTimer)
    pressTimer = undefined
  }

  function onpointerdown(e: PointerEvent) {
    touching = e.pointerType !== 'mouse'
    if (!touching) return
    start = { x: e.clientX, y: e.clientY }
    swiped = false
    pressed = false
    const iso = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-iso]')?.dataset.iso : undefined
    cancelPress()
    if (iso)
      pressTimer = setTimeout(() => {
        pressTimer = undefined
        pressed = true
        onlongpress(iso)
      }, LONG_PRESS_MS)
  }

  function onpointermove(e: PointerEvent) {
    if (!start || !pressTimer) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > PRESS_SLOP) cancelPress()
  }

  /** No callout or menu on a held day (Android opens a context menu on long press). */
  function oncontextmenu(e: MouseEvent) {
    if (touching && e.target instanceof Element && e.target.closest('[data-iso]')) e.preventDefault()
  }

  function onpointerup(e: PointerEvent) {
    cancelPress()
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    start = null
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) return
    // The click that may follow the lift is not a tap on a day.
    swiped = true
    setTimeout(() => (swiped = false), 0)
    onswipe(dx < 0 ? 1 : -1)
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class="month"
  class:selecting
  bind:this={root}
  role="group"
  aria-label={selecting
    ? `${monthName}, selecting days: Enter or Space picks a day, Shift with arrows picks a range`
    : `${monthName}, use arrow keys to move between days`}
  {onkeydown}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {oncontextmenu}
  onpointercancel={() => {
    start = null
    cancelPress()
  }}
>
  <div class="row head" aria-hidden="true">
    {#each WEEKDAYS as w, i (i)}
      <span class="weekday" class:weekend={i > 4}>{w}</span>
    {/each}
  </div>
  {#each weeks as week (week.number)}
    <div class="row">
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
            tabindex={day.iso === stop ? 0 : -1}
            aria-label={dayLabel(day, types, planned, today) + (day.iso === current ? ', shown below' : '')}
            aria-current={day.iso === today ? 'date' : undefined}
            aria-pressed={selecting ? picked.has(day.iso) : undefined}
            onfocus={() => (focused = day.iso)}
            onclick={(e) => onDayClick(day.iso, e)}
          >
            {day.date}
          </button>
        {:else}
          <span class="pad"></span>
        {/if}
      {/each}
    </div>
  {/each}
  <!-- Always six rows high, so the day panel below stays put from month to month. -->
  {#each { length: 6 - weeks.length } as _, i (i)}
    <div class="row filler" aria-hidden="true"></div>
  {/each}
</div>

<style>
  /* One month, seven columns as wide as the screen allows (48pt cells on an iPhone 16). */
  .month {
    --gap: var(--space-1);
    --cell: min(var(--size-cell-month), calc((100cqw - 6 * var(--gap)) / 7));
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--gap);
    touch-action: pan-y;
  }

  .row {
    display: grid;
    grid-template-columns: repeat(7, var(--cell));
    grid-auto-rows: var(--cell);
    gap: var(--gap);
  }

  .row.filler {
    height: var(--cell);
  }

  .row.head {
    grid-auto-rows: auto;
    padding-block-end: var(--space-1);
  }

  .weekday {
    font: var(--font-caption);
    text-align: center;
    color: var(--color-text-muted);
    user-select: none;
  }

  .weekday.weekend {
    color: var(--color-text);
  }
</style>
