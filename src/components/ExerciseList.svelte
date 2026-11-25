<script lang="ts">
  import { tick } from 'svelte'
  import { kgOnly, type ActivityType } from '../lib/activities'
  import { parseCount, parseKg, type EntryPatch, type Exercise, type ExerciseEntry } from '../lib/exercises'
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

  function valueText(e: ExerciseEntry): string {
    if (loadOnly) return e.weight !== null ? `${e.weight} kg` : '–'
    return `${e.sets} × ${e.reps}${e.weight !== null ? ` · ${e.weight} kg` : ''}`
  }

  /** Finger strength assessments: sets and reps are fixed at 1 × 1, only the load is entered. */
  const loadOnly = $derived(!!type && kgOnly(type))

  function lastOf(e: ExerciseEntry): ExerciseEntry | undefined {
    const t = type ?? exerciseType(e)
    if (!before || !t) return undefined
    return lastEntryBefore(before, e.exerciseId, t)?.entry
  }

  function lastText(prev: ExerciseEntry | undefined): string | undefined {
    if (!prev) return undefined
    const { sets, reps, weight } = prev
    if (loadOnly) return weight !== null ? `Last: ${weight} kg` : undefined
    return `Last: ${sets} × ${reps}${weight !== null ? ` · ${weight} kg` : ''}`
  }

  /** Planned weight above the last one used, e.g. "+1 kg"; nothing when equal or lower. */
  function gainText(e: ExerciseEntry, prev: ExerciseEntry | undefined): string | undefined {
    if (!planned || e.weight === null || prev?.weight == null) return undefined
    const gain = Math.round((e.weight - prev.weight) * 100) / 100
    return gain > 0 ? `+${gain} kg` : undefined
  }

  let root: HTMLElement | undefined = $state()

  function set(entryId: string, field: 'sets' | 'reps', value: string, max: number) {
    const n = parseCount(value, max)
    if (n !== undefined) onupdate?.(entryId, { [field]: n })
  }

  /** Entries whose kg field holds text that is not a weight. */
  let badWeight = $state<Record<string, boolean>>({})

  function setWeight(entryId: string, value: string) {
    const n = parseKg(value)
    badWeight[entryId] = n === undefined
    if (n !== undefined) onupdate?.(entryId, { weight: n })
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
          <span class="values">{valueText(e)}</span>
          <button type="button" class="icon-btn small" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
            <Icon name="close" />
          </button>
        </li>
      {/each}
    </ul>
  {:else if entries.length}
    <div class="head" class:load-only={loadOnly} aria-hidden="true">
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
              oninput={(ev) => set(e.id, 'sets', ev.currentTarget.value, 99)}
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
              oninput={(ev) => set(e.id, 'reps', ev.currentTarget.value, 999)}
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
            aria-invalid={badWeight[e.id] || undefined}
            oninput={(ev) => setWeight(e.id, ev.currentTarget.value)}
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

  .head,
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

  .values {
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* Finger strength assessment: name, load, remove. */
  .head.load-only,
  .entry.load-only {
    grid-template-columns: 1fr var(--size-num-input-wide) var(--size-control-sm);
  }

  .head {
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
