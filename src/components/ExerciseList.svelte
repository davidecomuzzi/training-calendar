<script lang="ts">
  import { tick } from 'svelte'
  import { kgOnly, perHand, type ActivityType } from '../lib/activities'
  import {
    HAND_LABEL,
    HANDS,
    joinHands,
    parseCount,
    parseKg,
    parseRpe,
    setHand,
    splitHands,
    valuesText,
    type EntryPatch,
    type Exercise,
    type ExerciseEntry,
    type Hand,
  } from '../lib/exercises'
  import { entryName, exerciseType, lastEntryBefore } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    entries: readonly ExerciseEntry[]
    /** Library exercises offered in "+ Add exercise". */
    options: readonly Exercise[]
    /** Added to labels, e.g. "planned", "done" or "on Monday". */
    context: string
    /** Adds a library exercise; returns the new entry id. */
    onadd: (exerciseId: string) => string | undefined
    /** Omit for a pick-only list: values show as text and cannot be edited here. */
    onupdate?: (entryId: string, patch: EntryPatch) => void
    onremove: (entryId: string) => void
    /** Show each exercise's last logged values before this day. */
    before?: string
    /** Activity the entries belong to; defaults to each exercise's own (training) type. */
    type?: ActivityType
    /** Plans: show how much a weight is above the last one used ("+1 kg"). */
    planned?: boolean
  }

  let { entries, options, context, onadd, onupdate, onremove, before, type, planned = false }: Props = $props()

  const editable = $derived(!!onupdate)

  /** Library exercises not in the list yet: each one can be added once. */
  const available = $derived(options.filter((x) => !entries.some((e) => e.exerciseId === x.id)))

  /** Finger strength assessments: sets and reps are fixed at 1 × 1, only the load is entered. */
  const loadOnly = $derived(!!type && kgOnly(type))

  /**
   * Finger exercises: name on its own row with a "Per hand" toggle, values below it
   * (one row, or a Left and a Right row). Logs also get an optional RPE.
   */
  const stacked = $derived(editable && !!type && perHand(type))
  const rated = $derived(stacked && !planned)

  /** Value rows of a stacked entry: one for both hands, or one per hand. */
  function rowsOf(e: ExerciseEntry): { hand?: Hand; reps: number; weight: number | null; rpe?: number }[] {
    const hands = e.hands
    if (!hands) return [{ reps: e.reps, weight: e.weight, rpe: e.rpe }]
    return HANDS.map((hand) => ({ hand, ...hands[hand] }))
  }

  /** "Half crimp lift left hand reps logged", or without the hand. */
  function fieldLabel(name: string, hand: Hand | undefined, field: string): string {
    return `${name}${hand ? ` ${hand} hand` : ''} ${field} ${context}`
  }

  function lastOf(e: ExerciseEntry): ExerciseEntry | undefined {
    const t = type ?? exerciseType(e)
    if (!before || !t) return undefined
    return lastEntryBefore(before, e.exerciseId, t)?.entry
  }

  function lastText(prev: ExerciseEntry | undefined): string | undefined {
    if (!prev || (loadOnly && prev.weight === null)) return undefined
    return `Last: ${valuesText(prev, loadOnly)}`
  }

  /** Planned weight above the last one used, e.g. "+1 kg"; nothing when equal or lower. */
  function gainText(e: ExerciseEntry, prev: ExerciseEntry | undefined): string | undefined {
    if (!planned || e.weight === null || prev?.weight == null) return undefined
    const gain = Math.round((e.weight - prev.weight) * 100) / 100
    return gain > 0 ? `+${gain} kg` : undefined
  }

  let root: HTMLElement | undefined = $state()

  /** One value of an entry, or of one hand when it is logged per hand. */
  function update(e: ExerciseEntry, hand: Hand | undefined, patch: { reps?: number; weight?: number | null; rpe?: number }) {
    onupdate?.(e.id, hand ? setHand(e, hand, patch) : patch)
  }

  function set(e: ExerciseEntry, hand: Hand | undefined, field: 'sets' | 'reps', value: string, max: number) {
    const n = parseCount(value, max)
    if (n === undefined) return
    if (field === 'sets') onupdate?.(e.id, { sets: n })
    else update(e, hand, { reps: n })
  }

  /** Fields (entry id and hand) holding text that is not a weight or an RPE. */
  let bad = $state<Record<string, boolean>>({})

  const key = (e: ExerciseEntry, field: string, hand?: Hand) => `${e.id}-${field}-${hand ?? 'both'}`

  function setWeight(e: ExerciseEntry, hand: Hand | undefined, value: string) {
    const n = parseKg(value)
    bad[key(e, 'kg', hand)] = n === undefined
    if (n !== undefined) update(e, hand, { weight: n })
  }

  function setRpe(e: ExerciseEntry, hand: Hand | undefined, value: string) {
    const n = parseRpe(value)
    bad[key(e, 'rpe', hand)] = n === undefined
    if (n !== undefined) update(e, hand, { rpe: n ?? undefined })
  }

  function toggleHands(e: ExerciseEntry) {
    onupdate?.(e.id, e.hands ? joinHands(e) : splitHands(e))
  }

  async function add(e: Event & { currentTarget: HTMLSelectElement }) {
    const select = e.currentTarget
    const id = onadd(select.value)
    select.value = ''
    await tick()
    // Editable: straight to the first value. Pick-only: stay on the select to add the next one,
    // or, once every exercise is added and the select is gone, on the new row's remove button.
    if (id && editable) root?.querySelector<HTMLInputElement>(`[data-entry="${id}"] input`)?.focus()
    else if (select.isConnected) select.focus()
    else root?.querySelector<HTMLButtonElement>(`[data-entry="${id}"] button`)?.focus()
  }

  async function remove(entryId: string) {
    onremove(entryId)
    await tick()
    root?.querySelector<HTMLSelectElement>('select')?.focus()
  }
</script>

<div class="exercises" bind:this={root}>
  {#if entries.length && !editable}
    <ul>
      {#each entries as e (e.id)}
        {@const name = entryName(e)}
        <li class="entry pick" data-entry={e.id}>
          <span class="name">{name}</span>
          <span class="values">{valuesText(e, loadOnly)}</span>
          <button type="button" class="icon-btn small" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
            <Icon name="close" />
          </button>
        </li>
      {/each}
    </ul>
  {:else if entries.length && stacked}
    <div class="cols values-grid" class:load-only={loadOnly} class:rated aria-hidden="true">
      <span></span>
      {#if !loadOnly}
        <span>Sets</span>
        <span>Reps</span>
      {/if}
      <span>kg</span>
      {#if rated}<span>RPE</span>{/if}
    </div>
    <ul>
      {#each entries as e (e.id)}
        {@const name = entryName(e)}
        {@const prev = lastOf(e)}
        {@const last = lastText(prev)}
        {@const gain = gainText(e, prev)}
        {@const describedBy = last ? `last-${e.id}` : undefined}
        <li class="entry stacked" data-entry={e.id}>
          <div class="title-row">
            <span class="name">{name}</span>
            <button
              type="button"
              class="hand-toggle"
              aria-pressed={!!e.hands}
              aria-label={`${name} per hand ${context}`}
              onclick={() => toggleHands(e)}
            >
              Per hand
            </button>
            <button type="button" class="icon-btn small" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
              <Icon name="close" />
            </button>
          </div>
          {#each rowsOf(e) as row (row.hand ?? 'both')}
            <div class="values-grid" class:load-only={loadOnly} class:rated>
              <span class="hand" title={row.hand && HAND_LABEL[row.hand]} aria-hidden="true">
                {row.hand ? HAND_LABEL[row.hand][0] : ''}
              </span>
              {#if !loadOnly}
                <input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  max="99"
                  aria-label={fieldLabel(name, row.hand, 'sets')}
                  aria-describedby={describedBy}
                  value={e.sets}
                  oninput={(ev) => set(e, row.hand, 'sets', ev.currentTarget.value, 99)}
                />
                <input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  max="999"
                  aria-label={fieldLabel(name, row.hand, 'reps')}
                  aria-describedby={describedBy}
                  value={row.reps}
                  oninput={(ev) => set(e, row.hand, 'reps', ev.currentTarget.value, 999)}
                />
              {/if}
              <input
                type="text"
                inputmode="decimal"
                autocomplete="off"
                placeholder="–"
                aria-label={fieldLabel(name, row.hand, 'weight in kg')}
                aria-describedby={describedBy}
                value={row.weight ?? ''}
                aria-invalid={bad[key(e, 'kg', row.hand)] || undefined}
                oninput={(ev) => setWeight(e, row.hand, ev.currentTarget.value)}
              />
              {#if rated}
                <input
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="–"
                  aria-label={fieldLabel(name, row.hand, 'RPE, 1 to 10, optional,')}
                  aria-describedby={describedBy}
                  value={row.rpe ?? ''}
                  aria-invalid={bad[key(e, 'rpe', row.hand)] || undefined}
                  oninput={(ev) => setRpe(e, row.hand, ev.currentTarget.value)}
                />
              {/if}
            </div>
          {/each}
          {#if last}
            <span class="last" id={describedBy}>
              <span>{last}</span>
              {#if gain}<span class="gain">{gain}</span>{/if}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {:else if entries.length}
    <div class="cols" class:load-only={loadOnly} aria-hidden="true">
      <span>Exercise</span>
      {#if !loadOnly}
        <span>Sets</span>
        <span></span>
        <span>Reps</span>
      {/if}
      <span>kg</span>
      <span></span>
    </div>
    <ul>
      {#each entries as e (e.id)}
        {@const name = entryName(e)}
        {@const prev = lastOf(e)}
        {@const last = lastText(prev)}
        {@const gain = gainText(e, prev)}
        {@const describedBy = last ? `last-${e.id}` : undefined}
        <li class="entry" class:load-only={loadOnly} data-entry={e.id}>
          <span class="name">{name}</span>
          {#if !loadOnly}
            <input
              type="number"
              inputmode="numeric"
              min="0"
              max="99"
              aria-label={`${name} sets ${context}`}
              aria-describedby={describedBy}
              value={e.sets}
              oninput={(ev) => set(e, undefined, 'sets', ev.currentTarget.value, 99)}
            />
            <span class="times" aria-hidden="true">×</span>
            <input
              type="number"
              inputmode="numeric"
              min="0"
              max="999"
              aria-label={`${name} reps ${context}`}
              aria-describedby={describedBy}
              value={e.reps}
              oninput={(ev) => set(e, undefined, 'reps', ev.currentTarget.value, 999)}
            />
          {/if}
          <input
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="–"
            aria-label={`${name} weight in kg ${context}`}
            aria-describedby={describedBy}
            value={e.weight ?? ''}
            aria-invalid={bad[key(e, 'kg')] || undefined}
            oninput={(ev) => setWeight(e, undefined, ev.currentTarget.value)}
          />
          <button type="button" class="icon-btn small" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
            <Icon name="close" />
          </button>
          {#if last}
            <span class="last" id={describedBy}>
              <span>{last}</span>
              {#if gain}<span class="gain">{gain}</span>{/if}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if available.length}
    <select class="add" aria-label={`Add exercise ${context}`} onchange={add}>
      <option value="">+ Add exercise</option>
      {#each available as x (x.id)}
        <option value={x.id}>{x.name || 'Untitled exercise'}</option>
      {/each}
    </select>
  {/if}
</div>

<style>
  .exercises {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .cols,
  .entry {
    display: grid;
    grid-template-columns: 1fr var(--size-num-input) auto var(--size-num-input) var(--size-num-input-wide) var(--size-control-sm);
    align-items: center;
    gap: var(--space-1-5);
  }

  /* Pick-only (cycle pattern): name, values as text, remove. */
  .entry.pick {
    grid-template-columns: 1fr auto var(--size-control-sm);
  }

  /* Finger exercises: name row, then values (per hand: a Left and a Right row). */
  .entry.stacked {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-1-5);
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: var(--space-1-5);
  }

  .title-row .name {
    flex: 1;
  }

  .values-grid {
    display: grid;
    grid-template-columns: var(--size-hand-label) var(--size-num-input) var(--size-num-input) var(--size-num-input-wide);
    justify-content: start;
    align-items: center;
    /* Tighter than other rows so sets, reps, kg and RPE fit the narrowest side panel. */
    gap: var(--space-1);
  }

  .values-grid.rated {
    grid-template-columns:
      var(--size-hand-label) var(--size-num-input) var(--size-num-input) var(--size-num-input-wide)
      var(--size-num-input-narrow);
  }

  .values-grid.load-only {
    grid-template-columns: var(--size-hand-label) var(--size-num-input-wide);
  }

  .values-grid.load-only.rated {
    grid-template-columns: var(--size-hand-label) var(--size-num-input-wide) var(--size-num-input-narrow);
  }

  .hand {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--color-text-muted);
  }

  .hand-toggle {
    height: var(--size-control-sm);
    padding: 0 var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    white-space: nowrap;
    cursor: pointer;
  }

  .hand-toggle:hover {
    background: var(--color-control-hover);
    color: var(--color-text);
  }

  .hand-toggle:active {
    background: var(--color-control-pressed);
  }

  .hand-toggle[aria-pressed='true'] {
    border-color: var(--color-text);
    background: var(--color-text);
    color: var(--color-surface);
  }

  .hand-toggle[aria-pressed='true']:hover {
    border-color: var(--color-text-muted);
    background: var(--color-text-muted);
  }

  .hand-toggle:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .hand-toggle:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .entry.stacked .last {
    margin-top: 0;
  }

  .entry.stacked .gain {
    padding-inline-end: 0;
    white-space: nowrap;
  }

  .values {
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* Finger strength assessment: name, load, remove. */
  .cols.load-only,
  .entry.load-only {
    grid-template-columns: 1fr var(--size-num-input-wide) var(--size-control-sm);
  }

  .cols {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .last {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: calc(-1 * var(--space-1));
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  /* Under the kg field: the step up from the last weight. */
  .gain {
    padding-inline-end: calc(var(--size-control-sm) + var(--space-1-5));
    font-weight: var(--weight-semibold);
    color: var(--color-success);
  }

  /* Names wrap instead of being cut off in the narrow side panel. */
  .name {
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    line-height: var(--leading-tight);
    overflow-wrap: anywhere;
  }

  .times {
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  input {
    width: 100%;
    height: var(--size-control-sm);
    padding: 0 var(--space-1-5);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    text-align: end;
    appearance: textfield;
  }

  input[aria-invalid='true'] {
    border-color: var(--color-danger);
  }

  input::-webkit-inner-spin-button,
  input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  input::placeholder {
    color: var(--color-text-muted);
  }

  input:hover {
    border-color: var(--color-text-muted);
  }

  input:focus-visible,
  select:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .icon-btn.small {
    width: var(--size-control-sm);
    height: var(--size-control-sm);
  }

  .add {
    align-self: flex-start;
    height: var(--size-control-sm);
    padding: 0 var(--space-2);
    border: var(--space-px) dashed var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .add:hover {
    border-style: solid;
    background: var(--color-control-hover);
  }

  .add:active {
    background: var(--color-control-pressed);
  }
</style>
