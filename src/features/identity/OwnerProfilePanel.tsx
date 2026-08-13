import { useState } from 'react'
import type { Gender, PublicProfileSettings, UniverseSnapshot } from '../../core/models/universe'
import { identityService } from '../../core/identity/IdentityService'
import { universeRepository } from '../../core/repository'
import { zodiacService } from '../../core/zodiac/ZodiacService'

const genderLabels: Record<Gender, string> = { female: '女', male: '男', custom: '自定义', prefer_not_to_say: '不愿透露' }
const sharingLabels: Array<[keyof PublicProfileSettings, string]> = [
  ['displayName', '显示姓名'], ['birthday', '显示生日月日'], ['zodiac', '显示星座'], ['planet', '显示 Planet'], ['signature', '显示 Signature'], ['gender', '显示性别'], ['birthYear', '显示出生年份'],
]

export function OwnerProfilePanel({ snapshot }: { snapshot: UniverseSnapshot }) {
  const owner = snapshot.owner
  const [editing, setEditing] = useState<'none' | 'name' | 'gender' | 'birthday'>('none')
  const [name, setName] = useState(owner?.displayName ?? '')
  const [gender, setGender] = useState<Gender>(owner?.gender ?? 'prefer_not_to_say')
  const [customGender, setCustomGender] = useState(owner?.customGenderLabel ?? '')
  const [month, setMonth] = useState(owner?.birthDate.month ?? 1)
  const [day, setDay] = useState(owner?.birthDate.day ?? 1)
  const [year, setYear] = useState(owner?.birthDate.year?.toString() ?? '')
  if (!owner?.zodiacId) return null
  const zodiac = zodiacService.get(owner.zodiacId)
  const birthCode = zodiacService.birthCode(owner.birthDate, '.')

  const saveBirthday = () => {
    const birthDate = { month, day, ...(year ? { year: Number(year) } : {}) }
    try { zodiacService.assertValidBirthDate(birthDate) } catch { return }
    if (!window.confirm('修改生日会重新计算当前星座和 Planet 编号。已经发生的宇宙历史会保留。')) return
    universeRepository.correctBirthDate(birthDate); setEditing('none')
  }

  return (
    <section className="owner-profile-panel" aria-labelledby="owner-profile-title">
      <header><small>OBSERVER PROFILE</small><h3 id="owner-profile-title">观测者档案</h3></header>
      <dl>
        <div><dt>姓名</dt><dd>{owner.displayName}<button type="button" onClick={() => setEditing('name')}>修改</button></dd></div>
        <div><dt>生日</dt><dd>{birthCode}{owner.birthDate.year ? ` · ${owner.birthDate.year}` : ''}<button type="button" onClick={() => setEditing('birthday')}>校正生日</button></dd></div>
        <div><dt>星座</dt><dd>{zodiac.nameEn} {zodiac.symbol}</dd></div>
        <div><dt>性别</dt><dd>{owner.gender === 'custom' ? owner.customGenderLabel : genderLabels[owner.gender]}<button type="button" onClick={() => setEditing('gender')}>修改</button></dd></div>
        <div><dt>Universe Fingerprint</dt><dd className="fingerprint">{identityService.fingerprintFor(owner.universeId)}</dd></div>
      </dl>
      {editing === 'name' && <div className="profile-editor"><label>怎么称呼你？<input maxLength={30} value={name} onChange={(event) => setName(event.target.value)} /></label><div><button type="button" onClick={() => setEditing('none')}>取消</button><button type="button" onClick={() => { universeRepository.updateDisplayName(name); setEditing('none') }}>保存</button></div></div>}
      {editing === 'gender' && <div className="profile-editor"><label>性别<select value={gender} onChange={(event) => setGender(event.target.value as Gender)}><option value="female">女</option><option value="male">男</option><option value="custom">自定义</option><option value="prefer_not_to_say">不愿透露</option></select></label>{gender === 'custom' && <input maxLength={30} value={customGender} onChange={(event) => setCustomGender(event.target.value)} />}<div><button type="button" onClick={() => setEditing('none')}>取消</button><button type="button" onClick={() => { universeRepository.updateGender(gender, customGender); setEditing('none') }}>保存</button></div></div>}
      {editing === 'birthday' && <div className="profile-editor"><p>生日会影响当前星座、Planet 编号、生日天象与未来纹章。Universe ID 不会改变。</p><div className="birth-fields"><label>月<input type="number" min="1" max="12" value={month} onChange={(event) => setMonth(Number(event.target.value))} /></label><label>日<input type="number" min="1" max="31" value={day} onChange={(event) => setDay(Number(event.target.value))} /></label></div><label>出生年份（可选）<input type="number" value={year} placeholder="不保存" onChange={(event) => setYear(event.target.value)} /></label><div><button type="button" onClick={() => setEditing('none')}>取消</button><button data-testid="confirm-birthday-correction" type="button" onClick={saveBirthday}>确认校正</button></div></div>}
      <div className="public-profile-settings"><small>PUBLIC UNIVERSE PROFILE</small><h4>对外观测范围</h4><p>这些信息只会在你主动与另一台《我的宇宙》设备建立连接时交换。此功能将在“宇宙相遇”中使用。</p>{sharingLabels.map(([field, label]) => <label key={field}><span>{label}</span><input type="checkbox" checked={snapshot.publicProfileSettings[field]} onChange={(event) => universeRepository.setPublicProfileSetting(field, event.target.checked)} /></label>)}</div>
    </section>
  )
}
