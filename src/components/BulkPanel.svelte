<script lang="ts">
  import { focusTo } from '../lib/focus'
  /*
   * Side panel while several days are picked: log or plan one activity on all of
   * them at once. Logging goes to picked days up to today, planning to picked days
   * from tomorrow (the same date rules as the day panel). Each action can be undone.
   * Planning an activity with library exercises first opens a draft in the add box,
   * like the day panel, to choose the exercises that every picked day gets.
   */
  import { onDestroy, tick, untrack } from 'svelte'
  import { ACTIVITY_LABEL, CATEGORY_LABEL, GROUP_OF, PLAN_STEP_KG, progresses, type ActivityType, type GroupId } from '../lib/activities'
  import { canLog, canPlan, todayISO } from '../lib/dates'
  import {
    addMissingEntries,
    addPlanFromLast,
    bulkLog,
    bulkPlan,
    confirmPlan,
    exercisesFor,
    plansOn,
    removeAdded,
    removePlan,
    type Added,
  } from '../lib/store.svelte'
  import ActivityPicker from './ActivityPicker.svelte'
  import GroupNav from './GroupNav.svelte'
  import Icon from './Icon.svelte'
  import SessionCard from './SessionCard.svelte'

  interface Props {
    picked: ReadonlySet<string>
    /** Report a change that can be undone (shown as a toast with Undo). */
    onundoable: (text: string, undo: () => void) => void
  }

  let { picked, onundoable }: Props = $props()

  const today = todayISO()
  const logDays = $derived([...picked].filter((d) => canLog(d, today)))
  const planDays = $derived([...picked].filter((d) => canPlan(d, today)))

  /** Shown when an action added nothing (every picked day already had it). */
  let note = $state('')

  /*
   * The plan being prepared: a draft on the first picked day that gets it, whose
   * exercises are copied to the other days on "Plan on N days".
   */
  let drafting = $state<{ iso: string; id: string; type: ActivityType } | null>(null)
  let panel: HTMLElement | undefined = $state()

  /** Selected tab (Training, Climbing or Assessment) per section. */
  let section = $state<Record<'plan' | 'session', GroupId>>({ plan: 'training', session: 'training' })

  /** Picked days the draft goes to: those without a plan of its type, and the draft's own day. */
  const planTargets = $derived(
    drafting
      ? planDays.filter((d) => d === drafting!.iso || !plansOn(d).some((p) => p.type === drafting!.type))
      : [],
  )

  // A new pick makes the last note stale; unpicking the draft's day drops the draft.
  $effect(() => {
    void picked.size
    note = ''
    untrack(() => {
      if (drafting && !picked.has(drafting.iso)) discard()
    })
  })

  // Leaving selection mode drops an unfinished draft.
  onDestroy(() => discard())

  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

  function log(type: ActivityType) {
    const added = bulkLog(logDays, type, today)
    report(added, `Logged ${ACTIVITY_LABEL[type]} on`, `${ACTIVITY_LABEL[type]} is already logged on every picked day up to today.`)
  }

  const alreadyPlanned = (type: ActivityType) => `${ACTIVITY_LABEL[type]} is already planned on every picked day from tomorrow.`

  function plan(type: ActivityType) {
    // Nothing to choose (climbing, bouldering): plan straight away.
    if (!exercisesFor(type).length) {
      report(bulkPlan(planDays, type, today), `Planned ${ACTIVITY_LABEL[type]} on`, alreadyPlanned(type))
      return
    }
    const first = [...planDays].sort().find((d) => !plansOn(d).some((p) => p.type === type))
    if (!first) {
      note = alreadyPlanned(type)
      return
    }
    discard()
    note = ''
    // Prefilled like a plan from the day panel: last session of that type, strength 1 kg up.
    const id = addPlanFromLast(first, type)
    addMissingEntries({ kind: 'plan', iso: first, id })
    drafting = { iso: first, id, type }
    focusDraft()
  }

  async function focusDraft() {
    await tick()
    focusTo(panel?.querySelector<HTMLElement>('.add-block.composing .entry input, .add-block.composing .adds .add, .add-block.composing .btn-primary'))
  }

  /** Back or Cancel on the draft: drops it; the categories show again, focus on the first. */
  async function discard() {
    if (!drafting) return
    removePlan(drafting.iso, drafting.id)
    drafting = null
    await tick()
    panel?.querySelector<HTMLElement>('.group-nav[data-kind="plan"] .add-btn')?.focus()
  }

  /** Confirms the draft and plans its exercises on every other picked day. */
  function applyDraft() {
    const d = drafting
    if (!d) return
    const draft = plansOn(d.iso).find((p) => p.id === d.id)
    if (!draft) return
    const others = planTargets.filter((x) => x !== d.iso)
    confirmPlan(d.iso, d.id)
    drafting = null
    const added: Added[] = [{ kind: 'plan', iso: d.iso, id: d.id }, ...bulkPlan(others, d.type, today, draft.exercises ?? [], 1)]
    report(added, `Planned ${ACTIVITY_LABEL[d.type]} on`, alreadyPlanned(d.type))
  }

  function report(added: Added[], verb: string, none: string) {
    if (!added.length) {
      note = none
      return
    }
    note = ''
    onundoable(`${verb} ${days(added.length)}`, () => {
      removeAdded(added)
      note = ''
    })
  }
</script>

<aside bind:this={panel} class="panel" aria-labelledby="bulk-title">
  <div class="inner">
    <header class="head">
      <div>
        <p class="eyebrow">Selection</p>
        <h2 id="bulk-title">{picked.size ? `${days(picked.size)} selected` : 'No days selected'}</h2>
      </div>
    </header>

    <div class="body">
      {#if picked.size === 0}
        <p class="hint">Pick days in the calendar to log or plan the same session on all of them.</p>
      {:else}
        {#snippet accordions(kind: 'plan' | 'session', onpick: (type: ActivityType) => void, count: number)}
          <!-- Training, Climbing and Assessment tabs, like the day panel. -->
          {@const draft = kind === 'plan' ? drafting : null}
          <GroupNav
            {kind}
            current={draft ? GROUP_OF[draft.type] : section[kind]}
            drafting={!!draft}
            label={`${kind === 'plan' ? 'Plan' : 'Log'} on ${days(count)}`}
            onselect={(g) => (section[kind] = g)}
          >
            {#snippet children(group: GroupId)}
              {#if draft}
                <SessionCard
                  owner={{ kind: 'plan', iso: draft.iso, id: draft.id }}
                  embedded
                  type={draft.type}
                  draft
                  status=""
                  primary={{ label: `Plan on ${days(planTargets.length)}`, run: applyDraft }}
                  onremove={discard}
                  oncancel={discard}
                />
                {#if progresses(draft.type) && planTargets.length > 1}
                  <p class="hint">
                    These values go on the first day; each later day adds {PLAN_STEP_KG} kg more to every weight.
                  </p>
                {/if}
              {:else}
                <ActivityPicker {group} {onpick} />
              {/if}
            {/snippet}
          </GroupNav>
        {/snippet}

        {#if note}<p class="hint" role="status">{note}</p>{/if}

        {#if planDays.length}
          <section class="section" aria-labelledby="bulk-planning-title">
            {#if drafting}
              <button type="button" class="text-btn back" aria-label="Back, discards this plan" onclick={discard}>
                <Icon name="arrow-left" />
                Back
              </button>
            {/if}
            <h3 class="section-title" id="bulk-planning-title">
              {drafting ? CATEGORY_LABEL[drafting.type] : 'Planning'} on {days(planDays.length)}
            </h3>
            {@render accordions('plan', plan, planDays.length)}
          </section>
        {/if}

        {#if logDays.length}
          <section class="section" aria-labelledby="bulk-logging-title">
            <h3 class="section-title" id="bulk-logging-title">Logging on {days(logDays.length)}</h3>
            {@render accordions('session', log, logDays.length)}
          </section>
        {/if}

        <p class="hint">
          Plans go on picked days from tomorrow, logs on picked days up to today. Days that already have that
          session are skipped. A plan starts from the last logged session of that type; adjust its exercises,
          then plan it on every picked day.
        </p>
      {/if}
    </div>
  </div>
</aside>

<style>
  .hint {
    font: var(--font-body-sm);
    margin: 0;
    color: var(--color-text-muted);
  }
</style>
