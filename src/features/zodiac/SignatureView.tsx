import type { UniverseSignature } from '../../core/models/universe'
import { SignatureGlyph } from './SignatureGlyph'
import { SecondaryPageHeader } from '../../components/navigation/SecondaryPageHeader'

export function SignatureView({ signature, planetDesignation, onBack, onReturnPlanet }: { signature: UniverseSignature; planetDesignation: string; onBack: () => void; onReturnPlanet?: () => void }) {
  return (
    <section className="signature-view" data-testid="signature-view" data-signature-seed={signature.seed}>
      <SecondaryPageHeader
        backLabel="返回星图"
        eyebrow={`UNIVERSE SIGNATURE / ${signature.version}`}
        title="宇宙标识纹章"
        description="Signature 由你的宇宙编号、生日与形成当时的星核状态共同生成。"
        onBack={onBack}
        compact
      />
      <div className="signature-view__glyph"><SignatureGlyph signature={signature} /></div>
      <div className="signature-view__metadata">
        <span>SIGNATURE I</span><i />
        <small>{signature.checksum.toUpperCase()}</small>
      </div>
      <p className="signature-view__note">这是当前宇宙的标识图。它保存形成当时的星核快照，之后的变化不会改写这一版纹章。</p>
      {onReturnPlanet && <button className="profile-return-planet" type="button" onClick={onReturnPlanet}>返回 {planetDesignation}</button>}
    </section>
  )
}
