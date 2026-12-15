import { useEffect, useRef } from 'react'

// Static, seeded pen strokes. The landscape is decorative, independent of scan data.
export function RangeArt() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')
    if (!context) return
    const ctx = context
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, 640, 280)
    let seed = 39
    function rand() {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const ink = '#20372d'
    ctx.fillStyle = '#ece8c8'
    ctx.beginPath()
    ctx.arc(468, 69, 26, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(237,230,195,.19)'
      ctx.fillRect(195 + rand() * 445, rand() * 125, rand() * 72, 0.46)
    }
    // Each ridge occludes the previous one. The short strokes follow its slope.
    function ridge(
      points: number[],
      light: string,
      shade: string,
      depth: number,
    ) {
      const step = 640 / (points.length - 1)
      const heights: number[] = []
      for (let x = 0; x <= 640; x++) {
        const j = Math.min(Math.floor(x / step), points.length - 2)
        const y = points[j] + (points[j + 1] - points[j]) * (x / step - j)
        heights.push(
          y +
            Math.sin(x * 0.18 + depth) * 2.3 +
            Math.cos(x * 0.6) * 1.1 +
            rand() * 3,
        )
      }
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.moveTo(0, 280)
      heights.forEach((y, x) => ctx.lineTo(x, y))
      ctx.lineTo(640, 280)
      ctx.fill()
      for (let x = 0; x < 640; x += 0.85) {
        const i = Math.floor(x)
        const slope =
          heights[Math.min(i + 6, 640)] - heights[Math.max(i - 6, 0)]
        const y = heights[i]
        ctx.strokeStyle = slope < 0 ? light : shade
        ctx.lineWidth = 0.45 + rand() * 0.55
        const length = 5 + rand() * 56 + Math.sin(i * 0.055) * 9
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(
          x - length * 0.2,
          y + length * 0.4,
          x - length * 0.7,
          y + length,
        )
        ctx.stroke()
      }
    }
    ridge(
      [
        264, 264, 255, 255, 222, 207, 188, 175, 143, 158, 141, 108, 137, 115,
        137, 116, 90,
      ],
      '#a5ae92',
      '#74866f',
      1,
    )
    ridge(
      [
        280, 280, 265, 255, 240, 231, 213, 195, 183, 167, 168, 153, 130, 99,
        126, 145, 132, 110, 115, 99, 80,
      ],
      '#d5d5b5',
      '#617963',
      2,
    )
    ridge(
      [
        280, 280, 280, 277, 257, 233, 226, 206, 195, 208, 189, 183, 159, 163,
        145, 142, 105,
      ],
      '#8c9c7d',
      '#485f4d',
      3,
    )
    ridge(
      [280, 280, 280, 280, 265, 250, 225, 233, 208, 194, 208, 180, 157],
      '#5b7359',
      '#394e40',
      4,
    )
    for (let i = 0; i < 32000; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#fff9d514' : '#0d171424'
      ctx.fillRect(rand() * 640, rand() * 280, 0.9, 0.9)
    }
  }, [])
  return <canvas aria-hidden="true" width="1280" height="560" ref={ref} />
}
