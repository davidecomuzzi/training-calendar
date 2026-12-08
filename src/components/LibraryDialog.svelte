<script lang="ts">
  import { focusTo } from '../lib/focus'
  import { tick } from 'svelte'
  import { GROUPS, kgOnly, type Activity, type ActivityType, type CategoryId } from '../lib/activities'
  import { fromISO } from '../lib/dates'
  import { arrowKg, assessedLoad, groupsText, isPlainArrow, loadsText, parseCount, parseKg, percentOf } from '../lib/exercises'
  import { addExercise, exercisesFor, latestAssessment, removeExercise, updateExercise } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** Opens a day in the side panel (the dialog closes first): an exercise's latest assessment. */
    onopenday: (iso: string) => void
  }

  let { open, onclose, onopenday }: Props = $props()

  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  function openDay(iso: string) {
    dialog?.close()
    onopenday(iso)
  }

  /** Training categories only, one tab each (Finger training, Conditioning): assessments use these exercises, climbing has none. */
  const categories = GROUPS.find((g) => g.id === 'training')!.categories

  /** Selected tab; kept while the dialog is closed and opened again. */
  let tab = $state<CategoryId>(categories[0].id)
  const category = $derived(categories.find((c) => c.id === tab) ?? categories[0])

  let dialog: HTMLDialogElement | undefined = $state()

  /**
   * Activities whose exercises are being edited. Each activity reads as compact lines
   * ("Half crimp lift … 4 × 4 · 44 kg") until its Edit button turns them into fields.
   */
  let editing = $state<ActivityType[]>([])

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) {
      editing = []
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  })

  /** Edit: fields for that activity, focus on the first name. Done: back to lines, focus on Edit. */
  async function setEditing(type: ActivityType, on: boolean) {
    editing = on ? [...editing, type] : editing.filter((t) => t !== type)
    await tick()
    if (on) focusTo(dialog?.querySelector<HTMLInputElement>(`[data-group="${type}"] input`))
    else focusTo(dialog?.querySelector<HTMLButtonElement>(`#edit-${type}`))
  }

  function valuesOf(x: { sets: number; reps: number; weight: number | null }): string {
    return `${x.sets} × ${x.reps}${x.weight !== null ? ` · ${x.weight} kg` : ''}`
  }

  /** Arrow keys, Home and End move between tabs and select them (automatic activation). */
  async function onTabKey(e: KeyboardEvent) {
    const i = categories.findIndex((c) => c.id === tab)
    const n = categories.length
    const to =
      e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (to < 0) return
    e.preventDefault()
    tab = categories[to].id
    await tick()
    focusTo(dialog?.querySelector<HTMLElement>(`#library-tab-${tab}`))
  }

  async function add(type: ActivityType) {
    if (!editing.includes(type)) editing = [...editing, type]
    const id = addExercise(type)
    await tick()
    focusTo(dialog?.querySelector<HTMLInputElement>(`#exercise-name-${id}`))
  }

  async function remove(id: string, type: ActivityType) {
    removeExercise(id)
    await tick()
    focusTo(dialog?.querySelector<HTMLButtonElement>(`#add-${type}, #edit-${type}`))
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

{#snippet assessedLine(label: string, test: NonNullable<ReturnType<typeof latestAssessment>>, short = false)}
  {@const date = dateFmt.format(fromISO(test.iso))}
  {@const values = groupsText(test.entries, kgOnly(test.type))}
  <!-- The latest confirmed assessment of this exercise; the date opens its day. Shorter in the read view:
       "1RM · 55 kg · 19 Nov 2026" for a 1 rep max, "Assessed 3 × 5 · 12.5 kg · …" otherwise. -->
  <p class="assessed">
    <span>
      {short
        ? kgOnly(test.type)
          ? `1RM · ${loadsText(test.entries)} ·`
          : `Assessed ${values} ·`
        : `Last assessment: ${values} on`}
    </span>
    <button
      type="button"
      class="text-btn date"
      aria-label={`${label} last assessed ${date}, open day`}
      onclick={() => openDay(test.iso)}
    >
      {date}
    </button>
  </p>
{/snippet}

{#snippet shareOf(weight: number | null, test: NonNullable<ReturnType<typeof latestAssessment>>)}
  {@const share = percentOf(weight, assessedLoad(test.entries))}
  {#if share !== undefined}
    <!-- The default weight as a share of the assessed load. -->
    <span class="share">
      <span class="sr-only">Default weight</span>
      {share}%
      <span class="sr-only">of the last assessment</span>
    </span>
  {/if}
{/snippet}

{#snippet activityGroup(a: Activity)}
  {@const list = exercisesFor(a.type)}
  {@const isEditing = editing.includes(a.type)}
  <section class="group" aria-labelledby={`group-${a.type}`} data-group={a.type}>
    <div class="group-head">
      <h4 id={`group-${a.type}`} style:--accent={`var(--color-${a.type})`}>
        {a.option}
      </h4>
      <div class="group-actions">
        {#if isEditing || !list.length}
          <button
            type="button"
            class="text-btn"
            id={`add-${a.type}`}
            aria-label={`Add ${a.label.toLowerCase()} exercise`}
            onclick={() => add(a.type)}
          >
            + Add exercise
          </button>
        {/if}
        {#if list.length}
          <button
            type="button"
            class="text-btn"
            class:strong={isEditing}
            id={`edit-${a.type}`}
            aria-label={isEditing ? `Done editing ${a.label.toLowerCase()} exercises` : `Edit ${a.label.toLowerCase()} exercises`}
            onclick={() => setEditing(a.type, !isEditing)}
          >
            {isEditing ? 'Done' : 'Edit'}
          </button>
        {/if}
      </div>
    </div>

    {#if list.length && !isEditing}
      <!-- Read view: one compact line per exercise, its assessment underneath. -->
      <ul class="lines">
        {#each list as x (x.id)}
          {@const label = x.name || 'Untitled exercise'}
          {@const test = latestAssessment(x.id)}
          {@const share = test ? percentOf(x.weight, assessedLoad(test.entries)) : undefined}
          <li class="line">
            <span class="line-name">{label}</span>
            <!-- "4 × 4 · 44 kg (80% of 1RM)": the share right after the load it describes. -->
            <span class="line-values">
              {valuesOf(x)}
              {#if test && share !== undefined}
                <span class="line-share">({share}% of {kgOnly(test.type) ? '1RM' : 'assessment'})</span>
              {/if}
            </span>
            {#if test}
              {@render assessedLine(label, test, true)}
            {/if}
          </li>
        {/each}
      </ul>
    {:else if list.length}
      <div class="row labels" aria-hidden="true">
        <span>Name</span>
        <span>Sets</span>
        <span>Reps</span>
        <span>kg</span>
        <span></span>
      </div>
      <ul>
        {#each list as x (x.id)}
          {@const label = x.name || 'Untitled exercise'}
          {@const test = latestAssessment(x.id)}
          <li class="row">
            <input
              id={`exercise-name-${x.id}`}
              class="name"
              type="text"
              placeholder="Exercise name"
              aria-label={`${a.label} exercise name`}
              value={x.name}
              oninput={(e) => updateExercise(x.id, { name: e.currentTarget.value })}
            />
            <input
              type="number"
              inputmode="numeric"
              min="0"
              max="99"
              aria-label={`${label} default sets`}
              value={x.sets}
              oninput={(e) => {
                const n = parseCount(e.currentTarget.value, 99)
                if (n !== undefined) updateExercise(x.id, { sets: n })
              }}
            />
            <span class="unit" aria-hidden="true">×</span>
            <input
              type="number"
              inputmode="numeric"
              min="0"
              max="999"
              aria-label={`${label} default reps`}
              value={x.reps}
              oninput={(e) => {
                const n = parseCount(e.currentTarget.value, 999)
                if (n !== undefined) updateExercise(x.id, { reps: n })
              }}
            />
            <input
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="–"
              aria-label={`${label} default weight in kg`}
              value={x.weight ?? ''}
              oninput={(e) => {
                const n = parseKg(e.currentTarget.value)
                if (n !== undefined) updateExercise(x.id, { weight: n })
              }}
              onkeydown={(e) => {
                // Up / Down step the load by 1 kg (`arrowKg`); the caret stays put.
                const n = arrowKg(e, e.currentTarget.value)
                if (isPlainArrow(e)) e.preventDefault()
                if (n !== undefined) updateExercise(x.id, { weight: n })
              }}
            />
            <span class="unit" aria-hidden="true">kg</span>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Delete ${label} from library`}
              onclick={() => remove(x.id, a.type)}
            >
              <Icon name="trash" />
            </button>
            {#if test}
              {@render assessedLine(label, test)}
              {@render shareOf(x.weight, test)}
            {/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty">No exercises yet.</p>
    {/if}
  </section>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="library page-sheet" aria-labelledby="library-title" {onclose} onclick={onBackdropClick}>
  <div class="inner">
    <header class="head">
      <div>
        <h2 id="library-title">Exercise library</h2>
        <p class="sub">Defaults fill in when you add an exercise to a day. Assessments use the same exercises.</p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <!-- One tab per training category; the selected one's activities below. -->
    <div class="tabs-bar">
      <div class="tabs" role="tablist" aria-label="Exercise library">
        {#each categories as c (c.id)}
          {@const selected = c.id === tab}
          <button
            type="button"
            role="tab"
            class="tab"
            id={`library-tab-${c.id}`}
            aria-selected={selected}
            aria-controls="library-panel"
            tabindex={selected ? 0 : -1}
            onclick={() => (tab = c.id)}
            onkeydown={onTabKey}
          >
            {c.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="body" id="library-panel" role="tabpanel" aria-labelledby={`library-tab-${category.id}`}>
      {#each category.activities as a (a.type)}
        {@render activityGroup(a)}
      {/each}
    </div>

    <footer class="foot">
      <p class="note">Deleting an exercise keeps it on days where it was already logged or planned.</p>
    </footer>
  </div>
</dialog>

<style>
  /* A fixed height (capped by the window), so switching tabs never moves the dialog; the list scrolls inside. */
  .library {
    width: min(var(--size-dialog), calc(100vw - 2 * var(--space-4)));
    max-width: none;
    height: min(var(--size-dialog-height), calc(100dvh - 2 * var(--space-6)));
    max-height: none;
    padding: 0;
    border: 0;
    border-radius: var(--radius-xl);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-drawer);
  }

  .library[open] {
    animation: rise var(--dur-slow) var(--ease-out);
  }

  .library::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .library[open] {
      animation: none;
    }
  }

  .inner {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    height: 100%;
  }

  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--inset-panel) var(--inset-panel) var(--inset-card);
  }

  h2 {
    font: var(--font-title);
    margin: 0;
    letter-spacing: var(--tracking-tight);
  }

  .sub {
    font: var(--font-body-sm);
    margin: var(--gap-related) 0 0;
    color: var(--color-text-muted);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
    padding: 0 var(--inset-panel) var(--inset-card);
    overflow-y: auto;
  }

  /* The tabs (shared segmented style, global.css) under the title, fixed while the list scrolls. */
  .tabs-bar {
    padding: 0 var(--inset-panel) var(--inset-card);
  }

  /* Phone sheet: under the header's hairline, with the sheet's side padding. */
  @media (max-width: 36rem) {
    .tabs-bar {
      padding: var(--space-3) var(--space-4) 0;
    }
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .group-actions {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  /* Done while editing: semibold, so the way out stands out from "+ Add exercise". */
  .text-btn.strong {
    font-weight: var(--weight-semibold);
  }

  /* Read view: name on the left, "4 × 4 · 44 kg" on the right; the assessment line and the
     share of it underneath, a related gap below. Rows an item gap apart, a hairline between. */
  .lines {
    gap: 0;
  }

  .line {
    font: var(--font-body-sm);
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: var(--gap-related) var(--space-4);
    padding-block: var(--gap-item);
    border-top: var(--space-px) solid var(--color-border);
  }

  .line:first-child {
    padding-top: 0;
    border-top: 0;
  }

  .line-name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .line-values {
    font-weight: var(--weight-semibold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* order: 0 undoes the phone rule that moves the edit rows' assessment line last. */
  .line .assessed {
    grid-column: 1 / -1;
    order: 0;
    margin: 0;
  }

  .line-share {
    font-weight: var(--weight-regular);
    color: var(--color-text-muted);
  }

  /* A caption-high date button in the read lines (24px target, also on touch screens). */
  .line .date {
    height: auto;
    min-height: var(--space-6);
  }

  /* The activity as an overline in its colour, like the session cards ("STRENGTH"). */
  h4 {
    font: var(--font-overline);
    margin: 0;
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--accent);
  }


  ul {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr var(--size-num-input-wide) var(--size-num-input-wide) var(--size-num-input-wide) var(--size-control);
    align-items: center;
    gap: var(--space-2);
  }

  /* Under the row: the latest assessment's values, then its date as a button that opens the day. */
  .assessed {
    font: var(--font-caption);
    grid-column: 1 / 4;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--space-1);
    margin: calc(-1 * var(--space-1)) 0 0;
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  /* In the kg column, beside the assessment line: the default weight as a share of the assessed load. */
  .share {
    font: var(--font-caption);
    grid-column: 4;
    justify-self: end;
    margin-top: calc(-1 * var(--space-1));
    padding-inline-end: var(--space-2);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* Caption sized, its label lined up with the text before it (the padding is only for the hover area). */
  .assessed .date {
    font: var(--font-caption);
    margin-inline-start: calc(-1 * var(--space-1));
    padding-inline: var(--space-1);
    white-space: nowrap;
  }

  /* Units between the values: only on the phone's two-line rows (the column labels name them elsewhere). */
  .unit {
    display: none;
  }

  /*
   * sm breakpoint: each exercise in its own box, the name on the first line,
   * then "3 × 5  [ ] kg" and remove, with units in place of the column labels.
   */
  @media (max-width: 36rem) {
    .labels {
      display: none;
    }
    .row {
      grid-template-columns:
        var(--size-num-input-narrow) auto var(--size-num-input-narrow) var(--size-num-input-wide)
        1fr var(--size-control);
      padding: var(--inset-card) var(--gap-item);
      border: var(--space-px) solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface-raised);
    }
    .row .name {
      grid-column: 1 / -1;
    }
    /* The share right under the kg field, then the assessment line across the box. */
    .assessed {
      grid-column: 1 / -1;
      order: 1;
    }
    .unit {
      font: var(--font-caption);
      display: block;
      color: var(--color-text-muted);
    }
  }

  .labels {
    font: var(--font-overline);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  input {
    font: var(--font-field);
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }

  input[type='number'],
  input[inputmode='decimal'] {
    text-align: end;
    appearance: textfield;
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

  input:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .empty,
  .note {
    font: var(--font-body-sm);
    margin: 0;
    color: var(--color-text-muted);
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--inset-card) var(--inset-panel) var(--inset-panel);
    border-top: var(--space-px) solid var(--color-border);
  }
</style>
