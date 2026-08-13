export interface PrivateContent {
  observerLabel: string
  intro: {
    connecting: string
    bodyDetected: string
    confirming: string
    confirmed: string
    observerCount: string
    title: string
  }
  placeholders: {
    map: string
    phenomena: string
    records: string
    planet: string
  }
  daily: {
    specialSignals: Array<{ id: string; text: string; weight: number }>
    messages: Array<{ id: string; title: string; description: string; weight: number }>
    microMissions: Array<{ id: string; title: string; description: string; weight: number }>
    giftTokens: Array<{
      id: string
      title: string
      description: string
      redeemable: boolean
      weight: number
    }>
    birthdayEvents: Array<{
      id: string
      title: string
      description: string
      type: 'message' | 'micro_mission' | 'gift_token' | 'artifact'
      level: 'III' | 'OMEGA'
      weight: number
    }>
  }
}
