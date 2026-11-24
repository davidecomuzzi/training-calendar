<script lang="ts">
  // Category buttons for choosing an activity: Training, Climbing, Assessment,
  // each with its categories. Renders its groups straight into the parent box.
  import { GROUPS, type ActivityType } from '../lib/activities'

  interface Props {
    /** Plan buttons carry the outline marker, log buttons the solid one. */
    kind: 'plan' | 'session'
    /** Makes heading ids unique when several pickers are on the page. */
    idPrefix: string
    onpick: (type: ActivityType) => void
  }

  let { kind, idPrefix, onpick }: Props = $props()
</script>

{#each GROUPS as g (g.id)}
  <div class="add-group" role="group" aria-labelledby={`${idPrefix}-${g.id}`}>
    <p class="add-title" id={`${idPrefix}-${g.id}`}>{g.label}</p>
    {#each g.categories as c (c.id)}
      {@const single = c.activities.length === 1}
      <div class="add-cat" role={single ? undefined : 'group'} aria-label={single ? undefined : c.label}>
        {#if !single}<p class="add-cat-label" aria-hidden="true">{c.label}</p>{/if}
        <div class="add-buttons">
          {#each c.activities as a (a.type)}
            <button type="button" class="btn add-btn" class:wide={single} aria-label={a.label} onclick={() => onpick(a.type)}>
              <span class="marker small" class:solid={kind === 'session'} style:--accent={`var(--color-${a.type})`} aria-hidden="true"></span>
              {a.option}
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/each}

<style>
  .add-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  /* Each group below the previous one, set apart by space and a hairline. */
  .add-group + .add-group {
    margin-top: var(--space-2);
    padding-top: var(--space-4);
    border-top: var(--space-px) solid var(--color-border);
  }

  .add-title {
    margin: 0;
    padding-inline: var(--space-1);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .add-cat {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
  }

  .add-cat-label {
    margin: 0;
    padding-inline: var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-muted);
  }

  .add-buttons {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }

  .add-btn {
    justify-content: flex-start;
    min-width: 0;
    padding-inline: var(--space-2);
    background: var(--color-surface);
  }

  .add-btn.wide {
    grid-column: 1 / -1;
  }
</style>
