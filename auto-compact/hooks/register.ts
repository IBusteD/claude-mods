import type { EngineInterface, Register } from 'claude-code'

const DEFAULT_THRESHOLD = 80
const THRESHOLD_KEY = 'threshold' // a number, or 0 for off

const INSTRUCTIONS =
  'Keep: the current task and what is left to do, decisions made and why, ' +
  'files and scripts touched (exact paths), open problems and errors, and ' +
  "the user's latest requests and preferences. Drop tool output that is no longer needed."

// Set once a compaction ran: the context reading stays stale until the next
// turn answers, so the mod waits for that turn before judging again.
let isWaitingForFreshReading = false
let isCompacting = false

async function threshold($: EngineInterface): Promise<number> {
  const stored = await $.store.get(THRESHOLD_KEY)
  return typeof stored === 'number' ? stored : DEFAULT_THRESHOLD
}

async function maybeCompact($: EngineInterface): Promise<void> {
  if (isCompacting || isWaitingForFreshReading) return
  const limit = await threshold($)
  if (limit <= 0) return
  const { context } = await $.session.usage()
  const percent = context.percent ?? 0
  if (percent < limit) return

  isCompacting = true
  $.ui.toast(`Контекст ${Math.round(percent)}% — сжимаю разговор…`)
  try {
    const result = await $.session.compact({ instructions: INSTRUCTIONS })
    if ('skip' in result) $.ui.toast(`Автосжатие пропущено: ${result.skip}`)
    else isWaitingForFreshReading = true
  } catch {
    // A turn started meanwhile: try again at the next pause.
  } finally {
    isCompacting = false
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'autocompact',
      description: 'Auto-compact threshold: "/autocompact 70" sets %, "/autocompact off" disables, no args shows it',
    })
    return next(e)
  })

  on('command.run', { command: 'autocompact' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'off' || arg === '0') {
      await $.store.set(THRESHOLD_KEY, 0)
      return { text: 'Автосжатие выключено. "/autocompact 80" — включить снова.' }
    }
    if (arg !== '') {
      const n = Number(arg.replace('%', ''))
      if (!Number.isFinite(n) || n < 30 || n > 95) {
        return { text: 'Укажите порог от 30 до 95, например "/autocompact 75", или "off".' }
      }
      await $.store.set(THRESHOLD_KEY, Math.round(n))
      return { text: `Автосжатие при заполнении контекста на ${Math.round(n)}%.` }
    }
    const limit = await threshold($)
    const { context } = await $.session.usage()
    const now = context.percent === undefined || context.percent === null ? '?' : `${Math.round(context.percent)}%`
    return {
      text: limit > 0
        ? `Автосжатие включено: порог ${limit}%, сейчас контекст ${now}.`
        : `Автосжатие выключено, сейчас контекст ${now}.`,
    }
  })

  // A main-thread answer gives a fresh context reading.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) isWaitingForFreshReading = false
    return result
  })

  // Compact only between turns, when the session goes idle.
  on('session.state', async ($, e, next) => {
    if (e.status === 'idle') $.session.waitUntil(maybeCompact($), { label: 'auto-compact' })
    return next(e)
  })
}
