<script lang="ts">
  import { tick } from 'svelte'
  import { addDays, canLog, canPlan, fromISO, isoWeek, todayISO } from '../lib/dates'
  import {
    ACTIVITIES,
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
  import SessionCard from './SessionCard.svelte'

  interface Props {
    /** Day shown in the panel. */
    iso: string
    onnavigate: (iso: string) => void
    /** Report a change that can be undone (shown as a toast with Undo). */
    onundoable?: (text: string, undo: () => void) => void
  }

  let { iso, onnavigate, onundoable }: Props = $props()

  let panel: HTMLElement | undefined = $state()

  const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' })
  const shortDayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const longDayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

  const sessions = $derived(sessionsOn(iso))
  const plans = $derived(plansOn(iso))
  const isPast = $derived(iso < todayISO())
  /** Logging is for today and earlier; planning for today and later. */
  const loggable = $derived(canLog(iso))
  const plannable = $derived(canPlan(iso))
  const date = $derived(fromISO(iso))
  /** Past days show Planned only if something was planned; future days show Logged only if something is there. */
  /*
   * Planning holds plans being prepared (drafts). Once confirmed, a plan moves
   * to Logging, where it waits to be logged; when a log is started from it, the
   * log card takes its place. Done plans are represented by their log.
   */
  const draftPlans = $derived(plans.filter((p) => p.draft))
  type LogItem = { kind: 'plan'; plan: Plan } | { kind: 'session'; session: Session }
  const loggingItems = $derived.by(() => {
    const out: LogItem[] = []
    const shown = new Set<string>()
    for (const p of plans) {
      if (p.draft) continue
      const tied = sessions.find((x) => x.planId === p.id)
      if (tied) {
        out.push({ kind: 'session', session: tied })
        shown.add(tied.id)
      } else if (!isPlanDone(iso, p)) {
        out.push({ kind: 'plan', plan: p })
      }
    }
    for (const x of sessions) if (!shown.has(x.id)) out.push({ kind: 'session', session: x })
    return out
  })
  const showPlanned = $derived(plannable || draftPlans.length > 0)
  const showLogged = $derived(loggable || loggingItems.length > 0)

  /** Focus the first useful field of a new card: an exercise number, the exercise picker, notes, or Done. */
  async function focusCard(id: string) {
    await tick()
    const card = panel?.querySelector<HTMLElement>(`[data-card="${id}"]`)
    const target = ['.entry input', 'select.add', 'textarea', '.btn-primary']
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
    row?.focus()
  }

  /** "Log a session" starts a draft log, confirmed with "Confirm log". */
  function log(type: ActivityType) {
    if (!loggable) return
    focusCard(addSession(iso, type, { draft: true }))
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
    focusCard(addPlanFromLast(iso, type))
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
    const id = completePlan(iso, planId)
    if (id) focusCard(id)
  }
</script>

{#snippet addRow(kind: 'plan' | 'session', onadd: (type: ActivityType) => void)}
  {@const title = kind === 'plan' ? 'Plan a session' : 'Log a session'}
  <div class="add-block" data-kind={kind} role="group" aria-label={title}>
    <p class="add-title"><Icon name="plus" /> {title}</p>
    <div class="add-buttons">
      {#each ACTIVITIES as a (a.type)}
        <button type="button" class="btn add-btn" onclick={() => onadd(a.type)}>
          <span class="marker small" class:solid={kind === 'session'} style:--accent={`var(--color-${a.type})`} aria-hidden="true"></span>
          {a.label}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet planCard(p: Plan)}
  <SessionCard
    owner={{ kind: 'plan', iso, id: p.id }}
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
            refocus(p.id)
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

{#snippet sessionCard(x: Session)}
  <SessionCard
    owner={{ kind: 'session', iso, id: x.id }}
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
            refocus(x.id)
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

<aside bind:this={panel} class="panel" aria-labelledby="drawer-title">
  {#key iso}
    <div class="inner">
      <header class="head">
        <div>
          <p class="eyebrow">{weekdayFmt.format(date)} · Week {isoWeek(iso)}</p>
          <h2 id="drawer-title">{dateFmt.format(date)}</h2>
        </div>
        <div class="head-actions">
          <button type="button" class="icon-btn" aria-label="Previous day" onclick={() => onnavigate(addDays(iso, -1))}>
            <Icon name="chevron-left" />
          </button>
          <button type="button" class="icon-btn" aria-label="Next day" onclick={() => onnavigate(addDays(iso, 1))}>
            <Icon name="chevron-right" />
          </button>
        </div>
      </header>

      <div class="body">
        {#if showPlanned}
          <!-- Section title, then the add block, then the cards (no list title). -->
          <section class="section" aria-labelledby="planning-title">
            <h3 class="section-title" id="planning-title">Planning</h3>
            {#if plannable}{@render addRow('plan', plan)}{/if}
            {#each draftPlans as p (p.id)}
              {@render planCard(p)}
            {/each}
          </section>
        {/if}

        {#if showLogged}
          <section class="section" aria-labelledby="logging-title">
            <h3 class="section-title" id="logging-title">Logging</h3>
            {#if loggable}{@render addRow('session', log)}{/if}
            {#each loggingItems as item (item.kind === 'plan' ? item.plan.id : item.session.id)}
              {#if item.kind === 'plan'}
                {@render planCard(item.plan)}
              {:else}
                {@render sessionCard(item.session)}
              {/if}
            {/each}
          </section>
        {/if}
      </div>
    </div>
  {/key}
</aside>

<style>
  /* Always-visible side panel; fills the height of its grid column. */
  .panel {
    height: 100%;
    min-height: 0;
    border-inline-start: var(--space-px) solid var(--color-border);
    background: var(--color-surface);
    color: var(--color-text);
  }

  .inner {
    display: grid;
    grid-template-rows: auto 1fr;
    height: 100%;
  }

  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-6) var(--space-4);
    border-bottom: var(--space-px) solid var(--color-border);
  }

  .eyebrow {
    margin: 0 0 var(--space-1);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  h2 {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-tight);
    line-height: var(--leading-tight);
  }

  .head-actions {
    display: flex;
    gap: var(--space-1);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6);
    overflow-y: auto;
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .section + .section {
    padding-block-start: var(--space-4);
    border-top: var(--space-px) solid var(--color-border);
  }

  /* A little air between the add block and the cards below it. */
  .add-block {
    margin-bottom: var(--space-1);
  }

  .section-title {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-wide);
    text-transform: uppercase;
    color: var(--color-text-muted);
  }

  /*
   * Same add block closing both sections: a titled tray with one button per
   * activity. Plan buttons carry the outline marker, Log buttons the solid one.
   */
  .add-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2);
    border-radius: var(--radius-lg);
    background: var(--color-bg);
  }

  .add-title {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin: 0;
    padding-inline: var(--space-1);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .add-buttons {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-1-5);
  }

  .add-btn {
    justify-content: flex-start;
    min-width: 0;
    padding-inline: var(--space-2);
    background: var(--color-surface);
  }
</style>
