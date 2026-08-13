import { useSyncExternalStore } from 'react'
import { universeRepository } from '../repository'

export function useUniverse() {
  return useSyncExternalStore(
    universeRepository.subscribe,
    universeRepository.getSnapshot,
    universeRepository.getSnapshot,
  )
}
