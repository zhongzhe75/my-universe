import { useState } from 'react'
import type { Gender, PublicProfileSettings, UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { zodiacService } from '../../core/zodiac/ZodiacService'

const genderLabels: Record<Gender, string> = { female: '女', male: '男', custom: '自定义', prefer_not_to_say: '不愿透露' }
const sharingLabels: Array<[keyof PublicProfileSettings, string]> = [
  ['displayName', '显示姓名'], ['birthday', '显示生日月日'], ['zodiac', '显示星座'], ['planet', '显示 Planet'], ['signature', '显示 Signature'], ['gender', '显示性别'], ['birthYear', '显示出生年份'],
]

export function OwnerProfilePanel({ snapshot }: { snapshot: UniverseSnapshot }) {
  const owner = snapshot.owner
  const [editing, setEditing] = useState<'none' | 'name' | 'gender' | 'year' | 'birthday'>('none')
  const [name, setName] = useState(owner?.displayName ?? '')
  const [gender, setGender] = useState<Gender>(owner?.gender ?? 'prefer_not_to_say')
  const [customGender, setCustomGender] = useState(owner?.customGenderLabel ?? '')
  const [month, setMonth] = useState(owner?.birthDate.month ?? 1)
  const [day, setDay] = useState(owner?.birthDate.day ?? 1)
  const [year, setYear] = useState(owner?.birthDate.year?.toString() ?? '')
  const [error, setError] = useState('')
  if (!owner?.zodiacId) return null
  const zodiac = zodiacService.get(owner.zodiacId)
  const birthCode = zodiacService.birthCode(owner.birthDate, '.')

  const saveBirthday = () => {
    const birthDate = { month, day, ...(owner.birthDate.year ? { year: owner.birthDate.year } : {}) }
    try { zodiacService.assertValidBirthDate(birthDate) } catch { setError('请输入有效的月和日。'); return }
    if (!window.confirm('校正生日后，你的星座、出生星域和 Planet 编号会随之更新。已经发生的观测记录不会被删除。')) return
    universeRepository.correctBirthDate(birthDate); setEditing('none')
  }

  const saveYear = () => {
    const parsed = year.trim() ? Number(year) : undefined
    const currentYear = new Date().getFullYear()
    if (parsed !== undefined && (!Number.isInteger(parsed) || parsed < 1900 || parsed > currentYear)) {
      setError(`出生年份请输入 1900–${currentYear}，或留空删除。`)
      return
    }
    universeRepository.correctBirthDate({ month: owner.birthDate.month, day: owner.birthDate.day, ...(parsed ? { year: parsed } : {}) })
    setEditing('none')
  }

  return (
    <section className="owner-profile-panel" aria-labelledby="owner-profile-title">
      <header><small>OWNER DATA</small><h3 id="owner-profile-title">身份资料</h3></header>
      <dl>
        <div><dt>姓名</dt><dd>{owner.displayName}<button type="button" onClick={() => setEditing('name')}>修改</button></dd></div>
        <div><dt>生日</dt><dd>{birthCode}<button type="button" onClick={() => { setError(''); setEditing('birthday') }}>校正生日</button></dd></div>
        <div><dt>出生年份</dt><dd>{owner.birthDate.year ?? '未保存'}<button type="button" onClick={() => { setYear(owner.birthDate.year?.toString() ?? ''); setError(''); setEditing('year') }}>{owner.birthDate.year ? '修改' : '添加'}</button></dd></div>
        <div><dt>星座</dt><dd>{zodiac.nameEn} · {zodiac.nameZh} {zodiac.symbol}<small>由生日确定</small></dd></div>
        <div><dt>性别</dt><dd>{owner.gender === 'custom' ? owner.customGenderLabel : genderLabels[owner.gender]}<button type="button" onClick={() => setEditing('gender')}>修改</button></dd></div>
      </dl>
      {editing === 'name' && <div className="profile-editor"><label>怎么称呼你？<input maxLength={30} value={name} onChange={(event) => setName(event.target.value)} /></label><div><button type="button" onClick={() => setEditing('none')}>取消</button><button type="button" onClick={() => { universeRepository.updateDisplayName(name); setEditing('none') }}>保存</button></div></div>}
      {editing === 'gender' && <div className="profile-editor"><label>性别<select value={gender} onChange={(event) => setGender(event.target.value as Gender)}><option value="female">女</option><option value="male">男</option><option value="custom">自定义</option><option value="prefer_not_to_say">不愿透露</option></select></label>{gender === 'custom' && <input maxLength={30} value={customGender} onChange={(event) => setCustomGender(event.target.value)} />}<div><button type="button" onClick={() => setEditing('none')}>取消</button><button type="button" onClick={() => { universeRepository.updateGender(gender, customGender); setEditing('none') }}>保存</button></div></div>}
      {editing === 'year' && <div className="profile-editor"><p>出生年份是可选资料；默认不会对其他 Universe 公开。</p><label>出生年份<input type="number" value={year} placeholder="留空即不保存" onChange={(event) => { setYear(event.target.value); setError('') }} /></label>{error && <p className="profile-editor-error" role="alert">{error}</p>}<div><button type="button" onClick={() => setEditing('none')}>取消</button><button type="button" onClick={saveYear}>{year ? '保存' : '删除年份'}</button></div></div>}
      {editing === 'birthday' && <div className="profile-editor profile-editor--birthday"><strong>校正生日</strong><p>校正生日后，你的星座、出生星域和 Planet 编号会随之更新。已经发生的观测记录不会被删除。</p><div className="birth-fields"><label>月<input type="number" min="1" max="12" value={month} onChange={(event) => { setMonth(Number(event.target.value)); setError('') }} /></label><label>日<input type="number" min="1" max="31" value={day} onChange={(event) => { setDay(Number(event.target.value)); setError('') }} /></label></div>{error && <p className="profile-editor-error" role="alert">{error}</p>}<div><button type="button" onClick={() => setEditing('none')}>取消</button><button data-testid="confirm-birthday-correction" type="button" onClick={saveBirthday}>确认校正</button></div></div>}
      <div className="public-profile-settings"><small>PUBLIC VIEW</small><h4>对外观测范围</h4><p>这些是别人在“宇宙相遇”后可以看到的关于你的信息。</p>{sharingLabels.map(([field, label]) => <label key={field}><span>{label}</span><input type="checkbox" checked={snapshot.publicProfileSettings[field]} onChange={(event) => universeRepository.setPublicProfileSetting(field, event.target.checked)} /></label>)}</div>
    </section>
  )
}
