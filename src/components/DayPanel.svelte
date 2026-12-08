<script lang="ts">
  import { tick } from 'svelte'
  import { addDays, canLog, canPlan, fromISO, isoWeek, todayISO } from '../lib/dates'
  import {
    ACTIVITY_LABEL,
    addMissingEntries,
    addPlanFromLast,
    addSession,
    completePlan,
    confirmPlan,
    confirmSession,
    restoreWeights,
    editPlan,
    editSession,
    isPlanDone,
    movePlan,
    plansOn,
    shiftPlan,
    removePlan,
    removeSession,
    sessionsOn,
    sessionToJoin,
    type ActivityType,
    type Plan,
    type Session,
  } from '../lib/store.svelte'
  import { CATEGORY_LABEL, GROUP_OF, type GroupId } from '../lib/activities'
  import ActivityPicker from './ActivityPicker.svelte'
  import GroupNav from './GroupNav.svelte'
  import Icon from './Icon.svelte'
  import SessionCard from './SessionCard.svelte'

  interface Props {
    /** Day shown in the panel. */
    iso: string
    /** Report a change that can be undone (shown as a toast with Undo). */
    onundoable?: (text: string, undo: () => void) => void
    /** Phone: show another day from the header (previous, next, today). */
    onstep?: (iso: string) => void
  }

  let { iso, onundoable, onstep }: Props = $props()

  let panel: HTMLElement | undefined = $state()

  const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
  const shortDayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const longDayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

  const sessions = $derived(sessionsOn(iso))
  const plans = $derived(plansOn(iso))
  const isPast = $derived(iso < todayISO())
  /** Logging is for today and earlier; planning from tomorrow on. */
  const loggable = $derived(canLog(iso))
  const plannable = $derived(canPlan(iso))
  const date = $derived(fromISO(iso))
  /** Past days show Planned only if something was planned; future days show Logged only if something is there. */
  /*
   * Planning holds plans being prepared (drafts) and, on future days, confirmed
   * plans too. From today back, a confirmed plan sits in Logging, where it waits
   * to be logged; when a log is started from it, the log card takes its place.
   * Done plans are represented by their log.
   */
  /*
   * A session being planned or logged from the add box opens inside that box,
   * in place of the category buttons, until it is confirmed or the user goes back.
   * Tied to its day: showing another day closes the box (the draft stays as a card).
   */
  let composing = $state<{ kind: 'plan' | 'session'; id: string; iso: string } | null>(null)
  const open = $derived(composing?.iso === iso ? composing : null)
  const composingPlan = $derived(open?.kind === 'plan' ? plans.find((p) => p.id === open.id) : undefined)
  const composingSession = $derived(open?.kind === 'session' ? sessions.find((x) => x.id === open.id) : undefined)

  /** Cards in Planning: drafts, and confirmed plans on days that cannot be logged yet. */
  const planningPlans = $derived(plans.filter((p) => p.id !== composingPlan?.id && (p.draft || !loggable)))
  type LogItem = { kind: 'plan'; plan: Plan } | { kind: 'session'; session: Session }
  /*
   * Logging shows what was planned for the day first (cycle and other confirmed
   * plans, or the logs made from them), then "Log another session" (the add box,
   * in an accordion), then logs that were not planned.
   */
  const plannedItems = $derived.by(() => {
    const out: LogItem[] = []
    // Only days that can be logged: confirmed plans of future days stay in Planning.
    if (!loggable) return out
    for (const p of plans) {
      if (p.draft) continue
      const tied = sessions.find((x) => x.planId === p.id)
      // A log being written in the add box hides its plan until it is confirmed or dropped.
      if (tied && tied.id === composingSession?.id) continue
      if (tied) out.push({ kind: 'session', session: tied })
      else if (!isPlanDone(iso, p)) out.push({ kind: 'plan', plan: p })
    }
    return out
  })
  const otherLogs = $derived(
    sessions.filter(
      (x) => x.id !== composingSession?.id && !plannedItems.some((i) => i.kind === 'session' && i.session.id === x.id),
    ),
  )
  const loggingCount = $derived(plannedItems.length + otherLogs.length)

  /** A confirmed plan from a training cycle on this day: Logging comes first and Planning folds away. */
  const cycleDay = $derived(plans.some((p) => !p.draft && p.cycle))

  /** Selected tab (Training, Climbing or Assessment) per section; every day starts on Training. */
  let section = $state<Record<'plan' | 'session', GroupId>>({ plan: 'training', session: 'training' })
  $effect.pre(() => {
    void iso
    section = { plan: 'training', session: 'training' }
  })
  /*
   * When a section already has cards, they come first and its add box folds
   * behind "Log another session" / "Plan another session" (open again on another day
   * only if the day has no cards). A draft in the box keeps it open.
   */
  let unfolded = $state<Record<'plan' | 'session', boolean>>({ plan: false, session: false })
  $effect.pre(() => {
    void iso
    unfolded = { plan: false, session: false }
  })
  const hasCards = $derived<Record<'plan' | 'session', boolean>>({ plan: planningPlans.length > 0, session: loggingCount > 0 })
  const folded = (kind: 'plan' | 'session') =>
    hasCards[kind] && !unfolded[kind] && !(kind === 'plan' ? composingPlan : composingSession)

  async function unfold(kind: 'plan' | 'session') {
    unfolded[kind] = !unfolded[kind]
    if (!unfolded[kind]) return
    await tick()
    panel?.querySelector<HTMLElement>(`.group-nav[data-kind="${kind}"] [role="tab"][aria-selected="true"]`)?.focus()
  }

  const showPlanned = $derived(plannable || planningPlans.length > 0)
  const showLogged = $derived(loggable || loggingCount > 0)

  /** Focus the first useful field of a new card: an exercise number, the exercise picker, the route search, or Done. */
  async function focusCard(id: string) {
    await tick()
    const card = panel?.querySelector<HTMLElement>(`[data-card="${id}"]`)
    const target = ['.result input', '.entry input', '.adds .add', '.climbs input[role="combobox"]', '.btn-primary']
      .map((q) => card?.querySelector<HTMLElement>(q))
      .find(Boolean)
    // Phone: bring the draft up under the sticky day header, room for the keyboard below.
    const reveal = onstep && card ? (card.closest<HTMLElement>('.group-nav') ?? card) : undefined
    reveal?.scrollIntoView({ block: 'start' })
    target?.focus({ preventScroll: !!reveal })
  }

  async function focusAddRow(kind: 'plan' | 'session') {
    await tick()
    // That section's selected tab, else the other section's (future days have no Logging).
    // A folded add box: its "… another session" button.
    const tab = '[role="tab"][aria-selected="true"]'
    const row =
      panel?.querySelector<HTMLButtonElement>(`.group-nav[data-kind="${kind}"] ${tab}`) ||
      panel?.querySelector<HTMLButtonElement>(`.add-toggle[data-kind="${kind}"]`) ||
      panel?.querySelector<HTMLButtonElement>(`.group-nav ${tab}`)
    row?.focus()
  }

  /**
   * "Log a session" starts a draft log, confirmed with "Confirm log". Outdoor climbing
   * keeps one session per day: logging it again reopens that session in its place.
   */
  function log(type: ActivityType) {
    if (!loggable) return
    const joined = sessionToJoin(iso, type)
    if (joined) {
      if (!joined.draft) editSession(iso, joined.id)
      focusCard(joined.id)
      return
    }
    const id = addSession(iso, type, { draft: true })
    // Every exercise of the activity ready to fill in; remove the ones not done.
    addMissingEntries({ kind: 'session', iso, id })
    compose('session', id)
  }

  function compose(kind: 'plan' | 'session', id: string) {
    composing = { kind, id, iso }
    focusCard(id)
  }

  /** Back or Cancel on a draft in the add box: drops it; its group's categories show again, focus on the first. */
  async function discard() {
    if (!open) return
    const kind = open.kind
    if (kind === 'plan') removePlan(iso, open.id)
    else removeSession(iso, open.id)
    composing = null
    await tick()
    panel?.querySelector<HTMLElement>(`.group-nav[data-kind="${kind}"] .add-btn`)?.focus()
  }

  /** Confirming in the add box closes it (its tab shows again); the card shows in its section. */
  function settle(id: string, focusId = id) {
    if (composing?.id === id) {
      // The new card shows at the top of its section; the add box folds again.
      unfolded[composing.kind] = false
      composing = null
    }
    if (focusId) refocus(focusId)
  }

  /** After a confirm or edit, keep focus on the same card. */
  async function refocus(id: string) {
    await tick()
    const card = panel?.querySelector<HTMLElement>(`[data-card="${id}"]`)
    const target = ['.btn-primary', '.entry input', '.text-btn']
      .map((q) => card?.querySelector<HTMLElement>(q))
      .find(Boolean)
    target?.focus()
  }

  function plan(type: ActivityType) {
    if (!plannable) return
    const id = addPlanFromLast(iso, type)
    // The last session's exercises, then the rest of the activity's, ready to adjust.
    addMissingEntries({ kind: 'plan', iso, id })
    compose('plan', id)
  }

  /** A plan can move a day either way, as long as it lands on a plannable day. */
  const prevDay = $derived(addDays(iso, -1))
  const nextDay = $derived(addDays(iso, 1))

  /** Moves a waiting plan by one day; the toast offers Undo. */
  function shift(p: Plan, days: number) {
    const from = iso
    const to = shiftPlan(from, p.id, days)
    if (!to) return
    onundoable?.(`${ACTIVITY_LABEL[p.type]} moved to ${longDayFmt.format(fromISO(to))}`, () => movePlan(to, from, p.id))
    focusAddRow('session')
  }

  function moveAction(p: Plan, days: number) {
    const to = days < 0 ? prevDay : nextDay
    if (!canPlan(to)) return undefined
    return {
      label: shortDayFmt.format(fromISO(to)),
      ariaLabel: `Move ${ACTIVITY_LABEL[p.type]} to ${longDayFmt.format(fromISO(to))}`,
      run: () => shift(p, days),
    }
  }

  function done(planId: string) {
    if (!loggable) return
    // The draft log takes the plan's place at the top of Logging.
    const id = completePlan(iso, planId)
    if (id) focusCard(id)
  }
</script>

{#snippet addAccordions(kind: 'plan' | 'session', onadd: (type: ActivityType) => void)}
  <!-- Under the section's cards: folded behind "… another session" until opened. -->
  {#if hasCards[kind] && !(kind === 'plan' ? composingPlan : composingSession)}
    <button
      type="button"
      class="btn add-toggle"
      data-kind={kind}
      aria-expanded={!folded(kind)}
      onclick={() => unfold(kind)}
    >
      <Icon name="plus" />
      <span class="option">{kind === 'plan' ? 'Plan another session' : 'Log another session'}</span>
      <span class="chevron"><Icon name="chevron-down" /></span>
    </button>
  {/if}
  {#if !folded(kind)}{@render groupNav(kind, onadd)}{/if}
{/snippet}

{#snippet groupNav(kind: 'plan' | 'session', onadd: (type: ActivityType) => void)}
  <!-- Training, Climbing and Assessment tabs over the selected group's categories; a draft opens in place of them. -->
  {@const draft = kind === 'plan' ? composingPlan : composingSession}
  <GroupNav
    {kind}
    current={draft ? GROUP_OF[draft.type] : section[kind]}
    drafting={!!draft}
    label={kind === 'plan' ? 'Plan' : 'Log'}
    onselect={(g) => (section[kind] = g)}
  >
    {#snippet children(group: GroupId)}
      {#if composingPlan && kind === 'plan'}
        {@render planCard(composingPlan, true)}
      {:else if composingSession && kind === 'session'}
        {@render sessionCard(composingSession, true)}
      {:else}
        <ActivityPicker {group} onpick={onadd} />
      {/if}
    {/snippet}
  </GroupNav>
{/snippet}

{#snippet planCard(p: Plan, embedded: boolean)}
  <SessionCard
    owner={{ kind: 'plan', iso, id: p.id }}
    {embedded}
    type={p.type}
    draft={!!p.draft}
    status={!p.draft && isPast ? 'Missed' : ''}
    primary={p.draft
      ? {
          label: 'Confirm plan',
          run: () => {
            confirmPlan(iso, p.id)
            settle(p.id)
          },
        }
      : loggable
        ? { label: 'Log session', run: () => done(p.id) }
        : undefined}
    earlier={p.draft ? undefined : moveAction(p, -1)}
    later={p.draft ? undefined : moveAction(p, 1)}
    onedit={!p.draft
      ? () => {
          editPlan(iso, p.id)
          refocus(p.id)
        }
      : undefined}
    onremove={() => {
      removePlan(iso, p.id)
      focusAddRow('plan')
    }}
    oncancel={embedded ? discard : undefined}
  />
{/snippet}

{#snippet sessionCard(x: Session, embedded: boolean)}
  <SessionCard
    owner={{ kind: 'session', iso, id: x.id }}
    {embedded}
    type={x.type}
    draft={!!x.draft}
    status=""
    primary={x.draft
      ? {
          label: 'Confirm log',
          run: () => {
            const changes = confirmSession(iso, x.id)
            // Outdoor climbing may have joined the day's other outdoor session.
            settle(x.id, sessionsOn(iso).some((y) => y.id === x.id) ? x.id : sessionToJoin(iso, x.type)?.id)
            if (changes.length) {
              const list = changes.map((c) => `${c.name || 'Exercise'} ${c.to} kg`).join(', ')
              onundoable?.(`Library weights set to 80%: ${list}`, () => restoreWeights(changes))
            }
          },
        }
      : undefined}
    onedit={!x.draft
      ? () => {
          editSession(iso, x.id)
          refocus(x.id)
        }
      : undefined}
    onremove={() => {
      removeSession(iso, x.id)
      focusAddRow('session')
    }}
    oncancel={embedded ? discard : undefined}
  />
{/snippet}

{#snippet loggedList()}
  <!-- The day's logged sessions, straight under the Logging title (no list title of their own). -->
  {#if otherLogs.length}
    <div class="card-list">
      {#each otherLogs as x (x.id)}
        {@render sessionCard(x, false)}
      {/each}
    </div>
  {/if}
{/snippet}

{#snippet planningSection()}
  <!-- Section title, then plan cards (drafts; confirmed too on future days), then the add box, folded when there are cards. -->
  <section class="section" aria-labelledby="planning-title">
    <!-- A draft in the add box takes the section over: Back above, its category as the title, the other cards wait. -->
    {#if composingPlan}
      <button type="button" class="text-btn back" aria-label="Back, discards this plan" onclick={discard}>
        <Icon name="arrow-left" />
        Back
      </button>
    {/if}
    <h3 class="section-title" id="planning-title">{composingPlan ? CATEGORY_LABEL[composingPlan.type] : 'Planning'}</h3>
    {#if planningPlans.length && !composingPlan}
      <div class="card-list">
        {#each planningPlans as p (p.id)}
          {@render planCard(p, false)}
        {/each}
      </div>
    {/if}
    {#if plannable}
      <!-- Tabs, Training selected (again on another day); folded when plans are above. -->
      {@render addAccordions('plan', plan)}
    {/if}
  </section>
{/snippet}

<aside bind:this={panel} class="panel" aria-labelledby="drawer-title">
  {#key iso}
    <div class="inner">
      <header class="head">
        <div>
          <p class="eyebrow">{weekdayFmt.format(date)} · Week {isoWeek(iso)}</p>
          <h2 id="drawer-title">{dateFmt.format(date)}</h2>
        </div>
        {#if onstep}
          <!-- Phone: step through days without scrolling back up to the month. -->
          <div class="day-nav">
            {#if iso !== todayISO()}
              <button type="button" class="text-btn" onclick={() => onstep(todayISO())}>Today</button>
            {/if}
            <button
              type="button"
              class="icon-btn"
              aria-label={`Previous day, ${longDayFmt.format(fromISO(prevDay))}`}
              onclick={() => onstep(prevDay)}
            >
              <Icon name="chevron-left" />
            </button>
            <button
              type="button"
              class="icon-btn"
              aria-label={`Next day, ${longDayFmt.format(fromISO(nextDay))}`}
              onclick={() => onstep(nextDay)}
            >
              <Icon name="chevron-right" />
            </button>
          </div>
        {/if}
      </header>

      <div class="body">
        <!-- A day with a training cycle session puts Logging first and folds Planning away below it. -->
        {#if showPlanned && !cycleDay}{@render planningSection()}{/if}

        {#if showLogged}
          <section class="section" aria-labelledby="logging-title">
            <!-- A draft in the add box takes the section over: Back above, its category as the title, the other cards wait. -->
            {#if composingSession}
              <button type="button" class="text-btn back" aria-label="Back, discards this log" onclick={discard}>
                <Icon name="arrow-left" />
                Back
              </button>
            {/if}
            <h3 class="section-title" id="logging-title">{composingSession ? CATEGORY_LABEL[composingSession.type] : 'Logging'}</h3>
            {#if !composingSession}
              {#each plannedItems as item (item.kind === 'plan' ? item.plan.id : item.session.id)}
                {#if item.kind === 'plan'}
                  {@render planCard(item.plan, false)}
                {:else}
                  {@render sessionCard(item.session, false)}
                {/if}
              {/each}
              {@render loggedList()}
            {/if}
            <!-- Logging more: folded under the cards when the day has any. -->
            {#if loggable}{@render addAccordions('session', log)}{/if}
          </section>
        {/if}

        {#if showPlanned && cycleDay}{@render planningSection()}{/if}
      </div>
    </div>
  {/key}
</aside>

