import { useRef, useState } from 'react'
import { backupErrorMessage, type ValidatedBackup } from '../../core/backup/UniverseBackupService'
import { BACKUP_EXTENSION } from '../../core/backup/backupFormat'
import type { UniverseSnapshot } from '../../core/models/universe'
import { universeBackupService } from '../../core/repository'

type FlowStatus = 'idle' | 'exporting' | 'exported' | 'reading' | 'restoring' | 'restored' | 'error'

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date)
}

function formatLastBackup(value: string | null): string {
  if (!value) return '尚未导出'
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(value))
}

export function BackupPanel({ snapshot, onRestored, restoreOnly = false }: { snapshot: UniverseSnapshot; onRestored: () => void; restoreOnly?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<FlowStatus>('idle')
  const [message, setMessage] = useState('')
  const [candidate, setCandidate] = useState<ValidatedBackup | null>(null)

  const exportUniverse = async () => {
    setStatus('exporting')
    setMessage('正在整理当前宇宙……')
    try {
      await universeBackupService.exportToDevice()
      setStatus('exported')
      setMessage('宇宙存档已生成。\n这份文件可以让你以后重新找到现在的宇宙。')
    } catch {
      setStatus('error')
      setMessage('暂时无法生成存档，请稍后再试。')
    }
  }

  const readFile = async (file?: File) => {
    if (!file) return
    setStatus('reading')
    setCandidate(null)
    if (!file.name.toLowerCase().endsWith(BACKUP_EXTENSION)) {
      setStatus('error')
      setMessage('这不是可识别的《我的宇宙》存档。')
      return
    }
    try {
      const validated = await universeBackupService.validate(await file.text())
      setCandidate(validated)
      setStatus('idle')
      setMessage('')
    } catch (error) {
      setStatus('error')
      setMessage(backupErrorMessage(error))
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const restoreUniverse = async () => {
    if (!candidate) return
    setStatus('restoring')
    setMessage('正在恢复宇宙时间线……')
    try {
      await universeBackupService.restore(candidate)
      setStatus('restored')
      setMessage('宇宙存档已恢复。')
      onRestored()
    } catch (error) {
      setStatus('error')
      setMessage(backupErrorMessage(error))
    }
  }

  return (
    <section className="backup-panel" aria-labelledby="backup-title">
      <div className="backup-panel__heading">
        <small>UNIVERSE CONTINUITY</small>
        <h3 id="backup-title">宇宙存档</h3>
        <p>保存一份完整的宇宙存档，用于更换设备或重新安装。</p>
      </div>
      {!restoreOnly && <dl className="backup-overview" aria-label="宇宙数据">
        <div><dt>时间回声</dt><dd>{snapshot.universeEchoes.filter((item) => item.state === 'revealed').length}</dd></div>
        <div><dt>未来坐标</dt><dd>{snapshot.futureBeacons.length}</dd></div>
        <div><dt>未知坐标</dt><dd>{snapshot.unknownCoordinates.length}</dd></div>
        <div><dt>天象记录</dt><dd>{snapshot.dailyObservations.length}</dd></div>
        <div><dt>已发现星体</dt><dd>{snapshot.celestialEvents.filter((item) => item.status === 'recovered').length}</dd></div>
        <div><dt>已建立轨道</dt><dd>{snapshot.peers.filter((peer) => peer.relationship?.status === 'accepted').length}</dd></div>
        <div><dt>星尘</dt><dd>{snapshot.universe.stardust}</dd></div>
        <div><dt>上次存档</dt><dd>{formatLastBackup(snapshot.backup.lastBackupExportAt)}</dd></div>
      </dl>}
      <div className="backup-actions">
        {!restoreOnly && <button type="button" data-testid="export-universe" onClick={() => void exportUniverse()} disabled={status === 'exporting' || status === 'restoring'}>
          <span>导出我的宇宙</span><small>生成可保存、分享或迁移的 .myuniverse 文件</small>
        </button>}
        <button type="button" data-testid="import-universe" onClick={() => { setCandidate(null); setMessage(''); inputRef.current?.click() }} disabled={status === 'restoring'}>
          <span>导入宇宙存档</span><small>从以前保存的文件恢复你的宇宙</small>
        </button>
        <input ref={inputRef} className="backup-file-input" data-testid="backup-file-input" type="file"
          accept=".myuniverse,application/vnd.my-universe.backup+json" onChange={(event) => void readFile(event.target.files?.[0])} />
      </div>
      {message && <p className={`backup-status backup-status--${status}`} role="status">{message}</p>}
      {candidate && (
        <div className="backup-preview" data-testid="backup-preview">
          <small>检测到宇宙存档</small><h4>{candidate.preview.universeId}</h4>
          <dl>
            <div><dt>导出于</dt><dd>{formatDateTime(candidate.preview.exportedAt)}</dd></div>
            <div><dt>App 版本</dt><dd>{candidate.preview.appVersion}</dd></div>
            <div><dt>已形成结构</dt><dd>{candidate.preview.worldStructureCount}</dd></div>
            <div><dt>星图校准</dt><dd>{candidate.preview.calibrationEstablished ? '已稳定' : '尚未形成'}</dd></div>
            <div><dt>时间回声</dt><dd>{candidate.preview.echoCount}</dd></div>
            <div><dt>未来坐标</dt><dd>{candidate.preview.futureBeaconCount}</dd></div>
            <div><dt>未知坐标</dt><dd>{candidate.preview.unknownCoordinateCount}</dd></div>
            <div><dt>已记录天象</dt><dd>{candidate.preview.dailyObservationCount}</dd></div>
            <div><dt>已发现星体</dt><dd>{candidate.preview.discoveredCelestialCount}</dd></div>
            <div><dt>Artifact</dt><dd>{candidate.preview.discoveredArtifactCount}</dd></div>
            <div><dt>Gift Token</dt><dd>{candidate.preview.giftTokenCount}</dd></div>
            <div><dt>已建立轨道</dt><dd>{candidate.preview.establishedTrackCount}</dd></div>
          </dl>
          <p>恢复这个存档后，当前设备中的宇宙状态会被替换。当前状态会先自动创建一份安全备份。</p>
          <div className="backup-preview__actions">
            <button type="button" onClick={() => setCandidate(null)}>暂不恢复</button>
            <button type="button" data-testid="confirm-restore" onClick={() => void restoreUniverse()}>完整恢复</button>
          </div>
        </div>
      )}
    </section>
  )
}
