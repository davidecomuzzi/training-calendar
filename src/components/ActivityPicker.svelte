<script lang="ts">
  // Category buttons for choosing an activity in one group (Training, Climbing or
  // Assessment). The group's name is in the view around it (`GroupNav`), so it is not repeated.
  import { GROUPS, type ActivityType, type GroupId } from '../lib/activities'
  import Icon from './Icon.svelte'

  interface Props {
    group: GroupId
    onpick: (type: ActivityType) => void
  }

  let { group, onpick }: Props = $props()

  const categories = $derived(GROUPS.find((g) => g.id === group)?.categories ?? [])
</script>

{#each categories as c (c.id)}
  <!-- Always labelled: buttons read "Strength" / "Endurance", so the category says which. -->
  <div class="add-cat" role="group" aria-label={c.label}>
    <p class="add-cat-label" aria-hidden="true">{c.label}</p>
    <div class="add-buttons">
      {#each c.activities as a (a.type)}
        <!-- The option as an overline in the activity colour ("STRENGTH"), like the cards; no marker. -->
        <button type="button" class="btn add-btn" aria-label={a.label} onclick={() => onpick(a.type)}>
          <span class="option" style:--accent={`var(--color-${a.type})`}>{a.option}</span>
          <!-- Leads on to the activity's exercises. -->
          <Icon name="chevron-right" />
        </button>
      {/each}
    </div>
  </div>
{/each}

<style>
  .add-cat {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  /* The category heads its buttons: a subheading in the text colour, above the overline labels. */
  .add-cat-label {
    font: var(--font-subheading);
    margin: 0;
    color: var(--color-text);
  }

  /* One option per row, full width, under the category name. */
  .add-buttons {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  /* A row that leads on: the option, then a chevron at the right edge. */
  .add-btn {
    justify-content: flex-start;
    min-width: 0;
    height: var(--size-control-lg);
    padding-inline: var(--space-3);
    background: var(--color-surface);
  }

  .option {
    font: var(--font-overline);
    flex: 1;
    letter-spacing: var(--tracking-wide);
    text-align: start;
    text-transform: uppercase;
    color: var(--accent);
  }

  .add-btn :global(.icon) {
    color: var(--color-text-muted);
    transition: transform var(--dur-fast) var(--ease-standard);
  }

  /*
   * States keep the surface behind the coloured label (it reaches 4.5:1 only there): hover
   * darkens the border and nudges the chevron; pressed takes the text colour for the border.
   */
  @media (hover: hover) {
    .add-btn:hover {
      border-color: var(--color-text-muted);
      background: var(--color-surface);
    }

    .add-btn:hover :global(.icon) {
      color: var(--color-text);
      transform: translateX(var(--space-0-5));
    }
  }

  .add-btn:active {
    border-color: var(--color-text);
    background: var(--color-surface);
  }

  @media (prefers-reduced-motion: reduce) {
    .add-btn :global(.icon) {
      transition: none;
    }
  }
</style>
