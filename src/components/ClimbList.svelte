<script lang="ts">
  // Outdoor climbing log editor, over the imported route list (Library): find a route by
  // typing its name, sector or crag, or browse: the crag, then (when it has several) the
  // sector, then its routes. Each climb keeps its route, grade, sector and crag.
  import { cragsOf, indexRoutes, routeText, sectorsAt, type ClimbEntry, type Route } from '../lib/routes'
  import Icon from './Icon.svelte'
  import RouteSearch from './RouteSearch.svelte'

  interface Props {
    /** Session id, for unique field ids. */
    id: string
    routes: readonly Route[]
    crag: string | undefined
    climbs: readonly ClimbEntry[]
    oncrag: (crag: string) => void
    onadd: (routeId: number) => void
    onremove: (climbId: string) => void
  }

  let { id, routes, crag, climbs, oncrag, onadd, onremove }: Props = $props()

  const crags = $derived(cragsOf(routes))
  /** Searchable text of every route, folded once per route list. */
  const index = $derived(indexRoutes(routes))
  const sectors = $derived(crag ? sectorsAt(routes, crag) : [])
  const added = $derived(new Set(climbs.map((c) => c.routeId)))
  /** Sector picked by the user (index in `sectors`), until the crag changes. */
  let picked = $state<number | null>(null)
  /**
   * Sector whose routes are offered: the only one, the one picked, else the sector of
   * the last climb added (so an edited log reopens where it left off); none until chosen.
   */
  const sectorIndex = $derived.by(() => {
    if (sectors.length === 1) return 0
    if (picked !== null && picked < sectors.length) return picked
    const last = climbs.findLast((c) => c.crag === crag)
    const i = last ? sectors.findIndex((s) => s.name === last.sector) : -1
    return i >= 0 ? i : null
  })
  const sector = $derived(sectorIndex === null ? undefined : sectors[sectorIndex])
  /** Route chosen in the picker, waiting for Add. */
  let chosen = $state('')

  let picker: HTMLSelectElement | undefined = $state()

  function add() {
    const routeId = Number(chosen)
    if (!chosen || added.has(routeId)) return
    onadd(routeId)
    chosen = ''
    picker?.focus()
  }

  function setCrag(value: string) {
    chosen = ''
    picked = null
    oncrag(value)
  }

  function setSector(value: string) {
    chosen = ''
    picked = value === '' ? null : Number(value)
  }

  const sectorName = (name: string) => name || 'No sector'
</script>

<div class="climbs">
  {#if routes.length}
    <!-- Logging a found route also moves the pickers below to its crag. -->
    <RouteSearch {id} {index} {crag} {added} onpick={(r) => onadd(r.id)} />

    <label class="field">
      <span class="label">Crag</span>
      <select id={`crag-${id}`} class="crag" value={crag ?? ''} onchange={(e) => setCrag(e.currentTarget.value)}>
        <option value="" disabled={!!crag}>Choose a crag</option>
        {#each crags as c (c)}
          <option value={c}>{c}</option>
        {/each}
      </select>
    </label>

    {#if sectors.length > 1}
      <label class="field">
        <span class="label">Sector</span>
        <select
          id={`sector-${id}`}
          class="sector"
          value={sectorIndex === null ? '' : String(sectorIndex)}
          onchange={(e) => setSector(e.currentTarget.value)}
        >
          <option value="" disabled={sectorIndex !== null}>Choose a sector</option>
          {#each sectors as s, i (s.name)}
            <option value={String(i)}>{sectorName(s.name)} ({s.routes.length})</option>
          {/each}
        </select>
      </label>
    {/if}

    {#if sector}
      <div class="field">
        <label class="label" for={`route-${id}`}>Route</label>
        <div class="pick">
          <select id={`route-${id}`} bind:this={picker} bind:value={chosen}>
            <option value="">Choose a route</option>
            {#each sector.routes as r (r.id)}
              <option value={String(r.id)} disabled={added.has(r.id)}>{routeText(r)}</option>
            {/each}
          </select>
          <button type="button" class="btn" disabled={!chosen} onclick={add}>Add</button>
        </div>
      </div>
    {/if}
  {:else}
    <p class="hint">Import your route list in Library to pick a crag and routes.</p>
  {/if}

  {#if climbs.length}
    <ul aria-label="Routes climbed">
      {#each climbs as c (c.id)}
        <li class="climb">
          <span class="route">
            <span class="name">{c.name}</span>
            <span class="where">{c.crag !== crag ? `${c.crag} · ` : ''}{c.sector}{c.no ? ` · ${c.no}` : ''}</span>
          </span>
          <span class="grade">{c.grade}</span>
          <button type="button" class="icon-btn small remove" aria-label={`Remove ${c.name} ${c.grade}`} onclick={() => onremove(c.id)}>
            <Icon name="trash" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .climbs {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .label {
    font: var(--font-label);
    color: var(--color-text);
  }

  .pick {
    display: flex;
    gap: var(--space-1-5);
  }

  .pick select {
    flex: 1;
  }

  select {
    font: var(--font-body-sm);
    min-width: 0;
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-1-5);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
  }

  select:hover {
    border-color: var(--color-text-muted);
  }

  select:active {
    background: var(--color-control-pressed);
  }

  /* Same quiet focus as the other fields: a 2px border in place. */
  select:focus-visible {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }

  select:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .hint {
    font: var(--font-body-sm);
    margin: 0;
    color: var(--color-text-muted);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Each climb in its own box, like finger exercises. */
  .climb {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  .route {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    font: var(--font-label);
    overflow-wrap: anywhere;
  }

  .where {
    font: var(--font-caption);
    color: var(--color-text-muted);
  }

  .grade {
    font: var(--font-body-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .icon-btn.small {
    width: var(--size-control-sm);
    height: var(--size-control-sm);
  }

  /* Remove stays quiet until pointed at or focused. */
  .remove {
    color: var(--color-text-muted);
  }

  .remove:hover,
  .remove:focus-visible {
    color: var(--color-text);
  }
</style>
