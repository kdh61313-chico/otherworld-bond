// 대륙 전체 양피지 지도: 32m마다 땅 높이를 재서 바탕을 칠하고, 길·나라 경계·도시·이름난 곳을 잉크로 그려요.
// 처음 한 번만 그리고 미니맵과 큰 지도가 같이 써요. 교역 도시 일대는 자세한 지도(mapart)를 위에 겹쳐요.
import { heightAt, fbm, WATER_Y } from '../world/terrain'
import { RIVERS, BRIDGES, roadDist } from '../world/continent'
import { PATHS } from '../world/terrain'
import { WORLD, NATIONS, CTOWNS, LANDMARKS, LAKES, nationAt, roadSegs, mountainAmt, desertK, snowK, swampK, wasteK, lakeAt, forestK, jungleK, type CTown } from '../world/continent'

export const WS = 0.125 // 1m = 0.125px (8m가 1픽셀)
export const WW = WORLD.maxX - WORLD.minX, WH = WORLD.maxZ - WORLD.minZ
const INK = '#3a2412'
let cache: HTMLCanvasElement | null = null

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]


const ncol = new Map(NATIONS.map((n) => [n.id, hex(n.color)]))
/** 지도 한 점의 색 (h: 높이, sx/sz: 경사 m/m) */
function landColor(wx: number, wz: number, h: number, sx: number, sz: number): [number, number, number] {
  const stain = fbm(wx * 0.0012 + 9, wz * 0.0012 - 4)
  let r = 236 - stain * 30, g = 220 - stain * 36, b = 178 - stain * 42
  if (h < WATER_Y + 0.05 || lakeAt(wx, wz, 1)) {
    const deep = Math.min(1, Math.max(0, -h / 30))
    return [r * 0.62 + 110 * 0.38 - deep * 22, g * 0.62 + 164 * 0.38 - deep * 10, b * 0.62 + 170 * 0.38 + deep * 4]
  }
  const nc = ncol.get(nationAt(wx, wz).id)!
  r = r * 0.84 + nc[0] * 0.16; g = g * 0.84 + nc[1] * 0.16; b = b * 0.84 + nc[2] * 0.16
  const dk = desertK(wx, wz), sk = snowK(wx, wz), swk = swampK(wx, wz), wk = wasteK(wx, wz)
  r += dk * 14; g += dk * 4; b -= dk * 20
  r += sk * 18; g += sk * 26; b += sk * 40
  r -= swk * 24; g -= swk * 10; b -= swk * 26
  r += wk * 4; g -= wk * 20; b += wk * 18
  const fk = Math.max(forestK(wx, wz), jungleK(wx, wz))
  r -= fk * 22; g -= fk * 6; b -= fk * 24
  const m = mountainAmt(wx, wz)
  if (m > 40) { const k = Math.min(1, (m - 40) / 180); r -= k * 34; g -= k * 40; b -= k * 40 }
  if (h > 230) { const k = Math.min(1, (h - 230) / 80); r += (250 - r) * k; g += (250 - g) * k; b += (250 - b) * k }
  const shade = Math.max(-0.22, Math.min(0.22, (-sx - sz) * 0.4))
  r *= 1 + shade; g *= 1 + shade; b *= 1 + shade
  if (h < WATER_Y + 3) { r += 10; g += 8; b -= 6 } // 모래사장
  return [r, g, b]
}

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
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const wx = WORLD.minX + i * G, wz = WORLD.minZ + j * G
    const [r, g, b] = landColor(wx, wz, Hh(i, j), (Hh(i + 1, j) - Hh(i - 1, j)) / (2 * G), (Hh(i, j + 1) - Hh(i, j - 1)) / (2 * G))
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

  // 4) 나라 경계: 칸마다 나라가 바뀌는 변의 가운데를 이어 매끈한 선으로 그려요
  drawBorders(x, WORLD.minX, WORLD.minZ, WORLD.maxX, WORLD.maxZ, 64, px, pz, 1)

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

/** 나라 경계선 (마칭 스퀘어): step 간격 격자에서 나라가 다른 변의 가운데를 이어요 */
export function drawBorders(x: CanvasRenderingContext2D, x0: number, z0: number, x1: number, z1: number, step: number, px: (v: number) => number, pz: (v: number) => number, k: number) {
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1
  const id = new Int16Array(nx * nz)
  const ids = new Map<string, number>()
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const wx = x0 + i * step, wz = z0 + j * step
    const h = heightAt(wx, wz)
    if (h < WATER_Y) { id[j * nx + i] = -1; continue }
    const n = nationAt(wx, wz).id
    let v = ids.get(n); if (v === undefined) ids.set(n, (v = ids.size)); id[j * nx + i] = v
  }
  const segs: number[] = []
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = id[j * nx + i], b = id[j * nx + i + 1], c = id[(j + 1) * nx + i + 1], d = id[(j + 1) * nx + i]
    if (a < 0 || b < 0 || c < 0 || d < 0) continue
    if (a === b && b === c && c === d) continue
    const wx = x0 + i * step, wz = z0 + j * step, hs = step / 2
    const mids: [number, number][] = []
    if (a !== b) mids.push([wx + hs, wz])
    if (b !== c) mids.push([wx + step, wz + hs])
    if (c !== d) mids.push([wx + hs, wz + step])
    if (d !== a) mids.push([wx, wz + hs])
    if (mids.length === 2) segs.push(mids[0][0], mids[0][1], mids[1][0], mids[1][1])
    else for (const m of mids) segs.push(m[0], m[1], wx + hs, wz + hs)
  }
  const stroke = (w: number, c: string) => {
    x.beginPath()
    for (let i = 0; i < segs.length; i += 4) { x.moveTo(px(segs[i]), pz(segs[i + 1])); x.lineTo(px(segs[i + 2]), pz(segs[i + 3])) }
    x.lineWidth = w; x.strokeStyle = c; x.lineCap = 'round'; x.stroke()
  }
  stroke(4.5 * k, 'rgba(240, 226, 190, 0.55)')
  stroke(2.2 * k, 'rgba(150, 30, 24, 0.75)')
}

// ───── 확대했을 때 쓰는 자세한 지도 조각 (512m 한 조각, 2m가 1픽셀) ─────
export const TILE = 512
const TS = 4 // 4m마다 높이를 재요
export class MapTiles {
  private done = new Map<string, HTMLCanvasElement>()
  private queue: [number, number][] = []
  private job: Generator<void, HTMLCanvasElement> | null = null
  private jobKey = ''
  get(tx: number, tz: number) {
    const k = tx + ',' + tz
    const c = this.done.get(k)
    if (c) return c
    if (this.jobKey !== k && !this.queue.some((q) => q[0] === tx && q[1] === tz)) this.queue.push([tx, tz])
    return null
  }
  /** 정해진 시간 안에서 조금씩 그려요 */
  pump(ms = 6) {
    const t0 = performance.now()
    while (performance.now() - t0 < ms) {
      if (!this.job) {
        const q = this.queue.pop()
        if (!q) return
        this.jobKey = q[0] + ',' + q[1]
        this.job = paintTile(q[0], q[1])
      }
      const r = this.job.next()
      if (r.done) {
        this.done.set(this.jobKey, r.value)
        if (this.done.size > 80) this.done.delete(this.done.keys().next().value!)
        this.job = null; this.jobKey = ''
      }
    }
  }
  /** 화면 밖으로 밀려난 오래된 요청은 버려요 */
  trim(keep: number) { if (this.queue.length > keep) this.queue.splice(0, this.queue.length - keep) }
}

function* paintTile(tx: number, tz: number): Generator<void, HTMLCanvasElement> {
  const ox = tx * TILE, oz = tz * TILE
  const n = TILE / TS + 3 // 가장자리 경사 계산용 한 칸씩 더
  const hg = new Float32Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) hg[j * n + i] = heightAt(ox + (i - 1) * TS, oz + (j - 1) * TS)
    if (j % 12 === 11) yield
  }
  const H = (i: number, j: number) => hg[Math.max(0, Math.min(n - 1, j + 1)) * n + Math.max(0, Math.min(n - 1, i + 1))]
  const m = TILE / TS
  const small = document.createElement('canvas'); small.width = m; small.height = m
  const sx = small.getContext('2d')!
  const img = sx.createImageData(m, m)
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const wx = ox + i * TS, wz = oz + j * TS
      const [r, g, b] = landColor(wx, wz, H(i, j), (H(i + 1, j) - H(i - 1, j)) / (2 * TS), (H(i, j + 1) - H(i, j - 1)) / (2 * TS))
      const o = (j * m + i) * 4
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255
    }
    if (j % 16 === 15) yield
  }
  sx.putImageData(img, 0, 0)
  const R = 256, k = R / TILE
  const c = document.createElement('canvas'); c.width = R; c.height = R
  const x = c.getContext('2d')!
  x.imageSmoothingEnabled = true
  x.drawImage(small, 0, 0, R, R)
  const px = (v: number) => (v - ox) * k, pz = (v: number) => (v - oz) * k
  // 해안선 잉크
  x.fillStyle = 'rgba(58, 36, 18, 0.6)'
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const a = H(i, j) > WATER_Y, b2 = H(i + 1, j) > WATER_Y, c2 = H(i, j + 1) > WATER_Y
    if (a !== b2 || a !== c2) x.fillRect(i * TS * k - 0.8, j * TS * k - 0.8, 1.6, 1.6)
  }
  yield
  // 숲과 산 그림 (작은 나무, 바위 봉우리)
  let seed = (tx * 7919 + tz * 104729) & 0x7fffffff || 1
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let k2 = 0; k2 < 260; k2++) {
    const wx = ox + rand() * TILE, wz = oz + rand() * TILE
    const h = heightAt(wx, wz)
    if (h < 1 || lakeAt(wx, wz, 1.05) || roadDist(wx, wz) < 10) continue
    const f = Math.max(forestK(wx, wz), jungleK(wx, wz)) - snowK(wx, wz) * 0.5 - desertK(wx, wz)
    const X = px(wx), Z = pz(wz)
    if (mountainAmt(wx, wz) > 110 && rand() < 0.5) {
      const s = 5 + rand() * 3
      x.beginPath(); x.moveTo(X - s, Z + s * 0.6); x.lineTo(X, Z - s); x.lineTo(X + s, Z + s * 0.6)
      x.fillStyle = h > 200 || snowK(wx, wz) > 0.4 ? 'rgba(246,244,236,0.9)' : 'rgba(176,150,112,0.85)'; x.fill()
      x.strokeStyle = 'rgba(58,36,18,0.7)'; x.lineWidth = 0.9; x.stroke()
    } else if (f > 0.25 && rand() < f + 0.2) {
      const s = 2.6 + rand() * 1.4
      x.fillStyle = 'rgba(70, 52, 30, 0.8)'; x.fillRect(X - 0.4, Z, 0.8, s * 0.8)
      x.beginPath(); x.arc(X, Z - s * 0.2, s, 0, 7); x.fillStyle = snowK(wx, wz) > 0.4 ? 'rgba(200,214,210,0.9)' : 'rgba(96, 128, 64, 0.85)'; x.fill()
      x.strokeStyle = 'rgba(58,36,18,0.55)'; x.lineWidth = 0.7; x.stroke()
    }
  }
  yield
  // 강
  for (const r of RIVERS) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1]
    if (Math.max(ax, bx) < ox - 60 || Math.min(ax, bx) > ox + TILE + 60 || Math.max(az, bz) < oz - 60 || Math.min(az, bz) > oz + TILE + 60) continue
    const w = r.w0 + (r.w1 - r.w0) * (i / (r.pts.length - 1))
    x.beginPath(); x.moveTo(px(ax), pz(az)); x.lineTo(px(bx), pz(bz))
    x.strokeStyle = 'rgba(52, 96, 140, 0.85)'; x.lineWidth = Math.max(2, w * k); x.lineCap = 'round'; x.stroke()
  }
  for (const b of BRIDGES) if (b.x > ox - 20 && b.x < ox + TILE + 20 && b.z > oz - 20 && b.z < oz + TILE + 20) {
    x.save(); x.translate(px(b.x), pz(b.z)); x.rotate(-b.ang); x.fillStyle = 'rgba(120,80,40,0.95)'; x.fillRect(-b.len * k / 2, -2, b.len * k, 4); x.restore()
  }
  // 길
  x.strokeStyle = 'rgba(110, 66, 30, 0.9)'; x.lineWidth = 2; x.setLineDash([5, 3])
  const sg = roadSegs()
  for (let i = 0; i < sg.length; i += 4) {
    if (Math.max(sg[i], sg[i + 2]) < ox - 20 || Math.min(sg[i], sg[i + 2]) > ox + TILE + 20 || Math.max(sg[i + 1], sg[i + 3]) < oz - 20 || Math.min(sg[i + 1], sg[i + 3]) > oz + TILE + 20) continue
    x.beginPath(); x.moveTo(px(sg[i]), pz(sg[i + 1])); x.lineTo(px(sg[i + 2]), pz(sg[i + 3])); x.stroke()
  }
  for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1]
    if (Math.max(a.x, b.x) < ox - 20 || Math.min(a.x, b.x) > ox + TILE + 20 || Math.max(a.y, b.y) < oz - 20 || Math.min(a.y, b.y) > oz + TILE + 20) continue
    x.beginPath(); x.moveTo(px(a.x), pz(a.y)); x.lineTo(px(b.x), pz(b.y)); x.stroke()
  }
  x.setLineDash([])
  yield
  drawBorders(x, ox - 16, oz - 16, ox + TILE + 16, oz + TILE + 16, 16, px, pz, 0.8)
  return c
}
