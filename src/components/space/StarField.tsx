import { useEffect, useRef } from 'react'

interface Star {
  x: number
  y: number
  radius: number
  alpha: number
  phase: number
  depth: number
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function StarField() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d', { alpha: true })
    if (!context) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lowPower = (navigator as Navigator & { deviceMemory?: number }).deviceMemory !== undefined &&
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4
    const starCount = lowPower ? 54 : 92
    const random = seededRandom(0x5f3759df)
    const stars: Star[] = Array.from({ length: starCount }, () => ({
      x: random(),
      y: random(),
      radius: 0.35 + random() * 1.2,
      alpha: 0.18 + random() * 0.62,
      phase: random() * Math.PI * 2,
      depth: 0.3 + random() * 0.7,
    }))

    let width = 0
    let height = 0
    let animationFrame = 0
    let visible = !document.hidden

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * pixelRatio)
      canvas.height = Math.floor(height * pixelRatio)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    }

    const render = (time: number) => {
      context.clearRect(0, 0, width, height)
      for (const star of stars) {
        const constellationQuietZone = Math.pow((star.x - .5) / .29, 2) + Math.pow((star.y - .44) / .3, 2) < 1
        if (constellationQuietZone) continue
        const twinkle = reduceMotion ? 1 : 0.78 + Math.sin(time * 0.00045 * star.depth + star.phase) * 0.22
        context.beginPath()
        context.fillStyle = `rgba(213, 225, 255, ${star.alpha * twinkle})`
        context.arc(star.x * width, star.y * height, star.radius, 0, Math.PI * 2)
        context.fill()
      }
      if (visible && !reduceMotion) animationFrame = requestAnimationFrame(render)
    }

    const onVisibilityChange = () => {
      visible = !document.hidden
      cancelAnimationFrame(animationFrame)
      if (visible) animationFrame = requestAnimationFrame(render)
    }

    resize()
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibilityChange)
    if (reduceMotion) render(0)
    else animationFrame = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return <canvas ref={canvasRef} className="star-field" aria-hidden="true" />
}
