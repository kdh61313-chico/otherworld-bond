// 옛 RPG 세계 지도 장식: 해안 물결선, 산맥·숲·모래언덕·갈대 그림, 바다 괴물과 배, 나침반, 장식 테두리, 제목 띠
import { heightAt, WATER_Y } from '../world/terrain'
import { mountainAmt, desertK, snowK, swampK, wasteK, forestK, jungleK, lakeAt, roadDist, CTOWNS } from '../world/continent'

const INK = '#3a2412'
type P = (v: number) => number

/** 등고선(마칭 스퀘어)을 매끈한 선분으로: hg는 G 간격 격자 */
export function contour(x: CanvasRenderingContext2D, hg: Float32Array, gw: number, gh: number, level: number, cell: number) {
  const H = (i: number, j: number) => hg[j * gw + i]
  x.beginPath()
  for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
    const a = H(i, j) - level, b = H(i + 1, j) - level, c = H(i + 1, j + 1) - level, d = H(i, j + 1) - level
    const code = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0)
    if (code === 0 || code === 15) continue
    const t = (p: number, q: number) => p / (p - q)
    const top: [number, number] = [(i + t(a, b)) * cell, j * cell]
    const right: [number, number] = [(i + 1) * cell, (j + t(b, c)) * cell]
    const bottom: [number, number] = [(i + t(d, c)) * cell, (j + 1) * cell]
    const left: [number, number] = [i * cell, (j + t(a, d)) * cell]
    const seg = (p: [number, number], q: [number, number]) => { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]) }
    switch (code) {
      case 1: case 14: seg(left, bottom); break
      case 2: case 13: seg(bottom, right); break
      case 3: case 12: seg(left, right); break
      case 4: case 11: seg(top, right); break
      case 6: case 9: seg(top, bottom); break
      case 7: case 8: seg(left, top); break
      case 5: seg(left, top); seg(bottom, right); break
      case 10: seg(top, right); seg(left, bottom); break
    }
  }
}

/** 바다 쪽으로 겹겹이 옅어지는 물결선과 굵은 해안선 */
export function coastLines(x: CanvasRenderingContext2D, hg: Float32Array, gw: number, gh: number, cell: number) {
  x.lineCap = 'round'; x.lineJoin = 'round'
  for (const [lv, a, w] of [[-26, 0.1, 1], [-16, 0.16, 1.1], [-9, 0.24, 1.2], [-4, 0.34, 1.3]] as const) {
    contour(x, hg, gw, gh, WATER_Y + lv, cell)
    x.strokeStyle = `rgba(36, 72, 96, ${a})`; x.lineWidth = w; x.stroke()
  }
  contour(x, hg, gw, gh, WATER_Y, cell)
  x.strokeStyle = 'rgba(244, 232, 200, 0.7)'; x.lineWidth = 4; x.stroke()
  x.strokeStyle = INK; x.lineWidth = 1.8; x.stroke()
}

// ───── 손그림 아이콘 ─────
function mountain(x: CanvasRenderingContext2D, X: number, Z: number, s: number, snow: boolean, r: () => number) {
  const w = s * (0.9 + r() * 0.3), h = s * (1.1 + r() * 0.5), tip = (r() - 0.5) * s * 0.3
  x.beginPath(); x.moveTo(X - w, Z); x.lineTo(X + tip, Z - h); x.lineTo(X + w, Z); x.closePath()
  x.fillStyle = snow ? '#f4f1e8' : '#d8c49a'; x.fill()
  // 그늘진 오른쪽 면과 결
  x.beginPath(); x.moveTo(X + tip, Z - h); x.lineTo(X + w, Z); x.lineTo(X + tip * 0.3 + w * 0.15, Z); x.closePath()
  x.fillStyle = snow ? 'rgba(120, 140, 160, 0.45)' : 'rgba(110, 76, 42, 0.45)'; x.fill()
  x.beginPath()
  for (let k = 1; k <= 3; k++) { const t = k / 4; x.moveTo(X + tip + (w - tip) * t * 0.55, Z - h + h * t); x.lineTo(X + tip + (w - tip) * t * 0.55 + s * 0.18, Z - h + h * t + s * 0.22) }
  x.strokeStyle = 'rgba(58,36,18,0.5)'; x.lineWidth = 0.7; x.stroke()
  if (!snow && h > s * 1.35) { x.beginPath(); x.moveTo(X + tip - w * 0.28, Z - h * 0.72); x.lineTo(X + tip, Z - h); x.lineTo(X + tip + w * 0.22, Z - h * 0.74); x.lineTo(X + tip, Z - h * 0.8); x.closePath(); x.fillStyle = '#fbf8f0'; x.fill() }
  x.beginPath(); x.moveTo(X - w, Z); x.lineTo(X + tip, Z - h); x.lineTo(X + w, Z)
  x.strokeStyle = INK; x.lineWidth = 1.1; x.stroke()
}
function roundTree(x: CanvasRenderingContext2D, X: number, Z: number, s: number, col: string) {
  x.beginPath(); x.moveTo(X, Z); x.lineTo(X, Z + s * 0.9); x.strokeStyle = INK; x.lineWidth = 0.8; x.stroke()
  x.beginPath(); x.arc(X, Z - s * 0.2, s, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 0.8; x.stroke()
  x.beginPath(); x.arc(X + s * 0.35, Z + s * 0.05, s * 0.55, 0, 7); x.fillStyle = 'rgba(30, 50, 20, 0.28)'; x.fill()
}
function pineTree(x: CanvasRenderingContext2D, X: number, Z: number, s: number, col: string) {
  x.beginPath(); x.moveTo(X, Z - s * 1.8); x.lineTo(X + s * 0.75, Z + s * 0.3); x.lineTo(X - s * 0.75, Z + s * 0.3); x.closePath()
  x.fillStyle = col; x.fill(); x.strokeStyle = INK; x.lineWidth = 0.8; x.stroke()
  x.beginPath(); x.moveTo(X, Z + s * 0.3); x.lineTo(X, Z + s * 0.8); x.stroke()
}
function palm(x: CanvasRenderingContext2D, X: number, Z: number, s: number) {
  x.beginPath(); x.moveTo(X, Z + s); x.quadraticCurveTo(X + s * 0.3, Z, X + s * 0.1, Z - s); x.strokeStyle = INK; x.lineWidth = 0.9; x.stroke()
  x.fillStyle = 'rgba(70, 120, 50, 0.9)'
  for (const a of [-2.6, -1.9, -1.2, -0.5]) { x.beginPath(); x.ellipse(X + s * 0.1 + Math.cos(a) * s * 0.5, Z - s + Math.sin(a) * s * 0.25 + s * 0.15, s * 0.55, s * 0.16, a + 1.6, 0, 7); x.fill(); x.stroke() }
}
function dune(x: CanvasRenderingContext2D, X: number, Z: number, s: number) {
  x.beginPath(); x.moveTo(X - s, Z); x.quadraticCurveTo(X - s * 0.2, Z - s * 0.7, X + s * 0.3, Z - s * 0.2); x.quadraticCurveTo(X + s * 0.6, Z - s * 0.05, X + s, Z)
  x.strokeStyle = 'rgba(120, 78, 30, 0.7)'; x.lineWidth = 0.9; x.stroke()
}
function reeds(x: CanvasRenderingContext2D, X: number, Z: number, s: number) {
  x.beginPath()
  for (const d of [-0.5, 0, 0.45]) { x.moveTo(X + d * s, Z); x.lineTo(X + d * s * 1.6, Z - s * (1 + Math.abs(d))) }
  x.moveTo(X - s * 0.8, Z); x.lineTo(X + s * 0.8, Z)
  x.strokeStyle = 'rgba(52, 72, 40, 0.85)'; x.lineWidth = 0.8; x.stroke()
}
function crack(x: CanvasRenderingContext2D, X: number, Z: number, s: number, r: () => number) {
  x.beginPath(); x.moveTo(X - s, Z)
  for (let i = 1; i <= 4; i++) x.lineTo(X - s + (i / 4) * 2 * s, Z + (r() - 0.5) * s * 0.8)
  x.strokeStyle = 'rgba(90, 30, 40, 0.6)'; x.lineWidth = 0.8; x.stroke()
}
function waveMark(x: CanvasRenderingContext2D, X: number, Z: number, s: number) {
  x.beginPath(); x.moveTo(X - s, Z); x.quadraticCurveTo(X - s * 0.5, Z - s * 0.55, X, Z); x.quadraticCurveTo(X + s * 0.5, Z - s * 0.55, X + s, Z)
  x.strokeStyle = 'rgba(36, 72, 96, 0.45)'; x.lineWidth = 1; x.stroke()
}
function ship(x: CanvasRenderingContext2D, X: number, Z: number, s: number, flip: boolean) {
  x.save(); x.translate(X, Z); if (flip) x.scale(-1, 1)
  x.strokeStyle = INK; x.lineWidth = 1
  x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(0, s * 0.7, s * 1.1, -s * 0.1); x.lineTo(-s, 0); x.fillStyle = '#7a5230'; x.fill(); x.stroke()
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s * 1.6); x.stroke()
  x.beginPath(); x.moveTo(0, -s * 1.5); x.quadraticCurveTo(s * 0.9, -s * 1.0, 0, -s * 0.35); x.closePath(); x.fillStyle = '#f4ead2'; x.fill(); x.stroke()
  x.beginPath(); x.moveTo(0, -s * 1.6); x.lineTo(s * 0.4, -s * 1.7); x.lineTo(0, -s * 1.8); x.fillStyle = '#a8302a'; x.fill()
  x.restore()
}
function serpent(x: CanvasRenderingContext2D, X: number, Z: number, s: number) {
  x.save(); x.translate(X, Z); x.strokeStyle = INK; x.lineWidth = 1.1; x.fillStyle = '#5a8a7a'
  for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(-s * 1.6 + i * s * 1.2, 0, s * 0.5, Math.PI, 0); x.fill(); x.stroke() }
  x.beginPath(); x.moveTo(s * 1.4, 0); x.quadraticCurveTo(s * 1.7, -s * 1.3, s * 2.3, -s * 1.1); x.lineTo(s * 2.1, -s * 0.7); x.quadraticCurveTo(s * 1.9, -s * 0.6, s * 1.9, 0); x.fill(); x.stroke()
  x.beginPath(); x.arc(s * 2.05, -s * 1.0, s * 0.08, 0, 7); x.fillStyle = INK; x.fill()
  x.restore()
}

/** 땅 그림 전체: 산맥, 숲, 사막, 늪, 황무지, 바다 물결 */
export function terrainArt(x: CanvasRenderingContext2D, x0: number, z0: number, w: number, h: number, px: P, pz: P, k: number, seed0: number, n: number) {
  let seed = seed0 || 1
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  type It = { z: number; draw: () => void }
  const items: It[] = []
  for (let i = 0; i < n; i++) {
    const wx = x0 + r() * w, wz = z0 + r() * h
    const hh = heightAt(wx, wz)
    const X = px(wx), Z = pz(wz)
    if (hh < WATER_Y || lakeAt(wx, wz, 1.05)) {
      if (hh < WATER_Y - 12 && r() < 0.06) items.push({ z: Z, draw: () => waveMark(x, X, Z, 5 * k) })
      continue
    }
    if (roadDist(wx, wz) < 14) continue
    const m = mountainAmt(wx, wz)
    const sk = snowK(wx, wz)
    if (m > 70 && hh > 18) {
      if (r() < 0.75) { const s = (4 + Math.min(7, m / 45)) * k; items.push({ z: Z, draw: () => mountain(x, X, Z, s, sk > 0.4 || hh > 230, r) }) }
      continue
    }
    const dk = desertK(wx, wz), swk = swampK(wx, wz), wk = wasteK(wx, wz), jk = jungleK(wx, wz), fk = forestK(wx, wz)
    if (dk > 0.55) { if (r() < 0.35) items.push({ z: Z, draw: () => dune(x, X, Z, 5 * k) }); else if (r() < 0.04) items.push({ z: Z, draw: () => palm(x, X, Z, 3.2 * k) }); continue }
    if (swk > 0.5) { if (r() < 0.4) items.push({ z: Z, draw: () => reeds(x, X, Z, 2.6 * k) }); continue }
    if (wk > 0.5) { if (r() < 0.35) items.push({ z: Z, draw: () => crack(x, X, Z, 4 * k, r) }); continue }
    if (jk > 0.45 && r() < jk) { items.push({ z: Z, draw: () => r() < 0.4 ? palm(x, X, Z, 3.4 * k) : roundTree(x, X, Z, 2.6 * k, 'rgba(56, 110, 52, 0.92)') }); continue }
    if (fk > 0.35 && r() < fk + 0.15) {
      const pine = sk > 0.25 || m > 40
      const s = (2.2 + r() * 1.0) * k
      items.push({ z: Z, draw: () => pine ? pineTree(x, X, Z, s, sk > 0.4 ? 'rgba(170, 196, 190, 0.95)' : 'rgba(64, 98, 60, 0.92)') : roundTree(x, X, Z, s, 'rgba(98, 132, 66, 0.9)') })
    }
  }
  items.sort((a, b) => a.z - b.z)
  for (const it of items) it.draw()
}

/** 바다 위 배와 바다뱀 (먼 바다에만) */
export function seaLife(x: CanvasRenderingContext2D, x0: number, z0: number, w: number, h: number, px: P, pz: P, k: number) {
  let seed = 4242
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  let ships = 0, snakes = 0
  for (let i = 0; i < 4000 && (ships < 9 || snakes < 3); i++) {
    const wx = x0 + r() * w, wz = z0 + r() * h
    if (heightAt(wx, wz) > WATER_Y - 20) continue
    if (CTOWNS.some((t) => Math.hypot(t.x - wx, t.z - wz) < 400)) continue
    if (ships < 9) { ship(x, px(wx), pz(wz), 7 * k, r() < 0.5); ships++ }
    else { serpent(x, px(wx), pz(wz), 7 * k); snakes++ }
  }
}

/** 나침반 장미 */
export function compass(x: CanvasRenderingContext2D, X: number, Z: number, R: number) {
  x.save(); x.translate(X, Z)
  x.beginPath(); x.arc(0, 0, R, 0, 7); x.fillStyle = 'rgba(244, 232, 200, 0.85)'; x.fill(); x.strokeStyle = INK; x.lineWidth = 1.6; x.stroke()
  x.beginPath(); x.arc(0, 0, R * 0.86, 0, 7); x.lineWidth = 0.8; x.stroke()
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); x.lineTo(Math.cos(a) * R * (i % 4 ? 0.8 : 0.74), Math.sin(a) * R * (i % 4 ? 0.8 : 0.74)); x.stroke() }
  const point = (a: number, len: number, wid: number, dark: string, light: string) => {
    const c = Math.cos(a), s = Math.sin(a), pc = Math.cos(a + Math.PI / 2), ps = Math.sin(a + Math.PI / 2)
    x.beginPath(); x.moveTo(0, 0); x.lineTo(c * len, s * len); x.lineTo(pc * wid, ps * wid); x.closePath(); x.fillStyle = dark; x.fill(); x.stroke()
    x.beginPath(); x.moveTo(0, 0); x.lineTo(c * len, s * len); x.lineTo(-pc * wid, -ps * wid); x.closePath(); x.fillStyle = light; x.fill(); x.stroke()
  }
  x.lineWidth = 0.9
  for (let i = 0; i < 4; i++) point(Math.PI / 4 + (i * Math.PI) / 2, R * 0.55, R * 0.1, '#7a5a3a', '#efe2c0')
  for (let i = 0; i < 4; i++) point(-Math.PI / 2 + (i * Math.PI) / 2, R * 0.78, R * 0.15, i === 0 ? '#a8302a' : '#3a2412', '#f4ead2')
  x.beginPath(); x.arc(0, 0, R * 0.08, 0, 7); x.fillStyle = '#c8a040'; x.fill(); x.stroke()
  x.font = `bold ${R * 0.28}px 'Song Myung', serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK
  x.fillText('北', 0, -R * 1.18); x.fillText('南', 0, R * 1.18); x.fillText('東', R * 1.18, 0); x.fillText('西', -R * 1.18, 0)
  x.restore()
}

/** 장식 테두리: 두 줄 잉크선, 눈금, 모서리 문양 */
export function frame(x: CanvasRenderingContext2D, W: number, H: number, m: number) {
  x.save()
  x.strokeStyle = INK
  x.lineWidth = m * 0.18; x.strokeRect(m * 0.4, m * 0.4, W - m * 0.8, H - m * 0.8)
  x.lineWidth = m * 0.06; x.strokeRect(m * 0.75, m * 0.75, W - m * 1.5, H - m * 1.5)
  // 눈금 띠 (흑백 번갈아)
  const step = m * 1.6
  for (let p = m * 0.75; p < W - m * 0.75; p += step) { if (((p / step) | 0) % 2) continue; x.fillStyle = 'rgba(58,36,18,0.75)'; x.fillRect(p, m * 0.58, Math.min(step, W - m * 0.75 - p), m * 0.12); x.fillRect(p, H - m * 0.7, Math.min(step, W - m * 0.75 - p), m * 0.12) }
  for (let p = m * 0.75; p < H - m * 0.75; p += step) { if (((p / step) | 0) % 2) continue; x.fillStyle = 'rgba(58,36,18,0.75)'; x.fillRect(m * 0.58, p, m * 0.12, Math.min(step, H - m * 0.75 - p)); x.fillRect(W - m * 0.7, p, m * 0.12, Math.min(step, H - m * 0.75 - p)) }
  for (const [cx, cz] of [[m * 0.75, m * 0.75], [W - m * 0.75, m * 0.75], [m * 0.75, H - m * 0.75], [W - m * 0.75, H - m * 0.75]]) {
    x.beginPath(); x.arc(cx, cz, m * 0.55, 0, 7); x.fillStyle = '#efe0bc'; x.fill(); x.lineWidth = m * 0.08; x.stroke()
    x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.moveTo(cx, cz); x.lineTo(cx + Math.cos(a) * m * 0.45, cz + Math.sin(a) * m * 0.45) } x.lineWidth = m * 0.04; x.stroke()
    x.beginPath(); x.arc(cx, cz, m * 0.14, 0, 7); x.fillStyle = '#a8302a'; x.fill()
  }
  x.restore()
}

/** 제목 두루마리 띠 */
export function cartouche(x: CanvasRenderingContext2D, X: number, Z: number, w: number, title: string, sub: string) {
  const h = w * 0.2
  x.save(); x.translate(X, Z)
  x.beginPath(); x.moveTo(-w / 2, -h / 2); x.quadraticCurveTo(0, -h * 0.75, w / 2, -h / 2); x.lineTo(w / 2, h / 2); x.quadraticCurveTo(0, h * 0.25, -w / 2, h / 2); x.closePath()
  x.fillStyle = 'rgba(246, 236, 208, 0.95)'; x.fill(); x.strokeStyle = INK; x.lineWidth = w * 0.008; x.stroke()
  for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * w / 2, 0, h * 0.18, h * 0.55, 0, 0, 7); x.fillStyle = '#d8c494'; x.fill(); x.stroke() }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK
  x.font = `${h * 0.5}px 'Song Myung', 'Nanum Myeongjo', serif`; x.fillText(title, 0, -h * 0.1)
  x.font = `italic ${h * 0.2}px 'Song Myung', serif`; x.fillStyle = 'rgba(58,36,18,0.75)'; x.fillText(sub, 0, h * 0.3)
  x.restore()
}
