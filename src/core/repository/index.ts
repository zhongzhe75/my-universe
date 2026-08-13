import { UniverseRepository } from './UniverseRepository'
import { dateService } from '../../services/date/DateService'
import { CapacitorBackupFileGateway } from '../../services/backup/BackupFileGateway'
import { UniverseBackupService } from '../backup/UniverseBackupService'

export const universeRepository = new UniverseRepository(localStorage, dateService)
export const universeBackupService = new UniverseBackupService(
  universeRepository,
  localStorage,
  dateService,
  new CapacitorBackupFileGateway(),
)

export { UniverseRepository, UNIVERSE_STORAGE_KEY } from './UniverseRepository'
