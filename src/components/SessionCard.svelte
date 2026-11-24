<script lang="ts">
  // One card for both faces of a training: a plan and a logged session.
  // Draft: editable, dashed, with a Confirm action. Confirmed: read-only summary.
  import { ACTIVITY_LABEL, type ActivityType } from '../lib/activities'
  import {
    addEntry,
    addResult,
    entriesOf,
    entryName,
    exercisesFor,
    removeEntry,
    removeResult,
    resultsOf,
    updateEntry,
    updateResult,
    type EntryOwner,
  } from '../lib/store.svelte'
  import { GRIP_LABEL, measuresGrips } from '../lib/grips'
  import ExerciseList from './ExerciseList.svelte'
  import GripResults from './GripResults.svelte'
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
    /** Short status beside the activity, e.g. "Planned", "Logged"; empty for drafts. */
    status: string
    /** Extra muted detail after the status, e.g. a cycle name. */
    detail?: string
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
    /** Shown inside the day panel's add box: no frame of its own, no remove (the box's Back drops it). */
    embedded?: boolean
  }

  let { owner, type, draft, solid, status, detail, notes, onnotes, primary, earlier, later, onedit, onremove, embedded = false }: Props = $props()

  const label = $derived(ACTIVITY_LABEL[type])
  const what = $derived(owner.kind === 'plan' ? 'planned' : 'logged')
  const entries = $derived(entriesOf(owner))
  const options = $derived(exercisesFor(type))
  /** Finger strength assessment logs record a load per grip. */
  const grips = $derived(owner.kind === 'session' && measuresGrips(type))
  const results = $derived(grips ? resultsOf(owner.iso, owner.id) : [])

  function summary(sets: number, reps: number, weight: number | null): string {
    return `${sets} × ${reps}${weight !== null ? ` · ${weight} kg` : ''}`
  }
</script>

<article
  class="card"
  class:draft
  class:embedded
  data-card={owner.id}
  style:--accent={`var(--color-${type})`}
  aria-label={`${label}, ${status || (draft ? 'not confirmed' : '')}`}
>
  <header class="card-head">
    <span class="marker" class:solid aria-hidden="true"></span>
    <p class="title">
      {label}
      {#if status}<span class="status">{status}</span>{/if}
      {#if detail}<span class="detail">{detail}</span>{/if}
    </p>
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
    {#if grips}
      <GripResults
        {results}
        before={owner.iso}
        onadd={() => addResult(owner.iso, owner.id)}
        onupdate={(id, patch) => updateResult(owner.iso, owner.id, id, patch)}
        onremove={(id) => removeResult(owner.iso, owner.id, id)}
      />
    {/if}
    {#if options.length || entries.length}
      <ExerciseList
        {entries}
        {options}
        context={what}
        before={owner.iso}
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
    {#if results.length}
      <ul class="summary">
        {#each results as r (r.id)}
          <li>
            <span>{GRIP_LABEL[r.grip]}</span>
            <span class="numbers">{r.kg !== null ? `${r.kg} kg` : '–'}</span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if entries.length}
      <ul class="summary">
        {#each entries as e (e.id)}
          <li>
            <span>{entryName(e)}</span>
            <span class="numbers">{summary(e.sets, e.reps, e.weight)}</span>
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

  .status,
  .detail {
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-muted);
  }

  .detail::before {
    content: '· ';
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

  textarea:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }
</style>
