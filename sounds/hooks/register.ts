import type { EngineInterface, Register } from 'claude-code'

type Cue = 'done' | 'attention' | 'warning' | 'error' | 'compact'

/** A turn shorter than this ends quietly: you were watching anyway. */
const DONE_AFTER_MS = 15_000
/** Usage-limit thresholds that get a warning sound, in percent. */
const LIMIT_STEPS = [80, 95]
const MUTED_KEY = 'muted'
const CUES: readonly Cue[] = ['done', 'attention', 'warning', 'error', 'compact']

let lastPlayed = 0
// Which limit threshold already rang, per window (lowered when the window resets).
const rang = new Map<string, number>()

async function play($: EngineInterface, cue: Cue, force = false): Promise<void> {
  if (!force && (await $.store.get(MUTED_KEY)) === true) return
  const now = await $.clock.now()
  if (!force && now - lastPlayed < 800) return // never stack two cues
  lastPlayed = now

  const { platform } = await $.session.info()
  if (platform === 'windows') {
    // Windows terminals have no player for $.audio: let PowerShell play the WAV.
    const path = `${$.plugin.root}/sounds/${cue}.wav`.split('/').join('\\').split("'").join("''")
    await $.process
      .run(
        ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
         `(New-Object System.Media.SoundPlayer '${path}').PlaySync()`],
        { timeoutMs: 15_000 },
      )
      .catch(() => undefined)
  } else {
    await $.audio.play({ asset: `sounds/${cue}.wav` }).catch(() => undefined)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'sounds',
      description: 'Toggle sound cues on/off; "/sounds test" plays them all',
    })
    return next(e)
  })

  on('command.run', { command: 'sounds' }, async ($, e) => {
    if (e.args.trim() === 'test') {
      for (const cue of CUES) await play($, cue, true)
      return { text: 'Проиграл: готово, нужен ты, лимит, ошибка, сжатие.' }
    }
    const muted = (await $.store.get(MUTED_KEY)) === true
    await $.store.set(MUTED_KEY, !muted)
    if (muted) await play($, 'done', true)
    return { text: muted ? 'Звуки включены.' : 'Звуки выключены. /sounds — включить снова.' }
  })

  // Claude finished a long turn, or the turn died on an error.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) {
      if (e.reason === 'error') void play($, 'error')
      else if (e.reason === 'answer' && e.durationMs >= DONE_AFTER_MS) void play($, 'done')
    }
    return result
  })

  // Claude stopped and waits for you: a permission prompt, a question, a dialog.
  on('session.state', async ($, e, next) => {
    if (e.status === 'waiting' && e.waitingFor !== undefined) void play($, 'attention')
    return next(e)
  })

  // Usage limits crossing 80% / 95%.
  on('session.measure', async ($, e, next) => {
    for (const limit of e.rateLimits) {
      const step = LIMIT_STEPS.filter(s => limit.percentUsed >= s).pop() ?? 0
      if (step > (rang.get(limit.kind) ?? 0)) {
        const name = limit.kind === 'five_hour' ? '5ч' : limit.kind === 'seven_day' ? '7д' : limit.kind
        $.ui.toast(`Лимит ${name}: израсходовано ${limit.percentUsed}%`)
        void play($, 'warning')
      }
      rang.set(limit.kind, step)
    }
    return next(e)
  })

  // The conversation got compacted (/compact, the auto-compact mod, or the engine).
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (!('skip' in result)) void play($, 'compact')
    return result
  })
}
