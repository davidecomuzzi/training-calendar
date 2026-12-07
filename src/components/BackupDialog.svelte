<script lang="ts">
  // Backup: sync with Dropbox (when the app has a Dropbox key), export everything to a JSON file,
  // or restore from one (replaces all data, after a confirmation; App offers Undo).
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
  import { connect, disconnect, keepDropbox, keepThisDevice, sync, syncNow } from '../lib/sync.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** After a restore or taking the Dropbox copy: `previous` is the data it replaced, for Undo. */
    onrestored: (previous: Backup, text: string) => void
  }

  let { open, onclose, onrestored }: Props = $props()

  let dialog: HTMLDialogElement | undefined = $state()
  let fileInput: HTMLInputElement | undefined = $state()
  /** A backup read from a file, waiting for the user to confirm the restore. */
  let pending = $state<{ name: string; data: Backup } | null>(null)
  let error = $state('')
  let exported = $state('')
  /** Where the log lives on this device: the Home Screen app, or a touch browser that may clear it. */
  let device = $state<'app' | 'browser' | null>(null)

  function whichDevice(): 'app' | 'browser' | null {
    const installed =
      matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    if (installed) return 'app'
    return matchMedia('(pointer: coarse)').matches ? 'browser' : null
  }

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) {
      pending = null
      error = ''
      exported = ''
      device = whichDevice()
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  })

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }

  function countText(s: DataSummary): string {
    const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
    return `${n(s.sessions, 'logged session', 'logged sessions')}, ${n(s.plans, 'plan', 'plans')}, ${n(s.exercises, 'library exercise', 'library exercises')}, ${n(s.routes, 'route', 'routes')}`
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
    onrestored(previous, 'Restored backup')
  }

  let connecting = $state(false)

  async function startConnect() {
    connecting = true
    await connect()
  }

  function takeDropbox() {
    const previous = keepDropbox()
    if (previous) onrestored(previous, 'Loaded the Dropbox copy')
  }

  function timeText(ms: number): string {
    const d = new Date(ms)
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString()} ${time}`
  }

  const syncText = $derived.by(() => {
    switch (sync.status) {
      case 'syncing':
        return 'Syncing…'
      case 'pending':
        return 'Changes waiting to upload.'
      case 'offline':
        return 'Offline. Changes upload when you’re back online.'
      case 'conflict':
        return 'Choose which copy to keep.'
      case 'synced':
        return sync.lastSynced ? `Up to date (synced at ${timeText(sync.lastSynced)}).` : 'Up to date.'
      default:
        return sync.lastSynced ? `Last synced at ${timeText(sync.lastSynced)}.` : ''
    }
  })
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="backup page-sheet" aria-labelledby="backup-title" {onclose} onclick={onBackdropClick}>
  <div class="inner">
    <header class="head">
      <div>
        <h2 id="backup-title">Backup</h2>
        <p class="sub">
          {#if sync.connected}
            Your log is saved in this browser and synced with your Dropbox.
          {:else if sync.available}
            Your log is saved only in this browser. Connect Dropbox to use it on several devices, or export a file
            to keep a copy.
          {:else}
            Your log is saved only in this browser. Export a file to keep a copy, or to move your log to another
            browser.
          {/if}
        </p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      {#if device}
        <section aria-labelledby="backup-device">
          <h3 id="backup-device">On this device</h3>
          {#if device === 'app'}
            <p>
              This Home Screen app keeps its own log, apart from the one in Safari. To bring a log over from Safari,
              {sync.available ? 'connect Dropbox in both, or' : ''} export a backup there and restore it here.
            </p>
          {:else}
            <p>
              Safari may clear a site’s data when it goes 7 days without a visit. Add this page to your Home Screen
              (Share › Add to Home Screen) to keep your log, and {sync.available
                ? 'connect Dropbox or export a backup'
                : 'export a backup now and then'} to keep a copy.
            </p>
          {/if}
        </section>
      {/if}

      {#if sync.available}
        <section aria-labelledby="backup-sync">
          <h3 id="backup-sync">Dropbox sync</h3>
          {#if sync.connected}
            <p>
              Connected{sync.account ? ` as ${sync.account}` : ''}. Saved to Apps › Training calendar in your Dropbox;
              changes upload a few seconds after you make them.
            </p>
            <p class="status" role="status">{syncText}</p>
            {#if sync.conflict}
              <div class="confirm">
                {#if sync.conflict.first}
                  <p>Dropbox already has a training log. Keep one of the two; the other is replaced.</p>
                {:else}
                  <p>This browser and another device both changed the log since the last sync. Keep one of the two.</p>
                {/if}
                <p><strong>This browser:</strong> {countText(summarize())}.</p>
                <p><strong>Dropbox:</strong> {countText(summarize(sync.conflict.data))}.</p>
                <div class="row">
                  <button type="button" class="btn" onclick={keepThisDevice}>Keep this browser’s</button>
                  <button type="button" class="btn" onclick={takeDropbox}>Keep Dropbox’s</button>
                </div>
              </div>
            {/if}
            <div class="row">
              <button type="button" class="btn" disabled={sync.status === 'syncing'} onclick={() => syncNow()}>
                Sync now
              </button>
              <button type="button" class="btn" onclick={() => disconnect()}>Disconnect</button>
            </div>
          {:else}
            <p>
              Keep this log in your own Dropbox (in Apps › Training calendar) and open it on any device where you
              connect the same account. Nothing is sent to Dropbox until you connect.
            </p>
            <div class="row">
              <button type="button" class="btn btn-primary" disabled={connecting} onclick={startConnect}>
                Connect Dropbox
              </button>
            </div>
          {/if}
          <div role="alert">
            {#if sync.error}
              <p class="error">{sync.error}</p>
            {/if}
          </div>
        </section>
      {/if}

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
    padding: var(--inset-panel) var(--inset-panel) var(--inset-card);
  }

  h2 {
    font: var(--font-title);
    margin: 0;
    letter-spacing: var(--tracking-tight);
  }

  .sub {
    font: var(--font-body-sm);
    margin: var(--gap-related) 0 0;
    color: var(--color-text-muted);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
    padding: 0 var(--inset-panel) var(--inset-panel);
    overflow-y: auto;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  section + section {
    padding-top: var(--gap-group);
    border-top: var(--space-px) solid var(--color-border);
  }

  h3 {
    font: var(--font-overline);
    margin: 0;
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  p {
    font: var(--font-body-sm);
    margin: 0;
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
    gap: var(--gap-item);
    padding: var(--inset-card);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }
</style>
