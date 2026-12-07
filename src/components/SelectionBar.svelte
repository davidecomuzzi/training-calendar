<script lang="ts">
  import { countPlans } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    picked: ReadonlySet<string>
    ondelete: () => void
    onclear: () => void
    ondone: () => void
    /** How to pick, shown while nothing is picked. */
    hint?: string
  }

  let { picked, ondelete, onclear, ondone, hint = 'click days, or Shift-click for a range' }: Props = $props()

  const plans = $derived(countPlans(picked))
  const days = $derived(picked.size)
</script>

<div class="bar" role="region" aria-label="Selected days">
  <p class="count" aria-live="polite">
    {#if days}
      <strong>{days} {days === 1 ? 'day' : 'days'}</strong>
      <span>· {plans} planned {plans === 1 ? 'session' : 'sessions'}</span>
    {:else}
      <strong>Select days</strong>
      <span>· {hint}</span>
    {/if}
  </p>
  <div class="actions">
    <button type="button" class="btn danger" disabled={plans === 0} onclick={ondelete}>
      <Icon name="trash" /> Delete planned
    </button>
    <button type="button" class="btn" disabled={days === 0} onclick={onclear}>Clear</button>
    <button type="button" class="btn btn-primary" onclick={ondone}>Done</button>
  </div>
</div>

<style>
  .bar {
    position: fixed;
    /* Centred over the year view, clear of the side panel. */
    inset-inline: 0 var(--size-panel);
    /* Clear of the home indicator on phones (0 elsewhere). */
    bottom: calc(var(--space-5) + env(safe-area-inset-bottom));
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3) var(--space-6);
    width: max-content;
    max-width: calc(100vw - 2 * var(--space-4));
    margin-inline: auto;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-5);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-xl);
    background: var(--color-surface);
    box-shadow: var(--shadow-drawer);
    animation: rise var(--dur-slow) var(--ease-out);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
    }
  }

  /*
   * sm breakpoint (phone): docked full width along the bottom, over the home indicator,
   * at a fixed height (size-selection-bar) so the page and the toast can leave room for it.
   */
  @media (max-width: 36rem) {
    .bar {
      inset-inline: 0;
      bottom: 0;
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-2);
      width: 100%;
      max-width: none;
      min-height: calc(var(--size-selection-bar) + env(safe-area-inset-bottom));
      padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom));
      border-width: var(--space-px) 0 0;
      border-radius: var(--radius-xl) var(--radius-xl) 0 0;
    }
    .actions .btn {
      flex: 1 1 auto;
      white-space: nowrap;
    }
  }

  /* md breakpoint: panel stacks below, so centre on the page. */
  @media (max-width: 64rem) {
    .bar {
      inset-inline: 0;
    }
  }

  .count {
    font: var(--font-body-sm);
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin: 0;
  }

  .count span {
    color: var(--color-text-muted);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
  }

  .btn.danger {
    color: var(--color-danger);
  }

  .btn.danger:disabled {
    color: var(--color-text);
  }
</style>
