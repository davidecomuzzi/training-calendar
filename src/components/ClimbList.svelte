<script lang="ts">
  import { focusTo } from '../lib/focus'
  // Outdoor climbing log editor, over the imported route list (Library): find a route by
  // typing its name, sector or crag, or browse: the crag, then (when it has several) the
  // sector, then its routes. Each climb keeps its route, grade, sector and crag, and how
  // it went: onsight, redpoint (and in how many tries, if entered), or tries without
  // sending (and how many).
  import {
    CLIMB_STYLES,
    cragsOf,
    hasTries,
    indexRoutes,
    MAX_TRIES,
    routeText,
    sectorsAt,
    STYLE_LABEL,
    type ClimbEntry,
    type ClimbStyle,
    type Route,
  } from '../lib/routes'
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
    onstyle: (climbId: string, style: ClimbStyle) => void
    /** `undefined` clears a redpoint's count. */
    ontries: (climbId: string, tries: number | undefined) => void
  }

  let { id, routes, crag, climbs, oncrag, onadd, onremove, onstyle, ontries }: Props = $props()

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
    focusTo(picker)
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

  /** Climbs whose tries field holds something that isn't a count (kept until fixed or left). */
  let badTries = $state<Record<string, boolean>>({})

  /** A count of tries, or blank (allowed on a redpoint: tries not counted). */
  function setTries(c: ClimbEntry, value: string) {
    if (value.trim() === '' && c.style === 'redpoint') {
      badTries[c.id] = false
      ontries(c.id, undefined)
      return
    }
    const n = Number(value)
    const ok = value.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_TRIES
    badTries[c.id] = !ok
    if (ok) ontries(c.id, n)
  }

  /** Leaving the field with no valid count puts the saved one back. */
  function leaveTries(c: ClimbEntry, input: HTMLInputElement) {
    if (!badTries[c.id]) return
    badTries[c.id] = false
    input.value = c.tries === undefined ? '' : String(c.tries)
  }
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
    <p class="hint">Import your route list in Settings to pick a crag and routes.</p>
  {/if}

  {#if climbs.length}
    <ul aria-label="Routes climbed">
      {#each climbs as c (c.id)}
        <li class="climb">
          <div class="climb-head">
            <span class="route">
              <span class="name">{c.name}</span>
              <span class="where">{c.crag !== crag ? `${c.crag} · ` : ''}{c.sector}{c.no ? ` · ${c.no}` : ''}</span>
            </span>
            <span class="grade">{c.grade}</span>
            <button type="button" class="icon-btn small remove" aria-label={`Remove ${c.name} ${c.grade}`} onclick={() => onremove(c.id)}>
              <Icon name="trash" />
            </button>
          </div>
          <div class="how">
            <fieldset class="styles">
              <legend class="sr-only">How {c.name} {c.grade} went</legend>
              {#each CLIMB_STYLES as st (st)}
                <label class="style">
                  <input type="radio" name={`style-${c.id}`} value={st} checked={c.style === st} onchange={() => onstyle(c.id, st)} />
                  {STYLE_LABEL[st]}
                </label>
              {/each}
            </fieldset>
            {#if hasTries(c.style)}
              <!-- A try always has a count; a redpoint's is optional (blank: not counted). -->
              <label class="tries">
                {#if c.style === 'redpoint'}<span class="unit">in</span>{/if}
                <input
                  type="number"
                  inputmode="numeric"
                  min="1"
                  max={MAX_TRIES}
                  placeholder="–"
                  value={c.tries ?? (c.style === 'try' ? 1 : '')}
                  aria-invalid={badTries[c.id] || undefined}
                  oninput={(e) => setTries(c, e.currentTarget.value)}
                  onblur={(e) => leaveTries(c, e.currentTarget)}
                />
                <span class="unit">{c.tries === 1 || (c.style === 'try' && c.tries === undefined) ? 'try' : 'tries'}<span class="sr-only">{c.style === 'redpoint' ? ' to redpoint' : ' on'} {c.name}</span></span>
              </label>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .climbs {
    display: flex;
    flex-direction: column;
    gap: var(--gap-item);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--gap-related);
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
    font: var(--font-field-sm);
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

  @media (hover: hover) {
    select:hover {
      border-color: var(--color-text-muted);
    }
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
    gap: var(--gap-item);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Each climb in its own box, like finger exercises: the route, then how it went. */
  .climb {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--gap-item);
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface-raised);
  }

  .climb-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .how {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  /* Onsight, Redpoint, Try: small pill radios; none chosen until the user picks one. */
  .styles {
    display: flex;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    border: 0;
  }

  .style {
    font: var(--font-label);
    position: relative;
    display: inline-flex;
    align-items: center;
    height: var(--size-control-sm);
    padding-inline: var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-full);
    background: var(--color-surface);
    color: var(--color-text);
    cursor: pointer;
  }

  @media (hover: hover) {
    .style:hover {
      background: var(--color-control-hover);
    }
  }

  .style:active {
    background: var(--color-control-pressed);
  }

  .style:has(input:checked) {
    border-color: var(--color-primary);
    box-shadow: inset 0 0 0 var(--space-px) var(--color-primary);
    font-weight: var(--weight-semibold);
  }

  .style:has(input:focus-visible) {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: var(--space-0-5);
  }

  .style input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .tries {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }

  .tries input {
    font: var(--font-field-sm);
    width: var(--size-num-input-narrow);
    height: var(--size-control-sm);
    padding: 0 var(--space-1);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
    text-align: center;
    appearance: textfield;
  }

  .tries input::-webkit-inner-spin-button,
  .tries input::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  .tries input::placeholder {
    color: var(--color-text-muted);
  }

  @media (hover: hover) {
    .tries input:hover {
      border-color: var(--color-text-muted);
    }
  }

  .tries input:focus-visible {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }

  .tries input[aria-invalid='true'] {
    border-color: var(--color-danger);
    outline-color: var(--color-danger);
  }

  .unit {
    font: var(--font-body-sm);
    color: var(--color-text-muted);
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

  .remove:focus-visible {
    color: var(--color-text);
  }

  @media (hover: hover) {
    .remove:hover {
      color: var(--color-text);
    }
  }
</style>
