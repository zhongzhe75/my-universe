import { BirthConstellationField } from '../../components/space/BirthConstellationField'
import type { ZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'

/** Compatibility wrapper. Product surfaces use BirthConstellationField directly. */
export function ZodiacFormation({ active, snapshot }: { active: boolean; snapshot: ZodiacFormationSnapshot }) {
  return <BirthConstellationField snapshot={snapshot} phase={active ? 'edges' : 'hidden'} />
}
