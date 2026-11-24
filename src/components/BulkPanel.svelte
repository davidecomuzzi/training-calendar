<script lang="ts">
  /*
   * Side panel while several days are picked: log or plan one activity on all of
   * them at once. Logging goes to picked days up to today, planning to picked days
   * from tomorrow (the same date rules as the day panel). Each action can be undone.
   */
  import { ACTIVITY_LABEL, type ActivityType } from '../lib/activities'
  import { canLog, canPlan, todayISO } from '../lib/dates'
  import { bulkLog, bulkPlan, removeAdded } from '../lib/store.svelte'
  import ActivityPicker from './ActivityPicker.svelte'
  import Icon from './Icon.svelte'

  interface Props {
    picked: ReadonlySet<string>
    /** Report a change that can be undone (shown as a toast with Undo). */
    onundoable: (text: string, undo: () => void) => void
  }

  let { picked, onundoable }: Props = $props()

  const today = todayISO()
  const logDays = $derived([...picked].filter((d) => canLog(d, today)))
  const planDays = $derived([...picked].filter((d) => canPlan(d, today)))

  let logOpen = $state(false)
  let planOpen = $state(false)
  /** Shown when an action added nothing (every picked day already had it). */
  let note = $state('')

  // A new pick makes the last note stale.
  $effect(() => {
    void picked.size
    note = ''
  })

  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

  function log(type: ActivityType) {
    const added = bulkLog(logDays, type, today)
    report(added, `Logged ${ACTIVITY_LABEL[type]} on`, `${ACTIVITY_LABEL[type]} is already logged on every picked day up to today.`)
  }

  function plan(type: ActivityType) {
    const added = bulkPlan(planDays, type, today)
    report(added, `Planned ${ACTIVITY_LABEL[type]} on`, `${ACTIVITY_LABEL[type]} is already planned on every picked day from tomorrow.`)
  }

  function report(added: ReturnType<typeof bulkLog>, verb: string, none: string) {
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

<aside class="panel" aria-labelledby="bulk-title">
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
        {#if note}<p class="hint" role="status">{note}</p>{/if}

        {#if logDays.length}
          <section class="section" aria-labelledby="bulk-logging-title">
            <h3 class="section-title" id="bulk-logging-title">Logging</h3>
            <details class="more" bind:open={logOpen}>
              <summary class="more-toggle">
                <Icon name="chevron-right" />
                Log a session on {days(logDays.length)}
              </summary>
              <div class="add-block" role="group" aria-label={`Log a session on ${days(logDays.length)}`}>
                <ActivityPicker kind="session" idPrefix="bulk-log" onpick={log} />
              </div>
            </details>
          </section>
        {/if}

        {#if planDays.length}
          <section class="section" aria-labelledby="bulk-planning-title">
            <h3 class="section-title" id="bulk-planning-title">Planning</h3>
            <details class="more" bind:open={planOpen}>
              <summary class="more-toggle">
                <Icon name="chevron-right" />
                Plan a session on {days(planDays.length)}
              </summary>
              <div class="add-block" role="group" aria-label={`Plan a session on ${days(planDays.length)}`}>
                <ActivityPicker kind="plan" idPrefix="bulk-plan" onpick={plan} />
              </div>
            </details>
          </section>
        {/if}

        <p class="hint">
          Logs go on picked days up to today, plans on picked days from tomorrow. Days that already have that
          session are skipped; plans copy the last logged session of that type.
        </p>
      {/if}
    </div>
  </div>
</aside>

<style>
  .hint {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }
</style>
