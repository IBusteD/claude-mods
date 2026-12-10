export type Level = 'ok' | 'warn' | 'crit'

export type Window = { kind: string; percentUsed: number; resetsAt?: string }

export type Limits = {
  windows: Window[]
  contextPercent?: number
  level: Level
}

declare module 'claude-code' {
  interface PluginState {
    'limits-mood': { limits: Limits | null; isMuted: boolean; tick: number }
  }
}
