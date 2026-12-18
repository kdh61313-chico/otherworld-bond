// 지도 그림: 옛 RPG 양피지 지도처럼 손으로 그린 느낌으로 그려요
// (산은 봉우리 그림, 숲은 나무 그림, 바다는 물결무늬, 길은 점선, 국경은 붉은 점선)
import { BOUNDS, PLACES, PATHS, CITY_R, WALL_R, KINGDOM_X, heightAt, fbm, RUNE_STONES, coastZ, seaD } from '../world/terrain'

export const MAP_W = BOUNDS.maxX - BOUNDS.minX
export const MAP_H = BOUNDS.maxZ - BOUNDS.minZ

type Label = { name: string; x: number; z: number; big?: boolean; locked?: boolean; region?: boolean; sea?: boolean }
export const MAP_LABELS: Label[] = [
  { name: '교역 도시', x: 0, z: -WALL_R - 12, big: true },
  { name: '서쪽 왕국', x: -300, z: -150, region: true },
  { name: '남쪽 바다', x: 40, z: 215, region: true, sea: true },
  { name: '국경 관문', x: PLACES.bgate.x, z: PLACES.bgate.y - 42 },
  { name: '기사단 초소', x: PLACES.watch.x, z: PLACES.watch.y - 22 },
  { name: '늑대 언덕', x: PLACES.wolves.x, z: PLACES.wolves.y - 12 },
  { name: '고대 유적', x: PLACES.portal.x, z: PLACES.portal.y - 22 },
  { name: '바위 굴', x: PLACES.den.x, z: PLACES.den.y - 18 },
  { name: '국경 마을 하젤', x: PLACES.border.x, z: PLACES.border.y - 34 },
  { name: '용의 무덤', x: PLACES.dragon.x, z: PLACES.dragon.y - 30 },
  { name: '옛 전장 묘지', x: PLACES.grave.x, z: PLACES.grave.y + 24 },
  { name: '숲속 제단', x: PLACES.altar.x, z: PLACES.altar.y + 15 },
  { name: '설산 기슭', x: PLACES.yeti.x + 36, z: PLACES.yeti.y + 16 },
  { name: '고요한 숲', x: PLACES.forest.x, z: PLACES.forest.y - 44, big: true },
  { name: '어부 오두막', x: PLACES.hut.x + 6, z: PLACES.hut.y - 13 },
  { name: '밀수꾼 야영지', x: PLACES.camp.x - 10, z: PLACES.camp.y - 14 },
  { name: '검은 돛 은신처', x: PLACES.cove.x - 4, z: PLACES.cove.y + 30 },
  { name: '등대', x: 98, z: 140 },
  { name: '서쪽 들판', x: -105, z: -95, big: true },
  { name: '동쪽 제국', x: 440, z: -120, region: true },
  { name: '동쪽 제국 관문', x: PLACES.egate.x, z: PLACES.egate.y - 26 },
  { name: '청하성', x: PLACES.cheongha.x, z: PLACES.cheongha.y - 70, big: true },
  { name: '밀밭 마을 오르솔', x: PLACES.orsol.x, z: PLACES.orsol.y - 30 },
  { name: '바람언덕 마을', x: PLACES.windmere.x, z: PLACES.windmere.y - 30 },
  { name: '갈매기 포구', x: PLACES.gull.x, z: PLACES.gull.y - 22 },
  { name: '산골 마을 서리재', x: PLACES.frost.x, z: PLACES.frost.y + 28 },
  { name: '북쪽 산맥', x: -40, z: -400, region: true },
  { name: '안개 숲', x: PLACES.elf.x + 70, z: PLACES.elf.y + 40, big: true },
]
const REALM_LABELS: Record<string, Label> = {
  elf: { name: '실바레아', x: PLACES.elf.x, z: PLACES.elf.y - 58, big: true },
  dwarf: { name: '카락 둠바르', x: PLACES.dwarf.x, z: PLACES.dwarf.y - 52, big: true },
  beast: { name: '아르간', x: PLACES.beast.x, z: PLACES.beast.y - 52, big: true },
  mer: { name: '코랄리스', x: PLACES.mer.x, z: PLACES.mer.y + 34, big: true },
}
let realmsShown = ''
/** 찾은 숨겨진 왕국만 지도에 그려요 */
export function setMapRealms(ids: string[]) { const k = ids.slice().sort().join(','); if (k !== realmsShown) { realmsShown = k; cache = null } }

let cache: HTMLCanvasElement | null = null

const INK = '#3a2412'
const INK_SOFT = 'rgba(58, 36, 18, 0.55)'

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
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  // 1) 양피지 바탕: 얼룩진 종이 + 바다는 옅은 청록 물감
  const gw = Math.round(MAP_W), gh = Math.round(MAP_H)
  const small = document.createElement('canvas')
  small.width = gw; small.height = gh
  const sx = small.getContext('2d')!
  const img = sx.createImageData(gw, gh)
  const hg = new Float32Array(gw * gh)
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) hg[j * gw + i] = heightAt(BOUNDS.minX + i, BOUNDS.minZ + j)
  const Hh = (i: number, j: number) => hg[Math.max(0, Math.min(gh - 1, j)) * gw + Math.max(0, Math.min(gw - 1, i))]
  for (let j = 0; j < gh; j++) {
    const wz = BOUNDS.minZ + j
    for (let i = 0; i < gw; i++) {
      const wx = BOUNDS.minX + i
      const stain = fbm(wx * 0.012 + 9, wz * 0.012 - 4)
      const grain = (fbm(wx * 0.4, wz * 0.4) - 0.5) * 10
      let r = 236 - stain * 34 + grain, g = 220 - stain * 40 + grain, b = 178 - stain * 46 + grain * 0.7
      const sd = seaD(wx, wz)
      if (sd > 0) {
        // 바다: 해안 가까이는 진하게, 멀어질수록 옅게
        const t = Math.max(0.35, 1 - sd / 160)
        r = r * (1 - 0.32 * t) + 120 * 0.32 * t; g = g * (1 - 0.3 * t) + 168 * 0.3 * t; b = b * (1 - 0.34 * t) + 170 * 0.34 * t
      } else {
        const h = Hh(i, j)
        // 언덕 그늘 (아주 옅게)
        const shade = Math.max(-0.12, Math.min(0.12, (-(Hh(i + 1, j) - Hh(i - 1, j)) - (Hh(i, j + 1) - Hh(i, j - 1))) * 0.03))
        const forest = fbm(wx * 0.02 + 3, wz * 0.02) > 0.5 || Math.hypot(wx - PLACES.forest.x, wz - PLACES.forest.y) < 70
        if (forest) { r -= 22; g -= 8; b -= 30 }
        if (h > 16) { r += 6; g += 2; b += 4 }
        if (sd > -10) { r += 6; g += 4; b -= 6 } // 모래사장
        r *= 1 + shade; g *= 1 + shade; b *= 1 + shade
      }
      const o = (j * gw + i) * 4
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255
    }
  }
  sx.putImageData(img, 0, 0)
  x.imageSmoothingEnabled = true
  x.drawImage(small, 0, 0, W, H)

  // 2) 해안선: 굵은 잉크선 + 바다 쪽으로 겹겹이 옅은 선
  const coast = (off: number) => {
    x.beginPath()
    for (let wx = BOUNDS.minX; wx <= BOUNDS.maxX; wx += 2) {
      const X = px(wx), Z = pz(coastZ(wx) + off)
      wx === BOUNDS.minX ? x.moveTo(X, Z) : x.lineTo(X, Z)
    }
  }
  for (const [off, a, lw] of [[3, 0.35, 1.6], [7, 0.22, 1.4], [12, 0.13, 1.2], [18, 0.07, 1]] as const) { coast(off); x.strokeStyle = `rgba(40,70,80,${a})`; x.lineWidth = lw; x.stroke() }
  coast(0); x.strokeStyle = INK; x.lineWidth = 3; x.stroke()

  // 3) 물결무늬
  x.strokeStyle = 'rgba(40, 80, 90, 0.38)'; x.lineWidth = 1.6
  for (let k = 0; k < 160; k++) {
    const wx = BOUNDS.minX + rand() * MAP_W, wz = BOUNDS.minZ + rand() * MAP_H
    if (seaD(wx, wz) < 14) continue
    const X = px(wx), Z = pz(wz)
    x.beginPath(); x.moveTo(X - 9, Z); x.quadraticCurveTo(X - 4.5, Z - 5, X, Z); x.quadraticCurveTo(X + 4.5, Z + 5, X + 9, Z); x.stroke()
  }

  // 4) 산: 봉우리 그림 (높은 곳에 듬성듬성)
  const peaks: [number, number, number][] = []
  for (let wz = BOUNDS.minZ + 6; wz < BOUNDS.maxZ; wz += 11) for (let wx = BOUNDS.minX + 6; wx < BOUNDS.maxX; wx += 11) {
    const jx = wx + (rand() - 0.5) * 8, jz = wz + (rand() - 0.5) * 8
    const h = heightAt(jx, jz)
    if (h > 15 && seaD(jx, jz) < -6 && Math.hypot(jx, jz) > WALL_R + 10) peaks.push([jx, jz, h])
  }
  peaks.sort((a, b) => a[1] - b[1])
  for (const [wx, wz, h] of peaks) {
    const X = px(wx), Z = pz(wz), s = Math.min(1.6, 0.8 + (h - 15) / 20)
    const w = 13 * s, hh = 15 * s
    x.beginPath(); x.moveTo(X - w, Z + 4); x.lineTo(X - w * 0.1, Z - hh); x.lineTo(X + w, Z + 4); x.closePath()
    x.fillStyle = 'rgba(238, 224, 190, 0.92)'; x.fill()
    x.beginPath(); x.moveTo(X - w * 0.1, Z - hh); x.lineTo(X + w, Z + 4); x.lineTo(X + w * 0.15, Z + 4); x.closePath()
    x.fillStyle = 'rgba(120, 88, 54, 0.35)'; x.fill()
    x.beginPath(); x.moveTo(X - w, Z + 4); x.lineTo(X - w * 0.1, Z - hh); x.lineTo(X + w, Z + 4)
    x.strokeStyle = INK; x.lineWidth = 1.8; x.stroke()
    if (h > 26) { x.beginPath(); x.moveTo(X - w * 0.34, Z - hh * 0.55); x.lineTo(X - w * 0.1, Z - hh); x.lineTo(X + w * 0.28, Z - hh * 0.6); x.fillStyle = 'rgba(255,255,255,0.85)'; x.fill() }
  }

  // 5) 숲: 동그란 나무 그림
  const tree = (X: number, Z: number, s: number) => {
    x.beginPath(); x.moveTo(X, Z + 3 * s); x.lineTo(X, Z + 7 * s); x.strokeStyle = INK; x.lineWidth = 1.3; x.stroke()
    x.beginPath(); x.arc(X, Z, 4.6 * s, 0, Math.PI * 2)
    x.fillStyle = 'rgba(96, 120, 70, 0.85)'; x.fill(); x.lineWidth = 1.3; x.stroke()
    x.beginPath(); x.arc(X + 1.4 * s, Z + 1.2 * s, 2.6 * s, 0, Math.PI * 2); x.fillStyle = 'rgba(60, 80, 44, 0.5)'; x.fill()
  }
  const trees: [number, number][] = []
  for (let k = 0; k < 4200; k++) {
    const wx = BOUNDS.minX + rand() * MAP_W, wz = BOUNDS.minZ + rand() * MAP_H
    const dense = Math.hypot(wx - PLACES.forest.x, wz - PLACES.forest.y) < 66
    if (!dense && fbm(wx * 0.02 + 3, wz * 0.02) < 0.53) continue
    if (Math.hypot(wx, wz) < WALL_R + 8 || seaD(wx, wz) > -8 || heightAt(wx, wz) > 15) continue
    if (!dense && rand() < 0.45) continue
    trees.push([wx, wz])
  }
  trees.sort((a, b) => a[1] - b[1])
  for (const [wx, wz] of trees) tree(px(wx), pz(wz), 0.9 + rand() * 0.4)

  // 6) 길: 갈색 점선
  x.lineCap = 'round'; x.lineJoin = 'round'
  for (const p of PATHS) {
    x.beginPath(); p.forEach((v, i) => (i ? x.lineTo(px(v.x), pz(v.y)) : x.moveTo(px(v.x), pz(v.y))))
    x.strokeStyle = 'rgba(236, 220, 186, 0.85)'; x.lineWidth = 7; x.setLineDash([]); x.stroke()
    x.strokeStyle = 'rgba(110, 66, 30, 0.9)'; x.lineWidth = 2.4; x.setLineDash([9, 6]); x.stroke()
  }
  x.setLineDash([])

  // 7) 서쪽 왕국 국경: 붉은 점선
  x.beginPath(); x.moveTo(px(KINGDOM_X), pz(BOUNDS.minZ)); x.lineTo(px(KINGDOM_X), pz(coastZ(KINGDOM_X)))
  x.strokeStyle = 'rgba(150, 30, 24, 0.75)'; x.lineWidth = 3; x.setLineDash([3, 6, 14, 6]); x.stroke(); x.setLineDash([])

  // 8) 교역 도시: 성벽, 탑, 격자 거리, 광장, 잔교
  const cx = px(0), cz = pz(0), R = WALL_R * S
  x.save()
  x.beginPath(); x.arc(cx, cz, R, 0, Math.PI * 2); x.closePath()
  x.save(); x.clip()
  x.fillStyle = 'rgba(222, 204, 168, 0.96)'; x.fillRect(cx - R, cz - R, R * 2, pz(coastZ(0)) - (cz - R))
  x.fillStyle = 'rgba(160, 96, 62, 0.85)'
  for (let gz = -CITY_R; gz < 52; gz += 9) for (let gx = -CITY_R; gx < CITY_R; gx += 9) {
    const r = Math.hypot(gx + 4, gz + 4)
    if (r < 24 || r > CITY_R - 6) continue
    if ([-72, -38, 0, 38, 72].some((s) => Math.abs(gx + 4 - s) < 6) || [-72, -38, 0, 32].some((s) => Math.abs(gz + 4 - s) < 6)) continue
    if (rand() < 0.2) continue
    x.fillRect(px(gx + 1), pz(gz + 1), 7 * S, 7 * S)
  }
  x.strokeStyle = 'rgba(246, 234, 206, 0.95)'; x.lineWidth = 6
  for (const s of [-72, -38, 0, 38, 72]) { x.beginPath(); x.moveTo(px(s), pz(-CITY_R)); x.lineTo(px(s), pz(56)); x.stroke() }
  for (const s of [-72, -38, 0, 32, 56]) { x.beginPath(); x.moveTo(px(-CITY_R), pz(s)); x.lineTo(px(CITY_R), pz(s)); x.stroke() }
  x.restore()
  // 바다에 잠긴 쪽 성벽은 그리지 않아요
  x.strokeStyle = INK; x.lineWidth = 4
  x.beginPath(); x.arc(cx, cz, R, Math.PI * 0.86, Math.PI * 2.14); x.stroke()
  for (let d = 0; d < 360; d += 30) {
    const a = (d * Math.PI) / 180, wx = Math.cos(a) * WALL_R, wz = Math.sin(a) * WALL_R
    if (seaD(wx, wz) > -3) continue
    x.beginPath(); x.arc(px(wx), pz(wz), 5, 0, Math.PI * 2); x.fillStyle = '#b8a688'; x.fill(); x.lineWidth = 2; x.stroke()
  }
  x.beginPath(); x.arc(cx, cz, 20 * S, 0, Math.PI * 2); x.fillStyle = 'rgba(240, 228, 200, 1)'; x.fill(); x.strokeStyle = INK_SOFT; x.lineWidth = 1.5; x.stroke()
  x.beginPath(); x.arc(cx, cz, 5 * S, 0, Math.PI * 2); x.fillStyle = '#6a9ab0'; x.fill(); x.strokeStyle = INK; x.stroke()
  x.fillStyle = '#8a6a44'; x.strokeStyle = INK; x.lineWidth = 1.5
  for (const p of [-58, -22, 22, 58]) { x.fillRect(px(p - 3), pz(59), 6 * S, 37 * S); x.strokeRect(px(p - 3), pz(59), 6 * S, 37 * S) }
  const ship = (wx: number, wz: number, s: number) => {
    const X = px(wx), Z = pz(wz)
    x.beginPath(); x.moveTo(X - 12 * s, Z); x.quadraticCurveTo(X, Z + 9 * s, X + 12 * s, Z); x.closePath(); x.fillStyle = '#6a4a2a'; x.fill(); x.stroke()
    x.beginPath(); x.moveTo(X, Z - 1); x.lineTo(X, Z - 18 * s); x.stroke()
    x.beginPath(); x.moveTo(X + 1, Z - 17 * s); x.quadraticCurveTo(X + 10 * s, Z - 10 * s, X + 1, Z - 3 * s); x.closePath(); x.fillStyle = '#f2e8d0'; x.fill(); x.stroke()
  }
  ship(-40, 80, 1.1); ship(40, 80, 1.1); ship(-75, 100, 0.8); ship(85, 92, 0.8)
  x.restore()

  // 9) 장소 그림
  const icon = (v: { x: number; y: number }, kind: string) => {
    x.save(); x.translate(px(v.x), pz(v.y))
    x.strokeStyle = INK; x.lineWidth = 2
    const house = (dx: number, dz: number, s = 1) => {
      x.fillStyle = '#c89a6a'; x.fillRect(dx - 5 * s, dz - 3 * s, 10 * s, 8 * s); x.strokeRect(dx - 5 * s, dz - 3 * s, 10 * s, 8 * s)
      x.beginPath(); x.moveTo(dx - 7 * s, dz - 3 * s); x.lineTo(dx, dz - 10 * s); x.lineTo(dx + 7 * s, dz - 3 * s); x.closePath(); x.fillStyle = '#8a3a2a'; x.fill(); x.stroke()
    }
    const tent = (dx: number, dz: number, col: string) => { x.beginPath(); x.moveTo(dx - 8, dz + 6); x.lineTo(dx, dz - 9); x.lineTo(dx + 8, dz + 6); x.closePath(); x.fillStyle = col; x.fill(); x.stroke() }
    const flag = (dx: number, dz: number, col: string) => { x.beginPath(); x.moveTo(dx, dz); x.lineTo(dx, dz - 20); x.stroke(); x.beginPath(); x.moveTo(dx, dz - 20); x.lineTo(dx + 11, dz - 16); x.lineTo(dx, dz - 12); x.closePath(); x.fillStyle = col; x.fill(); x.stroke() }
    if (kind === 'ruin') { x.fillStyle = '#b8a8c8'; for (const dx of [-12, -4, 4, 12]) { x.fillRect(dx - 2.5, -14 + Math.abs(dx) * 0.3, 5, 22 - Math.abs(dx) * 0.3); x.strokeRect(dx - 2.5, -14 + Math.abs(dx) * 0.3, 5, 22 - Math.abs(dx) * 0.3) } x.beginPath(); x.ellipse(0, -3, 6, 9, 0, 0, 7); x.fillStyle = 'rgba(150, 80, 220, 0.6)'; x.fill() }
    if (kind === 'cave') { x.fillStyle = '#7a6a5a'; x.beginPath(); x.moveTo(-18, 8); x.lineTo(-8, -12); x.lineTo(6, -14); x.lineTo(18, 8); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#1c1410'; x.beginPath(); x.arc(0, 8, 7, Math.PI, 0); x.fill() }
    if (kind === 'watch') { tent(-9, 2, '#3a64b8'); tent(8, 4, '#e8e0cc'); flag(0, -6, '#3a64b8') }
    if (kind === 'bgate') { x.fillStyle = '#b8a688'; x.fillRect(-14, -12, 8, 20); x.strokeRect(-14, -12, 8, 20); x.fillRect(6, -12, 8, 20); x.strokeRect(6, -12, 8, 20); x.beginPath(); x.moveTo(-6, -6); x.lineTo(6, -6); x.stroke(); flag(-10, -12, '#3a64b8') }
    if (kind === 'village') { house(-12, -4); house(10, -6); house(-4, 10); house(14, 9) }
    if (kind === 'grave') { x.fillStyle = '#9a9088'; for (const [dx, dz] of [[-10, -4], [0, -6], [10, -4], [-5, 7], [6, 7]]) { x.fillRect(dx - 1.5, dz - 7, 3, 11); x.fillRect(dx - 4, dz - 4, 8, 2.5) } }
    if (kind === 'rune') { x.fillStyle = '#8c857a'; x.beginPath(); x.moveTo(-5, 9); x.lineTo(-4, -9); x.lineTo(0, -12); x.lineTo(4, -9); x.lineTo(5, 9); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#d0a040'; x.fillRect(-1, -6, 2, 9) }
    if (kind === 'dragon') { x.fillStyle = '#a89888'; x.beginPath(); x.ellipse(0, 0, 18, 10, 0.4, 0, 7); x.fill(); x.stroke(); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-10 + i * 5, -6 + i); x.lineTo(-12 + i * 5, -14 + i); x.stroke() } }
    if (kind === 'hut') house(0, 0, 1.1)
    if (kind === 'camp') { tent(-8, 0, '#3a3430'); tent(8, 2, '#4a3a30'); x.beginPath(); x.arc(0, 10, 3, 0, 7); x.fillStyle = '#e07a30'; x.fill() }
    if (kind === 'cove') { x.fillStyle = '#8a7a6a'; x.beginPath(); x.arc(0, 0, 16, Math.PI * 1.05, Math.PI * 1.95); x.lineTo(0, 0); x.closePath(); x.fill(); x.stroke(); flag(4, 4, '#1a1a1a'); x.fillStyle = '#f2ead6'; x.beginPath(); x.arc(9, -13, 2, 0, 7); x.fill() }
    if (kind === 'light') { x.fillStyle = '#f2e8d0'; x.beginPath(); x.moveTo(-4, 10); x.lineTo(-2.6, -12); x.lineTo(2.6, -12); x.lineTo(4, 10); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#b83a2a'; x.fillRect(-3.2, -4, 6.4, 3); x.fillRect(-3.6, 3, 7.2, 3); x.beginPath(); x.arc(0, -15, 3.5, 0, 7); x.fillStyle = '#ffd060'; x.fill(); x.stroke() }
    if (kind === 'pagoda') { for (let i = 0; i < 3; i++) { const w = 22 - i * 6, y = 6 - i * 9; x.fillStyle = '#b83a2a'; x.fillRect(-w / 2 + 3, y - 6, w - 6, 7); x.strokeRect(-w / 2 + 3, y - 6, w - 6, 7); x.beginPath(); x.moveTo(-w / 2 - 3, y - 6); x.quadraticCurveTo(0, y - 12, w / 2 + 3, y - 6); x.fillStyle = '#2a3a3a'; x.fill(); x.stroke() } }
    if (kind === 'realm_elf') { x.fillStyle = '#4a7a4a'; x.beginPath(); x.arc(0, -10, 16, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#6a4a2a'; x.fillRect(-3, 0, 6, 14); x.strokeRect(-3, 0, 6, 14); x.fillStyle = '#bfefff'; for (const [a, b] of [[-7, -12], [6, -6], [2, -18]]) { x.beginPath(); x.arc(a, b, 2, 0, 7); x.fill() } }
    if (kind === 'realm_dwarf') { x.fillStyle = '#8a8478'; x.beginPath(); x.moveTo(-20, 12); x.lineTo(0, -18); x.lineTo(20, 12); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#2a2420'; x.fillRect(-5, 0, 10, 12); x.fillStyle = '#6ab8ff'; x.fillRect(-1, -6, 2, 4) }
    if (kind === 'realm_beast') { x.fillStyle = '#a8603a'; x.fillRect(-3, -16, 6, 28); x.strokeRect(-3, -16, 6, 28); x.beginPath(); x.moveTo(-9, -16); x.lineTo(0, -24); x.lineTo(9, -16); x.closePath(); x.fillStyle = '#e8d8b8'; x.fill(); x.stroke(); tent(-14, 8, '#c8a070'); tent(14, 8, '#c8a070') }
    if (kind === 'realm_mer') { x.fillStyle = '#f2e0e8'; x.beginPath(); x.moveTo(0, 10); for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; x.lineTo(Math.cos(a) * 14, Math.sin(a) * 14 + 4) } x.closePath(); x.fill(); x.stroke(); for (let i = 1; i < 6; i++) { const a = Math.PI + (i / 6) * Math.PI; x.beginPath(); x.moveTo(0, 10); x.lineTo(Math.cos(a) * 14, Math.sin(a) * 14 + 4); x.stroke() } }
    if (kind === 'wolf') { x.fillStyle = '#6a5a4a'; x.beginPath(); x.moveTo(-10, 6); x.lineTo(-6, -4); x.lineTo(-2, -10); x.lineTo(0, -4); x.lineTo(8, -2); x.lineTo(12, 6); x.closePath(); x.fill(); x.stroke() }
    x.restore()
  }
  icon(PLACES.portal, 'ruin'); icon(PLACES.den, 'cave'); icon(PLACES.watch, 'watch'); icon(PLACES.bgate, 'bgate'); icon(PLACES.border, 'village')
  icon(PLACES.dragon, 'dragon'); icon(PLACES.grave, 'grave'); icon(PLACES.hut, 'hut'); icon(PLACES.camp, 'camp'); icon(PLACES.cove, 'cove')
  icon({ x: 98, y: 122 }, 'light'); icon(PLACES.wolves, 'wolf')
  for (const r of RUNE_STONES) icon(r, 'rune')
  for (const v of [PLACES.orsol, PLACES.windmere, PLACES.gull, PLACES.frost]) icon(v, 'village')
  icon(PLACES.egate, 'bgate'); icon(PLACES.cheongha, 'pagoda')
  const shown = realmsShown ? realmsShown.split(',') : []
  for (const id of shown) icon(PLACES[id as 'elf'], 'realm_' + id)

  // 10) 이름: 붓글씨 느낌 글자
  x.textAlign = 'center'; x.textBaseline = 'middle'
  for (const l of [...MAP_LABELS, ...shown.map((id) => REALM_LABELS[id])]) {
    const size = l.region ? 44 : l.big ? 30 : 20
    x.font = `${l.region ? 'italic ' : ''}${size}px 'Song Myung', 'Nanum Myeongjo', serif`
    const text = l.region ? l.name.split('').join(' ') : l.name
    if (!l.region) { x.lineWidth = 5; x.strokeStyle = 'rgba(244, 232, 200, 0.9)'; x.strokeText(text, px(l.x), pz(l.z)) }
    x.fillStyle = l.sea ? 'rgba(30, 70, 84, 0.6)' : l.region ? 'rgba(120, 30, 24, 0.55)' : l.locked ? '#7a6a5a' : '#2c1c10'
    x.fillText(text, px(l.x), pz(l.z))
  }

  // 11) 나침반 장미 (오른쪽 위)
  x.save(); x.translate(W - 96, 104)
  x.strokeStyle = INK; x.lineWidth = 1.5
  x.beginPath(); x.arc(0, 0, 46, 0, Math.PI * 2); x.stroke()
  x.beginPath(); x.arc(0, 0, 40, 0, Math.PI * 2); x.setLineDash([2, 4]); x.stroke(); x.setLineDash([])
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, long = i % 2 === 0 ? 58 : 34, wdt = i % 2 === 0 ? 9 : 6
    x.save(); x.rotate(a)
    x.beginPath(); x.moveTo(0, -long); x.lineTo(wdt, 0); x.lineTo(0, 0); x.closePath(); x.fillStyle = '#5a3a1c'; x.fill(); x.stroke()
    x.beginPath(); x.moveTo(0, -long); x.lineTo(-wdt, 0); x.lineTo(0, 0); x.closePath(); x.fillStyle = '#efe0b8'; x.fill(); x.stroke()
    x.restore()
  }
  x.beginPath(); x.arc(0, 0, 5, 0, 7); x.fillStyle = '#a8302a'; x.fill(); x.stroke()
  x.fillStyle = INK; x.font = "22px 'Song Myung', serif"; x.textAlign = 'center'
  x.fillText('北', 0, -72); x.font = "15px 'Song Myung', serif"; x.fillText('南', 0, 74); x.fillText('西', -72, 1); x.fillText('東', 72, 1)
  x.restore()

  // 12) 축척 막대 (왼쪽 아래)
  x.save(); x.translate(40, H - 54)
  for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#efe0b8' : '#3a2412'; x.fillRect(i * 20 * S, 0, 20 * S, 7) }
  x.strokeStyle = INK; x.lineWidth = 1.5; x.strokeRect(0, 0, 100 * S, 7)
  x.fillStyle = INK; x.font = "15px 'Song Myung', serif"; x.textAlign = 'left'; x.fillText('100 걸음', 0, -10)
  x.restore()

  // 13) 그을린 가장자리 + 이중 테두리
  const vg = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.7)
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.8, 'rgba(110,70,30,0.18)'); vg.addColorStop(1, 'rgba(70,40,14,0.55)')
  x.fillStyle = vg; x.fillRect(0, 0, W, H)
  x.strokeStyle = INK; x.lineWidth = 5; x.strokeRect(10, 10, W - 20, H - 20)
  x.lineWidth = 1.5; x.strokeRect(20, 20, W - 40, H - 40)
  for (const [X, Z] of [[20, 20], [W - 20, 20], [20, H - 20], [W - 20, H - 20]]) { x.beginPath(); x.arc(X, Z, 7, 0, 7); x.fillStyle = '#a8302a'; x.fill(); x.stroke() }

  cache = c
  return c
}

// 지도를 다시 그리게 (글씨체를 늦게 불러왔을 때)
export function resetMapCache() { cache = null }
