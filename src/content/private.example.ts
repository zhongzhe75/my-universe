import type { PrivateContent } from './types'

export const privateContent: PrivateContent = {
  observerLabel: '1',
  intro: {
    connecting: '正在建立观测连接……',
    bodyDetected: '检测到未知星体',
    confirming: '正在确认观测者……',
    confirmed: '已确认。',
    observerCount: '当前观测者数量：1',
    title: '我的宇宙',
  },
  placeholders: {
    map: '星图仍未稳定',
    phenomena: '暂未检测到异常天体',
    records: '当前观测记录不足',
    planet: '当前 Planet 保持安静。',
  },
  daily: {
    specialSignals: [],
    messages: [
      {
        id: 'public-example-message',
        title: '远方微光',
        description: '一束虚构的测试信号经过了当前轨道。',
        weight: 0.2,
      },
    ],
    microMissions: [],
    giftTokens: [
      {
        id: 'deterministic-test-token',
        title: '测试轨道通行证',
        description: '仅用于验证公开示例的数据流程，不对应任何现实兑换或私人关系。',
        redeemable: false,
        weight: 0.08,
      },
    ],
    birthdayEvents: [],
  },
}
