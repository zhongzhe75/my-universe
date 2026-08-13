import { useMemo, useState } from 'react'
import { starWishPlaceholders } from '../../content/zodiac'
import { universeRepository } from '../../core/repository'
import { useUniverse } from '../../core/state/useUniverse'
import { canRevealStarWish, createStarCoordinate, isStarWishContentVisible } from '../../core/zodiac/starWishEngine'
import { dateService } from '../../services/date/DateService'
import { platformService } from '../../services/platform/PlatformService'
import { zodiacService } from '../../core/zodiac/ZodiacService'

export function StarWishView({ onBack, onReturnPlanet }: { onBack: () => void; onReturnPlanet: () => void }) {
  const snapshot = useUniverse()
  const owner = snapshot.owner!
  const zodiac = zodiacService.get(owner.zodiacId!)
  const signature = [...snapshot.signatures].reverse().find((item) => item.status !== 'archived') ?? snapshot.signatures.at(-1)
  const wish = snapshot.starWishState.wishes[0]
  const localDate = dateService.toLocalDateString()
  const [content, setContent] = useState('')
  const [confirmSeal, setConfirmSeal] = useState(false)
  const [notice, setNotice] = useState('')
  const coordinate = wish?.starCoordinate ?? createStarCoordinate(signature?.seed ?? owner.universeId, 0)
  const placeholder = useMemo(() => starWishPlaceholders[localDate.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) % starWishPlaceholders.length], [localDate])
  const visible = wish ? isStarWishContentVisible(wish, localDate) : false
  const revealable = wish ? canRevealStarWish(wish, localDate) : false
  const initialized = Boolean(snapshot.starWishState.initializedAt)

  const save = () => {
    try {
      universeRepository.saveStarWish(content)
      setContent('')
      setNotice('已记录。')
      void platformService.calibrationImpact(snapshot.preferences.hapticsEnabled, 'axis')
    } catch {
      setNotice('这里还没有收到可以保存的文字。')
    }
  }

  const later = () => {
    universeRepository.initializeStarWishNode(true)
    setNotice('未命名星体已保留。以后仍可以回来。')
  }

  return (
    <section className={`star-wish-view${initialized ? ' is-initialized' : ''}${wish ? ' has-wish' : ''}`} data-testid="star-wish-view">
      <button className="calibration-back" type="button" onClick={onBack}>← <span>{zodiac.nameEn} 星图</span></button>
      <header><small>UNNAMED OBJECT / {localDate.replaceAll('-', '.')}</small><h2>{wish ? '星愿' : '未命名星体'}</h2>
        <p>{initialized ? '这颗星已经成为当前宇宙的一部分。' : '检测到未命名星体。当前没有记录。'}</p></header>
      <div className="star-wish-sky" aria-hidden="true">
        <span className="star-wish-orbit" />
        <i className="star-wish-star" style={{ left: `${coordinate.x}%`, top: `${coordinate.y}%` }} />
        <b style={{ left: `${100 - coordinate.x * .55}%`, top: `${coordinate.y * .55}%` }} />
      </div>

      {!wish && (
        <div className="star-wish-input">
          <p>如果愿意，可以在这里留下一句话。</p>
          <textarea value={content} maxLength={1000} placeholder={placeholder} aria-label="星愿内容"
            onChange={(event) => setContent(event.target.value)} />
          <small>{Array.from(content).length} / 1000</small>
          <div><button type="button" onClick={later}>以后再写</button><button type="button" onClick={save}>保存</button></div>
        </div>
      )}

      {wish && visible && (
        <article className="star-wish-record" data-testid="visible-star-wish">
          <small>{wish.status === 'revealed' ? 'REVEALED SIGNAL' : 'ACTIVE SIGNAL'}</small>
          <p>{wish.content}</p>
          <time>{wish.localDate.replaceAll('-', '.')}</time>
          {wish.status === 'active' && !confirmSeal && <button type="button" onClick={() => setConfirmSeal(true)}>封存至下一次生日</button>}
          {confirmSeal && (
            <div className="star-wish-seal-confirm">
              <p>封存以后，在下一次生日之前，正文将不会显示。</p>
              <button type="button" onClick={() => setConfirmSeal(false)}>暂不封存</button>
              <button type="button" data-testid="confirm-seal-wish" onClick={() => { universeRepository.sealStarWish(wish.id); setConfirmSeal(false) }}>确认封存</button>
            </div>
          )}
        </article>
      )}

      {wish?.status === 'sealed' && !revealable && (
        <article className="star-wish-sealed" data-testid="sealed-star-wish"><i /><small>SEALED SIGNAL</small><p>一条已经保存的星愿。</p><span>将在 {wish.revealRule?.revealOnLocalDate.replaceAll('-', '.')} 重新出现</span></article>
      )}
      {wish?.status === 'sealed' && revealable && (
        <article className="star-wish-sealed is-revealable"><i /><small>SIGNAL RETURNED</small><p>这条星愿已经抵达可以重新发现的日期。</p>
          <button type="button" data-testid="reveal-star-wish" onClick={() => universeRepository.revealStarWish(wish.id)}>重新发现星愿</button></article>
      )}
      {notice && <p className="star-wish-notice" role="status">{notice}</p>}
      {initialized && <button className="profile-return-planet" type="button" onClick={onReturnPlanet}>查看 {snapshot.universe.planetState.designation}</button>}
    </section>
  )
}
