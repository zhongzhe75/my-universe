import type { UniverseSnapshot } from '../../core/models/universe'
import { BackupPanel } from '../backup/BackupPanel'
import { OwnerProfilePanel } from '../identity/OwnerProfilePanel'
import { identityService } from '../../core/identity/IdentityService'

export function AboutPanel({
  snapshot,
  developerMode,
  onClose,
  onVersionTap,
  onRestored,
}: {
  snapshot: UniverseSnapshot
  developerMode: boolean
  onClose: () => void
  onVersionTap: () => void
  onRestored: () => void
}) {
  return (
    <aside className="about-panel" aria-label="宇宙档案">
      <button className="panel-close" type="button" onClick={onClose} aria-label="关闭">×</button>
      <small>ARCHIVE / {snapshot.owner ? identityService.fingerprintFor(snapshot.owner.universeId) : 'UNASSIGNED'}</small>
      <h2>我的宇宙</h2>
      <p>{snapshot.universe.planetState.designation}</p>
      <dl>
        <div><dt>Universe Fingerprint</dt><dd>{snapshot.owner ? identityService.fingerprintFor(snapshot.owner.universeId) : '—'}</dd></div>
        <div><dt>Observer</dt><dd>1</dd></div>
        <div><dt>Current Status</dt><dd>Observing</dd></div>
      </dl>
      <OwnerProfilePanel snapshot={snapshot} />
      <BackupPanel snapshot={snapshot} onRestored={onRestored} />
      <button className="version-signal" type="button" onClick={onVersionTap}>
        v0.11.0-preview {developerMode && <span>· DEVELOPER ACCESS</span>}
      </button>
    </aside>
  )
}
