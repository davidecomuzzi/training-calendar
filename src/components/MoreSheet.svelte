<script lang="ts" module>
  export type MoreAction = 'cycle' | 'select' | 'library' | 'assessments' | 'settings'
</script>

<script lang="ts">
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    /** Short sync state for the Settings row ("Synced"), empty when not connected; Backup is in Settings. */
    syncLabel: string
    /** Sync needs the user (a conflict or an error). */
    syncAlert: boolean
    onclose: () => void
    onpick: (action: MoreAction) => void
  }

  let { open, syncLabel, syncAlert, onclose, onpick }: Props = $props()

  let dialog: HTMLDialogElement | undefined = $state()

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  })

  function pick(action: MoreAction) {
    dialog?.close()
    onpick(action)
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

<!-- The phone's header actions: a sheet from the bottom of the screen. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="sheet" aria-labelledby="more-title" {onclose} onclick={onBackdropClick}>
  <header class="head">
    <h2 id="more-title">More</h2>
    <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
      <Icon name="close" />
    </button>
  </header>
  <ul>
    <li><button type="button" class="btn btn-primary row" onclick={() => pick('cycle')}>Plan training cycle</button></li>
    <li><button type="button" class="btn row" onclick={() => pick('select')}>Select days</button></li>
    <li><button type="button" class="btn row" onclick={() => pick('library')}>Exercise library</button></li>
    <li><button type="button" class="btn row" onclick={() => pick('assessments')}>Assessments</button></li>
    <li>
      <button type="button" class="btn row" onclick={() => pick('settings')}>
        Settings
        {#if syncLabel}
          <span class="sync-state" class:alert={syncAlert}>· {syncLabel}</span>
        {/if}
      </button>
    </li>
  </ul>
</dialog>

<style>
  .sheet {
    /* Full width along the bottom edge, clear of the home indicator. */
    width: 100%;
    max-width: none;
    margin: auto 0 0;
    padding: var(--space-2) var(--inset-card) calc(var(--inset-card) + env(safe-area-inset-bottom));
    border: 0;
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-drawer);
    overscroll-behavior: contain;
  }

  .sheet[open] {
    animation: slide-up var(--dur-slow) var(--ease-out);
  }

  .sheet::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes slide-up {
    from {
      transform: translateY(100%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet[open] {
      animation: none;
    }
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding-block: var(--space-2);
  }

  h2 {
    font: var(--font-heading);
    margin: 0;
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
    justify-content: flex-start;
    width: 100%;
    height: var(--size-control-lg);
  }

  .sync-state {
    color: var(--color-text-muted);
  }

  .sync-state.alert {
    color: var(--color-danger);
  }
</style>
