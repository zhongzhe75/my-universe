export class AudioService {
  private interactionUnlocked = false

  unlockAfterInteraction(): void {
    this.interactionUnlocked = true
  }

  canPlay(): boolean {
    return this.interactionUnlocked
  }

  async play(_assetId: string): Promise<void> {
    if (!this.interactionUnlocked) return
  }
}

export const audioService = new AudioService()
