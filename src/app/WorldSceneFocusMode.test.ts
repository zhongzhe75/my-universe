import { describe, expect, it } from 'vitest'
import { resolveWorldSceneFocusMode } from './WorldSceneFocusMode'

describe('runtime WorldSceneFocusMode', () => {
  it('keeps ordinary exploration in world mode', () => {
    expect(resolveWorldSceneFocusMode({ stardust: false, planetShaping: false, observerProfile: false, archive: false, restore: false })).toEqual({ kind: 'world' })
  })

  it('prioritizes the active focused operation without persisting anything', () => {
    expect(resolveWorldSceneFocusMode({ stardust: true, planetShaping: true, observerProfile: true, archive: true, restore: true })).toEqual({ kind: 'focus', context: 'stardust' })
    expect(resolveWorldSceneFocusMode({ stardust: false, planetShaping: false, observerProfile: true, archive: false, restore: true })).toEqual({ kind: 'focus', context: 'observer_profile' })
    expect(resolveWorldSceneFocusMode({ stardust: false, planetShaping: false, observerProfile: false, archive: false, restore: true })).toEqual({ kind: 'focus', context: 'restore' })
  })
})
