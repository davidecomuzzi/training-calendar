<script lang="ts">
  // Finger strength assessment: one row per grip tested, with the load reached in kg.
  import { tick } from 'svelte'
  import { parseKg } from '../lib/exercises'
  import { GRIP_LABEL, GRIPS, type GripId, type GripResult } from '../lib/grips'
  import { lastResultBefore } from '../lib/store.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    results: readonly GripResult[]
    /** Show each grip's last logged value before this day. */
    before?: string
    /** Adds a row; returns its id. */
    onadd: () => string | undefined
    onupdate: (id: string, patch: Partial<Omit<GripResult, 'id'>>) => void
    onremove: (id: string) => void
  }

  let { results, before, onadd, onupdate, onremove }: Props = $props()

  let root: HTMLElement | undefined = $state()

  /** Rows whose kg field holds text that is not a weight. */
  let bad = $state<Record<string, boolean>>({})

  function lastText(grip: GripId): string | undefined {
    if (!before) return undefined
    const prev = lastResultBefore(before, grip)
    return prev ? `Last: ${prev.kg} kg` : undefined
  }

  function setKg(id: string, value: string) {
    const n = parseKg(value)
    bad[id] = n === undefined
    if (n !== undefined) onupdate(id, { kg: n })
  }

  async function add() {
    const id = onadd()
    await tick()
    if (id) root?.querySelector<HTMLSelectElement>(`[data-result="${id}"] select`)?.focus()
  }

  async function remove(id: string) {
    onremove(id)
    await tick()
    root?.querySelector<HTMLButtonElement>('.add')?.focus()
  }
</script>

<div class="results" bind:this={root}>
  {#if results.length}
    <div class="head" aria-hidden="true">
      <span>Grip</span>
      <span>Load</span>
      <span></span>
    </div>
    <ul>
      {#each results as r (r.id)}
        {@const name = GRIP_LABEL[r.grip]}
        {@const last = lastText(r.grip)}
        {@const describedBy = last ? `grip-last-${r.id}` : undefined}
        <li class="result" data-result={r.id}>
          <select
            aria-label="Grip type"
            value={r.grip}
            onchange={(e) => onupdate(r.id, { grip: e.currentTarget.value as GripId })}
          >
            {#each GRIPS as g (g.id)}
              <option value={g.id}>{g.label}</option>
            {/each}
          </select>
          <span class="kg-field">
            <input
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="–"
              aria-label={`${name} load in kg`}
              aria-describedby={describedBy}
              aria-invalid={bad[r.id] || undefined}
              value={r.kg ?? ''}
              oninput={(e) => setKg(r.id, e.currentTarget.value)}
            />
            <span class="unit" aria-hidden="true">kg</span>
          </span>
          <button type="button" class="icon-btn small" aria-label={`Remove ${name}`} onclick={() => remove(r.id)}>
            <Icon name="close" />
          </button>
          {#if last}
            <span class="last" id={describedBy}>{last}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <button type="button" class="add" onclick={add}>+ Add grip</button>
</div>

<style>
  .results {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .head,
  .result {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--size-num-input-wide) var(--size-control-sm);
    align-items: center;
    gap: var(--space-1-5);
  }

  .head {
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  select,
  input {
    width: 100%;
    height: var(--size-control-sm);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }

  select {
    padding: 0 var(--space-1-5);
    cursor: pointer;
  }

  /* The unit sits inside the field, after the number. */
  .kg-field {
    position: relative;
  }

  input {
    padding: 0 calc(var(--space-1-5) + var(--space-5)) 0 var(--space-1-5);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  .unit {
    position: absolute;
    inset-block: 0;
    inset-inline-end: var(--space-1-5);
    display: grid;
    place-items: center;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    pointer-events: none;
  }

  input[aria-invalid='true'] {
    border-color: var(--color-danger);
  }

  input::placeholder {
    color: var(--color-text-muted);
  }

  select:hover,
  input:hover {
    border-color: var(--color-text-muted);
  }

  select:focus-visible,
  input:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .last {
    grid-column: 1 / -1;
    margin-top: calc(-1 * var(--space-1));
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .icon-btn.small {
    width: var(--size-control-sm);
    height: var(--size-control-sm);
  }

  .add {
    align-self: flex-start;
    height: var(--size-control-sm);
    padding: 0 var(--space-2);
    border: var(--space-px) dashed var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .add:hover {
    border-style: solid;
    background: var(--color-control-hover);
  }

  .add:active {
    background: var(--color-control-pressed);
  }

  .add:focus-visible {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }
</style>
