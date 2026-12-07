<script lang="ts">
  // Type to find a route by its name, sector, crag or grade, across the whole route
  // list; picking one logs it. ARIA combobox: focus stays in the field, arrow keys
  // move through the results, Enter picks, Escape clears.
  import { searchRoutes, type IndexedRoute, type Route } from '../lib/routes'

  interface Props {
    /** Session id, for unique ids. */
    id: string
    index: readonly IndexedRoute[]
    /** Crag being logged: its routes come first among equal matches. */
    crag: string | undefined
    /** Routes already in the log: shown, but can't be picked again. */
    added: ReadonlySet<number>
    onpick: (route: Route) => void
  }

  let { id, index, crag, added, onpick }: Props = $props()

  const LIMIT = 30

  let query = $state('')
  let active = $state(0)
  let list: HTMLUListElement | undefined = $state()

  const found = $derived(searchRoutes(index, query, { crag, limit: LIMIT }))
  const open = $derived(query.trim() !== '')
  const listId = $derived(`route-search-${id}`)
  const optionId = (r: Route) => `route-search-${id}-${r.id}`
  const activeRoute = $derived(found.routes[active])

  const status = $derived.by(() => {
    if (!open) return ''
    if (!found.total) return 'No routes found'
    if (found.total > LIMIT) return `${found.total} routes found, showing the first ${LIMIT}: keep typing to narrow`
    return `${found.total} ${found.total === 1 ? 'route' : 'routes'} found`
  })

  function type(value: string) {
    query = value
    active = 0
  }

  function move(by: number) {
    const n = found.routes.length
    if (!n) return
    active = (active + by + n) % n
    // Keep the active option in view inside the scrolling list.
    queueMicrotask(() => list?.querySelector(`#${CSS.escape(optionId(found.routes[active]))}`)?.scrollIntoView({ block: 'nearest' }))
  }

  function pick(r: Route | undefined) {
    if (!r || added.has(r.id)) return
    onpick(r)
    query = ''
    active = 0
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') move(1)
    else if (e.key === 'ArrowUp') move(-1)
    else if (e.key === 'Enter' && open) pick(activeRoute)
    else if (e.key === 'Escape' && query) {
      // Clear the search, not close the dialog or panel around it.
      e.stopPropagation()
      type('')
    } else return
    e.preventDefault()
  }
</script>

<div class="search">
  <label class="label" for={`route-search-input-${id}`}>Find a route</label>
  <input
    id={`route-search-input-${id}`}
    type="search"
    role="combobox"
    autocomplete="off"
    spellcheck="false"
    placeholder="Type a route, sector or crag"
    aria-autocomplete="list"
    aria-expanded={open && found.routes.length > 0}
    aria-controls={listId}
    aria-activedescendant={open && activeRoute ? optionId(activeRoute) : undefined}
    value={query}
    oninput={(e) => type(e.currentTarget.value)}
    {onkeydown}
  />
  <ul id={listId} role="listbox" aria-label="Routes found" bind:this={list} hidden={!open || !found.routes.length}>
    {#each found.routes as r, i (r.id)}
      {@const done = added.has(r.id)}
      <!-- Focus stays in the field (aria-activedescendant); the pointer picks with a click. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id={optionId(r)}
        role="option"
        class="option"
        class:active={i === active}
        aria-selected={i === active}
        aria-disabled={done}
        onmousedown={(e) => e.preventDefault()}
        onclick={() => pick(r)}
        onmousemove={() => (active = i)}
      >
        <span class="route">
          <span class="name">{r.name}</span>
          <span class="where">{r.crag} · {r.sector}{r.no ? ` · ${r.no}` : ''}{done ? ' · added' : ''}</span>
        </span>
        <span class="grade">{r.grade}</span>
      </li>
    {/each}
  </ul>
  <p class="status" role="status">{status}</p>
</div>

<style>
  .search {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .label {
    font: var(--font-label);
    color: var(--color-text);
  }

  input {
    font: var(--font-field-sm);
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-2);
    border: var(--space-px) solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text);
  }

  input::placeholder {
    color: var(--color-text-muted);
  }

  @media (hover: hover) {
    input:hover {
      border-color: var(--color-text-muted);
    }
  }

  /* Same quiet focus as the other fields: a 2px border in place. */
  input:focus-visible {
    border-color: var(--color-focus-ring);
    outline: var(--space-px) solid var(--color-focus-ring);
    outline-offset: 0;
  }

  ul {
    display: flex;
    flex-direction: column;
    max-height: var(--size-search-results);
    margin: 0;
    padding: var(--space-1);
    overflow-y: auto;
    list-style: none;
    border: var(--space-px) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  ul[hidden] {
    display: none;
  }

  .option {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1-5) var(--space-2);
    border-radius: var(--radius-sm);
    cursor: pointer;
  }

  /* The option Enter would pick: highlighted, with the focus ring while the field has focus. */
  .option.active {
    background: var(--color-control-hover);
  }

  input:focus-visible ~ ul .option.active {
    outline: var(--size-focus-ring) solid var(--color-focus-ring);
    outline-offset: calc(-1 * var(--size-focus-ring));
  }

  .option:active {
    background: var(--color-control-pressed);
  }

  .option[aria-disabled='true'] {
    opacity: 0.45;
    cursor: not-allowed;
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

  .status {
    font: var(--font-caption);
    margin: 0;
    color: var(--color-text-muted);
  }

  .status:empty {
    display: none;
  }
</style>
