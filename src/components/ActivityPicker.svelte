<script lang="ts">
  // Category buttons for choosing an activity in one group (Training, Climbing or
  // Assessment). The group's name is in the view around it (`GroupNav`), so it is not repeated.
  import { GROUPS, type ActivityType, type GroupId } from '../lib/activities'

  interface Props {
    /** Plan buttons carry the outline marker, log buttons the solid one. */
    kind: 'plan' | 'session'
    group: GroupId
    onpick: (type: ActivityType) => void
  }

  let { kind, group, onpick }: Props = $props()

  const categories = $derived(GROUPS.find((g) => g.id === group)?.categories ?? [])
</script>

{#each categories as c (c.id)}
  <!-- Always labelled: buttons read "Strength" / "Endurance", so the category says which. -->
  <div class="add-cat" role="group" aria-label={c.label}>
    <p class="add-cat-label" aria-hidden="true">{c.label}</p>
    <div class="add-buttons">
      {#each c.activities as a (a.type)}
        <button type="button" class="btn add-btn" aria-label={a.label} onclick={() => onpick(a.type)}>
          <span class="marker small" class:solid={kind === 'session'} style:--accent={`var(--color-${a.type})`} aria-hidden="true"></span>
          {a.option}
        </button>
      {/each}
    </div>
  </div>
{/each}

<style>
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

  /* One option per row, full width, under the category name. */
  .add-buttons {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .add-btn {
    justify-content: flex-start;
    min-width: 0;
    padding-inline: var(--space-2);
    background: var(--color-surface);
  }
</style>
