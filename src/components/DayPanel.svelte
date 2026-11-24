<script lang="ts">
  import { tick } from 'svelte'
  import { addDays, canLog, canPlan, fromISO, isoWeek, todayISO } from '../lib/dates'
  import {
    ACTIVITY_LABEL,
    addPlanFromLast,
    addSession,
    completePlan,
    confirmPlan,
    confirmSession,
    editPlan,
    editSession,
    isPlanDone,
    movePlan,
    plansOn,
    shiftPlan,
    removePlan,
    removeSession,
    sessionsOn,
    updateSession,
    type ActivityType,
    type Plan,
    type Session,
  } from '../lib/store.svelte'
  import Icon from './Icon.svelte'
  import ActivityPicker from './ActivityPicker.svelte'
  import SessionCard from './SessionCard.svelte'

  interface Props {
    /** Day shown in the panel. */
    iso: string
    /** Report a change that can be undone (shown as a toast with Undo). */
    onundoable?: (text: string, undo: () => void) => void
  }

  let { iso, onundoable }: Props = $props()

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
   * Planning holds plans being prepared (drafts). Once confirmed, a plan moves
   * to Logging, where it waits to be logged; when a log is started from it, the
   * log card takes its place. Done plans are represented by their log.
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

  const draftPlans = $derived(plans.filter((p) => p.draft && p.id !== composingPlan?.id))
  type LogItem = { kind: 'plan'; plan: Plan } | { kind: 'session'; session: Session }
  /*
   * Logging shows what was planned for the day first (cycle and other confirmed
   * plans, or the logs made from them), then "Log another session" (the add box,
   * in an accordion), then logs that were not planned.
   */
  const plannedItems = $derived.by(() => {
    const out: LogItem[] = []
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

  /** The Log and Plan accordions start closed on every day. */
  let moreOpen = $state(false)
  let planOpen = $state(false)
  $effect.pre(() => {
    void iso
    moreOpen = false
    planOpen = false
  })
  const showPlanned = $derived(plannable || draftPlans.length > 0)
  const showLogged = $derived(loggable || loggingCount > 0)

  /** Focus the first useful field of a new card: an exercise number, the exercise picker, notes, or Done. */
  async function focusCard(id: string) {
    await tick()
    const card = panel?.querySelector<HTMLElement>(`[data-card="${id}"]`)
    const target = ['.result input', '.entry input', 'select.add', 'textarea', '.btn-primary']
      .map((q) => card?.querySelector<HTMLElement>(q))
      .find(Boolean)
    target?.focus()
  }

  async function focusAddRow(kind: 'plan' | 'session') {
    await tick()
    // Fall back to the other add block (future days have no Log block).
    const row =
      panel?.querySelector<HTMLButtonElement>(`.add-block[data-kind="${kind}"] button`) ??
      panel?.querySelector<HTMLButtonElement>('.add-block button')
    // Inside the closed "Log another session" accordion, focus its toggle instead.
    const closed = row?.closest('details:not([open])')
    ;(closed?.querySelector<HTMLElement>('summary') ?? row)?.focus()
  }

  /** "Log a session" starts a draft log, confirmed with "Confirm log". */
  function log(type: ActivityType) {
    if (!loggable) return
    compose('session', addSession(iso, type, { draft: true }))
  }

  function compose(kind: 'plan' | 'session', id: string) {
    composing = { kind, id, iso }
    focusCard(id)
  }

  /** Back from the add box: drops the draft and shows the categories again. */
  function back(kind: 'plan' | 'session') {
    if (!open) return
    if (open.kind === 'plan') removePlan(iso, open.id)
    else removeSession(iso, open.id)
    composing = null
    focusAddRow(kind)
  }

  /** Confirming in the add box closes it; the card shows in its section. */
  function settle(id: string) {
    if (composing?.id === id) composing = null
    refocus(id)
  }

  /** After a confirm or edit, keep focus on the same card. */
  async function refocus(id: string) {
    await tick()
    const card = panel?.querySelector<HTMLElement>(`[data-card="${id}"]`)
    const target = ['.btn-primary', '.entry input', 'textarea', '.text-btn']
      .map((q) => card?.querySelector<HTMLElement>(q))
      .find(Boolean)
    target?.focus()
  }

  function plan(type: ActivityType) {
    if (!plannable) return
    compose('plan', addPlanFromLast(iso, type))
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

{#snippet addRow(kind: 'plan' | 'session', onadd: (type: ActivityType) => void)}
  {@const title = kind === 'plan' ? 'Plan a session' : 'Log a session'}
  {@const draftPlan = kind === 'plan' ? composingPlan : undefined}
  {@const draftLog = kind === 'session' ? composingSession : undefined}
  <div class="add-block" class:composing={draftPlan || draftLog} data-kind={kind} role="group" aria-label={title}>
  {#if draftPlan || draftLog}
    <!-- The chosen activity's details replace the categories; back drops the draft. -->
    <div class="add-title">
      <button type="button" class="text-btn back" aria-label={`Back, discards this ${kind === 'plan' ? 'plan' : 'log'}`} onclick={() => back(kind)}>
        <Icon name="arrow-left" />
        Back
      </button>
    </div>
    {#if draftPlan}{@render planCard(draftPlan, true)}{/if}
    {#if draftLog}{@render sessionCard(draftLog, true)}{/if}
  {:else}
    <ActivityPicker {kind} idPrefix={`add-${kind}`} onpick={onadd} />
  {/if}
  </div>
{/snippet}

{#snippet planCard(p: Plan, embedded: boolean)}
  <SessionCard
    owner={{ kind: 'plan', iso, id: p.id }}
    {embedded}
    type={p.type}
    draft={!!p.draft}
    solid={false}
    status={p.draft ? '' : isPast ? 'Missed' : 'Planned'}
    detail={p.cycle}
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
  />
{/snippet}

{#snippet sessionCard(x: Session, embedded: boolean)}
  <SessionCard
    owner={{ kind: 'session', iso, id: x.id }}
    {embedded}
    type={x.type}
    draft={!!x.draft}
    solid={true}
    status={x.draft ? '' : x.planId ? 'Logged from plan' : 'Logged'}
    notes={x.notes}
    onnotes={(value) => updateSession(iso, x.id, { notes: value })}
    primary={x.draft
      ? {
          label: 'Confirm log',
          run: () => {
            confirmSession(iso, x.id)
            settle(x.id)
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
  />
{/snippet}

{#snippet planningSection()}
  <!-- Section title, then the add block in a closed accordion, then draft cards. -->
  <section class="section" aria-labelledby="planning-title">
    <h3 class="section-title" id="planning-title">Planning</h3>
    {#if plannable}
      <!-- Always folded: a closed accordion until opened (it closes again on another day). -->
      <details class="more" bind:open={planOpen}>
        <summary class="more-toggle">
          <Icon name="chevron-right" />
          {plans.some((p) => !p.draft) ? 'Plan another session' : 'Plan a session'}
        </summary>
        {@render addRow('plan', plan)}
      </details>
    {/if}
    {#each draftPlans as p (p.id)}
      {@render planCard(p, false)}
    {/each}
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
      </header>

      <div class="body">
        <!-- A day with a training cycle session puts Logging first and folds Planning away below it. -->
        {#if showPlanned && !cycleDay}{@render planningSection()}{/if}

        {#if showLogged}
          <section class="section" aria-labelledby="logging-title">
            <h3 class="section-title" id="logging-title">Logging</h3>
            {#each plannedItems as item (item.kind === 'plan' ? item.plan.id : item.session.id)}
              {#if item.kind === 'plan'}
                {@render planCard(item.plan, false)}
              {:else}
                {@render sessionCard(item.session, false)}
              {/if}
            {/each}
            {#if plannedItems.length && (loggable || otherLogs.length)}
              <!-- Unplanned logging gets its own titled block under a hairline, like Planning. -->
              <div class="subsection" role="group" aria-labelledby="other-title">
                <h4 class="section-title" id="other-title">Other sessions</h4>
                {#if loggable}
                  <details class="more" bind:open={moreOpen}>
                    <summary class="more-toggle">
                      <Icon name="chevron-right" />
                      Log another session
                    </summary>
                    {@render addRow('session', log)}
                  </details>
                {/if}
                {#each otherLogs as x (x.id)}
                  {@render sessionCard(x, false)}
                {/each}
              </div>
            {:else}
              {#if loggable}
                <details class="more" bind:open={moreOpen}>
                  <summary class="more-toggle">
                    <Icon name="chevron-right" />
                    Log a session
                  </summary>
                  {@render addRow('session', log)}
                </details>
              {/if}
              {#each otherLogs as x (x.id)}
                {@render sessionCard(x, false)}
              {/each}
            {/if}
          </section>
        {/if}

        {#if showPlanned && cycleDay}{@render planningSection()}{/if}
      </div>
    </div>
  {/key}
</aside>

<style>
  .add-block.composing .add-title {
    gap: var(--space-1);
    padding-inline: 0;
  }

  /* Back: arrow and word, at the top of the box. */
  .back {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
  }
</style>
