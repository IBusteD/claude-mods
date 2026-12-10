import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Level, Limits, Window } from '../types'
import { makeColors } from './make-colors.js'

const limits = atom({ plugin: 'limits-mood', key: 'limits' } as const, null)
const isMuted = atom({ plugin: 'limits-mood', key: 'isMuted' } as const, false)
// Меняется раз в минуту, чтобы полоса перерисовала оставшееся время
const tick = atom({ plugin: 'limits-mood', key: 'tick' } as const, 0)

type Sound = 'done' | 'need-you' | 'limit' | 'error' | 'compact'

// Звук «готово» только для ответов, которые шли хотя бы столько
const DONE_AFTER_MS = 15_000

// ---------- Цвета по уровню лимита ----------

const ACCENT: Record<Level, string> = {
  ok: '#3f8f5a', // зелёный
  warn: '#b8860b', // жёлтый
  crit: '#c0392b', // красный
}

// Лёгкий оттенок фона в цвет уровня (light / dark)
const TINT: Record<Level, { light: [string, string, string]; dark: [string, string, string, string] }> = {
  ok: { light: ['#eef4ef', '#f3f8f4', '#f9fcf9'], dark: ['#161c18', '#1d241f', '#242c26', '#2b342d'] },
  warn: { light: ['#f5f1e4', '#f8f5ea', '#fcfaf3'], dark: ['#1d1a12', '#252118', '#2d281e', '#352f24'] },
  crit: { light: ['#f7e9e8', '#faefee', '#fdf6f6'], dark: ['#1f1414', '#291a1a', '#312020', '#3a2626'] },
}

function lookFor(level: Level): { look: ThemeSetArgs; problems: string[] } {
  const t = TINT[level]
  const { theme, problems } = makeColors({
    label: `Лимиты: ${level}`,
    roles: { accent: ACCENT[level], danger: '#b3392f', success: '#3f8f5a', warning: '#a86f14', pro: '#6d4f94' },
    light: {
      gray: {
        anchors: {
          'surface-0': t.light[0],
          'surface-1': t.light[1],
          'surface-2': t.light[2],
          'text-primary': '#1f2421',
          'text-secondary': '#454c47',
          'text-muted': '#5c635e',
        },
      },
    },
    dark: {
      gray: {
        anchors: {
          'surface-0': t.dark[0],
          'surface-1': t.dark[1],
          'surface-2': t.dark[2],
          'surface-3': t.dark[3],
          'text-primary': '#ecefed',
          'text-secondary': '#c6cbc8',
          'text-muted': '#a4aaa6',
        },
      },
    },
  })
  return { look: { colors: theme }, problems }
}

// Цвет для текста в терминале/полосе
const TEXT_COLOR: Record<Level, string> = {
  ok: '#4caf50',
  warn: '#e0b000',
  crit: '#ff4040',
}

// ---------- Помощники ----------

function levelOf(percent: number): Level {
  if (percent >= 80) return 'crit'
  if (percent >= 50) return 'warn'
  return 'ok'
}

const NAMES: Record<string, string> = { five_hour: '5ч', seven_day: '7д', spend_limit: 'бюджет' }

function resetText(iso?: string): string {
  if (iso === undefined) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return ` ↻${hh}:${mm}`
}

function bar(percent: number): string {
  const n = Math.max(0, Math.min(10, Math.round(percent / 10)))
  return '█'.repeat(n) + '░'.repeat(10 - n)
}

function summary(l: Limits): string {
  const parts = l.windows.map(
    w => `${NAMES[w.kind] ?? w.kind} ${bar(w.percentUsed)} ${w.percentUsed}%${resetText(w.resetsAt)}`,
  )
  if (l.contextPercent !== undefined) parts.push(`контекст ${l.contextPercent}%`)
  return parts.length === 0 ? 'лимиты: нет данных' : parts.join('  ·  ')
}

// ---------- Полоса над вводом ----------

const LABELS: Record<string, string> = { five_hour: '5 часов', seven_day: 'Неделя', spend_limit: 'Бюджет' }
const WINDOW_MS: Record<string, number> = { five_hour: 5 * 3600_000, seven_day: 7 * 24 * 3600_000 }
const DAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
const SEGMENTS = 30
const EMPTY_COLOR = '#4a4a4a'

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// «до 18:40» сегодня, «до пт 10:00» в другой день
function untilText(iso?: string): string {
  if (iso === undefined) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  return sameDay ? `до ${hhmm(d)}` : `до ${DAYS[d.getDay()]} ${hhmm(d)}`
}

// Сколько осталось до сброса: «2ч 15м», «3д 4ч», «12м»
function leftText(iso?: string): string {
  if (iso === undefined) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return 'сброс сейчас'
  const totalMin = Math.ceil(ms / 60000)
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  if (d > 0) return `${d}д ${h}ч`
  if (h > 0) return `${h}ч ${m}м`
  return `${m}м`
}

// Темп: сколько потрачено против того, сколько времени окна прошло
function paceText(w: Window): string | undefined {
  const len = WINDOW_MS[w.kind]
  if (len === undefined || w.resetsAt === undefined) return undefined
  const left = new Date(w.resetsAt).getTime() - Date.now()
  if (Number.isNaN(left)) return undefined
  const elapsed = Math.round(Math.max(0, Math.min(1, 1 - left / len)) * 100)
  const diff = w.percentUsed - elapsed
  if (diff > 15) return `Темп высокий: потрачено ${w.percentUsed}% за ${elapsed}% времени окна.`
  if (diff < -15) return `Темп спокойный: ${w.percentUsed}% за ${elapsed}% времени окна, запас есть.`
  return `Темп ровный: ${w.percentUsed}% за ${elapsed}% времени окна.`
}

const ADVICE: Record<string, Record<Level, string>> = {
  five_hour: {
    ok: 'Запас большой: самое время для тяжёлых задач, рефакторинга и субагентов.',
    warn: 'Половина окна. Сложное делайте сейчас, мелкие правки можно отложить.',
    crit: 'Окно на исходе. Переключитесь на Sonnet или Haiku, сделайте /compact, не запускайте субагентов. Попросите Claude записать прогресс в файл.',
  },
  seven_day: {
    ok: 'Неделя в норме, работайте как обычно.',
    warn: 'Половина недели. Рутину отдавайте модели попроще, Opus берегите для сложного.',
    crit: 'Недельный лимит на исходе. Только важное, короткие сессии, /clear между задачами, рутина на Sonnet.',
  },
}

function adviceFor(w: Window): string {
  const level = levelOf(w.percentUsed)
  const base = ADVICE[w.kind]?.[level] ?? (level === 'ok' ? 'Всё в порядке.' : 'Расходуйте экономнее.')
  const pace = paceText(w)
  const reset = untilText(w.resetsAt)
  return [base, pace, reset === '' ? undefined : `Сброс ${reset}.`].filter(Boolean).join(' ')
}

// ---------- Мод ----------

let currentLevel: Level | null = null
const alerted = new Set<string>() // "five_hour:80" и т.п., чтобы не пищать повторно
let lastPlayAt = 0

async function play($: EngineInterface, sound: Sound, isTest = false) {
  if (!isTest) {
    if (await read($, isMuted)) return
    const now = await $.clock.now()
    if (now - lastPlayAt < 400) return // не накладывать звуки друг на друга
    lastPlayAt = now
  }
  const asset = `sounds/${sound}.wav`
  const surfaces = await $.session.surfaces()
  const hasApp = surfaces.some(s => s === 'desktop' || s === 'mobile')
  try {
    if (hasApp) {
      await $.audio.play({ asset })
      return
    }
    const machine = await $.session.machine()
    if (/windows/i.test(machine.sysname)) {
      // В терминале Windows встроенного плеера нет: играем через PowerShell
      const path = `${$.plugin.root}/${asset}`.replace(/\//g, '\\')
      await $.process.run(
        ['powershell', '-NoProfile', '-Command', `(New-Object Media.SoundPlayer '${path}').PlaySync()`],
        { timeoutMs: 10000 },
      )
    } else {
      await $.audio.play({ asset })
    }
  } catch (error) {
    $.ui.log(`limits-mood: звук ${sound} не сыграл: ${String(error)}`)
  }
}

async function applyLevel($: EngineInterface, level: Level) {
  if (level === currentLevel) return
  currentLevel = level
  const { look, problems } = lookFor(level)
  const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
  if (unpainted !== undefined) $.ui.log(unpainted)
  try {
    await $.theme.set(look)
  } catch (error) {
    $.ui.log(`limits-mood: тема не применилась: ${String(error)}`)
  }
}

async function measure($: EngineInterface, windows: readonly Window[], contextPercent?: number) {
  const top = Math.max(0, ...windows.map(w => w.percentUsed))
  const level = levelOf(top)
  const value: Limits = { windows: windows.map(w => ({ ...w })), contextPercent, level }
  await update($, limits, () => value)
  $.ui.status(undefined) // всё показывает полоса над вводом
  await applyLevel($, level)

  // Звук "лимит" при пересечении 80%, 95% и 100%
  for (const w of windows) {
    for (const mark of [80, 95, 100]) {
      const key = `${w.kind}:${mark}`
      if (w.percentUsed >= mark && !alerted.has(key)) {
        alerted.add(key)
        $.ui.toast(`Лимит ${NAMES[w.kind] ?? w.kind}: ${w.percentUsed}%`)
        void play($, 'limit')
      } else if (w.percentUsed < mark - 10) {
        alerted.delete(key) // окно сбросилось
      }
    }
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'limits', description: 'Показать лимиты использования' })
    await $.command.register({ name: 'limits-sound', description: 'Вкл/выкл звуки; /limits-sound test — сыграть все' })
    $.clock.every(60_000, () => {
      void update($, tick, n => n + 1)
    })
    const usage = await $.session.usage()
    // Сразу пометить уже пройденные пороги, чтобы не пищать при старте
    for (const w of usage.rateLimits) for (const m of [80, 95, 100]) if (w.percentUsed >= m) alerted.add(`${w.kind}:${m}`)
    await measure($, usage.rateLimits, usage.context.percent)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await measure($, e.rateLimits, e.context.percent)
    return next(e)
  })

  // Готово (только после ответа дольше 15 с) / ошибка
  let turnStartedAt: number | undefined
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) turnStartedAt = await $.clock.now()
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const took = turnStartedAt === undefined ? 0 : (await $.clock.now()) - turnStartedAt
      turnStartedAt = undefined
      if (e.reason === 'answer' && took >= DONE_AFTER_MS) void play($, 'done')
      else if (e.reason === 'error' || e.reason === 'refusal') void play($, 'error')
    }
    return next(e)
  })

  // Нужен ты: ждёт разрешения или ответа
  on('session.state', async ($, e, next) => {
    if (e.status === 'waiting') void play($, 'need-you')
    return next(e)
  })

  // Сжатие контекста
  on('session.compact', async ($, e, next) => {
    if (e.agentId === undefined && e.trigger !== 'precompute') void play($, 'compact')
    return next(e)
  })

  // Ошибка инструмента
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if ('isError' in result && result.isError === true) void play($, 'error')
    return result
  })

  on('command.run', { command: 'limits' }, async $ => {
    const l = await read($, limits)
    return { text: l === null ? 'Лимиты пока неизвестны.' : summary(l) }
  })

  on('command.run', { command: 'limits-sound' }, async ($, e) => {
    if (e.args.trim() === 'test') {
      const all: [Sound, string][] = [
        ['done', 'готово'],
        ['need-you', 'нужен ты'],
        ['limit', 'лимит'],
        ['error', 'ошибка'],
        ['compact', 'сжатие'],
      ]
      for (const [sound, name] of all) {
        $.ui.toast(`🔊 ${name}`)
        await play($, sound, true)
        await $.clock.sleep(600)
      }
      return { text: 'Сыграл все звуки: готово, нужен ты, лимит, ошибка, сжатие.' }
    }
    const muted = await update($, isMuted, m => !m)
    return { text: muted ? 'Звуки выключены.' : 'Звуки включены.' }
  })

  // Цветная полоса над полем ввода
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const l = await read($, limits)
    await read($, tick) // перерисовка раз в минуту
    if (e.props.hasSurvey) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const rows = (l?.windows ?? []).filter(w => w.kind in LABELS)
    if (rows.length === 0) {
      // Лимиты приходят с первым ответом модели: до этого — серая заглушка, чтобы было видно, что мод работает
      return (
        <Box flexDirection="column">
          {['5 часов', 'Неделя'].map(label => (
            <Box key={`empty-${label}`} flexDirection="row" columnGap={2}>
              <Box width={9}>
                <Text dimColor>{label}</Text>
              </Box>
              <Text color={EMPTY_COLOR}>{'▌'.repeat(SEGMENTS)}</Text>
              <Box width={5}>
                <Text dimColor>—</Text>
              </Box>
              <Text dimColor>после первого ответа</Text>
            </Box>
          ))}
        </Box>
      )
    }
    return (
      <Box flexDirection="column">
        {rows.map(w => {
          const color = TEXT_COLOR[levelOf(w.percentUsed)]
          const filled = Math.max(0, Math.min(SEGMENTS, Math.round(w.percentUsed / (100 / SEGMENTS))))
          return (
            <Box key={`row-${w.kind}`} flexDirection="column">
              {/* Совет появляется над строкой при наведении мыши */}
              <Box display="none" hover={{ display: 'flex' }} paddingX={1} backgroundColor="#2a2a2a">
                <Text color={color}>💡 </Text>
                <Text wrap="wrap">{adviceFor(w)}</Text>
              </Box>
              <Box flexDirection="row" columnGap={2}>
                <Box width={9}>
                  <Text dimColor hover={{ dimColor: false }}>{LABELS[w.kind] ?? w.kind}</Text>
                </Box>
                <Text>
                  <Text color={color}>{'▌'.repeat(filled)}</Text>
                  <Text color={EMPTY_COLOR}>{'▌'.repeat(SEGMENTS - filled)}</Text>
                </Text>
                <Box width={5}>
                  <Text color={color} bold>{`${Math.round(w.percentUsed)}%`}</Text>
                </Box>
                <Text dimColor>
                  {untilText(w.resetsAt)}
                  {leftText(w.resetsAt) === '' ? '' : ` · осталось ${leftText(w.resetsAt)}`}
                </Text>
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  })
}
