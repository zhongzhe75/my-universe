import { useMemo, useState } from 'react'
import type { Gender, OwnerBirthDate, UniverseSnapshot } from '../../core/models/universe'
import { universeRepository } from '../../core/repository'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { BackupPanel } from '../backup/BackupPanel'
import { WizardFooter } from './WizardFooter'
import { createOwnerSetupDraft, formatBirthField, normalizeBirthField } from './ownerSetupDraft'

type Step = 'gateway' | 'name' | 'birthday' | 'gender' | 'restore' | 'creating'
const genderOptions: Array<{ value: Gender; label: string }> = [
  { value: 'female', label: '女' }, { value: 'male', label: '男' }, { value: 'custom', label: '自定义' }, { value: 'prefer_not_to_say', label: '不愿透露' },
]

export function OwnerSetupFlow({ snapshot, onCompleted, onRestored }: { snapshot: UniverseSnapshot; onCompleted: (resumedExistingOwner: boolean) => void; onRestored: () => void }) {
  const resumesLegacyOwner = Boolean(snapshot.owner)
  const initialDraft = createOwnerSetupDraft(snapshot.owner)
  const [step, setStep] = useState<Step>(resumesLegacyOwner ? 'name' : 'gateway')
  const [displayName, setDisplayName] = useState(snapshot.owner?.displayName ?? '')
  const [monthDraft, setMonthDraft] = useState(initialDraft.month)
  const [dayDraft, setDayDraft] = useState(initialDraft.day)
  const [includeYear, setIncludeYear] = useState(initialDraft.includeYear)
  const [year, setYear] = useState(initialDraft.year)
  const [gender, setGender] = useState<Gender>(snapshot.owner?.gender ?? 'prefer_not_to_say')
  const [customGenderLabel, setCustomGenderLabel] = useState(snapshot.owner?.customGenderLabel ?? '')
  const [error, setError] = useState('')
  const month = Number(monthDraft)
  const day = Number(dayDraft)
  const birthDate = useMemo<OwnerBirthDate>(() => ({ month, day, ...(includeYear ? { year } : {}) }), [day, includeYear, month, year])
  const zodiac = useMemo(() => { try { return zodiacService.resolve(month, day) } catch { return null } }, [day, month])

  const finish = () => {
    setStep('creating'); setError('')
    try {
      universeRepository.completeOwnerSetup({ displayName, birthDate, gender, customGenderLabel })
      window.setTimeout(() => onCompleted(resumesLegacyOwner), 760)
    } catch (reason) { setStep('gender'); setError(reason instanceof Error ? reason.message : '无法建立观测者档案') }
  }

  return (
    <section className={`owner-setup owner-setup--${step}`} data-testid="owner-setup">
      <div className="owner-setup__signal" aria-hidden="true"><i /><i /><span /></div>
      {step === 'gateway' && <div className="owner-setup__card owner-setup__gateway"><small>OBSERVER STATUS / UNKNOWN</small><h1>未检测到观测者档案</h1><p>建立新的观测连接？</p><button data-testid="create-universe" type="button" onClick={() => setStep('name')}>建立新的宇宙</button><button className="quiet-action" data-testid="restore-from-start" type="button" onClick={() => setStep('restore')}>从宇宙存档恢复</button></div>}
      {step === 'restore' && <div className="owner-setup__card owner-setup__restore"><button className="calibration-back" type="button" onClick={() => setStep('gateway')}>← <span>返回</span></button><BackupPanel snapshot={snapshot} restoreOnly onRestored={onRestored} /></div>}
      {step === 'name' && <div className="owner-setup__card"><small>{resumesLegacyOwner ? 'OBSERVER PROFILE / CONTINUE' : 'OBSERVER PROFILE / 01'}</small><h1>怎么称呼你？</h1><p>这是这个宇宙以后称呼你的方式。</p><input data-testid="owner-name" autoFocus maxLength={30} value={displayName} placeholder="名字、昵称或一个符号" onChange={(event) => setDisplayName(event.target.value)} /><WizardFooter primaryLabel="继续" primaryDisabled={!displayName.trim()} onPrimary={() => setStep('birthday')} /></div>}
      {step === 'birthday' && <div className="owner-setup__card"><small>OBSERVER PROFILE / 02</small><h1>你的生日？</h1><p>月与日用于确认星座、Planet 编号与生日天象。</p><div className="birth-fields"><label><span>月</span><input data-testid="birth-month" aria-label="生日月份" inputMode="numeric" type="text" value={monthDraft} onFocus={(event) => event.currentTarget.select()} onBlur={() => setMonthDraft(formatBirthField(monthDraft))} onChange={(event) => setMonthDraft(normalizeBirthField(event.target.value, 12))} /></label><i>.</i><label><span>日</span><input data-testid="birth-day" aria-label="生日日期" inputMode="numeric" type="text" value={dayDraft} onFocus={(event) => event.currentTarget.select()} onBlur={() => setDayDraft(formatBirthField(dayDraft))} onChange={(event) => setDayDraft(normalizeBirthField(event.target.value, 31))} /></label></div><label className="year-choice"><input type="checkbox" checked={includeYear} onChange={(event) => setIncludeYear(event.target.checked)} /><span>保存出生年份（可选）</span></label>{includeYear && <input aria-label="出生年份" type="number" min="1900" max="2100" value={year} onChange={(event) => setYear(Number(event.target.value))} />}{zodiac && <div className="zodiac-preview"><b>{zodiac.symbol}</b><span>{zodiac.nameEn}<small>{zodiac.nameZh} · Planet {zodiacService.birthCode(birthDate, '.')}</small></span></div>}<WizardFooter primaryLabel="继续" primaryDisabled={!zodiac} onPrimary={() => setStep('gender')} onSecondary={() => setStep('name')} /></div>}
      {step === 'gender' && <div className="owner-setup__card"><small>OBSERVER PROFILE / 03</small><h1>性别</h1><p>这项资料不参与星球、天象或纹章算法，默认也不会对外分享。</p><div className="gender-options">{genderOptions.map((option) => <button className={gender === option.value ? 'is-selected' : ''} data-testid={`gender-${option.value}`} key={option.value} type="button" onClick={() => setGender(option.value)}>{option.label}</button>)}</div>{gender === 'custom' && <input maxLength={30} value={customGenderLabel} placeholder="你希望记录的称呼" onChange={(event) => setCustomGenderLabel(event.target.value)} />}{error && <p className="setup-error" role="alert">{error}</p>}<WizardFooter primaryLabel="确认观测者档案" primaryTestId="confirm-owner" primaryDisabled={gender === 'custom' && !customGenderLabel.trim()} onPrimary={finish} onSecondary={() => setStep('birthday')} /></div>}
      {step === 'creating' && <div className="owner-setup__card owner-setup__creating"><i /><small>OBSERVER PROFILE</small><h1>正在建立观测者档案……</h1><p>{zodiac?.nameEn} / {zodiac?.symbol} · Planet {zodiacService.birthCode(birthDate, '.')}</p></div>}
    </section>
  )
}
