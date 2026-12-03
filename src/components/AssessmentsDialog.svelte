<script lang="ts">
  // Assessment results, by category and activity (Fingers: Strength, Endurance;
  // Conditioning: Strength), newest first. Results are logged in the day panel.
  import { GROUPS, kgOnly } from '../lib/activities'
  import { fromISO } from '../lib/dates'
  import { HAND_LABEL, valueLines } from '../lib/exercises'
  import { entryName, resultsFor } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    open: boolean
    onclose: () => void
    /** Opens a result's day in the side panel (the dialog closes first). */
    onopenday: (iso: string) => void
  }

  let { open, onclose, onopenday }: Props = $props()

  const categories = GROUPS.find((g) => g.id === 'assessment')!.categories
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

  let dialog: HTMLDialogElement | undefined = $state()

  $effect(() => {
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  })

  function openDay(iso: string) {
    dialog?.close()
    onopenday(iso)
  }

  function onBackdropClick(e: MouseEvent) {
    if (e.target === dialog) dialog.close()
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} class="results" aria-labelledby="results-title" {onclose} onclick={onBackdropClick}>
  <div class="inner">
    <header class="head">
      <div>
        <h2 id="results-title">Assessments</h2>
        <p class="sub">Logged results, newest first. Log an assessment from a day in the side panel.</p>
      </div>
      <button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog?.close()}>
        <Icon name="close" />
      </button>
    </header>

    <div class="body">
      {#each categories as c (c.id)}
        <section class="category" aria-labelledby={`results-${c.id}`}>
          <h3 id={`results-${c.id}`}>{c.label}</h3>
          {#each c.activities as a (a.type)}
            {@const list = resultsFor(a.type)}
            <section class="group" aria-labelledby={`results-${a.type}`}>
              <h4 id={`results-${a.type}`}>
                <span class="swatch" style:background={`var(--color-${a.type})`} aria-hidden="true"></span>
                {a.option}
              </h4>
              {#if list.length}
                <ol>
                  {#each list as { iso, session } (session.id)}
                    <li class="result">
                      <button
                        type="button"
                        class="text-btn date"
                        aria-label={`${dateFmt.format(fromISO(iso))}, open day`}
                        onclick={() => openDay(iso)}
                      >
                        {dateFmt.format(fromISO(iso))}
                      </button>
                      <div class="detail">
                        {#if session.exercises?.length}
                          <ul>
                            {#each session.exercises as e (e.id)}
                              <li>
                                <span>{entryName(e)}</span>
                                <span class="numbers">
                                  {#each valueLines(e, kgOnly(a.type)) as line (line.hand ?? 'both')}
                                    <span>
                                      {#if line.hand}
                                        <span class="hand" aria-hidden="true">{HAND_LABEL[line.hand][0]}</span>
                                        <span class="sr-only">{HAND_LABEL[line.hand]} hand:</span>
                                      {/if}
                                      {line.text}
                                    </span>
                                  {/each}
                                </span>
                              </li>
                            {/each}
                          </ul>
                        {/if}
                        {#if session.notes}
                          <p class="notes">{session.notes}</p>
                        {:else if !session.exercises?.length}
                          <p class="notes">No values logged.</p>
                        {/if}
                      </div>
                    </li>
                  {/each}
                </ol>
              {:else}
                <p class="empty">No results yet.</p>
              {/if}
            </section>
          {/each}
        </section>
      {/each}
    </div>

    <footer class="foot">
      <button type="button" class="btn btn-primary" onclick={() => dialog?.close()}>Done</button>
    </footer>
  </div>
</dialog>

<style>
  .results {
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

  .results[open] {
    animation: rise var(--dur-slow) var(--ease-out);
  }

  .results::backdrop {
    background: var(--color-backdrop);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(var(--space-4));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .results[open] {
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
    padding: 0 var(--space-6) var(--space-4);
    overflow-y: auto;
  }

  .category {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .category + .category {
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

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h4 {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
  }

  .swatch {
    width: var(--size-swatch);
    height: var(--size-swatch);
    border-radius: var(--radius-full);
  }

  ol,
  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  ol {
    gap: var(--space-2);
  }

  ul {
    gap: var(--space-1);
  }

  /* Date on the left, values on the right; one row per logged assessment. */
  .result {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: start;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }

  .date {
    justify-self: start;
    white-space: nowrap;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    font-size: var(--text-sm);
  }

  .detail li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .numbers {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .numbers {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }

  /* Per hand: "L" / "R" before each hand's line. */
  .hand {
    margin-inline-end: var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
  }

  .notes,
  .empty {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    overflow-wrap: anywhere;
  }

  .foot {
    display: flex;
    justify-content: flex-end;
    padding: var(--space-4) var(--space-6) var(--space-6);
    border-top: var(--space-px) solid var(--color-border);
  }
</style>
