import { useRef, useState } from 'react'
import { backupErrorMessage, type ValidatedBackup } from '../../core/backup/UniverseBackupService'
import { sha256 } from '../../core/backup/checksum'
import { universeBackupService } from '../../core/repository'

export function DeveloperBackupTools() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [result, setResult] = useState('')
  const [selected, setSelected] = useState<ValidatedBackup | null>(null)

  const inspect = async () => {
    const generated = await universeBackupService.generateFormalBackup()
    setResult(JSON.stringify({
      format: generated.file.format,
      formatVersion: generated.file.formatVersion,
      schemaVersion: generated.file.schemaVersion,
      exportedAt: generated.file.exportedAt,
      checksum: generated.file.checksum,
    }, null, 2))
  }

  const corruptChecksum = async () => {
    const generated = await universeBackupService.generateFormalBackup()
    const corrupt = structuredClone(generated.file)
    corrupt.payload.universe.stardust += 1
    try {
      await universeBackupService.validate(JSON.stringify(corrupt))
      setResult('ERROR: corrupted payload was accepted')
    } catch (error) {
      setResult(`PASS: ${backupErrorMessage(error)}`)
    }
  }

  const simulateOldVersion = async () => {
    const generated = await universeBackupService.generateFormalBackup()
    const old = structuredClone(generated.file)
    old.schemaVersion = 3
    old.checksum = await sha256(old.payload)
    const validated = await universeBackupService.validate(JSON.stringify(old))
    setResult(`PASS: Schema V3 → V10\n${JSON.stringify(validated.preview, null, 2)}`)
  }

  const roundTrip = async () => {
    const generated = await universeBackupService.generateFormalBackup()
    const validated = await universeBackupService.validate(generated.text)
    await universeBackupService.restore(validated)
    setResult('PASS: export → validate → safety backup → restore → verify')
  }

  const readImport = async (file?: File) => {
    if (!file) return
    try {
      const validated = await universeBackupService.validate(await file.text())
      setSelected(validated)
      setResult(JSON.stringify(validated.preview, null, 2))
    } catch (error) {
      setSelected(null)
      setResult(backupErrorMessage(error))
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <section className="developer-backup">
      <label>BACKUP <output>{selected ? 'READY' : 'V10'}</output></label>
      <div className="developer-actions developer-actions--stacked">
        <button type="button" onClick={() => void universeBackupService.exportToDevice()}>Export Backup</button>
        <button type="button" onClick={() => inputRef.current?.click()}>Import Backup</button>
        <button type="button" onClick={() => void universeBackupService.exportDebugJson()}>Export Debug JSON</button>
        <button type="button" onClick={() => void inspect()}>Inspect Backup Metadata</button>
        <button type="button" onClick={() => void corruptChecksum()}>Corrupt Checksum Test</button>
        <button type="button" onClick={() => void simulateOldVersion()}>Simulate Old Backup Version</button>
        <button type="button" onClick={() => void roundTrip()}>Round-trip Restore Test</button>
        {selected && <button type="button" onClick={() => void universeBackupService.restore(selected).then(() => setResult('Restore complete'))}>Restore Selected Backup</button>}
      </div>
      <input ref={inputRef} className="backup-file-input" type="file" accept=".myuniverse,.json,application/json"
        onChange={(event) => void readImport(event.target.files?.[0])} />
      {result && <pre>{result}</pre>}
    </section>
  )
}
