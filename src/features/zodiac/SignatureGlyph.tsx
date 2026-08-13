import type { UniverseSignature } from '../../core/models/universe'
import { zodiacService } from '../../core/zodiac/ZodiacService'

export function SignatureGlyph({ signature, compact = false, forming = false }: { signature: UniverseSignature; compact?: boolean; forming?: boolean }) {
  const geometry = signature.geometry
  const points = new Map([...(geometry.foundationNodes ?? []), ...geometry.outerNodes, ...geometry.microNodes].map((item) => [item.id, item]))
  const symbol = zodiacService.get(signature.zodiacId ?? 'virgo').symbol
  const gap = geometry.apertureAngle / 360 * 100

  return (
    <svg
      className={`signature-glyph${compact ? ' signature-glyph--compact' : ''}${forming ? ' is-forming' : ''}`}
      viewBox="0 0 320 320"
      role="img"
      aria-label={`Signature ${signature.version} 宇宙签名`}
      data-signature-checksum={signature.checksum}
    >
      <defs>
        <radialGradient id={`signature-glow-${signature.checksum}`}>
          <stop offset="0" stopColor="rgba(186,220,244,.25)" />
          <stop offset="1" stopColor="rgba(52,104,143,0)" />
        </radialGradient>
      </defs>
      <circle className="signature-soft-glow" cx="160" cy="160" r="118" fill={`url(#signature-glow-${signature.checksum})`} opacity={geometry.glowIntensity} />
      <g className="signature-orbits" transform={`rotate(${geometry.rotation} 160 160)`}>
        {geometry.orbitRadii.map((radius, index) => (
          <circle key={radius} cx="160" cy="160" r={radius} pathLength="100"
            strokeDasharray={index === 2 ? `${100 - gap} ${gap}` : index === 1 ? '34 4 12 7' : '3 7'} />
        ))}
      </g>
      <g className="signature-curves">
        {geometry.curves.map((curve) => (
          <path key={curve.id} d={`M ${curve.start.x} ${curve.start.y} Q ${curve.control.x} ${curve.control.y} ${curve.end.x} ${curve.end.y}`} opacity={curve.opacity} />
        ))}
      </g>
      <g className="signature-connections">
        {geometry.connections.map((line) => {
          const from = points.get(line.from)
          const to = points.get(line.to)
          return from && to ? <line key={line.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} opacity={line.opacity} /> : null
        })}
      </g>
      <g className="signature-extensions">
        {geometry.extensions.map((line, index) => {
          const from = points.get(line.from)
          if (!from) return null
          const scale = 1.2 + index * 0.012
          return <line key={line.id} x1={from.x} y1={from.y} x2={160 + (from.x - 160) * scale} y2={160 + (from.y - 160) * scale} opacity={line.opacity} />
        })}
      </g>
      <g className="signature-micro-nodes">
        {geometry.microNodes.map((node) => <circle key={node.id} cx={node.x} cy={node.y} r={node.radius} opacity={node.luminosity} />)}
      </g>
      {geometry.foundationNodes && <g className="signature-foundation-nodes">{geometry.foundationNodes.map((node) => <circle key={node.id} cx={node.x} cy={node.y} r={node.radius} opacity={node.luminosity} />)}</g>}
      <g className="signature-outer-nodes">
        {geometry.outerNodes.map((node) => <circle key={node.id} cx={node.x} cy={node.y} r={node.radius} opacity={node.luminosity} />)}
      </g>
      <text className="signature-zodiac" x="160" y="170" textAnchor="middle">{symbol}</text>
      <circle className="signature-core-dot" cx="160" cy="160" r="2.4" />
    </svg>
  )
}
