// 타이틀 배경: 움직이는 수묵 산수화
// 겹겹의 먹빛 산, 흐르는 안개, 날아가는 새, 호수 위 쪽배, 먼 절벽 위에서 보랏빛으로 숨 쉬는 차원문
export function inkLandscape(host: HTMLElement) {
  const cv = document.createElement('canvas')
  cv.className = 'ink-scape'
  host.prepend(cv)
  const x = cv.getContext('2d')!
  let W = 0, H = 0, dpr = 1
  const ridges: { pts: Float32Array; y: number; tone: number; amp: number }[] = []
  // 산등성이 모양 (여러 사인파를 겹쳐 붓으로 그린 듯한 능선)
  const ridge = (seed: number, n: number) => {
    const p = new Float32Array(n)
    const ph = [seed * 1.7, seed * 3.1, seed * 5.3, seed * 0.7]
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      let v = Math.sin(u * 3.2 + ph[0]) * 0.5 + Math.sin(u * 7.9 + ph[1]) * 0.25 + Math.sin(u * 17 + ph[2]) * 0.1 + Math.sin(u * 41 + ph[3]) * 0.04
      // 봉우리를 뾰족하게
      // 봉우리는 뾰족하게, 골짜기는 완만하게
      v = 1 - Math.abs(v * 1.6 - 0.2)
      v = Math.pow(Math.max(0, v), 1.6) + Math.sin(u * 63 + ph[0]) * 0.025
      p[i] = v
    }
    return p
  }
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1)
    W = host.clientWidth || innerWidth; H = host.clientHeight || innerHeight
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
    cv.style.width = W + 'px'; cv.style.height = H + 'px'
    ridges.length = 0
    // 먼 산 → 가까운 산
    const layers = [[0.5, 0.16, 0.3], [0.58, 0.3, 0.24], [0.66, 0.46, 0.18], [0.76, 0.64, 0.14], [0.86, 0.86, 0.1]]
    layers.forEach(([y, tone, amp], i) => ridges.push({ pts: ridge(i * 2.3 + 1, 220), y, tone, amp }))
  }
  resize()
  addEventListener('resize', resize)

  // 새 떼
  const birds = Array.from({ length: 7 }, (_, i) => ({ x: 0.45 - i * 0.035 - Math.random() * 0.03, y: 0.2 + (i % 3) * 0.022 + Math.random() * 0.02, ph: Math.random() * 6, s: 0.9 + Math.random() * 0.4 }))
  // 흩날리는 꽃잎
  const petals = Array.from({ length: 22 }, () => ({ x: Math.random(), y: Math.random(), vx: 0.008 + Math.random() * 0.012, vy: 0.01 + Math.random() * 0.014, r: Math.random() * 6, s: 0.6 + Math.random() * 0.8 }))

  // 종이 결 (한 번만 그려 두기)
  const paper = document.createElement('canvas')
  paper.width = 256; paper.height = 256
  {
    const p = paper.getContext('2d')!
    const im = p.createImageData(256, 256)
    for (let i = 0; i < im.data.length; i += 4) { const n = 236 + Math.random() * 14; im.data[i] = n; im.data[i + 1] = n - 6; im.data[i + 2] = n - 20; im.data[i + 3] = 255 }
    p.putImageData(im, 0, 0)
    p.globalAlpha = 0.06; p.strokeStyle = '#7a6040'
    for (let k = 0; k < 90; k++) { p.beginPath(); const a = Math.random() * 256, b = Math.random() * 256; p.moveTo(a, b); p.lineTo(a + (Math.random() - 0.5) * 40, b + (Math.random() - 0.5) * 6); p.stroke() }
  }

  let t0 = performance.now(), last = 0
  const draw = (now: number) => {
    if (!cv.isConnected) { removeEventListener('resize', resize); return }
    requestAnimationFrame(draw)
    if (now - last < 33) return // 30fps면 충분해요
    last = now
    const t = (now - t0) / 1000
    x.setTransform(dpr, 0, 0, dpr, 0, 0)
    // 종이
    x.fillStyle = x.createPattern(paper, 'repeat')!
    x.fillRect(0, 0, W, H)
    // 해 (붉은 낙관 같은 해)
    const sunX = W * 0.3, sunY = H * 0.24
    const sg = x.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.09)
    sg.addColorStop(0, 'rgba(196, 64, 40, 0.75)'); sg.addColorStop(0.7, 'rgba(196, 64, 40, 0.55)'); sg.addColorStop(1, 'rgba(196, 64, 40, 0)')
    x.fillStyle = sg; x.beginPath(); x.arc(sunX, sunY, H * 0.09, 0, Math.PI * 2); x.fill()

    ridges.forEach((r, li) => {
      const drift = Math.sin(t * 0.03 + li) * 6 * (li + 1) * 0.3
      const baseY = H * r.y
      const amp = H * r.amp
      // 산 덩어리: 위는 진하고 아래로 갈수록 안개에 묻혀요
      const g = x.createLinearGradient(0, baseY - amp, 0, baseY + H * 0.16)
      const a = 0.28 + r.tone * 0.62
      g.addColorStop(0, `rgba(24, 20, 18, ${a})`)
      g.addColorStop(0.45, `rgba(40, 34, 30, ${a * 0.55})`)
      g.addColorStop(1, 'rgba(60, 50, 40, 0)')
      x.fillStyle = g
      x.beginPath()
      x.moveTo(-20, H)
      const n = r.pts.length
      for (let i = 0; i < n; i++) x.lineTo(-20 + (i / (n - 1)) * (W + 40) + drift, baseY - r.pts[i] * amp)
      x.lineTo(W + 20, H)
      x.closePath(); x.fill()
      // 능선의 붓 자국
      x.strokeStyle = `rgba(18, 14, 12, ${0.2 + r.tone * 0.5})`
      x.lineWidth = 1 + r.tone * 1.6
      x.beginPath()
      for (let i = 0; i < n; i++) { const X = -20 + (i / (n - 1)) * (W + 40) + drift, Y = baseY - r.pts[i] * amp; i ? x.lineTo(X, Y) : x.moveTo(X, Y) }
      x.stroke()
      // 두 번째 산 위의 차원문 (먼 절벽 꼭대기)
      if (li === 1) {
        const i = Math.floor(n * 0.62), X = -20 + 0.62 * (W + 40) + drift, Y = baseY - r.pts[i] * amp
        const pulse = 0.65 + Math.sin(t * 1.4) * 0.25
        const dg = x.createRadialGradient(X, Y - H * 0.03, 0, X, Y - H * 0.03, H * 0.09)
        dg.addColorStop(0, `rgba(190, 130, 255, ${0.55 * pulse})`); dg.addColorStop(1, 'rgba(150, 90, 230, 0)')
        x.fillStyle = dg; x.beginPath(); x.arc(X, Y - H * 0.03, H * 0.09, 0, Math.PI * 2); x.fill()
        // 돌기둥 두 개와 상인방 사이로 보랏빛이 새어 나와요
        const gw = H * 0.026, gh = H * 0.05, gy = Y - gh + 4
        x.fillStyle = `rgba(205, 160, 255, ${0.45 + pulse * 0.4})`; x.fillRect(X - gw * 0.5, gy + 4, gw, gh - 4)
        x.fillStyle = 'rgba(22, 18, 16, 0.9)'
        x.fillRect(X - gw * 0.5 - 5, gy, 5, gh); x.fillRect(X + gw * 0.5, gy, 5, gh)
        x.fillRect(X - gw * 0.5 - 9, gy - 4, gw + 18, 5)
      }
      // 안개 띠
      const mistY = baseY + H * 0.03
      const mg = x.createLinearGradient(0, mistY - H * 0.05, 0, mistY + H * 0.06)
      mg.addColorStop(0, 'rgba(240, 232, 214, 0)'); mg.addColorStop(0.5, 'rgba(240, 232, 214, 0.75)'); mg.addColorStop(1, 'rgba(240, 232, 214, 0)')
      x.fillStyle = mg
      x.save(); x.translate(((t * (4 + li * 3)) % (W * 0.5)) - W * 0.25, 0)
      x.fillRect(-W * 0.3, mistY - H * 0.05, W * 1.6, H * 0.11)
      x.restore()
    })

    // 가까운 소나무 가지 (왼쪽 위에서 늘어져요)
    x.save(); x.translate(W * 0.02, H * 0.05)
    x.strokeStyle = 'rgba(16, 12, 10, 0.9)'; x.lineWidth = 7; x.lineCap = 'round'
    x.beginPath(); x.moveTo(-30, -10); x.bezierCurveTo(W * 0.08, H * 0.05, W * 0.12, H * 0.02, W * 0.2, H * 0.08); x.stroke()
    x.lineWidth = 3
    x.beginPath(); x.moveTo(W * 0.1, H * 0.04); x.quadraticCurveTo(W * 0.13, H * 0.12, W * 0.15, H * 0.13); x.stroke()
    const sway = Math.sin(t * 0.7) * 2
    for (const [u, v] of [[0.06, 0.04], [0.11, 0.055], [0.15, 0.06], [0.19, 0.08], [0.14, 0.125]]) {
      x.save(); x.translate(W * u, H * v + sway)
      for (let k = 0; k < 9; k++) { const a = -Math.PI * 0.9 + (k / 8) * Math.PI * 0.8; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 22, Math.sin(a) * 22 + 10); x.lineWidth = 1.4; x.stroke() }
      x.restore()
    }
    x.restore()

    // 호수와 쪽배
    const lakeY = H * 0.9
    x.fillStyle = 'rgba(236, 228, 210, 0.9)'; x.fillRect(0, lakeY, W, H - lakeY)
    x.strokeStyle = 'rgba(40, 34, 30, 0.25)'; x.lineWidth = 1
    for (let k = 0; k < 9; k++) { const y = lakeY + 6 + k * 6, off = (t * 8 + k * 37) % 120; x.beginPath(); for (let X = -off; X < W; X += 120) { x.moveTo(X, y); x.lineTo(X + 40 + (k % 3) * 10, y) } x.stroke() }
    const bx = W * (0.42 + ((t * 0.004) % 0.4)), by = lakeY + 16 + Math.sin(t * 1.2) * 1.5
    x.save(); x.translate(bx, by); x.scale(1.8, 1.8); x.translate(-bx, -by)
    x.fillStyle = 'rgba(16, 12, 10, 0.9)'
    x.beginPath(); x.moveTo(bx - 26, by); x.quadraticCurveTo(bx, by + 9, bx + 28, by - 2); x.lineTo(bx + 22, by + 2); x.quadraticCurveTo(bx, by + 6, bx - 20, by + 2); x.closePath(); x.fill()
    x.beginPath(); x.arc(bx + 2, by - 9, 3.4, 0, Math.PI * 2); x.fill()
    x.beginPath(); x.moveTo(bx - 4, by - 9); x.lineTo(bx + 2, by - 15); x.lineTo(bx + 8, by - 9); x.closePath(); x.fill() // 삿갓
    x.strokeStyle = 'rgba(16, 12, 10, 0.8)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(bx + 4, by - 6); x.lineTo(bx + 24, by + 14); x.stroke()
    x.restore()

    // 새
    x.strokeStyle = 'rgba(20, 16, 14, 0.85)'; x.lineWidth = 1.6
    for (const b of birds) {
      b.x += 0.00045; if (b.x > 1.15) b.x = -0.12
      const X = b.x * W, Y = (b.y + Math.sin(t * 0.5 + b.ph) * 0.006) * H, f = Math.sin(t * 7 + b.ph) * 4 * b.s
      x.beginPath(); x.moveTo(X - 7 * b.s, Y - f); x.quadraticCurveTo(X - 3 * b.s, Y - 1, X, Y); x.quadraticCurveTo(X + 3 * b.s, Y - 1, X + 7 * b.s, Y - f); x.stroke()
    }
    // 꽃잎
    for (const p of petals) {
      p.x += p.vx * 0.033; p.y += p.vy * 0.033; p.r += 0.03
      if (p.y > 1.02 || p.x > 1.02) { p.x = Math.random() * 0.6 - 0.1; p.y = -0.02 }
      x.save(); x.translate(p.x * W, p.y * H); x.rotate(p.r)
      x.fillStyle = 'rgba(206, 110, 120, 0.55)'; x.beginPath(); x.ellipse(0, 0, 4 * p.s, 2 * p.s, 0, 0, Math.PI * 2); x.fill()
      x.restore()
    }
    // 가장자리 먹 번짐
    const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60, 44, 28, 0.35)')
    x.fillStyle = vg; x.fillRect(0, 0, W, H)
  }
  requestAnimationFrame(draw)
  return cv
}
