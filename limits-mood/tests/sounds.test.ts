import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

// Под модом: приложение на рабочем столе, звуки записываем, а не играем
function world(on: On) {
  const played: string[] = []
  const clock = mock.clock(on)
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('state.get', () => ({ value: { value: false, version: 1 } }))
  on('audio.play', (_, e) => {
    played.push(String((e as { clip: { asset: string } }).clip.asset))
    return { value: undefined }
  })
  on('turn.start', (_, e) => ({ turnId: (e as { turnId: string }).turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  return { played, clock }
}

async function turn($: Engine, clock: MockClock, ms: number) {
  await $.turn.start({ text: 'привет', turnId: `t${ms}` } as never)
  await clock.advance(ms)
  await $.turn.complete({ reason: 'answer', turnId: `t${ms}`, text: 'ok' } as never)
  await clock.settle()
}

test('«готово» молчит после короткого ответа', async ($, on) => {
  const { played, clock } = world(on)
  await turn($, clock, 5_000)
  expect(played).toEqual([])
})

test('«готово» звучит после ответа от 15 секунд', async ($, on) => {
  const { played, clock } = world(on)
  await turn($, clock, 20_000)
  expect(played).toEqual(['sounds/done.wav'])
})
