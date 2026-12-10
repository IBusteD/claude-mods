import { expect, test } from 'claude-code/testing'

const BAND = { plugin: 'limits-mood', component: 'AbovePrompt', props: { hasSurvey: false } } as const

const soon = new Date(Date.now() + 3600_000).toISOString()
const LIMITS = {
  windows: [
    { kind: 'five_hour', percentUsed: 59, resetsAt: soon },
    { kind: 'seven_day', percentUsed: 85, resetsAt: soon },
  ],
  level: 'crit',
}

test('полоса: две строки, проценты и совет при наведении', async ($, on) => {
  on('state.get', (_, e) => ({ value: { value: { limits: LIMITS, isMuted: false, tick: 0 }[(e as { key: string }).key], version: 1 } }))

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect((await ui.find({ type: 'Text', text: /^5 часов$/ }))?.text).toBe('5 часов')
    expect((await ui.find({ type: 'Text', text: /^Неделя$/ }))?.text).toBe('Неделя')
    expect((await ui.find({ type: 'Text', text: /^59%$/ }))?.text).toBe('59%')
    expect((await ui.find({ type: 'Text', text: /^до \d\d:\d\d · осталось (1ч 0м|59м)$/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Недельный лимит на исходе/ }))).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Половина окна/ }))).toBeDefined()
    await ui.unmount()
  }
})

test('до первого ответа видна серая заглушка', async ($, on) => {
  on('state.get', () => ({ value: { value: null, version: 1 } }))
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(await ui.find({ type: 'Text', text: /после первого ответа/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^▌+$/ }))?.text?.length).toBe(30)
  await ui.unmount()
})
