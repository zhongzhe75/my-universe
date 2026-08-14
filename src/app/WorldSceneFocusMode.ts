export type WorldSceneFocusContext = 'stardust' | 'planet_shaping' | 'observer_profile' | 'archive' | 'restore'

export type WorldSceneFocusMode =
  | { kind: 'world' }
  | { kind: 'focus'; context: WorldSceneFocusContext }

export function resolveWorldSceneFocusMode(input: {
  stardust: boolean
  planetShaping: boolean
  observerProfile: boolean
  archive: boolean
  restore: boolean
}): WorldSceneFocusMode {
  if (input.stardust) return { kind: 'focus', context: 'stardust' }
  if (input.planetShaping) return { kind: 'focus', context: 'planet_shaping' }
  if (input.observerProfile) return { kind: 'focus', context: 'observer_profile' }
  if (input.archive) return { kind: 'focus', context: 'archive' }
  if (input.restore) return { kind: 'focus', context: 'restore' }
  return { kind: 'world' }
}
