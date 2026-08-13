import { calibrationNodes } from '../../content/calibration'
import type { SurfaceMotifId } from '../models/universe'
import { UniverseRepository } from '../repository/UniverseRepository'
import { DateService } from '../../services/date/DateService'
import { MemoryStorage } from '../../services/storage/StorageAdapter'

export const TEMPORAL_TEST_NOW = '2026-08-11T04:25:00.000Z'

export function temporalRepository(motifs: SurfaceMotifId[] = []): { repository: UniverseRepository; storage: MemoryStorage; dates: DateService } {
  const storage = new MemoryStorage()
  const dates = new DateService(() => new Date(TEMPORAL_TEST_NOW))
  const repository = new UniverseRepository(storage, dates)
  repository.completeOwnerSetup({ displayName: '时间观测者', birthDate: { month: 8, day: 25 }, gender: 'prefer_not_to_say' })
  repository.startCalibration()
  calibrationNodes.forEach((node) => repository.answerCalibrationNode(node.id, node.options[0].id))
  repository.generateSignature()
  repository.initializeStarWishNode(true)
  repository.stabilizeSpectrum(repository.getSpectrumCandidates()[0], 0)
  repository.setSurfaceMotifs(motifs)
  return { repository, storage, dates }
}
