<script lang="ts">
  // Backup: export everything to a JSON file, or restore from one (replaces all data,
  // after a confirmation; App offers Undo). The data otherwise lives only in this browser.
  import { todayISO } from '../lib/dates'
  import {
    backupName,
    exportData,
    readBackup,
    replaceData,
    summarize,
    type Backup,
    type DataSummary,
  } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** After a restore: `previous` is the data it replaced, for Undo. */
    onrestored: (previous: Backup) => void
  }

  let { open, onclose, onrestored }: Props = $props()

  let dialog: HTMLDialogElement | undefined = $state()
  let fileInput: HTMLInputElement | undefined = $state()
  /** A backup read from a file, waiting for the user to confirm the restore. */
  let pending = $state<{ name: string; data: Backup } | null>(null)
  let error = $state('')
  let exported = $state('')

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) {
      pending = null
      error = ''
      exported = ''
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  })

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }

  function countText(s: DataSummary): string {
    const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
    return `${n(s.sessions, 'logged session', 'logged sessions')}, ${n(s.plans, 'plan', 'plans')}, ${n(s.exercises, 'library exercise', 'library exercises')}`
  }

  function download() {
    const name = backupName(todayISO())
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
    exported = `Saved ${name} to your downloads.`
  }

  async function chooseFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    pending = null
    error = ''
    const result = readBackup(await file.text())
    if ('error' in result) error = result.error
    else pending = { name: file.name, data: result.data }
  }

  function restore() {
    if (!pending) return
    const previous = replaceData(pending.data)
    pending = null
    dialog?.close()
    onrestored(previous)
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="backup" aria-labelledby="backup-title" {onclose} onclick={onBackdropClick}>
  <div class="inner">
    <header class="head">
      <div>
        <h2 id="backup-title">Backup</h2>
        <p class="sub">
          Your log is saved only in this browser. Export a file to keep a copy, or to move your log to another
          browser.
        </p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      <section aria-labelledby="backup-export">
        <h3 id="backup-export">Export</h3>
        <p>Everything in this browser: {countText(summarize())}.</p>
        <div class="row">
          <button type="button" class="btn btn-primary" onclick={download}>Export backup</button>
        </div>
        <p class="status" role="status">{exported}</p>
      </section>

      <section aria-labelledby="backup-restore">
        <h3 id="backup-restore">Restore</h3>
        <p>Load a backup file. It replaces everything in this browser.</p>
        <input
          bind:this={fileInput}
          class="sr-only"
          type="file"
          accept="application/json,.json"
          tabindex="-1"
          aria-hidden="true"
          onchange={chooseFile}
        />
        <div class="row">
          <button type="button" class="btn" onclick={() => fileInput?.click()}>Choose backup file…</button>
        </div>
        <div role="alert">
          {#if error}
            <p class="error">{error}</p>
          {/if}
        </div>
        {#if pending}
          <div class="confirm">
            <p>
              <strong>{pending.name}</strong> has {countText(summarize(pending.data))}.
            </p>
            <p>Restoring replaces what's in this browser now ({countText(summarize())}).</p>
            <div class="row">
              <button type="button" class="btn btn-primary" onclick={restore}>Replace my data</button>
              <button type="button" class="btn" onclick={() => (pending = null)}>Cancel</button>
            </div>
          </div>
        {/if}
      </section>
    </div>
  </div>
</dialog>

<style>
  .backup {
    width: min(var(--size-dialog-narrow), calc(100vw - 2 * var(--space-4)));
    max-width: none;
    max-height: calc(100dvh - 2 * var(--space-6));
    padding: 0;
    border: 0;
    border-radius: var(--radius-xl);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-drawer);
  }

  .backup[open] {
    animation: rise var(--dur-slow) var(--ease-out);
  }

  .backup::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .backup[open] {
      animation: none;
    }
  }

  .inner {
    display: grid;
    grid-template-rows: auto 1fr;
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
    padding: 0 var(--space-6) var(--space-6);
    overflow-y: auto;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  section + section {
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

  p {
    margin: 0;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .status:empty {
    display: none;
  }

  .status {
    color: var(--color-text-muted);
  }

  .error {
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
</style>
