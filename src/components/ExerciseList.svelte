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
    setHand,
    splitHands,
    valuesText,
    type EntryGroup,
    type EntryPatch,
    type Exercise,
    type ExerciseEntry,
    type Hand,
  } from '../lib/exercises'
  import { entryName, exerciseType, lastEntriesBefore, latestAssessment } from '../lib/store.svelte'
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
  }

  let { entries, options, context, onadd, onupdate, onremove, onaddgroup, before, type, planned = false }: Props = $props()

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
   * Finger exercises: name on its own row with a "Per hand" toggle, values below it
   * (one row, or a Left and a Right row). Logs also get an optional RPE, except a
   * 1 rep max (finger strength assessment), which is a single all-out lift.
   */
  const stacked = $derived(editable && !!type && perHand(type))
  const rated = $derived(stacked && !planned && !loadOnly)

  /**
   * Finger assessments test both hands: no Per hand switch, and the exercise name is a
   * subheading (under the card's overline). A 1 rep max puts "1 rep max (1 × 1)" under
   * the name and the Left and Right loads side by side.
   */
  const assessing = $derived(!!type && handsByDefault(type))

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
  {:else if entries.length && stacked}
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
              <span class="name" class:test-name={assessing}>{name}</span>
              {#if loadOnly}<span class="subtitle">1 rep max (1 × 1)</span>{/if}
            </span>
            <button type="button" class="icon-btn small remove" aria-label={`Remove ${name} ${context}`} onclick={() => remove(g)}>
              <Icon name="trash" />
            </button>
          </div>
          {#if !assessing}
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
                  <div class="value-row" class:has-share={share !== undefined}>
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
                    <span class="field">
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
                        <!-- Under the kg field: this load as a share of the latest assessment. -->
                        <span class="share" id={shareId}>{share}%<span class="sr-only"> of the last assessment</span></span>
                      {/if}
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
                          aria-label={fieldLabel(label, row.hand, 'RPE, 1 to 10, optional,')}
                          aria-describedby={describedBy}
                          value={row.rpe ?? ''}
                          aria-invalid={bad[key(e, 'rpe', row.hand)] || undefined}
                          oninput={(ev) => setRpe(e, row.hand, ev.currentTarget.value)}
                        />
                      </span>
                    {/if}
                  </div>
                {/each}
              </div>
              {/if}
            </div>
          {/each}
          {@render addGroupButton(g, name)}
          {@render lastLine(last, gain, `last-${g.entries[0].id}`)}
        </li>
      {/each}
    </ul>
  {:else if entries.length}
    <div class="cols" class:load-only={loadOnly} aria-hidden="true">
      <span class="col-name">Exercise</span>
      {#if !loadOnly}
        <span>Sets</span>
        <span></span>
        <span>Reps</span>
      {/if}
      <span>kg</span>
      <span></span>
    </div>
    <ul>
      {#each groups as g (g.exerciseId)}
        {@const name = entryName(g.entries[0])}
        {@const prev = lastOf(g)}
        {@const last = lastText(prev)}
        {@const gain = gainText(g, prev)}
        {@const describedBy = last ? `last-${g.entries[0].id}` : undefined}
        {@const test = assessmentOf(g)}
        <li class="entry" class:load-only={loadOnly}>
          {#each g.entries as e, i (e.id)}
            {@const label = groupName(name, g, i)}
            {@const share = shareOf(test, e.weight)}
            {@const shareId = share !== undefined && `share-${e.id}-both`}
            <!-- One grid row per set group; the name only on the first. -->
            <div class="grid-row" data-entry={e.id}>
              <span class="name">{i === 0 ? name : ''}</span>
              {#if !loadOnly}
                <input
                  type="number"
                  inputmode="numeric"
                  min="0"
                  max="99"
                  aria-label={`${label} sets ${context}`}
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
                  aria-label={`${label} reps ${context}`}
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
                aria-label={`${label} weight in kg ${context}`}
                aria-describedby={describe(describedBy, shareId)}
                value={e.weight ?? ''}
                aria-invalid={bad[key(e, 'kg')] || undefined}
                oninput={(ev) => setWeight(e, undefined, ev.currentTarget.value)}
                onkeydown={(ev) => stepWeight(ev, e)}
              />
              <button
                type="button"
                class="icon-btn small remove"
                aria-label={`Remove ${label} ${context}`}
                onclick={() => removeGroup(g, e)}
              >
                <Icon name="trash" />
              </button>
              {#if shareId}
                <!-- Its own grid row, in the kg column: this load as a share of the latest assessment. -->
                <span class="share grid-share" id={shareId}>{share}%<span class="sr-only"> of the last assessment</span></span>
              {/if}
            </div>
          {/each}
          {#if grouped}
            <span class="wide">{@render addGroupButton(g, name)}</span>
          {/if}
          {@render lastLine(last, gain, `last-${g.entries[0].id}`)}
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
    container-type: inline-size;
  }

  .cols,
  .entry {
    display: grid;
    grid-template-columns: 1fr var(--size-num-input) auto var(--size-num-input) var(--size-num-input-wide) var(--size-control-sm);
    align-items: center;
    gap: var(--space-1-5);
  }

  /* Each set group is one row of the exercise's grid; the add sets button gets a row of its own. */
  .grid-row {
    display: contents;
  }

  /* Each group starts a new grid row, also after a share placed in the kg column. */
  .grid-row > .name {
    grid-column: 1;
  }

  .wide {
    grid-column: 1 / -1;
  }

  /*
   * Column layout in a narrow list (a framed card in the side panel, a phone): the
   * fields take their full width and the name moves to a line of its own above them,
   * so it is never squeezed to a few letters. Above 20rem the name keeps at least a
   * short word's width beside the fields.
   */
  @container (max-width: 20rem) {
    .cols:not(.load-only),
    .entry:not(.load-only):not(.pick):not(.stacked) {
      grid-template-columns:
        var(--size-num-input) auto var(--size-num-input) var(--size-num-input-wide)
        1fr var(--size-control-sm);
    }

    .cols:not(.load-only) .col-name {
      display: none;
    }

    .entry:not(.load-only) .grid-row > .name {
      grid-column: 1 / -1;
    }

    /* Later set groups have no name: their fields start the row. */
    .entry:not(.load-only) .grid-row > .name:empty {
      display: none;
    }

    .entry:not(.load-only) .grid-row > input:first-of-type {
      grid-column: 1;
    }

    .entry:not(.load-only) .grid-share {
      grid-column: 4;
    }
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


  /* Finger exercises: each in its own box (border, raised surface), stacked with a small gap. */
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

  /* The share sits under the kg field (out of the flow, so the row's fields stay centred); the row makes room for it. */
  .field {
    position: relative;
  }

  .value-row.has-share {
    padding-bottom: var(--space-4);
  }

  .share {
    font: var(--font-caption);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .field .share {
    position: absolute;
    top: calc(100% + var(--space-0-5));
    left: 0;
    width: var(--size-num-input);
    text-align: center;
  }

  /* Column layout: a row of its own under the kg field. */
  .grid-share {
    grid-column: 5;
    margin-top: calc(-1 * var(--space-1));
    text-align: center;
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

  /* Finger assessments: the exercise name one step up, a subheading under the card's overline. */
  .title {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    min-width: 0;
  }

  .name.test-name {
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
