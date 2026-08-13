import { describe, expect, it, vi } from 'vitest'
import type { SurfaceMotifId } from '../models/universe'
import { assertSurfaceMotifSelection, createSurfaceAnchor, generateSurfaceMotifSelection, surfaceAnchorId } from './surfaceEngine'

describe('Surface Motif surface-v1', () => {
  it.each([[[]], [['ocean']], [['ocean', 'forest', 'city_lights']]] as Array<[SurfaceMotifId[]]>)('accepts a legal motif selection: %j', (ids) => {
    expect(() => assertSurfaceMotifSelection(ids)).not.toThrow()
  })

  it('rejects more than three motifs', () => {
    expect(() => assertSurfaceMotifSelection(['ocean', 'rain', 'forest', 'snow'])).toThrow(/maximum of 3/i)
  })

  it('keeps coordinates and ids stable across restarts without Math.random', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Math.random is forbidden') })
    const first = generateSurfaceMotifSelection('universe-alpha', 'ocean', 'first')
    const second = generateSurfaceMotifSelection('universe-alpha', 'ocean', 'second')
    expect(second.coordinate).toEqual(first.coordinate)
    expect(second.visual).toEqual(first.visual)
    expect(surfaceAnchorId('universe-alpha', 'ocean')).toBe(surfaceAnchorId('universe-alpha', 'ocean'))
    random.mockRestore()
  })

  it('creates a private, non-memory surface anchor', () => {
    const selection = generateSurfaceMotifSelection('universe-alpha', 'ocean', 'now')
    expect(createSurfaceAnchor('universe-alpha', selection, 'now')).toMatchObject({ kind: 'surface_anchor', motifId: 'ocean', isPublic: false, label: '未命名海域', status: 'unlocked' })
  })
})
