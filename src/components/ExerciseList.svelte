<script lang="ts">
  import { focusTo } from '../lib/focus'
  import { tick } from 'svelte'
  import { GROUP_OF, handsByDefault, kgOnly, perHand, type ActivityType } from '../lib/activities'
  import {
    arrowKg,
    assessedLoad,
    groupEntries,
    isPlainArrow,
    groupsText,
    HAND_LABEL,
    HANDS,
    joinHands,
    parseCount,
    parseKg,
    parseRpe,
    percentOf,
    REST_MAX,
    REST_MIN,
    REST_STEP,
    setHand,
    splitHands,
    stepRest,
    valuesText,
    type EntryGroup,
    type EntryPatch,
    type Exercise,
    type ExerciseEntry,
    type Hand,
  } from '../lib/exercises'
  import { clockText, durationText } from '../lib/sets-done'
  import { entryName, exerciseType, inLibrary, lastEntriesBefore, latestAssessment, restOf, setRest } from '../lib/store.svelte'
  import { restLeft, setsDone, stopRest, toggleDone } from '../lib/workout.svelte'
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
    /** Adds another set group after the exercise's last one; returns its id. Omit for one group per exercise. */
    onaddgroup?: (entryId: string) => string | undefined
    /** Show each exercise's last logged values before this day. */
    before?: string
    /** Activity the entries belong to; defaults to each exercise's own (training) type. */
    type?: ActivityType
    /** Plans: show how much a weight is above the last one used ("+1 kg"). */
    planned?: boolean
    /** Today's draft log: each exercise ends with an accordion of its sets to tick off while training and a rest countdown. */
    live?: boolean
  }

  let { entries, options, context, onadd, onupdate, onremove, onaddgroup, before, type, planned = false, live = false }: Props = $props()

  const editable = $derived(!!onupdate)

  /** One item per exercise, with its set groups (each an entry: sets × reps at one load). */
  const groups = $derived(groupEntries(entries))

  /** Library exercises not in the list yet: each one can be added once (more set groups come from "Add sets"). */
  const available = $derived(options.filter((x) => !entries.some((e) => e.exerciseId === x.id)))

  /** Finger strength assessments: sets and reps are fixed at 1 × 1, only the load is entered. */
  const loadOnly = $derived(!!type && kgOnly(type))

  /** Several set groups per exercise: editable lists with values to repeat (not 1 × 1 assessments). */
  const grouped = $derived(editable && !!onaddgroup && !loadOnly)

  /**
   * Every editable list: each exercise in its own box, the name as a subheading, values
   * below it. Finger exercises add a "Per hand" toggle under the name (values: one row,
   * or a Left and a Right row) and, on logs, an optional RPE, except a 1 rep max (finger
   * strength assessment), which is a single all-out lift.
   */
  const stacked = $derived(editable && !!type)
  const fingers = $derived(!!type && perHand(type))
  const rated = $derived(stacked && fingers && !planned && !loadOnly)

  /**
   * Finger assessments test both hands: no Per hand switch. A 1 rep max puts "1 rep max (1 × 1)" under
   * the name and the Left and Right loads side by side.
   */
  const assessing = $derived(!!type && handsByDefault(type))

  /**
   * Training today: at the bottom of each exercise box, an accordion with a row of set
   * buttons per set group (tap one when it is done), the rest length to change, and the rest
   * countdown, started by each tick. Not on a 1 rep max (one lift).
   */
  const tracking = $derived(live && stacked && !planned && !loadOnly)

  /** The exercise's rest countdown is kept under its first set group's id. */
  const restKey = (g: EntryGroup) => g.entries[0].id

  /** Sets ticked and sets in all, over the exercise's set groups. */
  function progressOf(g: EntryGroup): { done: number; total: number } {
    let done = 0
    let total = 0
    for (const e of g.entries) {
      done += setsDone(e.id).filter((i) => i < e.sets).length
      total += e.sets
    }
    return { done, total }
  }

  /** Accordions the user opened or closed, by exercise; otherwise open once a set is ticked. */
  let opened = $state<Record<string, boolean>>({})

  /** Set indexes 0 to sets − 1. */
  const setIndexes = (sets: number) => Array.from({ length: sets }, (_, i) => i)

  /** Value rows of a stacked entry: one for both hands, or one per hand. */
  function rowsOf(e: ExerciseEntry): { hand?: Hand; reps: number; weight: number | null; rpe?: number }[] {
    const hands = e.hands
    if (!hands) return [{ reps: e.reps, weight: e.weight, rpe: e.rpe }]
    return HANDS.map((hand) => ({ hand, ...hands[hand] }))
  }

  /** "Half crimp lift set group 2" when the exercise has several, else the name. */
  function groupName(name: string, g: EntryGroup, i: number): string {
    return g.entries.length > 1 ? `${name} set group ${i + 1}` : name
  }

  /** "Half crimp lift left hand reps logged", or without the hand. */
  function fieldLabel(name: string, hand: Hand | undefined, field: string): string {
    return `${name}${hand ? ` ${hand} hand` : ''} ${field} ${context}`
  }

  /** Set groups of the exercise logged the last time before this day. */
  function lastOf(g: EntryGroup): ExerciseEntry[] {
    const t = type ?? exerciseType(g.entries[0])
    if (!before || !t) return []
    return lastEntriesBefore(before, g.exerciseId, t)?.entries ?? []
  }

  function lastText(prev: ExerciseEntry[]): string | undefined {
    if (!prev.length || (loadOnly && prev[0].weight === null)) return undefined
    return `Last: ${groupsText(prev, loadOnly)}`
  }

  /**
   * Planned weights above the last ones used, e.g. "+1 kg" (each set group against the
   * same group last time, or its last one); nothing when equal or lower.
   */
  function gainText(g: EntryGroup, prev: ExerciseEntry[]): string | undefined {
    if (!planned || !prev.length) return undefined
    const gains = new Set<number>()
    g.entries.forEach((e, i) => {
      const p = prev[Math.min(i, prev.length - 1)]
      if (e.weight === null || p.weight === null) return
      const gain = Math.round((e.weight - p.weight) * 100) / 100
      if (gain > 0) gains.add(gain)
    })
    return gains.size ? [...gains].map((n) => `+${n} kg`).join(', ') : undefined
  }

  /** Training logs and plans: the exercise's latest assessment as of this day, for the share under each kg. */
  function assessmentOf(g: EntryGroup) {
    if (!before || !type || GROUP_OF[type] !== 'training') return undefined
    return latestAssessment(g.exerciseId, before)
  }

  /** A load as a whole percentage of the assessed one (that hand's own when per hand). */
  function shareOf(test: ReturnType<typeof assessmentOf>, weight: number | null, hand?: Hand): number | undefined {
    return test ? percentOf(weight, assessedLoad(test.entries, hand)) : undefined
  }

  /** The kg field's descriptions: the Last line and the share under it, when shown. */
  const describe = (...ids: (string | undefined | false)[]) => ids.filter(Boolean).join(' ') || undefined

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

  /** Up / Down in a kg field step the load (`arrowKg`); the caret stays put. */
  function stepWeight(ev: KeyboardEvent & { currentTarget: HTMLInputElement }, e: ExerciseEntry, hand?: Hand) {
    const n = arrowKg(ev, ev.currentTarget.value)
    if (isPlainArrow(ev)) ev.preventDefault()
    if (n === undefined) return
    bad[key(e, 'kg', hand)] = false
    update(e, hand, { weight: n })
  }

  function setRpe(e: ExerciseEntry, hand: Hand | undefined, value: string) {
    const n = parseRpe(value)
    bad[key(e, 'rpe', hand)] = n === undefined
    if (n !== undefined) update(e, hand, { rpe: n ?? undefined })
  }

  /** "Per hand" applies to every set group of the exercise. */
  function toggleHands(g: EntryGroup) {
    const split = !g.entries[0].hands
    for (const e of g.entries) {
      if (split && !e.hands) onupdate?.(e.id, splitHands(e))
      if (!split && e.hands) onupdate?.(e.id, joinHands(e))
    }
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
    if (id && editable) focusTo(root?.querySelector<HTMLInputElement>(`[data-entry="${id}"] input`))
    else if (buttons.length) focusTo(buttons[Math.min(index, buttons.length - 1)])
    else focusTo(root?.querySelector<HTMLButtonElement>(`[data-entry="${id}"] button`))
  }

  async function addGroup(g: EntryGroup) {
    const id = onaddgroup?.(g.entries[g.entries.length - 1].id)
    await tick()
    focusTo(root?.querySelector<HTMLInputElement>(`[data-entry="${id}"] input`))
  }

  /** Removes the whole exercise: every set group. */
  async function remove(g: EntryGroup) {
    for (const e of g.entries) onremove(e.id)
    await tick()
    // Back on the exercise's own add button, now offered again.
    const button = root?.querySelector<HTMLButtonElement>(`.add[data-exercise="${g.exerciseId}"]`) ?? addButtons()[0]
    focusTo(button)
  }

  /** Removes one set group; the last one left removes the exercise. */
  async function removeGroup(g: EntryGroup, e: ExerciseEntry) {
    if (g.entries.length === 1) return remove(g)
    onremove(e.id)
    await tick()
    focusTo(root?.querySelector<HTMLButtonElement>(`.add-group[data-exercise="${g.exerciseId}"]`))
  }
</script>

{#snippet lastLine(last: string | undefined, gain: string | undefined, id: string)}
  {#if last}
    <span class="last" {id}>
      <span>{last}</span>
      {#if gain}<span class="gain">{gain}</span>{/if}
    </span>
  {/if}
{/snippet}

{#snippet addGroupButton(g: EntryGroup, name: string)}
  {#if grouped}
    <button
      type="button"
      class="add-group"
      data-exercise={g.exerciseId}
      aria-label={`Add sets to ${name} ${context}`}
      onclick={() => addGroup(g)}
    >
      <span aria-hidden="true">+</span>
      Add sets
    </button>
  {/if}
{/snippet}

{#snippet countdown(left: number | undefined, key: string, name: string)}
  {#if left !== undefined && left > 0}
    <button type="button" class="rest running" aria-label={`Stop the rest timer, ${durationText(left)} left`} onclick={() => stopRest(key)}>
      <Icon name="timer" />
      {clockText(left)}
    </button>
  {:else if left === 0}
    <button type="button" class="rest over" aria-label="Rest over, clear the timer" onclick={() => stopRest(key)}>
      <Icon name="timer" />
      Go
    </button>
  {/if}
  <span class="sr-only" aria-live="polite">{left === 0 ? `${name}: rest over` : ''}</span>
{/snippet}

{#snippet workout(g: EntryGroup, name: string)}
  {@const key = restKey(g)}
  {@const left = restLeft(key)}
  {@const progress = progressOf(g)}
  {@const rest = restOf(g.exerciseId, type!)}
  {@const own = inLibrary(g.exerciseId)}
  {@const several = g.entries.length > 1}
  <details
    class="workout"
    open={opened[g.exerciseId] ?? progress.done > 0}
    ontoggle={(ev) => (opened[g.exerciseId] = ev.currentTarget.open)}
  >
    <summary>
      <Icon name="chevron-down" />
      <span class="workout-title">Sets and rest</span>
      <!-- Closed: how far along, and the countdown, so it can be followed without opening. -->
      <span class="workout-status">
        {#if left !== undefined && left > 0}
          <span class="status-time"><Icon name="timer" />{clockText(left)}</span>
        {:else if left === 0}
          <span class="status-go"><Icon name="timer" />Go</span>
        {:else if progress.done}
          {progress.done}/{progress.total}
        {/if}
      </span>
    </summary>
    <div class="workout-body">
      {#each g.entries as e, i (e.id)}
        {#if e.sets > 0}
          {@const done = setsDone(e.id)}
          {@const label = groupName(name, g, i)}
          <div class="set-row">
            {#if several}<span class="group-label">Set group {i + 1}</span>{/if}
            <!-- One round button per set, filled once done. -->
            <div class="set-buttons" role="group" aria-label={`${label} sets done today`}>
              {#each setIndexes(e.sets) as n (n)}
                <button
                  type="button"
                  class="set-button"
                  aria-pressed={done.includes(n)}
                  aria-label={`Set ${n + 1} of ${e.sets}`}
                  onclick={() => toggleDone(e.id, n, key, rest)}
                >
                  {n + 1}
                </button>
              {/each}
            </div>
          </div>
        {/if}
      {/each}
      <!-- The rest length (− 3:00 +), saved on the library exercise, then the countdown. -->
      <div class="rest-row">
        <div class="stepper" role="group" aria-label={`Rest between sets of ${name}`}>
          <span class="rest-label" aria-hidden="true">Rest</span>
          <button
            type="button"
            class="icon-btn small"
            aria-label={`${REST_STEP} seconds less rest`}
            disabled={!own || rest <= REST_MIN}
            onclick={() => setRest(g.exerciseId, stepRest(rest, -1))}
          >
            <Icon name="minus" />
          </button>
          <output class="rest-value" aria-live="polite">
            <span aria-hidden="true">{clockText(rest)}</span>
            <span class="sr-only">{durationText(rest)}</span>
          </output>
          <button
            type="button"
            class="icon-btn small"
            aria-label={`${REST_STEP} seconds more rest`}
            disabled={!own || rest >= REST_MAX}
            onclick={() => setRest(g.exerciseId, stepRest(rest, 1))}
          >
            <Icon name="plus" />
          </button>
        </div>
        {@render countdown(left, key, name)}
      </div>
    </div>
  </details>
{/snippet}

<div class="exercises" bind:this={root}>
  {#if entries.length && !editable}
    <ul>
      {#each groups as g (g.exerciseId)}
        {@const name = entryName(g.entries[0])}
        <li class="entry pick" data-entry={g.entries[0].id}>
          <span class="name">{name}</span>
          <span class="values">{groupsText(g.entries, loadOnly)}</span>
          <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(g)}>
            <Icon name="trash" />
          </button>
        </li>
      {/each}
    </ul>
  {:else if entries.length}
    <!-- No column headings: each field carries its unit ("3 × 5", "20 kg", "RPE 8"). -->
    <ul class="stack">
      {#each groups as g (g.exerciseId)}
        {@const name = entryName(g.entries[0])}
        {@const prev = lastOf(g)}
        {@const last = lastText(prev)}
        {@const gain = gainText(g, prev)}
        {@const describedBy = last ? `last-${g.entries[0].id}` : undefined}
        {@const several = g.entries.length > 1}
        {@const test = assessmentOf(g)}
        <li class="entry stacked">
          <div class="title-row">
            <span class="title">
              <span class="name">{name}</span>
              {#if loadOnly}<span class="subtitle">1 rep max (1 × 1)</span>{/if}
              <!-- The last time's values (and a plan's step up) as a subtitle under the name. -->
              {@render lastLine(last, gain, `last-${g.entries[0].id}`)}
            </span>
            <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(g)}>
              <Icon name="trash" />
            </button>
          </div>
          {#if fingers && !assessing}
          <button
            type="button"
            class="hand-toggle"
            role="switch"
            aria-checked={!!g.entries[0].hands}
            aria-label={`${name} per hand ${context}`}
            onclick={() => toggleHands(g)}
          >
            <span class="switch-label">Per hand</span>
            <span class="track" aria-hidden="true"><span class="knob"></span></span>
          </button>
          {/if}
          {#each g.entries as e, i (e.id)}
            {@const label = groupName(name, g, i)}
            <div class="set-group" data-entry={e.id}>
              {#if several}
                <!-- A heading row per group, so its remove button takes no width from the fields. -->
                <div class="group-head">
                  <span class="group-label">Set group {i + 1}</span>
                  <button
                    type="button"
                    class="icon-btn small remove"
                    aria-label={`Remove ${label} ${context}`}
                    onclick={() => removeGroup(g, e)}
                  >
                    <Icon name="close" />
                  </button>
                </div>
              {/if}
              {#if loadOnly}
                <!-- A 1 rep max: one load per hand, Left and Right side by side, each named above its field. -->
                <div class="loads">
                  {#each rowsOf(e) as row (row.hand ?? 'both')}
                    <div class="load">
                      <span class="load-label" aria-hidden="true">{row.hand ? HAND_LABEL[row.hand] : 'Both hands'}</span>
                      <span class="load-field">
                        <input
                          type="text"
                          class="kg"
                          inputmode="decimal"
                          autocomplete="off"
                          placeholder="–"
                          aria-label={fieldLabel(label, row.hand, '1 rep max in kg')}
                          aria-describedby={describedBy}
                          value={row.weight ?? ''}
                          aria-invalid={bad[key(e, 'kg', row.hand)] || undefined}
                          oninput={(ev) => setWeight(e, row.hand, ev.currentTarget.value)}
                          onkeydown={(ev) => stepWeight(ev, e, row.hand)}
                        />
                        <span class="unit" aria-hidden="true">kg</span>
                      </span>
                    </div>
                  {/each}
                </div>
              {:else}
              <div class="rows">
                {#each rowsOf(e) as row (row.hand ?? 'both')}
                  {@const share = shareOf(test, row.weight, row.hand)}
                  {@const shareId = share !== undefined && `share-${e.id}-${row.hand ?? 'both'}`}
                  <div class="value-row">
                      <input
                        type="number"
                        class="short"
                        inputmode="numeric"
                        min="0"
                        max="99"
                        aria-label={fieldLabel(label, row.hand, 'sets')}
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
                        aria-label={fieldLabel(label, row.hand, 'reps')}
                        aria-describedby={describedBy}
                        value={row.reps}
                        oninput={(ev) => set(e, row.hand, 'reps', ev.currentTarget.value, 999)}
                      />
                    <!-- One field: "49 kg", then a divider and its share of the latest assessment, "89%". -->
                    <label class="box kg-box">
                      <input
                        type="text"
                        class="kg"
                        inputmode="decimal"
                        autocomplete="off"
                        placeholder="–"
                        aria-label={fieldLabel(label, row.hand, 'weight in kg')}
                        aria-describedby={describe(describedBy, shareId)}
                        value={row.weight ?? ''}
                        aria-invalid={bad[key(e, 'kg', row.hand)] || undefined}
                        oninput={(ev) => setWeight(e, row.hand, ev.currentTarget.value)}
                        onkeydown={(ev) => stepWeight(ev, e, row.hand)}
                      />
                      <span class="unit" aria-hidden="true">kg</span>
                      {#if shareId}
                        <span class="share" id={shareId}>{share}%<span class="sr-only">{' of the latest assessment'}</span></span>
                      {/if}
                    </label>
                    <!-- After the load, so the fields stay put when Per hand is switched; RPE stays at the right edge. -->
                    {#if row.hand}
                      <span class="hand" title={HAND_LABEL[row.hand]} aria-hidden="true">{HAND_LABEL[row.hand][0]}</span>
                    {/if}
                    {#if rated}
                      <!-- Boxed like kg, the word first: "RPE 8". -->
                      <label class="box rpe">
                        <span class="unit" aria-hidden="true">RPE</span>
                        <input
                          type="text"
                          inputmode="decimal"
                          autocomplete="off"
                          placeholder="–"
                          aria-label={fieldLabel(label, row.hand, 'RPE, 1 to 10, optional,')}
                          aria-describedby={describedBy}
                          value={row.rpe ?? ''}
                          aria-invalid={bad[key(e, 'rpe', row.hand)] || undefined}
                          oninput={(ev) => setRpe(e, row.hand, ev.currentTarget.value)}
                        />
                      </label>
                    {/if}
                  </div>
                {/each}
              </div>
              {/if}
            </div>
          {/each}
          {@render addGroupButton(g, name)}
          {#if tracking}
            {@render workout(g, name)}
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
  /* A container, so the boxes can tighten in a narrow list (phones, the narrowest panel). */
  .exercises {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    container-type: inline-size;
  }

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

  /* Name and remove, then (finger exercises) the Per hand switch, then the values: airy rows. */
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


  /* Each exercise in its own box (border, raised surface), stacked with a small gap. */
  .stack {
    gap: var(--gap-item);
  }

  .stack > .entry {
    /* Inset on the narrow panel: card inset top and bottom, item gap at the sides for field width. */
    padding: var(--inset-card) var(--gap-item);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  /* A set group: its heading when there are several, then its value rows (one, or Left and Right). */
  .set-group,
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .set-group {
    gap: var(--space-1);
  }

  /* "Set group 2" and its remove button, a quiet line above the group's fields. */
  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-1-5);
  }

  .group-label {
    font: var(--font-caption);
    color: var(--color-text-muted);
  }

  /* Long values in the narrowest list: RPE wraps to a line of its own (still at the right) rather than overflow. */
  .value-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  .share {
    font: var(--font-caption);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /*
   * kg and RPE are boxes drawn like inputs, each as wide as what it holds: "49 kg | 85%",
   * "RPE 8". The input inside has no frame of its own; the box takes its hover, focus and
   * invalid states.
   */
  .box {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: var(--size-control-sm);
    padding-inline: var(--space-1-5);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    cursor: text;
  }

  /* A narrow list (phones, the narrowest panel): tighter boxes, so a per hand row fits. */
  @container (max-width: 20rem) {
    .box {
      padding-inline: var(--space-1);
    }
  }

  /* kg a little apart from the reps. */
  .kg-box {
    margin-inline-start: var(--space-1);
  }

  /* The input fits its number, so "49 kg" reads as one; without field sizing it keeps a fixed
     width with the number against its word. */
  .value-row .box input {
    flex: none;
    width: var(--size-num-input-narrow);
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    text-align: end;
  }

  @supports (field-sizing: content) {
    .value-row .box input {
      field-sizing: content;
      width: auto;
      min-width: var(--space-2);
      text-align: start;
    }
  }

  .box input:focus-visible {
    outline: none;
  }

  /* "| 89%" right after the unit: a hairline divider, then the share. */
  .kg-box .share {
    flex: none;
    display: flex;
    align-items: center;
    align-self: stretch;
    margin-block: var(--space-1-5);
    margin-inline-start: var(--space-1);
    padding-inline-start: var(--space-1-5);
    border-inline-start: var(--space-px) solid var(--color-border-strong);
  }

  @media (hover: hover) {
    .box:hover {
      border-color: var(--color-text-muted);
    }
  }

  .box:has(input:focus-visible) {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }

  .box:has(input[aria-invalid='true']) {
    border-color: var(--color-danger);
  }

  .box:has(input[aria-invalid='true']:focus-visible) {
    outline-color: var(--color-danger);
  }

  /* RPE sits at the row's right edge, apart from sets, reps and kg. */
  .box.rpe {
    margin-inline-start: auto;
  }

  /* Sets and reps: plain number fields that may give up a few pixels in the narrowest panel. */
  .value-row input.short {
    flex: 0 1 auto;
    width: var(--size-num-input-narrow);
    min-width: 0;
  }

  .unit {
    font: var(--font-caption);
    flex: none;
    color: var(--color-text-muted);
  }

  /* Name, then subtitles under it: "1 rep max (1 × 1)", the Last line. */
  .title {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    min-width: 0;
  }

  /* The exercise name, one step under the card's overline. */
  .entry.stacked .name {
    font: var(--font-subheading);
  }

  /* "1 rep max (1 × 1)": what is entered, under the name. */
  .subtitle {
    font: var(--font-caption);
    color: var(--color-text-muted);
  }

  /* 1 rep max: Left and Right side by side, each label above its field. */
  .loads {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-item) var(--gap-group);
  }

  .load {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .load-label {
    font: var(--font-caption);
    font-weight: var(--weight-semibold);
    color: var(--color-text);
  }

  .load-field {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .load input.kg {
    width: var(--size-num-input);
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

  /*
   * "Sets and rest": an accordion closing the exercise box, a hairline above it. The summary
   * runs edge to edge as the tap target; the chevron turns when open.
   */
  .workout {
    margin-inline: calc(-1 * var(--gap-item));
    margin-block-end: calc(-1 * var(--inset-card));
    border-block-start: var(--space-px) solid var(--color-border);
  }

  summary {
    font: var(--font-label);
    display: flex;
    align-items: center;
    gap: var(--space-1-5);
    min-height: var(--size-control);
    padding: 0 var(--gap-item);
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
    color: var(--color-text);
    list-style: none;
    cursor: pointer;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary > :global(.icon) {
    color: var(--color-text-muted);
    transform: rotate(-90deg);
    transition: transform var(--dur-fast) var(--ease-standard);
  }

  .workout[open] summary > :global(.icon) {
    transform: none;
  }

  .workout[open] summary {
    border-radius: 0;
  }

  @media (hover: hover) {
    summary:hover {
      background: var(--color-control-hover);
    }
  }

  summary:active {
    background: var(--color-control-pressed);
  }

  summary:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: calc(-1 * var(--size-focus-ring));
  }

  .workout-title {
    flex: 1;
  }

  /* Progress or the countdown at the summary's end, only while closed (open, the body shows them). */
  .workout-status {
    display: inline-flex;
    align-items: center;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .workout[open] .workout-status {
    display: none;
  }

  .status-time,
  .status-go {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text);
  }

  .status-go {
    color: var(--color-success);
  }

  .workout-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-1) var(--gap-item) var(--inset-card);
  }

  .set-row {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .set-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1-5);
  }

  /* Rest length on the left, the countdown at the right. */
  .rest-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .stepper {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .rest-label {
    font: var(--font-caption);
    margin-inline-end: var(--space-1);
    color: var(--color-text-muted);
  }

  .rest-value {
    font: var(--font-label);
    min-width: var(--size-num-input-narrow);
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  /* A round button per set: outlined while to do, filled in the activity colour once done. */
  .set-button {
    font: var(--font-label);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--size-control-sm);
    height: var(--size-control-sm);
    padding: 0;
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-full);
    background: var(--color-surface);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition:
      background var(--dur-fast) var(--ease-standard),
      border-color var(--dur-fast) var(--ease-standard);
  }

  .set-button[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--color-on-activity);
  }

  @media (hover: hover) {
    .set-button:hover {
      border-color: var(--color-text-muted);
      background: var(--color-control-hover);
    }

    .set-button[aria-pressed='true']:hover {
      border-color: var(--color-text);
      background: var(--accent);
    }
  }

  .set-button:active {
    background: var(--color-control-pressed);
  }

  .set-button[aria-pressed='true']:active {
    opacity: 0.8;
  }

  .set-button:focus-visible,
  .rest:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .set-button:disabled,
  button.rest:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* The countdown: the rest length, quiet, until a set starts it; tap to stop it. */
  .rest {
    font: var(--font-label);
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--size-control-sm);
    padding: 0 var(--space-1-5);
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .rest.over {
    color: var(--color-success);
  }

  button.rest {
    cursor: pointer;
  }

  @media (hover: hover) {
    button.rest:hover {
      background: var(--color-control-hover);
    }
  }

  button.rest:active {
    background: var(--color-control-pressed);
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

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Under the name: the last values, then the planned step right after them. */
  .last {
    font: var(--font-caption);
    display: flex;
    flex-wrap: wrap;
    column-gap: var(--space-2);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  /* The step up from the last weight ("+1 kg"). */
  .gain {
    white-space: nowrap;
    font-weight: var(--weight-semibold);
    color: var(--color-success);
  }

  /* Names wrap instead of being cut off in the narrow side panel. */
  .name {
    font: var(--font-label);
    min-width: 0;
    overflow-wrap: anywhere;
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

  .add:focus-visible,
  .add-group:focus-visible {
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

  /* "+ Add sets": another set group for the exercise; quieter than the add exercise buttons. */
  .add-group {
    font: var(--font-caption);
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--size-control-sm);
    padding: 0 var(--space-1-5);
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-muted);
    cursor: pointer;
  }

  /* Its label lines up with the fields above. */
  .entry.stacked .add-group {
    margin-block: calc(-1 * var(--space-1));
    margin-inline-start: calc(-1 * var(--space-1-5));
  }

  @media (hover: hover) {
    .add-group:hover {
      background: var(--color-control-hover);
      color: var(--color-text);
    }
  }

  .add-group:active {
    background: var(--color-control-pressed);
  }

  .add-group:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
