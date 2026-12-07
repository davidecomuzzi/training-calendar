<script lang="ts">
  import { tick } from 'svelte'
  import { GROUPS, type Activity, type ActivityType } from '../lib/activities'
  import { parseCount, parseKg } from '../lib/exercises'
  import { cragsOf, readRoutes, type Route } from '../lib/routes'
  import { addExercise, exercisesFor, importRoutes, log, removeExercise, updateExercise } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
  }

  let { open, onclose }: Props = $props()

  /** Training categories only: assessments use these exercises, climbing has none. */
  const categories = GROUPS.find((g) => g.id === 'training')!.categories

  let dialog: HTMLDialogElement | undefined = $state()
  let fileInput: HTMLInputElement | undefined = $state()
  /** A route list read from a file, waiting for the user to confirm the import. */
  let pending = $state<{ name: string; routes: Route[] } | null>(null)
  let error = $state('')
  /** After an import: what it said, and the list it replaced, for Undo. */
  let imported = $state<{ text: string; previous: Route[] } | null>(null)

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) {
      pending = null
      error = ''
      imported = null
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  })

  const fmt = new Intl.NumberFormat('en')

  function routesText(routes: readonly Route[]): string {
    const crags = cragsOf(routes).length
    return `${fmt.format(crags)} ${crags === 1 ? 'crag' : 'crags'}, ${fmt.format(routes.length)} ${routes.length === 1 ? 'route' : 'routes'}`
  }

  async function chooseFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    pending = null
    error = ''
    imported = null
    const result = readRoutes(await file.text())
    if ('error' in result) error = result.error
    else pending = { name: file.name, routes: result.routes }
  }

  async function importPending() {
    if (!pending) return
    const previous = importRoutes(pending.routes)
    imported = { text: `Imported ${routesText(pending.routes)}.`, previous }
    pending = null
    await tick()
    dialog?.querySelector<HTMLButtonElement>('#routes-undo')?.focus()
  }

  function undoImport() {
    if (!imported) return
    importRoutes(imported.previous)
    imported = null
  }

  async function add(type: ActivityType) {
    const id = addExercise(type)
    await tick()
    dialog?.querySelector<HTMLInputElement>(`#exercise-name-${id}`)?.focus()
  }

  async function remove(id: string, type: ActivityType) {
    removeExercise(id)
    await tick()
    dialog?.querySelector<HTMLButtonElement>(`#add-${type}`)?.focus()
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

{#snippet activityGroup(a: Activity)}
  {@const list = exercisesFor(a.type)}
  <section class="group" aria-labelledby={`group-${a.type}`}>
    <div class="group-head">
      <h4 id={`group-${a.type}`}>
        <span class="swatch" style:background={`var(--color-${a.type})`} aria-hidden="true"></span>
        {a.option}
      </h4>
      <button
        type="button"
        class="text-btn"
        id={`add-${a.type}`}
        aria-label={`Add ${a.label.toLowerCase()} exercise`}
        onclick={() => add(a.type)}
      >
        + Add exercise
      </button>
    </div>

    {#if list.length}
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
        <p class="sub">
          Defaults fill in when you add an exercise to a day. Assessments use the same exercises; outdoor climbing
          uses your route list.
        </p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      {#each categories as c (c.id)}
        <section class="category" aria-labelledby={`category-${c.id}`}>
          <h3 id={`category-${c.id}`}>{c.label}</h3>
          {#each c.activities as a (a.type)}
            {@render activityGroup(a)}
          {/each}
        </section>
      {/each}

      <section class="category" aria-labelledby="category-routes">
        <h3 id="category-routes">Climbing</h3>
        <section class="group" aria-labelledby="group-routes">
          <div class="group-head">
            <h4 id="group-routes">
              <span class="swatch" style:background="var(--color-climb-outdoor)" aria-hidden="true"></span>
              Outdoor routes
            </h4>
            <button type="button" class="text-btn" onclick={() => fileInput?.click()}>Import routes CSV…</button>
          </div>
          <input
            bind:this={fileInput}
            class="sr-only"
            type="file"
            accept="text/csv,.csv"
            tabindex="-1"
            aria-hidden="true"
            onchange={chooseFile}
          />
          <p class="empty">
            {#if log.routes.length}
              {routesText(log.routes)} to pick from when you log outdoor climbing.
            {:else}
              No route list yet. Export the Routes tab of your guidebook spreadsheet as CSV (ID, Crag, Sector, No.,
              Route, Grade) and import it here. It stays in this browser and in your backups.
            {/if}
          </p>
          <div role="alert">
            {#if error}
              <p class="error">{error}</p>
            {/if}
          </div>
          {#if pending}
            <div class="confirm">
              <p><strong>{pending.name}</strong> has {routesText(pending.routes)}.</p>
              {#if log.routes.length}
                <p>Importing replaces your current list. Logged climbs keep their route, grade and sector.</p>
              {/if}
              <div class="actions">
                <button type="button" class="btn btn-primary" onclick={importPending}>
                  {log.routes.length ? 'Replace route list' : 'Import routes'}
                </button>
                <button type="button" class="btn" onclick={() => (pending = null)}>Cancel</button>
              </div>
            </div>
          {/if}
          <div role="status">
            {#if imported}
              <p class="done">
                {imported.text}
                <button type="button" class="text-btn" id="routes-undo" onclick={undoImport}>Undo</button>
              </p>
            {/if}
          </div>
        </section>
      </section>
    </div>

    <footer class="foot">
      <p class="note">Deleting an exercise keeps it on days where it was already logged or planned.</p>
      <button type="button" class="btn btn-primary" onclick={() => dialog?.close()}>Done</button>
    </footer>
  </div>
</dialog>

<style>
  .library {
    width: min(var(--size-dialog), calc(100vw - 2 * var(--space-4)));
    max-width: none;
    max-height: calc(100dvh - 2 * var(--space-6));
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
    grid-template-rows: auto 1fr auto;
    max-height: inherit;
  }

  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-6) var(--space-4);
  }

  h2 {
    font: var(--font-title);
    margin: 0;
    letter-spacing: var(--tracking-tight);
  }

  .sub {
    font: var(--font-body-sm);
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: 0 var(--space-6) var(--space-4);
    overflow-y: auto;
  }

  .category {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  /* Each category below the previous one, set apart by a hairline. */
  .category + .category {
    padding-top: var(--space-5);
    border-top: var(--space-px) solid var(--color-border);
  }

  h3 {
    font: var(--font-overline);
    margin: 0;
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h4 {
    font: var(--font-subheading);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
  }

  .swatch {
    width: var(--size-swatch);
    height: var(--size-swatch);
    border-radius: var(--radius-full);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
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
      padding: var(--space-3);
      border: var(--space-px) solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface-raised);
    }
    .row .name {
      grid-column: 1 / -1;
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

  .error {
    font: var(--font-body-sm);
    margin: 0;
    color: var(--color-danger);
  }

  .confirm {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }

  .confirm p {
    font: var(--font-body-sm);
    margin: 0;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .done {
    font: var(--font-body-sm);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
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
    padding: var(--space-4) var(--space-6) var(--space-6);
    border-top: var(--space-px) solid var(--color-border);
  }
</style>
