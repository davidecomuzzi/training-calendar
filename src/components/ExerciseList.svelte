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
    /** Library exercises offered as "+ name" buttons under the list. */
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

  /** Add buttons of the exercises not in the list yet. */
  const addButtons = () => [...(root?.querySelectorAll<HTMLButtonElement>('.add') ?? [])]

  async function add(exerciseId: string) {
    const index = available.findIndex((x) => x.id === exerciseId)
    const id = onadd(exerciseId)
    await tick()
    // Editable: straight to the first value. Pick-only: on the next add button to add another,
    // or, once every exercise is added, on the new row's remove button.
    const buttons = addButtons()
    if (id && editable) root?.querySelector<HTMLInputElement>(`[data-entry="${id}"] input`)?.focus()
    else if (buttons.length) buttons[Math.min(index, buttons.length - 1)].focus()
    else root?.querySelector<HTMLButtonElement>(`[data-entry="${id}"] button`)?.focus()
  }

  async function remove(entryId: string) {
    const exerciseId = entries.find((e) => e.id === entryId)?.exerciseId
    onremove(entryId)
    await tick()
    // Back on the exercise's own add button, now offered again.
    const button = root?.querySelector<HTMLButtonElement>(`.add[data-exercise="${exerciseId}"]`) ?? addButtons()[0]
    button?.focus()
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
          <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
            <Icon name="trash" />
          </button>
        </li>
      {/each}
    </ul>
  {:else if entries.length && stacked}
    <!-- No column headings: each field carries its unit ("3 × 5", "20 kg", "RPE 8"). -->
    <ul class="stack">
      {#each entries as e (e.id)}
        {@const name = entryName(e)}
        {@const prev = lastOf(e)}
        {@const last = lastText(prev)}
        {@const gain = gainText(e, prev)}
        {@const describedBy = last ? `last-${e.id}` : undefined}
        <li class="entry stacked" data-entry={e.id}>
          <div class="title-row">
            <span class="name">{name}</span>
            <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
              <Icon name="trash" />
            </button>
          </div>
          <button
            type="button"
            class="hand-toggle"
            role="switch"
            aria-checked={!!e.hands}
            aria-label={`${name} per hand ${context}`}
            onclick={() => toggleHands(e)}
          >
            <span class="switch-label">Per hand</span>
            <span class="track" aria-hidden="true"><span class="knob"></span></span>
          </button>
          {#each rowsOf(e) as row (row.hand ?? 'both')}
            <div class="value-row">
              {#if !loadOnly}
                <input
                  type="number"
                  class="short"
                  inputmode="numeric"
                  min="0"
                  max="99"
                  aria-label={fieldLabel(name, row.hand, 'sets')}
                  aria-describedby={describedBy}
                  value={e.sets}
                  oninput={(ev) => set(e, row.hand, 'sets', ev.currentTarget.value, 99)}
                />
                <span class="unit" aria-hidden="true">×</span>
                <input
                  type="number"
                  class="short"
                  inputmode="numeric"
                  min="0"
                  max="999"
                  aria-label={fieldLabel(name, row.hand, 'reps')}
                  aria-describedby={describedBy}
                  value={row.reps}
                  oninput={(ev) => set(e, row.hand, 'reps', ev.currentTarget.value, 999)}
                />
              {/if}
              <span class="field">
                <input
                  type="text"
                  class="kg"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="–"
                  aria-label={fieldLabel(name, row.hand, 'weight in kg')}
                  aria-describedby={describedBy}
                  value={row.weight ?? ''}
                  aria-invalid={bad[key(e, 'kg', row.hand)] || undefined}
                  oninput={(ev) => setWeight(e, row.hand, ev.currentTarget.value)}
                />
                <span class="unit" aria-hidden="true">kg</span>
              </span>
              <!-- After the load, so the fields stay put when Per hand is switched; RPE stays at the right edge. -->
              {#if row.hand}
                <span class="hand" title={HAND_LABEL[row.hand]} aria-hidden="true">{HAND_LABEL[row.hand][0]}</span>
              {/if}
              {#if rated}
                <span class="field rpe">
                  <span class="unit" aria-hidden="true">RPE</span>
                  <input
                    type="text"
                    class="short"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="–"
                    aria-label={fieldLabel(name, row.hand, 'RPE, 1 to 10, optional,')}
                    aria-describedby={describedBy}
                    value={row.rpe ?? ''}
                    aria-invalid={bad[key(e, 'rpe', row.hand)] || undefined}
                    oninput={(ev) => setRpe(e, row.hand, ev.currentTarget.value)}
                  />
                </span>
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
          <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(e.id)}>
            <Icon name="trash" />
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
    <div class="adds" role="group" aria-label={`Add exercise ${context}`}>
      {#each available as x (x.id)}
        {@const name = x.name || 'Untitled exercise'}
        <button
          type="button"
          class="add"
          data-exercise={x.id}
          aria-label={`Add ${name} ${context}`}
          onclick={() => add(x.id)}
        >
          <span aria-hidden="true">+</span>
          {name}
        </button>
      {/each}
    </div>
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
  /* Name and remove, then the Per hand switch, then the values: airy rows. */
  .entry.stacked {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-3);
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: var(--space-1-5);
  }

  .title-row .name {
    flex: 1;
  }

  /* Finger exercises: each in its own box (border, raised surface), stacked with a small gap. */
  .stack {
    gap: var(--space-2);
  }

  .stack > .entry {
    padding: var(--space-4) var(--space-3);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  .value-row {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  /* A field and its unit sit close together; tight enough for a framed card in the narrowest panel. */
  .field {
    display: inline-flex;
    align-items: center;
    gap: var(--space-0-5);
    margin-inline-start: var(--space-1);
  }

  /* Fields may give up a few pixels in the narrowest panel rather than overflow the card. */
  .value-row input {
    flex: 0 1 auto;
    min-width: 0;
  }

  /* RPE sits at the row's right edge, apart from sets, reps and kg. */
  .field.rpe {
    margin-inline-start: auto;
  }

  .value-row input.short {
    width: var(--size-num-input-narrow);
  }

  .value-row input.kg {
    width: var(--size-num-input);
  }

  .unit {
    font: var(--font-caption);
    flex: none;
    color: var(--color-text-muted);
  }

  /* "L" / "R" after the kg, a little apart from its unit and in the text colour so it reads as the hand. */
  .hand {
    font: var(--font-caption);
    font-weight: var(--weight-semibold);
    flex: none;
    margin-inline-start: var(--space-1-5);
    color: var(--color-text);
  }

  /* "Per hand": a small switch with its label; the knob slides right and the track fills when on. */
  .hand-toggle {
    font: var(--font-caption);
    align-self: flex-start;
    /* Its label lines up with the name above; the padding is only for the hover area. */
    margin-block: calc(-1 * var(--space-1));
    margin-inline-start: calc(-1 * var(--space-1));
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
    min-height: var(--size-control-sm);
    padding: 0 var(--space-1);
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-muted);
    white-space: nowrap;
    cursor: pointer;
  }

  .track {
    position: relative;
    flex: none;
    width: var(--size-switch-width);
    height: var(--size-switch-height);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-full);
    background: var(--color-surface);
    transition: background var(--dur-fast) var(--ease-standard);
  }

  .knob {
    position: absolute;
    top: 50%;
    left: var(--space-0-5);
    width: var(--size-switch-knob);
    height: var(--size-switch-knob);
    border-radius: var(--radius-full);
    background: var(--color-border-strong);
    transform: translateY(-50%);
    transition:
      left var(--dur-fast) var(--ease-standard),
      background var(--dur-fast) var(--ease-standard);
  }

  @media (hover: hover) {
    .hand-toggle:hover {
      background: var(--color-control-hover);
      color: var(--color-text);
    }

    .hand-toggle:hover .track {
      border-color: var(--color-text-muted);
    }
  }

  .hand-toggle:active {
    background: var(--color-control-pressed);
  }

  .hand-toggle[aria-checked='true'] {
    color: var(--color-text);
  }

  .hand-toggle[aria-checked='true'] .track {
    border-color: var(--color-primary);
    background: var(--color-primary);
  }

  .hand-toggle[aria-checked='true'] .knob {
    left: calc(100% - var(--size-switch-knob) - var(--space-0-5));
    background: var(--color-on-primary);
  }

  @media (hover: hover) {
    .hand-toggle[aria-checked='true']:hover .track {
      border-color: var(--color-primary-hover);
      background: var(--color-primary-hover);
    }
  }

  .hand-toggle:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .hand-toggle:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* Last values, then the planned step right after them. */
  .entry.stacked .last {
    justify-content: flex-start;
    margin-top: 0;
  }

  .entry.stacked .gain {
    padding-inline-end: 0;
    white-space: nowrap;
  }

  /* Remove stays quiet until pointed at or focused. */
  .remove {
    color: var(--color-text-muted);
  }

  .remove:focus-visible {
    color: var(--color-text);
  }

  @media (hover: hover) {
    .remove:hover {
      color: var(--color-text);
    }
  }

  .values {
    font: var(--font-body-sm);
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
    font: var(--font-overline);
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
    font: var(--font-caption);
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: calc(-1 * var(--space-1));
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
    font: var(--font-label);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .times {
    font: var(--font-body-sm);
    color: var(--color-text-muted);
  }

  input {
    font: var(--font-field-sm);
    width: 100%;
    height: var(--size-control-sm);
    padding: 0 var(--space-1-5);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    text-align: center;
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

  @media (hover: hover) {
    input:hover {
      border-color: var(--color-text-muted);
    }
  }

  .add:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  /* Fields: a quiet focus, the border darkens and thickens to 2px in place (no ring around it). */
  input:focus-visible {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }

  input[aria-invalid='true']:focus-visible {
    border-color: var(--color-danger);
    outline-color: var(--color-danger);
  }

  .icon-btn.small {
    width: var(--size-control-sm);
    height: var(--size-control-sm);
  }

  /* One button per library exercise not added yet; they wrap in the narrow panel. */
  .adds {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1-5);
  }

  .add {
    font: var(--font-label);
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--size-control-sm);
    padding: 0 var(--space-2);
    text-align: start;
    border: var(--space-px) dashed var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    cursor: pointer;
  }

  @media (hover: hover) {
    .add:hover {
      border-style: solid;
      background: var(--color-control-hover);
    }
  }

  .add:active {
    background: var(--color-control-pressed);
  }

  .add:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
