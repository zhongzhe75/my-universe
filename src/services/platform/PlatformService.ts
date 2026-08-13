import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { StatusBar, Style } from '@capacitor/status-bar'

type BackHandler = () => boolean

export class PlatformService {
  async initialize(backHandler: BackHandler, resumeHandler?: () => void): Promise<() => void> {
    if (!Capacitor.isNativePlatform()) return () => undefined

    await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => undefined)
    await StatusBar.setBackgroundColor({ color: '#03040a' }).catch(() => undefined)
    await StatusBar.setStyle({ style: Style.Light }).catch(() => undefined)

    const listener = await App.addListener('backButton', () => {
      if (!backHandler()) void App.exitApp()
    })
    const stateListener = await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) resumeHandler?.()
    })
    return () => {
      void listener.remove()
      void stateListener.remove()
    }
  }

  async lightImpact(enabled: boolean): Promise<void> {
    if (!enabled || !Capacitor.isNativePlatform()) return
    await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined)
  }

  async calibrationImpact(
    enabled: boolean,
    level: 'answer' | 'axis' | 'complete',
  ): Promise<void> {
    if (!enabled || !Capacitor.isNativePlatform()) return
    const style = level === 'answer' ? ImpactStyle.Light : ImpactStyle.Medium
    await Haptics.impact({ style }).catch(() => undefined)
  }

  async celestialImpact(
    enabled: boolean,
    level: 'detect' | 'lock' | 'recover' | 'rare',
  ): Promise<void> {
    if (!enabled || !Capacitor.isNativePlatform()) return
    const style = level === 'detect' ? ImpactStyle.Light : ImpactStyle.Medium
    await Haptics.impact({ style }).catch(() => undefined)
  }
}

export const platformService = new PlatformService()
