<script lang="ts">
  // One card for both faces of a training: a plan and a logged session.
  // Draft: editable, dashed, with a Confirm action. Confirmed: read-only summary.
  import { ACTIVITY_LABEL, CATEGORY_LABEL, kgOnly, OPTION_LABEL, type ActivityType } from '../lib/activities'
  import { addEntry, entriesOf, entryName, exercisesFor, removeEntry, updateEntry, type EntryOwner } from '../lib/store.svelte'
  import { HAND_LABEL, valueLines } from '../lib/exercises'
  import ExerciseList from './ExerciseList.svelte'
  import Icon from './Icon.svelte'

  interface Action {
    label: string
    run: () => void
  }

  interface MoveAction extends Action {
    ariaLabel: string
  }

  interface Props {
    owner: EntryOwner
    type: ActivityType
    /** Unconfirmed: fields are editable and the card shows its confirm action. */
    draft: boolean
    /** Solid marker (done) instead of the planned outline marker. */
    solid: boolean
    /** Status worth showing beside the activity, e.g. "Missed"; empty otherwise (the section and marker already say planned or logged). */
    status: string
    /** Notes text, for logged sessions; omit for plans. */
    notes?: string
    onnotes?: (value: string) => void
    /** Main next step: "Confirm plan", "Log session", "Confirm log". */
    primary?: Action
    /** Move a day back / ahead, shown either side of the primary button. Label: the target weekday. */
    earlier?: MoveAction
    later?: MoveAction
    /** Reopen a confirmed card for editing. */
    onedit?: () => void
    onremove: () => void
    /**
     * Shown inside the add box: no frame of its own, no remove (the box's Back drops it),
     * and titled like the activity buttons: category / option ("Finger training / Strength").
     */
    embedded?: boolean
  }

  let { owner, type, draft, solid, status, notes, onnotes, primary, earlier, later, onedit, onremove, embedded = false }: Props = $props()

  const label = $derived(ACTIVITY_LABEL[type])
  const what = $derived(owner.kind === 'plan' ? 'planned' : 'logged')
  const entries = $derived(entriesOf(owner))
  const options = $derived(exercisesFor(type))
  /** Finger strength assessments show only the load (1 × 1). */
  const loadOnly = $derived(kgOnly(type))
</script>

<article
  class="card"
  class:draft
  class:embedded
  data-card={owner.id}
  style:--accent={`var(--color-${type})`}
  aria-label={`${label}, ${status ? status.toLowerCase() : draft ? 'not confirmed' : what}`}
>
  <header class="card-head">
    {#if embedded}
      <!-- Inside the add box, titled like the activity buttons: "Finger training / ■ Strength" (accessible name stays full). -->
      <p class="title">
        <span>{CATEGORY_LABEL[type]} /</span>
        <span class="option">
          <span class="marker small" class:solid aria-hidden="true"></span>
          {OPTION_LABEL[type]}
        </span>
        {#if status}<span class="status">{status}</span>{/if}
      </p>
    {:else}
      <span class="marker small" class:solid aria-hidden="true"></span>
      <p class="title">
        {label}
        {#if status}<span class="status">{status}</span>{/if}
      </p>
    {/if}
    {#if onedit}
      <button type="button" class="text-btn" onclick={onedit}>Edit</button>
    {/if}
    {#if !embedded}
      <button
        type="button"
        class="icon-btn"
        aria-label={draft ? `Discard ${label} draft` : `Remove ${what} ${label}`}
        onclick={onremove}
      >
        <Icon name="trash" />
      </button>
    {/if}
  </header>

  {#if draft}
    {#if options.length || entries.length}
      <ExerciseList
        {entries}
        {options}
        {type}
        context={what}
        before={owner.iso}
        planned={owner.kind === 'plan'}
        onadd={(x) => addEntry(owner, x)}
        onupdate={(id, patch) => updateEntry(owner, id, patch)}
        onremove={(id) => removeEntry(owner, id)}
      />
    {/if}
    {#if onnotes}
      <textarea
        id={`notes-${owner.id}`}
        rows="2"
        placeholder="Notes: routes, grades, how it felt"
        aria-label={`${label} notes`}
        value={notes ?? ''}
        oninput={(e) => onnotes(e.currentTarget.value)}
      ></textarea>
    {/if}
  {:else}
    {#if entries.length}
      <ul class="summary">
        {#each entries as e (e.id)}
          <li>
            <span>{entryName(e)}</span>
            <span class="numbers">
              {#each valueLines(e, loadOnly) as line (line.hand ?? 'both')}
                <span>
                  {#if line.hand}
                    <span class="hand" aria-hidden="true">{HAND_LABEL[line.hand][0]}</span>
                    <span class="sr-only">{HAND_LABEL[line.hand]} hand:</span>
                  {/if}
                  {line.text}
                </span>
              {/each}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if notes}
      <p class="notes">{notes}</p>
    {/if}
  {/if}

  {#if primary || earlier || later}
    <!-- Earlier day on the left, later day on the right, like the calendar. -->
    <div class="actions" class:moves-only={!primary}>
      {#if earlier}
        <button type="button" class="btn move" aria-label={earlier.ariaLabel} onclick={earlier.run}>
          <Icon name="chevron-left" />
          {earlier.label}
        </button>
      {/if}
      {#if primary}
        <button type="button" class="btn btn-primary primary" onclick={primary.run}>{primary.label}</button>
      {/if}
      {#if later}
        <button type="button" class="btn move" aria-label={later.ariaLabel} onclick={later.run}>
          {later.label}
          <Icon name="chevron-right" />
        </button>
      {/if}
    </div>
  {/if}
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-3) var(--space-4) var(--space-4);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  /* Draft: dashed edge says "not confirmed yet". */
  .card.draft {
    border-style: dashed;
    border-color: var(--color-border-strong);
  }

  /* Inside the add box: the grey box is the frame. */
  .card.embedded {
    padding: 0 var(--space-1);
    border: 0;
    background: none;
  }

  .card-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .title {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1-5);
    min-width: 0;
    margin: 0;
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  /* "■ Strength" after the category: the marker sits in front of the option, as on the activity buttons. */
  .option {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1-5);
  }

  .status {
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-muted);
  }

  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  .summary li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .numbers {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .numbers {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }

  /* Per hand: "L" / "R" before each hand's line. */
  .hand {
    margin-inline-end: var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
  }

  .notes {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    white-space: pre-line;
  }

  .actions {
    display: flex;
    gap: var(--space-1-5);
  }

  .primary {
    flex: 1;
  }

  .move {
    gap: var(--space-0-5);
    padding-inline: var(--space-2);
  }

  /* No primary (a future plan): the move buttons share the row. */
  .moves-only .move {
    flex: 1;
  }

  textarea {
    width: 100%;
    padding: var(--space-1-5) var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    line-height: var(--leading-base);
    resize: vertical;
  }

  textarea::placeholder {
    color: var(--color-text-muted);
  }

  textarea:hover {
    border-color: var(--color-text-muted);
  }

  /* Same quiet focus as the exercise fields: a 2px border in place. */
  textarea:focus-visible {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }
</style>
