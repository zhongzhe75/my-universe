import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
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

afterEach(cleanup)

describe('physical encounter remote preview', () => {
  it('never shows the local owner as a peer when remote identity is missing', () => {
    const state: EncounterControllerState = { phase: 'proposal', role: 'receiver', proposal: { kind: 'friend' }, transferProgress: 0 }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.queryByText('检测到另一个宇宙')).not.toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '正在确认另一个宇宙' })).toBeInTheDocument()
  })

  it('shows Alice Aries on Bob receiver only after remote identity and proposal exist', () => {
    const state: EncounterControllerState = {
      phase: 'proposal', role: 'receiver', proposal: { kind: 'friend' }, transferProgress: 0,
      remoteIdentity: { universeId: 'alice-id', fingerprint: 'AAAA-1111', displayName: 'Alice', zodiacId: 'aries', source: 'nfc_bootstrap' },
    }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.getByText('检测到另一个宇宙')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument()
    expect(screen.getByText(/白羊座/)).toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
  })

  it('renders initiator ready copy without ever claiming Reader Mode is ready', () => {
    const state: EncounterControllerState = { phase: 'waiting', role: 'initiator', transferProgress: 0 }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.getByRole('heading', { name: '相遇请求已准备' })).toBeInTheDocument()
    expect(screen.getByText('NFC/HCE 已准备，等待另一台设备靠近。')).toBeInTheDocument()
    expect(screen.queryByText(/NFC Reader 已准备/)).not.toBeInTheDocument()
  })

  it('renders receiver ready copy without ever claiming HCE is ready', () => {
    const state: EncounterControllerState = { phase: 'waiting', role: 'receiver', transferProgress: 0 }
    render(<EncounterPanel snapshot={bobSnapshot()} state={state} />)
    expect(screen.getByRole('heading', { name: '接收相遇已准备' })).toBeInTheDocument()
    expect(screen.getByText('NFC Reader 已准备，等待另一个宇宙靠近。')).toBeInTheDocument()
    expect(screen.queryByText(/NFC\/HCE 已准备/)).not.toBeInTheDocument()
  })
})
