<script lang="ts">
  // One card for both faces of a training: a plan and a logged session.
  // Draft: editable, dashed, with a Confirm action. Confirmed: read-only summary.
  import { ACTIVITY_LABEL, CATEGORY_LABEL, GROUP_OF, hasRoutes, kgOnly, OPTION_LABEL, type ActivityType } from '../lib/activities'
  import {
    addClimb,
    addEntry,
    addSetGroup,
    entriesOf,
    entryName,
    exercisesFor,
    log,
    removeClimb,
    removeEntry,
    sessionsOn,
    setClimbStyle,
    setClimbTries,
    setCrag,
    updateEntry,
    type EntryOwner,
  } from '../lib/store.svelte'
  import { todayISO } from '../lib/dates'
  import { groupEntries, HAND_LABEL, valueLines } from '../lib/exercises'
  import { climbsByCrag, styleText } from '../lib/routes'
  import ClimbList from './ClimbList.svelte'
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
    /** Status worth showing beside the activity, e.g. "Missed"; empty otherwise (the section and marker already say planned or logged). */
    status: string
    /** Main next step: "Confirm plan", "Log session", "Confirm log". */
    primary?: Action
    /** Move a day back / ahead, shown either side of the primary button. Label: the target weekday. */
    earlier?: MoveAction
    later?: MoveAction
    /** Reopen a confirmed card for editing. */
    onedit?: () => void
    onremove: () => void
    /** A draft in the add box: Cancel under the primary button drops it. */
    oncancel?: () => void
    /**
     * Shown inside the add box: no frame of its own, no remove (Cancel drops it),
     * titled with the category button just picked ("STRENGTH", "INDOOR").
     */
    embedded?: boolean
  }

  let { owner, type, draft, status, primary, earlier, later, onedit, onremove, oncancel, embedded = false }: Props = $props()

  const label = $derived(ACTIVITY_LABEL[type])
  const what = $derived(owner.kind === 'plan' ? 'planned' : 'logged')
  const entries = $derived(entriesOf(owner))
  const options = $derived(exercisesFor(type))
  /**
   * Every card: no marker, a short overline title in the activity colour,
   * "TRAINING", "CLIMBING", "BOULDERING" or "ASSESSMENT" (the colour and the contents say which; the card's accessible
   * name says it in full), and the values in the text colour. Training and assessments
   * name their group; climbing names its category, "Climbing" or "Bouldering".
   * Inside the add box the title is the button just picked instead: "Strength", "Indoor".
   */
  const kind = $derived(
    embedded
      ? OPTION_LABEL[type]
      : GROUP_OF[type] === 'assessment'
        ? 'Assessment'
        : GROUP_OF[type] === 'training'
          ? 'Training'
          : CATEGORY_LABEL[type],
  )
  /** Finger strength assessments are a 1 rep max: 1 × 1 and the load. */
  const loadOnly = $derived(kgOnly(type))
  /** Outdoor climbing logs: the crag and routes climbed (plans have none). */
  const session = $derived(owner.kind === 'session' && hasRoutes(type) ? sessionsOn(owner.iso).find((x) => x.id === owner.id) : undefined)
  const climbs = $derived(session?.climbs ?? [])
  /** Confirmed card: routes under their crag (a day may span several); a crag with no routes yet shows alone. */
  const crags = $derived(climbs.length ? climbsByCrag(climbs) : session?.crag ? [{ crag: session.crag, climbs: [] }] : [])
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
    <!-- The overline title; in the add box, the picked category (the accessible name stays full). -->
    <p class="title kind">
      {kind}
      {#if status}<span class="status">{status}</span>{/if}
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
    {#if options.length || entries.length}
      <ExerciseList
        {entries}
        {options}
        {type}
        context={what}
        before={owner.iso}
        planned={owner.kind === 'plan'}
        live={owner.kind === 'session' && owner.iso === todayISO()}
        onadd={(x) => addEntry(owner, x)}
        onupdate={(id, patch) => updateEntry(owner, id, patch)}
        onremove={(id) => removeEntry(owner, id)}
        onaddgroup={(id) => addSetGroup(owner, id)}
      />
    {/if}
    {#if session}
      <ClimbList
        id={owner.id}
        routes={log.routes}
        crag={session.crag}
        {climbs}
        oncrag={(crag) => setCrag(owner.iso, owner.id, crag)}
        onadd={(routeId) => addClimb(owner.iso, owner.id, routeId)}
        onremove={(climbId) => removeClimb(owner.iso, owner.id, climbId)}
        onstyle={(climbId, style) => setClimbStyle(owner.iso, owner.id, climbId, style)}
        ontries={(climbId, tries) => setClimbTries(owner.iso, owner.id, climbId, tries)}
      />
    {/if}
  {:else}
    {#each crags as g (g.crag)}
      <!-- A crag and its routes: one group, the routes an item gap under the crag's name. -->
      <div class="crag-group">
      <p class="crag">{g.crag}</p>
      {#if g.climbs.length}
        <ul class="summary" aria-label={`Routes climbed at ${g.crag}`}>
          {#each g.climbs as c (c.id)}
            <li>
              <span class="climb">
                <span>{c.name}</span>
                <span class="where">{[c.sector, styleText(c)].filter(Boolean).join(' · ')}</span>
              </span>
              <span class="numbers">{c.grade}</span>
            </li>
          {/each}
        </ul>
      {/if}
      </div>
    {/each}
    {#if entries.length}
      <ul class="summary">
        <!-- One item per exercise; each set group adds its line (or Left and Right lines). -->
        {#each groupEntries(entries) as g (g.exerciseId)}
          <li>
            <span>{entryName(g.entries[0])}</span>
            <span class="numbers">
              {#each g.entries as e (e.id)}
                {#each valueLines(e, loadOnly) as line (line.hand ?? 'both')}
                  <span>
                    {#if line.hand}
                      <span class="hand" aria-hidden="true">{HAND_LABEL[line.hand][0]}</span>
                      <span class="sr-only">{HAND_LABEL[line.hand]} hand:</span>
                    {/if}
                    {line.text}
                  </span>
                {/each}
              {/each}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}

  {#if primary || earlier || later || oncancel}
    <div class="footer">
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
    {#if oncancel}
      <!-- Under the primary button: drops the draft (the accessible name says so). -->
      <button
        type="button"
        class="btn cancel"
        aria-label={`Cancel, discards this ${owner.kind === 'plan' ? 'plan' : 'log'}`}
        onclick={oncancel}
      >
        Cancel
      </button>
    {/if}
    </div>
  {/if}
</article>

<style>
  /* Spacing by relationship (semantic space tokens): header and body are groups, list rows are
     items, a row's name and its detail line are related. */
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
    padding: var(--inset-card);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  /* Draft: dashed edge says "not confirmed yet". */
  .card.draft {
    border-style: dashed;
    border-color: var(--color-border-strong);
  }

  /* "TRAINING" / "ASSESSMENT" in place of the title. */
  .title.kind {
    font: var(--font-overline);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--accent);
  }

  /* The values read as the point of the card. */
  .card .numbers {
    color: var(--color-text);
    font-weight: var(--weight-semibold);
  }

  /* Inside the add box: no frame; Back above it marks the draft being written. */
  .card.embedded {
    padding: 0;
    border: 0;
    background: none;
  }

  /* The Edit and bin buttons are taller than the title: pull them into the padding so the
     header is only as tall as its text and the inset looks even on every side. */
  .card-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-block: calc(-1 * var(--space-2));
    margin-inline-end: calc(-1 * var(--space-2));
  }

  .card.embedded .card-head {
    margin: 0;
  }

  .crag-group {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  .title {
    font: var(--font-subheading);
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1-5);
    min-width: 0;
    margin: 0;
  }


  .status {
    font: var(--font-caption);
    color: var(--color-text-muted);
  }

  .summary {
    font: var(--font-body-sm);
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
    margin: 0;
    padding: 0;
    list-style: none;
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
    gap: var(--gap-related);
    align-items: flex-end;
  }

  /* Per hand: "L" / "R" before each hand's line. */
  .hand {
    font: var(--font-caption);
    font-weight: var(--weight-semibold);
    margin-inline-end: var(--space-1);
  }

  .crag {
    font: var(--font-label);
    margin: 0;
  }

  .climb {
    display: flex;
    flex-direction: column;
    gap: var(--gap-related);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .where {
    font: var(--font-caption);
    color: var(--color-text-muted);
  }

  /* The card's buttons: the actions row, then Cancel on a draft in the add box, one button group. */
  .footer {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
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
</style>
