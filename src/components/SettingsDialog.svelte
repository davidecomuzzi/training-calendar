<script lang="ts">
  // Settings, from the gear in the header (desktop) or the More sheet (phone): sections
  // of rows, each a title and description with its action on the right. Data: backup
  // and sync (opens the Backup dialog). Outdoor climbing: the route list, imported
  // from a CSV export of the guidebook spreadsheet.
  import { tick } from 'svelte'
  import { cragsOf, readRoutes, type Route } from '../lib/routes'
  import { importRoutes, log } from '../lib/store.svelte'
  import { sync } from '../lib/sync.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** Short sync state ("Synced"), empty when not connected. */
    syncLabel: string
    /** Sync needs the user (a conflict or an error). */
    syncAlert: boolean
    /** Opens the Backup dialog (Settings closes first). */
    onbackup: () => void
  }

  let { open, onclose, syncLabel, syncAlert, onbackup }: Props = $props()

  function openBackup() {
    dialog?.close()
    onbackup()
  }

  let dialog: HTMLDialogElement | undefined = $state()
  let fileInput: HTMLInputElement | undefined = $state()
  /** A route list read from a file, waiting for the user to confirm the import. */
  let pending = $state<{ name: string; routes: Route[] } | null>(null)
  let error = $state('')
  /** After an import: what it said, and the list it replaced, for Undo. */
  let imported = $state<{ text: string; previous: Route[] } | null>(null)

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) {
      pending = null
      error = ''
      imported = null
      dialog.showModal()
    } else if (!open && dialog.open) dialog.close()
  })

  const fmt = new Intl.NumberFormat('en')

  function routesText(routes: readonly Route[]): string {
    const crags = cragsOf(routes).length
    return `${fmt.format(crags)} ${crags === 1 ? 'crag' : 'crags'}, ${fmt.format(routes.length)} ${routes.length === 1 ? 'route' : 'routes'}`
  }

  async function chooseFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    pending = null
    error = ''
    imported = null
    const result = readRoutes(await file.text())
    if ('error' in result) error = result.error
    else pending = { name: file.name, routes: result.routes }
  }

  async function importPending() {
    if (!pending) return
    const previous = importRoutes(pending.routes)
    imported = { text: `Imported ${routesText(pending.routes)}.`, previous }
    pending = null
    await tick()
    dialog?.querySelector<HTMLButtonElement>('#routes-undo')?.focus()
  }

  function undoImport() {
    if (!imported) return
    importRoutes(imported.previous)
    imported = null
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="settings page-sheet" aria-labelledby="settings-title" {onclose} onclick={onBackdropClick}>
  <div class="inner">
    <header class="head">
      <h2 id="settings-title">Settings</h2>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      <section class="section" aria-labelledby="settings-data">
        <h3 id="settings-data">Data</h3>
        <div class="rows">
          <div class="row">
            <div class="text">
              <p class="row-title" id="settings-backup">Backup and sync</p>
              <p class="row-desc">
                Export everything to a file or restore from one{sync.available ? ', and sync with Dropbox' : ''}. Your log
                lives in this browser.
              </p>
              {#if syncLabel}
                <p class="row-state" class:alert={syncAlert}>Dropbox · {syncLabel}</p>
              {/if}
            </div>
            <button type="button" class="btn btn-primary" aria-describedby="settings-backup" onclick={openBackup}>Backup…</button>
          </div>
        </div>
      </section>

      <section class="section" aria-labelledby="settings-climbing">
        <h3 id="settings-climbing">Outdoor climbing</h3>
        <div class="rows">
          <div class="row">
            <div class="text">
              <p class="row-title" id="settings-routes">
                <span class="swatch" style:background="var(--color-climb-outdoor)" aria-hidden="true"></span>
                Route list
              </p>
              <p class="row-desc">
                {#if log.routes.length}
                  {routesText(log.routes)} to pick from when you log outdoor climbing.
                {:else}
                  No route list yet. Export the Routes tab of your guidebook spreadsheet as CSV (ID, Crag, Sector, No.,
                  Route, Grade) and import it here. It stays in this browser and in your backups.
                {/if}
              </p>
            </div>
            <button type="button" class="btn" aria-describedby="settings-routes" onclick={() => fileInput?.click()}>
              {log.routes.length ? 'Replace CSV…' : 'Import CSV…'}
            </button>
            <input
              bind:this={fileInput}
              class="sr-only"
              type="file"
              accept="text/csv,.csv"
              tabindex="-1"
              aria-hidden="true"
              onchange={chooseFile}
            />
          </div>
          <!-- What the import says: an error, the confirm box, then the result with Undo. -->
          <div role="alert">
            {#if error}
              <p class="error">{error}</p>
            {/if}
          </div>
          {#if pending}
            <div class="confirm">
              <p><strong>{pending.name}</strong> has {routesText(pending.routes)}.</p>
              {#if log.routes.length}
                <p>Importing replaces your current list. Logged climbs keep their route, grade and sector.</p>
              {/if}
              <div class="actions">
                <button type="button" class="btn btn-primary" onclick={importPending}>
                  {log.routes.length ? 'Replace route list' : 'Import routes'}
                </button>
                <button type="button" class="btn" onclick={() => (pending = null)}>Cancel</button>
              </div>
            </div>
          {/if}
          <div role="status">
            {#if imported}
              <p class="done">
                {imported.text}
                <button type="button" class="text-btn" id="routes-undo" onclick={undoImport}>Undo</button>
              </p>
            {/if}
          </div>
        </div>
      </section>
    </div>

    <footer class="foot">
      <button type="button" class="btn btn-primary" onclick={() => dialog?.close()}>Done</button>
    </footer>
  </div>
</dialog>

<style>
  .settings {
    width: min(var(--size-dialog), calc(100vw - 2 * var(--space-4)));
    max-width: none;
    max-height: calc(100dvh - 2 * var(--space-6));
    padding: 0;
    border: 0;
    border-radius: var(--radius-xl);
    background: var(--color-surface);
    color: var(--color-text);
    box-shadow: var(--shadow-drawer);
  }

  .settings[open] {
    animation: rise var(--dur-slow) var(--ease-out);
  }

  .settings::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .settings[open] {
      animation: none;
    }
  }

  .inner {
    display: grid;
    grid-template-rows: auto 1fr auto;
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

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--gap-group);
    padding: 0 var(--inset-panel) var(--inset-card);
    overflow-y: auto;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  /* Section names: small uppercase muted headings, like the other dialogs. */
  h3 {
    font: var(--font-overline);
    margin: 0;
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  /* A section's rows in one outlined box (no fill, so buttons keep their contrast); what an
     action says (errors, confirm, result) follows inside it. */
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
    padding: var(--inset-card);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  .rows > div:empty {
    display: none;
  }

  /* Title and description on the left, the action on the right; the action wraps below on a narrow screen. */
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3) var(--space-4);
  }

  .text {
    display: flex;
    flex: 1 1 16rem;
    flex-direction: column;
    gap: var(--gap-related);
    min-width: 0;
  }

  .row-title {
    font: var(--font-subheading);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
  }

  .row-desc {
    font: var(--font-body-sm);
    margin: 0;
    color: var(--color-text-muted);
  }

  .row-state {
    font: var(--font-caption);
    margin: 0;
    color: var(--color-text-muted);
  }

  .row-state.alert {
    color: var(--color-danger);
  }

  .row > .btn {
    flex: none;
  }

  .swatch {
    width: var(--size-swatch);
    height: var(--size-swatch);
    border-radius: var(--radius-full);
  }

  .error {
    font: var(--font-body-sm);
    margin: 0;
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

  .confirm p {
    font: var(--font-body-sm);
    margin: 0;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .done {
    font: var(--font-body-sm);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
  }

  .foot {
    display: flex;
    justify-content: flex-end;
    padding: var(--inset-card) var(--inset-panel) var(--inset-panel);
    border-top: var(--space-px) solid var(--color-border);
  }
</style>
