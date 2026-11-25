<script lang="ts">
  import { tick } from 'svelte'
  import { GROUPS, type Activity, type ActivityType } from '../lib/activities'
  import { parseCount, parseKg } from '../lib/exercises'
  import { addExercise, exercisesFor, removeExercise, updateExercise } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
  }

  let { open, onclose }: Props = $props()

  /** Training categories only: assessments use these exercises, climbing has none. */
  const categories = GROUPS.find((g) => g.id === 'training')!.categories

  let dialog: HTMLDialogElement | undefined = $state()

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  })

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
<dialog bind:this={dialog} class="library" aria-labelledby="library-title" {onclose} onclick={onBackdropClick}>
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

    <div class="body">
      {#each categories as c (c.id)}
        <section class="category" aria-labelledby={`category-${c.id}`}>
          <h3 id={`category-${c.id}`}>{c.label}</h3>
          {#each c.activities as a (a.type)}
            {@render activityGroup(a)}
          {/each}
        </section>
      {/each}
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
    margin: 0;
    font-size: var(--text-xl);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-tight);
  }

  .sub {
    margin: var(--space-1) 0 0;
    font-size: var(--text-sm);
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
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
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
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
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

  .labels {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  input {
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-md);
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

  input:hover {
    border-color: var(--color-text-muted);
  }

  input:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .empty,
  .note {
    margin: 0;
    font-size: var(--text-sm);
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
