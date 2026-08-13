import { useEffect, useState } from 'react'
import { universeRepository } from '../../core/repository'

export function RestoreConnection() {
  const [phase, setPhase] = useState<'connecting' | 'restored'>('connecting')
  useEffect(() => {
    const reveal = window.setTimeout(() => setPhase('restored'), 900)
    const finish = window.setTimeout(() => universeRepository.acknowledgeRestoreConnection(), 1900)
    return () => { window.clearTimeout(reveal); window.clearTimeout(finish) }
  }, [])
  return (
    <div className={`restore-connection restore-connection--${phase}`} role="status" data-testid="restore-connection">
      <div className="restore-connection__planet" aria-hidden="true"><i /></div>
      <p>{phase === 'connecting' ? '正在重新建立观测连接……' : '连接恢复。'}</p>
    </div>
  )
}
