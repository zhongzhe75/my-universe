import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'
import { UniverseRepository } from '../../core/repository/UniverseRepository'
import { EncounterPanel } from './GalaxyView'
import type { EncounterControllerState } from '../../services/encounter/NativeEncounterController'

function bobSnapshot() {
  const repository = new UniverseRepository(new MemoryStorage(), new DateService(() => new Date('2026-08-13T12:00:00Z')))
  repository.completeOwnerSetup({ displayName: 'Bob', birthDate: { month: 7, day: 1 }, gender: 'prefer_not_to_say' })
  return repository.getSnapshot()
}

describe('physical encounter remote preview', () => {
  it('never shows the local owner as a peer when remote identity is missing', () => {
    const state: EncounterControllerState = { phase: 'proposal', proposal: { kind: 'friend' }, transferProgress: 0 }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.queryByText('检测到另一个宇宙')).not.toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '正在确认另一个宇宙' })).toBeInTheDocument()
  })

  it('shows Alice Aries on Bob receiver only after remote identity and proposal exist', () => {
    const state: EncounterControllerState = {
      phase: 'proposal', proposal: { kind: 'friend' }, transferProgress: 0,
      remoteIdentity: { universeId: 'alice-id', fingerprint: 'AAAA-1111', displayName: 'Alice', zodiacId: 'aries', source: 'nfc_bootstrap' },
    }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.getByText('检测到另一个宇宙')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument()
    expect(screen.getByText(/白羊座/)).toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
  })
})
