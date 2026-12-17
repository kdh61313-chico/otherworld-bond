// 지도 그림: 지형 높낮이에 그늘을 넣고, 숲·길·도시·장소 이름을 옛 지도처럼 그려요
import { BOUNDS, PLACES, PATHS, CITY_R, heightAt, fbm, RUNE_STONES } from '../world/terrain'

export const MAP_W = BOUNDS.maxX - BOUNDS.minX
export const MAP_H = BOUNDS.maxZ - BOUNDS.minZ

export const MAP_LABELS: { name: string; x: number; z: number; big?: boolean; locked?: boolean }[] = [
  { name: '교역 도시', x: 0, z: -CITY_R - 10, big: true },
  { name: '서쪽 초소', x: PLACES.watch.x, z: PLACES.watch.y - 16 },
  { name: '늑대 언덕', x: PLACES.wolves.x, z: PLACES.wolves.y - 10 },
  { name: '고대 유적', x: PLACES.portal.x, z: PLACES.portal.y - 20 },
  { name: '바위 굴', x: PLACES.den.x, z: PLACES.den.y - 16 },
  { name: '국경 마을 하젤', x: PLACES.border.x, z: PLACES.border.y - 34 },
  { name: '용의 무덤', x: PLACES.dragon.x, z: PLACES.dragon.y - 30 },
  { name: '옛 전장 묘지', x: PLACES.grave.x, z: PLACES.grave.y + 22 },
  { name: '설산 기슭', x: PLACES.yeti.x + 30, z: PLACES.yeti.y - 8 },
  { name: '서쪽 들판', x: -235, z: 5, big: true },
  { name: '동쪽 제국 ▸', x: 88, z: -14, locked: true },
]

let cache: HTMLCanvasElement | null = null

// 한 번 그려 두고 미니맵과 큰 지도가 같이 써요 (1m = 2px)
export function paintMap(): HTMLCanvasElement {
  if (cache) return cache
  const S = 2
  const W = Math.round(MAP_W * S), H = Math.round(MAP_H * S)
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')!
  const px = (v: number) => (v - BOUNDS.minX) * S
  const pz = (v: number) => (v - BOUNDS.minZ) * S

  // 1) 지형: 1m 격자로 높이를 한 번만 재고, 높이로 색, 북서쪽 빛으로 그늘
  const gw = Math.round(MAP_W), gh = Math.round(MAP_H)
  const hg = new Float32Array(gw * gh)
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) hg[j * gw + i] = heightAt(BOUNDS.minX + i, BOUNDS.minZ + j)
  const H_ = (i: number, j: number) => hg[Math.max(0, Math.min(gh - 1, j)) * gw + Math.max(0, Math.min(gw - 1, i))]
  const small = document.createElement('canvas')
  small.width = gw; small.height = gh
  const sx = small.getContext('2d')!
  const img = sx.createImageData(gw, gh)
  for (let j = 0; j < gh; j++) {
    const wz = BOUNDS.minZ + j
    for (let i = 0; i < gw; i++) {
      const wx = BOUNDS.minX + i
      const h = H_(i, j)
      const shade = Math.max(-0.35, Math.min(0.35, (-(H_(i + 1, j) - H_(i - 1, j)) - (H_(i, j + 1) - H_(i, j - 1))) * 0.09))
      const forest = fbm(wx * 0.02 + 3, wz * 0.02)
      let r: number, g: number, b: number
      if (h > 14) { const t = Math.min(1, (h - 14) / 14); r = 190 + t * 20; g = 176 + t * 10; b = 150 + t * 20 }
      else if (forest > 0.5) { r = 150; g = 168; b = 112 }
      else { r = 186; g = 192; b = 140 }
      const n = (fbm(wx * 0.3, wz * 0.3) - 0.5) * 14
      const k = 1 + shade
      const o = (j * gw + i) * 4
      img.data[o] = Math.min(255, (r + n) * k)
      img.data[o + 1] = Math.min(255, (g + n) * k)
      img.data[o + 2] = Math.min(255, (b + n * 0.6) * k)
      img.data[o + 3] = 255
    }
  }
  sx.putImageData(img, 0, 0)
  x.imageSmoothingEnabled = true
  x.drawImage(small, 0, 0, W, H)

  // 2) 등고선 느낌의 테두리 그늘 (가장자리가 어둡게)
  const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72)
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(70,45,20,0.45)')
  x.fillStyle = vg; x.fillRect(0, 0, W, H)

  // 3) 숲: 작은 나무 표시
  let seed = 3
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  x.fillStyle = 'rgba(60, 82, 46, 0.55)'
  for (let k = 0; k < 2600; k++) {
    const wx = BOUNDS.minX + rand() * MAP_W, wz = BOUNDS.minZ + rand() * MAP_H
    if (fbm(wx * 0.02 + 3, wz * 0.02) < 0.52 || Math.hypot(wx, wz) < CITY_R + 8) continue
    const X = px(wx), Z = pz(wz)
    x.beginPath(); x.moveTo(X, Z - 5); x.lineTo(X + 3.2, Z + 2); x.lineTo(X - 3.2, Z + 2); x.closePath(); x.fill()
  }

  // 4) 길: 흙색 굵은 선 위에 점선
  x.lineCap = 'round'; x.lineJoin = 'round'
  for (const p of PATHS) {
    x.beginPath(); p.forEach((v, i) => (i ? x.lineTo(px(v.x), pz(v.y)) : x.moveTo(px(v.x), pz(v.y))))
    x.strokeStyle = 'rgba(120, 84, 46, 0.55)'; x.lineWidth = 9; x.setLineDash([]); x.stroke()
    x.strokeStyle = 'rgba(236, 214, 170, 0.9)'; x.lineWidth = 3; x.setLineDash([10, 7]); x.stroke()
  }
  x.setLineDash([])

  // 5) 교역 도시: 성벽과 집 블록
  x.fillStyle = 'rgba(214, 204, 186, 0.95)'
  x.beginPath(); x.arc(px(0), pz(0), (CITY_R + 3) * S, 0, Math.PI * 2); x.fill()
  x.strokeStyle = '#6a5038'; x.lineWidth = 4; x.stroke()
  x.fillStyle = '#9a6a4a'
  for (const [ring, from, to, st] of [[26, 24, 156, 22], [26, 204, 336, 22], [45, 16, 164, 13], [45, 196, 344, 13]]) {
    for (let d = from; d <= to; d += st) {
      if (ring === 45 && (Math.abs(d - 90) < 7 || Math.abs(d - 270) < 7)) continue
      const a = (d * Math.PI) / 180
      x.save(); x.translate(px(Math.cos(a) * ring), pz(Math.sin(a) * ring)); x.rotate(a)
      x.fillRect(-5 * S, -4 * S, 10 * S, 8 * S); x.restore()
    }
  }
  x.fillStyle = '#5a8ab0'; x.beginPath(); x.arc(px(0), pz(0), 5 * S, 0, Math.PI * 2); x.fill()

  // 6) 장소 표시
  const icon = (v: { x: number; y: number }, kind: 'ruin' | 'cave' | 'camp' | 'village' | 'dragon' | 'grave' | 'rune') => {
    const X = px(v.x), Z = pz(v.y)
    x.save(); x.translate(X, Z)
    x.strokeStyle = '#3a2614'; x.lineWidth = 2.5
    if (kind === 'ruin') { x.fillStyle = '#8c7aa8'; for (const dx of [-12, -4, 4, 12]) x.fillRect(dx - 2, -14, 4, 22); x.strokeRect(-15, -16, 30, 26) }
    if (kind === 'cave') { x.fillStyle = '#3c3430'; x.beginPath(); x.arc(0, 4, 13, Math.PI, 0); x.closePath(); x.fill() }
    if (kind === 'camp') { x.fillStyle = '#2a5cb0'; x.beginPath(); x.moveTo(-10, 8); x.lineTo(0, -10); x.lineTo(10, 8); x.closePath(); x.fill(); x.stroke() }
    if (kind === 'village') { x.fillStyle = '#9a6a4a'; for (const [dx, dz] of [[-12, -6], [10, -8], [-6, 10], [12, 8]]) x.fillRect(dx - 5, dz - 4, 10, 8); x.beginPath(); x.arc(0, 0, 3, 0, 7); x.fill() }
    if (kind === 'grave') { x.fillStyle = '#6a6058'; for (const [dx, dz] of [[-10, -4], [0, -6], [10, -4], [-5, 7], [6, 7]]) { x.fillRect(dx - 1.5, dz - 6, 3, 10); x.fillRect(dx - 4, dz - 3, 8, 2.5) } }
    if (kind === 'rune') { x.fillStyle = '#5c564e'; x.beginPath(); x.moveTo(-5, 9); x.lineTo(-4, -9); x.lineTo(0, -12); x.lineTo(4, -9); x.lineTo(5, 9); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#e0b860'; x.fillRect(-1, -6, 2, 9) }
    if (kind === 'dragon') { x.fillStyle = '#7a6a5a'; x.beginPath(); x.ellipse(0, 0, 16, 9, 0.4, 0, 7); x.fill(); x.stroke() }
    x.restore()
  }
  icon(PLACES.portal, 'ruin'); icon(PLACES.den, 'cave'); icon(PLACES.watch, 'camp'); icon(PLACES.border, 'village'); icon(PLACES.dragon, 'dragon'); icon(PLACES.grave, 'grave')
  for (const r of RUNE_STONES) icon(r, 'rune')

  // 7) 이름: 붓글씨 느낌 글자 (글자 테두리를 밝게)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  for (const l of MAP_LABELS) {
    x.font = `${l.big ? 30 : 21}px 'Song Myung', 'Nanum Myeongjo', serif`
    x.lineWidth = 5; x.strokeStyle = 'rgba(246, 236, 210, 0.85)'
    x.strokeText(l.name, px(l.x), pz(l.z))
    x.fillStyle = l.locked ? '#7a6a5a' : '#2c1c10'
    x.fillText(l.name, px(l.x), pz(l.z))
  }
  // 8) 나침반 장미
  x.save(); x.translate(W - 70, 70)
  x.fillStyle = '#5a3a1c'
  x.beginPath(); x.moveTo(0, -42); x.lineTo(8, 0); x.lineTo(0, 42); x.lineTo(-8, 0); x.closePath(); x.fill()
  x.beginPath(); x.moveTo(-42, 0); x.lineTo(0, 7); x.lineTo(42, 0); x.lineTo(0, -7); x.closePath(); x.globalAlpha = 0.6; x.fill(); x.globalAlpha = 1
  x.font = "20px 'Song Myung', serif"; x.fillText('北', 0, -56)
  x.restore()
  cache = c
  return c
}

// 지도를 다시 그리게 (글씨체를 늦게 불러왔을 때)
export function resetMapCache() { cache = null }
