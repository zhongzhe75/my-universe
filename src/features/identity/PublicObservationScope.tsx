import type { PublicProfileSettings, UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { SecondaryPageHeader } from '../../components/navigation/SecondaryPageHeader'

const sharingLabels: Array<[keyof PublicProfileSettings, string, string]> = [
  ['displayName', '姓名', '相遇后显示你的观测者称呼'],
  ['birthday', '生日月日', '只显示月与日，不包含出生年份'],
  ['zodiac', '星座', '显示由生日形成的出生星域'],
  ['planet', 'Planet', '显示 Planet 编号与基础外观'],
  ['signature', 'Signature', '显示当前公开的 Universe Signature'],
  ['gender', '性别', '按你在档案中保存的内容显示'],
  ['birthYear', '出生年份', '这是独立开关，默认不公开'],
]

export function PublicObservationScope({ snapshot, onBack }: { snapshot: UniverseSnapshot; onBack: () => void }) {
  return (
    <section className="public-observation-scope" data-testid="public-observation-scope" aria-label="对外观测范围">
      <SecondaryPageHeader
        backLabel="返回观测者档案"
        eyebrow="PUBLIC OBSERVATION SCOPE"
        title="对外观测范围"
        description="决定宇宙相遇时，别人能够看到哪些公开信息。"
        onBack={onBack}
      />
      <div className="public-observation-list">
        {sharingLabels.map(([field, label, description]) => (
          <label key={field}>
            <span><b>{label}</b><small>{description}</small></span>
            <input
              type="checkbox"
              checked={snapshot.publicProfileSettings[field]}
              onChange={(event) => universeRepository.setPublicProfileSetting(field, event.target.checked)}
            />
          </label>
        ))}
      </div>
      <p className="public-observation-note">这些选择只改变相遇后的公开资料，不会改变你的 Planet、星图或历史。</p>
    </section>
  )
}
