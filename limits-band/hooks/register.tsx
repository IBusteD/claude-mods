import { atom, read, update } from 'claude-code'
import type { Register, SessionRateLimit, SessionContextUsage } from 'claude-code'

import type { Snapshot } from '../types'

const snapshot = atom({ plugin: 'limits-band', key: 'snapshot' } as const, null)
const now = atom({ plugin: 'limits-band', key: 'now' } as const, 0)

const NAMES: Record<string, string> = {
  five_hour: '5ч',
  seven_day: '7д',
  spend_limit: 'расход',
}

const toSnapshot = (rateLimits: SessionRateLimit[], context: SessionContextUsage): Snapshot => ({
  limits: rateLimits.map(l => ({ kind: l.kind, percentUsed: l.percentUsed, resetsAt: l.resetsAt })),
  contextPercent: context.percent ?? null,
})

const bar = (pct: number, width = 10) => {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)))
  return '█'.repeat(filled) + '░'.repeat(width - filled)
}

const color = (pct: number) => (pct >= 90 ? 'red' : pct >= 70 ? 'yellow' : 'green')

const until = (iso: string | undefined, nowMs: number) => {
  if (!iso) return ''
  const ms = Date.parse(iso) - nowMs
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return ' · сброс сейчас'
  const totalMin = Math.round(ms / 60000)
  const d = Math.floor(totalMin / 1440)
  const hr = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  const text = d > 0 ? `${d}д ${hr}ч` : hr > 0 ? `${hr}ч ${m}м` : `${m}м`
  return ` · сброс через ${text}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const usage = await $.session.usage()
    await update($, snapshot, () => toSnapshot(usage.rateLimits, usage.context))
    const t = await $.clock.now()
    await update($, now, () => t)
    // refresh the reset countdown once a minute
    $.clock.every(60_000, async () => {
      const t2 = await $.clock.now()
      await update($, now, () => t2)
    })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, snapshot, () => toSnapshot(e.rateLimits, e.context))
    const t = await $.clock.now()
    await update($, now, () => t)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const snap = await read($, snapshot)
    const nowMs = (await read($, now)) || (await $.clock.now())
    const { Box, Text } = $.ui.resolve(e)

    const limits = snap?.limits ?? []
    const ctx = snap?.contextPercent ?? null

    return (
      <Box flexDirection="row" flexWrap="wrap">
        <Text dimColor>Лимиты </Text>
        {limits.length === 0 ? (
          <Text dimColor>— нет данных (появятся после первого ответа)</Text>
        ) : (
          limits.map((l, i) => (
            <Text key={l.kind}>
              {i > 0 ? '   ' : ''}
              <Text bold>{NAMES[l.kind] ?? l.kind} </Text>
              <Text color={color(l.percentUsed)}>{bar(l.percentUsed)} {l.percentUsed}%</Text>
              <Text dimColor>{until(l.resetsAt, nowMs)}</Text>
            </Text>
          ))
        )}
        {ctx !== null ? (
          <Text>
            {'   '}
            <Text bold>контекст </Text>
            <Text color={color(ctx)}>{Math.round(ctx)}%</Text>
          </Text>
        ) : null}
      </Box>
    )
  })
}
