import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { BACKUP_EXTENSION, BACKUP_MIME_TYPE } from '../../core/backup/backupFormat'

export interface SavedBackupFile {
  fileName: string
  uri?: string
  shared: boolean
}

export interface BackupFileGateway {
  save(fileName: string, contents: string, mimeType?: string): Promise<SavedBackupFile>
}

function withSequence(fileName: string, sequence: number): string {
  if (sequence === 1) return fileName
  const dot = fileName.lastIndexOf('.')
  return dot < 0 ? `${fileName}-${sequence}` : `${fileName.slice(0, dot)}-${sequence}${fileName.slice(dot)}`
}

export class CapacitorBackupFileGateway implements BackupFileGateway {
  async save(fileName: string, contents: string, mimeType = BACKUP_MIME_TYPE): Promise<SavedBackupFile> {
    if (!Capacitor.isNativePlatform()) {
      const blob = new Blob([contents], { type: mimeType })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      anchor.click()
      URL.revokeObjectURL(url)
      return { fileName, shared: false }
    }

    let sequence = 1
    let candidate = fileName
    while (await this.exists(candidate)) candidate = withSequence(fileName, ++sequence)
    await Filesystem.writeFile({
      path: candidate,
      data: contents,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    })
    const { uri } = await Filesystem.getUri({ path: candidate, directory: Directory.Cache })
    await Share.share({
      title: '导出我的宇宙',
      text: '《我的宇宙》完整存档',
      files: [uri],
      dialogTitle: '保存或分享宇宙存档',
    })
    return { fileName: candidate, uri, shared: true }
  }

  private async exists(fileName: string): Promise<boolean> {
    try {
      await Filesystem.stat({ path: fileName, directory: Directory.Cache })
      return true
    } catch {
      return false
    }
  }
}

export function backupFileName(localDate: string): string {
  return `我的宇宙-${localDate}${BACKUP_EXTENSION}`
}
