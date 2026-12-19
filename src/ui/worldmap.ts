// 대륙 전체 양피지 지도: 32m마다 땅 높이를 재서 바탕을 칠하고, 길·나라 경계·도시·이름난 곳을 잉크로 그려요.
// 처음 한 번만 그리고 미니맵과 큰 지도가 같이 써요. 교역 도시 일대는 자세한 지도(mapart)를 위에 겹쳐요.
import { heightAt, fbm, WATER_Y } from '../world/terrain'
import { RIVERS, BRIDGES } from '../world/continent'
import { WORLD, NATIONS, CTOWNS, LANDMARKS, LAKES, nationAt, roadSegs, mountainAmt, desertK, snowK, swampK, wasteK, lakeAt, type CTown } from '../world/continent'

export const WS = 0.125 // 1m = 0.125px (8m가 1픽셀)
export const WW = WORLD.maxX - WORLD.minX, WH = WORLD.maxZ - WORLD.minZ
const INK = '#3a2412'
let cache: HTMLCanvasElement | null = null

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]

export function paintWorld(): HTMLCanvasElement {
  if (cache) return cache
  const W = Math.round(WW * WS), H = Math.round(WH * WS)
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')!
  const px = (v: number) => (v - WORLD.minX) * WS, pz = (v: number) => (v - WORLD.minZ) * WS
  // 1) 바탕: 32m 격자로 높이와 나라 색을 재요
  const G = 32, gw = Math.ceil(WW / G) + 1, gh = Math.ceil(WH / G) + 1
  const hg = new Float32Array(gw * gh)
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) hg[j * gw + i] = heightAt(WORLD.minX + i * G, WORLD.minZ + j * G)
  const Hh = (i: number, j: number) => hg[Math.max(0, Math.min(gh - 1, j)) * gw + Math.max(0, Math.min(gw - 1, i))]
  const small = document.createElement('canvas')
  small.width = gw; small.height = gh
  const sx = small.getContext('2d')!
  const img = sx.createImageData(gw, gh)
  const ncol = new Map(NATIONS.map((n) => [n.id, hex(n.color)]))
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const wx = WORLD.minX + i * G, wz = WORLD.minZ + j * G
    const h = Hh(i, j)
    const stain = fbm(wx * 0.0012 + 9, wz * 0.0012 - 4)
    let r = 236 - stain * 30, g = 220 - stain * 36, b = 178 - stain * 42
    if (h < WATER_Y + 0.05 || lakeAt(wx, wz, 1)) {
      const deep = Math.min(1, Math.max(0, -h / 30))
      r = r * 0.62 + 110 * 0.38 - deep * 22; g = g * 0.62 + 164 * 0.38 - deep * 10; b = b * 0.62 + 170 * 0.38 + deep * 4
    } else {
      const nc = ncol.get(nationAt(wx, wz).id)!
      r = r * 0.84 + nc[0] * 0.16; g = g * 0.84 + nc[1] * 0.16; b = b * 0.84 + nc[2] * 0.16
      const dk = desertK(wx, wz), sk = snowK(wx, wz), swk = swampK(wx, wz), wk = wasteK(wx, wz)
      r += dk * 14; g += dk * 4; b -= dk * 20
      r += sk * 18; g += sk * 26; b += sk * 40
      r -= swk * 24; g -= swk * 10; b -= swk * 26
      r += wk * 4; g -= wk * 20; b += wk * 18
      const m = mountainAmt(wx, wz)
      if (m > 40) { const k = Math.min(1, (m - 40) / 180); r -= k * 34; g -= k * 40; b -= k * 40 }
      if (h > 230) { const k = Math.min(1, (h - 230) / 80); r += (250 - r) * k; g += (250 - g) * k; b += (250 - b) * k }
      const shade = Math.max(-0.22, Math.min(0.22, (-(Hh(i + 1, j) - Hh(i - 1, j)) - (Hh(i, j + 1) - Hh(i, j - 1))) * 0.006))
      r *= 1 + shade; g *= 1 + shade; b *= 1 + shade
      if (h < WATER_Y + 3) { r += 10; g += 8; b -= 6 } // 모래사장
    }
    const o = (j * gw + i) * 4
    img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255
  }
  sx.putImageData(img, 0, 0)
  x.imageSmoothingEnabled = true
  x.drawImage(small, 0, 0, gw * G * WS, gh * G * WS)

  // 2) 해안선과 호숫가: 높이가 물높이를 지나는 곳에 잉크 점
  x.fillStyle = 'rgba(58, 36, 18, 0.75)'
  for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
    const a = Hh(i, j) > WATER_Y, b2 = Hh(i + 1, j) > WATER_Y, c2 = Hh(i, j + 1) > WATER_Y
    if (a !== b2 || a !== c2) x.fillRect(i * G * WS - 1, j * G * WS - 1, 2.4, 2.4)
  }
  for (const l of LAKES) { x.beginPath(); x.ellipse(px(l.x), pz(l.z), l.r * WS * 0.92, l.r * WS * 0.8, 0, 0, 7); x.strokeStyle = 'rgba(58,36,18,0.35)'; x.lineWidth = 1; x.stroke() }

  // 강: 파란 잉크 선 (하류로 갈수록 굵게), 이름
  for (const r of RIVERS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      x.beginPath(); x.moveTo(px(r.pts[i][0]), pz(r.pts[i][1])); x.lineTo(px(r.pts[i + 1][0]), pz(r.pts[i + 1][1]))
      x.strokeStyle = 'rgba(52, 96, 140, 0.85)'; x.lineWidth = 1.2 + 2.2 * (i / (r.pts.length - 1)); x.lineCap = 'round'; x.stroke()
    }
    const m = r.pts[Math.floor(r.pts.length / 2)]
    x.save(); x.font = 'italic 10px serif'; x.fillStyle = 'rgba(40, 80, 130, 0.9)'; x.textAlign = 'left'; x.fillText(r.name, px(m[0]) + 6, pz(m[1])); x.restore()
  }
  for (const b of BRIDGES) { x.fillStyle = 'rgba(58,36,18,0.9)'; x.fillRect(px(b.x) - 2, pz(b.z) - 2, 4, 4) }
  // 바다 이름
  x.save(); x.font = 'italic 16px serif'; x.fillStyle = 'rgba(30, 60, 100, 0.55)'; x.textAlign = 'center'
  for (const [n, sx, sz] of [['서쪽 큰바다', -10000, -2500], ['북쪽 얼음바다', -200, -8900], ['동쪽 해', 9250, -2300], ['남쪽 청파해', 0, 2300], ['안쪽 바다', 4000, -4000]] as const) x.fillText(n, px(sx), pz(sz))
  x.restore()

  // 3) 산 봉우리 그림
  let seed = 3
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let k = 0; k < 2600; k++) {
    const wx = WORLD.minX + rand() * WW, wz = WORLD.minZ + rand() * WH
    const m = mountainAmt(wx, wz)
    if (m < 90 || heightAt(wx, wz) < 20) continue
    const X = px(wx), Z = pz(wz), s = 4 + Math.min(6, m / 60)
    x.beginPath(); x.moveTo(X - s, Z + s * 0.6); x.lineTo(X, Z - s); x.lineTo(X + s, Z + s * 0.6)
    x.fillStyle = snowK(wx, wz) > 0.4 || m > 260 ? 'rgba(246,244,236,0.9)' : 'rgba(176,150,112,0.85)'; x.fill()
    x.strokeStyle = 'rgba(58,36,18,0.7)'; x.lineWidth = 1; x.stroke()
    x.beginPath(); x.moveTo(X, Z - s); x.lineTo(X + s * 0.3, Z + s * 0.6); x.strokeStyle = 'rgba(58,36,18,0.35)'; x.stroke()
  }

  // 4) 나라 경계: 붉은 점선 (128m마다 옆 칸과 나라가 다르면 점)
  x.fillStyle = 'rgba(150, 30, 24, 0.55)'
  const NB = 64
  for (let wz = WORLD.minZ; wz < WORLD.maxZ; wz += NB) for (let wx = WORLD.minX; wx < WORLD.maxX; wx += NB) {
    if (heightAt(wx, wz) < WATER_Y) continue
    const a = nationAt(wx, wz).id
    if (a !== nationAt(wx + NB, wz).id || a !== nationAt(wx, wz + NB).id) x.fillRect(px(wx + NB / 2), pz(wz + NB / 2), 2.4, 2.4)
  }

  // 5) 길: 갈색 점선
  x.strokeStyle = 'rgba(110, 66, 30, 0.85)'; x.lineWidth = 1.6; x.setLineDash([5, 3])
  const sg = roadSegs()
  for (let i = 0; i < sg.length; i += 4) { x.beginPath(); x.moveTo(px(sg[i]), pz(sg[i + 1])); x.lineTo(px(sg[i + 2]), pz(sg[i + 3])); x.stroke() }
  x.setLineDash([])

  // 6) 이름난 곳 (작은 ✦)
  for (const l of LANDMARKS) { x.fillStyle = '#6a3a8a'; x.font = "11px serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✦', px(l.x), pz(l.z)) }

  // 7) 나라 이름 (큰 붉은 글씨)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  for (const n of NATIONS) {
    if (n.id === 'trade') continue
    x.font = `italic ${n.w > 1.2 ? 30 : 22}px 'Song Myung', 'Nanum Myeongjo', serif`
    x.fillStyle = 'rgba(120, 30, 24, 0.5)'
    x.fillText(n.name.split('').join(' '), px(n.x), pz(n.z) + (n.id === 'east' || n.id === 'west' ? 70 : 46))
  }
  cache = c
  return c
}

// 도시 그림 (큰 지도에서 크기에 맞춰 그려요)
export function drawTown(x: CanvasRenderingContext2D, t: CTown, X: number, Z: number, k: number) {
  x.save(); x.translate(X, Z)
  x.strokeStyle = INK; x.lineWidth = 1.2 * k
  const house = (dx: number, dz: number, s: number, roof: string) => {
    x.fillStyle = '#d8b88a'; x.fillRect(dx - 4 * s, dz - 2 * s, 8 * s, 6 * s); x.strokeRect(dx - 4 * s, dz - 2 * s, 8 * s, 6 * s)
    x.beginPath(); x.moveTo(dx - 5.5 * s, dz - 2 * s); x.lineTo(dx, dz - 7 * s); x.lineTo(dx + 5.5 * s, dz - 2 * s); x.closePath(); x.fillStyle = roof; x.fill(); x.stroke()
  }
  const roof = t.style === 'east' ? '#2c363a' : t.style === 'lake' ? '#3c5e9a' : t.style === 'snow' ? '#eef2f6' : t.style === 'desert' ? '#d8a840' : t.style === 'isle' ? '#2a9a9a' : t.style === 'march' ? '#3a3a40' : '#a8402e'
  if (t.kind === 'capital') {
    x.beginPath(); x.arc(0, 0, 13 * k, 0, 7); x.fillStyle = 'rgba(222,204,168,0.95)'; x.fill(); x.lineWidth = 2.2 * k; x.stroke()
    x.lineWidth = 1.2 * k; house(-5 * k, 3 * k, k, roof); house(6 * k, 4 * k, k, roof)
    x.fillStyle = '#c8b898'; x.fillRect(-2.5 * k, -10 * k, 5 * k, 11 * k); x.strokeRect(-2.5 * k, -10 * k, 5 * k, 11 * k)
    x.beginPath(); x.moveTo(-3.5 * k, -10 * k); x.lineTo(0, -15 * k); x.lineTo(3.5 * k, -10 * k); x.closePath(); x.fillStyle = roof; x.fill(); x.stroke()
    x.beginPath(); x.moveTo(0, -15 * k); x.lineTo(0, -20 * k); x.stroke(); x.fillStyle = '#b83a2a'; x.fillRect(0, -20 * k, 4 * k, 2.5 * k)
  } else if (t.kind === 'camp' || t.kind === 'fort') {
    x.beginPath(); x.moveTo(-6 * k, 4 * k); x.lineTo(0, -6 * k); x.lineTo(6 * k, 4 * k); x.closePath(); x.fillStyle = t.kind === 'fort' ? '#8a8478' : '#b89a6a'; x.fill(); x.stroke()
  } else {
    const n = t.kind === 'town' || t.kind === 'port' ? 3 : t.kind === 'village' || t.kind === 'sect' ? 2 : 1
    for (let i = 0; i < n; i++) house((i - (n - 1) / 2) * 7 * k, (i % 2) * 3 * k, k * 0.9, roof)
  }
  if (t.port) { x.beginPath(); x.moveTo(8 * k, 6 * k); x.lineTo(8 * k, -2 * k); x.stroke(); x.beginPath(); x.moveTo(8 * k, -1 * k); x.lineTo(12 * k, 2 * k); x.lineTo(8 * k, 4 * k); x.fillStyle = '#f2e8d0'; x.fill(); x.stroke() }
  x.restore()
}

/** 큰 지도·미니맵 위의 도시 이름 */
export function drawTownLabel(x: CanvasRenderingContext2D, t: CTown, X: number, Z: number, k: number) {
  const size = (t.kind === 'capital' ? 17 : t.kind === 'town' || t.kind === 'port' ? 13 : 11) * k
  x.font = `${size}px 'Song Myung', 'Nanum Myeongjo', serif`
  x.textAlign = 'center'; x.textBaseline = 'top'
  x.lineWidth = 4 * k; x.strokeStyle = 'rgba(244, 232, 200, 0.92)'; x.strokeText(t.name, X, Z + 14 * k)
  x.fillStyle = '#2c1c10'; x.fillText(t.name, X, Z + 14 * k)
}
export { CTOWNS }
