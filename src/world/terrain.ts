import { earthy } from '../engine/atmos'
import * as THREE from 'three'

// 값 노이즈 (외부 라이브러리 없이)
function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function smooth(t: number) { return t * t * (3 - 2 * t) }
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  const u = smooth(xf), v = smooth(yf)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
export function fbm(x: number, y: number) {
  let v = 0, amp = 0.5, f = 1
  for (let i = 0; i < 4; i++) { v += amp * noise(x * f, y * f); f *= 2; amp *= 0.5 }
  return v
}

// 지도 위의 주요 장소
export const PLACES = {
  city: new THREE.Vector2(0, 0),
  bgate: new THREE.Vector2(-150, -17), // 서쪽 왕국 국경 관문
  watch: new THREE.Vector2(-205, -28), // 왕국 기사단 초소 (레오나, 국경 안쪽)
  wolves: new THREE.Vector2(-175, 30), // 늑대 언덕
  portal: new THREE.Vector2(-315, -75), // 고대 유적
  den: new THREE.Vector2(-345, 175), // 바위 굴
  border: new THREE.Vector2(-150, -215), // 국경 마을 (2장)
  dragon: new THREE.Vector2(-360, -225), // 용 유적 (2장)
  grave: new THREE.Vector2(-268, -212), // 옛 전장 묘지 (2장)
  yeti: new THREE.Vector2(-262, -268), // 북쪽 구릉 (2장)
  forest: new THREE.Vector2(10, -190), // 북쪽 고요한 숲
  altar: new THREE.Vector2(-10, -224), // 4장: 숲속 가면 결사의 제단
  wreck: new THREE.Vector2(-262, 0), // 서쪽 끝 해변의 오래된 난파선 (z는 해안선에 맞춰요)
  hut: new THREE.Vector2(-112, 56), // 어부 고든의 오두막 (3장)
  camp: new THREE.Vector2(-140, 72), // 밀수꾼 해변 야영지 (3장)
  cove: new THREE.Vector2(-180, 106), // 검은 돛 은신처 (3장)
  dungeon: new THREE.Vector2(900, 0),
  // ── 맵 곳곳의 작은 마을 ──
  orsol: new THREE.Vector2(-78, -128), // 밀밭 마을 오르솔
  windmere: new THREE.Vector2(150, -122), // 바람언덕 마을
  gull: new THREE.Vector2(215, 126), // 갈매기 포구 (어촌)
  frost: new THREE.Vector2(-100, -292), // 산골 마을 서리재
  egate: new THREE.Vector2(300, -14), // 동쪽 제국 국경 관문 (5장)
  cheongha: new THREE.Vector2(432, -24), // 동쪽 국경 도시 청하성 (5장)
  cpav: new THREE.Vector2(396, -104), // 5장: 청운자의 정자
  bandit: new THREE.Vector2(492, -116), // 5장: 흑풍채 산채
  // ── 숨겨진 왕국 ──
  elf: new THREE.Vector2(205, -352), // 엘프 왕국 실바레아 (북동쪽 깊은 숲, 안개 너머)
  dwarf: new THREE.Vector2(-112, -388), // 드워프 왕국 카락 둠바르 (북쪽 산속 분지)
  beast: new THREE.Vector2(-322, -372), // 수인 부족국 아르간 (북서쪽 붉은 협곡)
  mer: new THREE.Vector2(322, 240) // 인어 왕국 코랄리스 (남동쪽 바다 바위섬 안쪽 석호)
}
// 숨겨진 왕국 테두리 (이 반지름 안이 왕국, 문으로만 들어가요)
export const REALM_R = { elf: 50, dwarf: 44, beast: 44, mer: 24 } as const
// 왕국으로 들어가는 문 자리
export const REALM_GATE = {
  elf: new THREE.Vector2(205, -300),
  dwarf: new THREE.Vector2(-112, -342),
  beast: new THREE.Vector2(-322, -326),
  mer: new THREE.Vector2(322, 214),
}
// 동쪽 제국 국경선 (이 선보다 동쪽이 제국 땅)
export const EMPIRE_X = 300
// 교역 도시: 성벽 안쪽 반지름. 남쪽은 바다에 맞닿은 항구예요
export const CITY_R = 104
export const WALL_R = CITY_R + 3
export const QUAY_Z = 60
export const WATER_Y = -0.55
// 서쪽 왕국 국경선 (이 선보다 서쪽이 왕국 땅)
export const KINGDOM_X = -150
// 2장: 들판의 선돌 세 개
export const RUNE_STONES = [new THREE.Vector2(-205, -250), new THREE.Vector2(-232, -176), new THREE.Vector2(-318, -264)]
export const BOUNDS = { minX: -420, maxX: 560, minZ: -440, maxZ: 270 }

// 해안선: 이 z보다 남쪽은 바다. 도시 앞은 반듯한 부두, 양옆으로 갈수록 남쪽으로 물러나요
export function coastZ(x: number) {
  const a = Math.abs(x)
  if (a <= 82) return QUAY_Z
  return QUAY_Z + (a - 82) * 0.62 + Math.sin(x * 0.07) * 4 * Math.min(1, (a - 82) / 20)
}
/** 바다 쪽으로 얼마나 들어갔는지 (+면 바다) */
export const seaD = (x: number, z: number) => z - coastZ(x)

// 길(흙길) 경로
const V = (x: number, z: number) => new THREE.Vector2(x, z)
export const PATHS: THREE.Vector2[][] = [
  // 서쪽 큰길: 서문 → 왕국 국경 관문 → 갈림길 → 기사단 초소 → 유적
  [V(-104, 0), V(-150, -17), V(-160, -20), V(-205, -28), V(-215, -30), V(-265, -55), V(-315, -75)],
  // 갈림길에서 남서쪽 늑대 언덕을 지나 바위 굴로
  [V(-160, -20), V(-180, 25), V(-230, 80), V(-290, 130), V(-345, 175)],
  // 기사단 초소에서 북쪽 국경 마을로, 다시 서쪽 용 유적으로
  [V(-205, -28), V(-190, -90), V(-165, -150), V(-150, -215), V(-230, -230), V(-300, -222), V(-360, -225)],
  // 서쪽 해안길: 큰길에서 갈라져 어부 오두막, 해변 야영지, 은신처로
  [V(-122, -6), V(-118, 30), V(-112, 50), V(-140, 72), V(-150, 98), V(-178, 106)],
  // 북문에서 고요한 숲으로
  [V(0, -104), V(0, -140), V(-8, -190), V(6, -250)],
  // 동문 밖 → 동쪽 제국 국경 관문 → 청하성
  [V(104, 0), V(160, -4), V(234, -8), V(300, -14), V(360, -20), V(432, -24)],
  // 북문 숲길에서 갈라져 밀밭 마을 오르솔, 산골 마을 서리재, 드워프의 산문으로
  [V(0, -140), V(-40, -134), V(-78, -128), V(-92, -190), V(-96, -250), V(-100, -292), V(-110, -330)],
  // 동쪽 큰길에서 북쪽 바람언덕 마을, 그 너머 안개 숲 가장자리까지
  [V(160, -4), V(158, -60), V(150, -122), V(170, -200), V(198, -280)],
  // 동쪽 큰길에서 남쪽 갈매기 포구로
  [V(190, -6), V(205, 50), V(215, 112)],
  // 용의 무덤 북쪽 붉은 협곡 어귀 (수인 부족국)
  [V(-360, -225), V(-345, -275), V(-322, -318)]
]

function distToSeg(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) {
  const ab = b.clone().sub(a)
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))
  return p.distanceTo(a.clone().add(ab.multiplyScalar(t)))
}
export function pathDist(x: number, z: number) {
  let d2 = Infinity
  for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1]
    const abx = b.x - a.x, abz = b.y - a.y
    // 먼 선분은 건너뛰어요
    if (Math.min(a.x, b.x) - x > 40 || x - Math.max(a.x, b.x) > 40 || Math.min(a.y, b.y) - z > 40 || z - Math.max(a.y, b.y) > 40) continue
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.y) * abz) / (abx * abx + abz * abz)))
    const dx = x - a.x - abx * t, dz = z - a.y - abz * t
    d2 = Math.min(d2, dx * dx + dz * dz)
  }
  return Math.sqrt(d2)
}

function distToSegXY(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const abx = bx - ax, abz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz || 1)))
  return Math.hypot(x - ax - abx * t, z - az - abz * t)
}
function realmBowl(h: number, x: number, z: number, c: THREE.Vector2, r: number, floor: number, rim: number) {
  const d = Math.hypot(x - c.x, z - c.y)
  if (d < r) return floor
  if (d < r + 6) return floor + (rim - floor) * smooth((d - r) / 6)
  if (d < r + 30) return Math.max(h, rim * (1 - smooth((d - r - 6) / 24) * 0.4))
  return h
}

const FLAT_TOWNS: [keyof typeof PLACES, number][] = [['orsol', 24], ['windmere', 22], ['gull', 16], ['frost', 20], ['egate', 14], ['cheongha', 62], ['bandit', 22], ['border', 30], ['portal', 14], ['bgate', 12], ['watch', 16], ['altar', 10]]
function inFlatTown(x: number, z: number) {
  for (const [k, r] of FLAT_TOWNS) { const p = PLACES[k]; if (Math.hypot(x - p.x, z - p.y) < r + 2) return true }
  return false
}
function flatten(h: number, x: number, z: number, cx: number, cz: number, r: number, level: number) {
  const d = Math.hypot(x - cx, z - cz)
  if (d < r) return level
  if (d < r + 18) return level + (h - level) * smooth((d - r) / 18)
  return h
}

export function heightAt(x: number, z: number): number {
  if (x > 600) return 0 // 던전 안
  let h = (fbm(x * 0.012, z * 0.012) - 0.45) * 26 + (fbm(x * 0.05 + 7, z * 0.05) - 0.5) * 3
  // 바깥쪽 경계로 갈수록 언덕이 높아져요
  const edge = Math.max(
    BOUNDS.minX + 25 - x, x - (BOUNDS.maxX - 10),
    BOUNDS.minZ + 25 - z, z - (BOUNDS.maxZ - 25)
  )
  if (edge > 0) h += edge * 1.2
  h = flatten(h, x, z, 0, 0, CITY_R + 6, 0)
  h = flatten(h, x, z, PLACES.portal.x, PLACES.portal.y, 14, 1.5)
  h = flatten(h, x, z, PLACES.den.x, PLACES.den.y, 10, 2)
  h = flatten(h, x, z, PLACES.watch.x, PLACES.watch.y, 16, 0.6)
  h = flatten(h, x, z, PLACES.bgate.x, PLACES.bgate.y, 12, 0.5)
  h = flatten(h, x, z, PLACES.border.x, PLACES.border.y, 30, 1)
  h = flatten(h, x, z, PLACES.dragon.x, PLACES.dragon.y, 28, 3)
  h = flatten(h, x, z, PLACES.grave.x, PLACES.grave.y, 16, 1.2)
  h = flatten(h, x, z, PLACES.altar.x, PLACES.altar.y, 10, 2.5) // 제단은 평평한 둔덕 위에
  // 북쪽 산맥: 서쪽은 높은 바위산, 동쪽(엘프의 숲)은 낮은 숲 언덕
  if (z < -270) {
    const k = smooth(Math.min(1, (-270 - z) / 60))
    const east = smooth(Math.max(0, Math.min(1, (x - 90) / 60)))
    h += k * ((1 - east) * (26 + fbm(x * 0.03, z * 0.03) * 22) + east * 4)
  }
  // 동쪽 제국: 완만한 구릉
  if (x > 250) h += smooth(Math.min(1, (x - 250) / 60)) * (fbm(x * 0.02 + 5, z * 0.02) - 0.4) * 10
  // 작은 마을들
  h = flatten(h, x, z, PLACES.orsol.x, PLACES.orsol.y, 24, 1)
  h = flatten(h, x, z, PLACES.windmere.x, PLACES.windmere.y, 22, 3)
  h = flatten(h, x, z, PLACES.gull.x, PLACES.gull.y, 16, 0.9)
  h = flatten(h, x, z, PLACES.frost.x, PLACES.frost.y, 20, 9)
  h = flatten(h, x, z, PLACES.egate.x, PLACES.egate.y, 14, 1)
  h = flatten(h, x, z, PLACES.cheongha.x, PLACES.cheongha.y, 62, 1.5)
  h = flatten(h, x, z, PLACES.cpav.x, PLACES.cpav.y, 7, 6)
  h = flatten(h, x, z, PLACES.bandit.x, PLACES.bandit.y, 22, 4)
  // 숨겨진 왕국: 테두리 밖은 높이 솟고 안은 평평한 분지예요
  h = realmBowl(h, x, z, PLACES.dwarf, REALM_R.dwarf, 10, 34)
  h = realmBowl(h, x, z, PLACES.beast, REALM_R.beast, 6, 28)
  h = flatten(h, x, z, PLACES.elf.x, PLACES.elf.y, REALM_R.elf, 3)
  // 왕국 문까지 이어진 골짜기
  for (const k of ['dwarf', 'beast'] as const) {
    const g = REALM_GATE[k], c = PLACES[k]
    const d = distToSegXY(x, z, g.x, g.y + 22, g.x, c.y)
    if (d < 7) { const lv = k === 'dwarf' ? 10 : 6; h = lv + (h - lv) * smooth(d / 7) }
  }
  const pd = pathDist(x, z)
  if (pd < 6 && !inFlatTown(x, z)) h = h * (0.55 + 0.45 * smooth(pd / 6))
  // 바닷가: 모래사장으로 낮아지다가 물속으로 들어가요. 도시 앞은 깎아지른 부두 벽
  const sd = seaD(x, z)
  if (sd > -20) {
    const quay = Math.abs(x) < 84 && z < QUAY_Z + 40
    if (!quay || sd > 0) h = h + (0.45 - h) * smooth(Math.min(1, (sd + 20) / 20))
    if (sd > 0) h = Math.min(h, 0.45 - Math.min(4.2, quay ? 0.9 + sd * 2 : sd * 0.3))
  }
  return h
}

// 땅에 잔무늬를 넣는 반복 텍스처 (풀밭의 얼룩과 흙 알갱이)
function groundDetail() {
  const n = 256
  const cv = document.createElement('canvas')
  cv.width = cv.height = n
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // 이음새 없이 반복되도록 주기 노이즈를 섞어요
    const fx = x / n, fy = y / n
    const tile = (s: number) => {
      const a = noise(fx * s, fy * s), b = noise((fx - 1) * s, fy * s), c = noise(fx * s, (fy - 1) * s), d = noise((fx - 1) * s, (fy - 1) * s)
      return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
    }
    const v = 0.78 + tile(8) * 0.12 + tile(32) * 0.08 + hash(x, y) * 0.06
    const i = (y * n + x) * 4
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v * 255)
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export function buildTerrain(quality: 'low' | 'high') {
  const w = BOUNDS.maxX - BOUNDS.minX + 20, d = BOUNDS.maxZ - BOUNDS.minZ + 20
  const seg = quality === 'high' ? 700 : 400
  const geo = new THREE.PlaneGeometry(w, d, seg, Math.round(seg * d / w))
  geo.rotateX(-Math.PI / 2)
  geo.translate((BOUNDS.minX + BOUNDS.maxX) / 2, 0, (BOUNDS.minZ + BOUNDS.maxZ) / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const grassA = new THREE.Color(0x6fae4c), grassB = new THREE.Color(0x9cc25a)
  const dirt = new THREE.Color(0xc8a874), stone = new THREE.Color(0xb9b3a6), rock = new THREE.Color(0x8a8578)
  const sand = new THREE.Color(0xe2cf9c), wet = new THREE.Color(0x8a7a58)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const h = heightAt(x, z)
    pos.setY(i, h)
    c.copy(grassA).lerp(grassB, fbm(x * 0.04, z * 0.04))
    if (h > 16) c.lerp(rock, Math.min(1, (h - 16) / 10))
    const pd = pathDist(x, z)
    if (pd < 3.2) c.lerp(dirt, 1 - pd / 3.2 * 0.6)
    const sd = seaD(x, z)
    if (sd > -16) c.lerp(sand, Math.min(1, (sd + 16) / 9))
    if (sd > 0) c.copy(sand).lerp(wet, Math.min(1, sd / 6))
    if (Math.hypot(x, z) < CITY_R + 2 && z < QUAY_Z) c.copy(stone).lerp(dirt, fbm(x * 0.3, z * 0.3) * 0.3)
    colors.set([Math.min(1, c.r * 1.12), Math.min(1, c.g * 1.12), Math.min(1, c.b * 1.12)], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 7, pos.getZ(i) / 7)
  geo.computeVertexNormals()
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: groundDetail() })
  earthy(mat)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  return mesh
}

// 아무도 모르는 바다 위 작은 섬과, 물 밑에 숨은 징검돌 (이스터에그)
export const ISLE = { x: 216, z: 172, r: 6.5 }
export function isleStones(): { x: number; z: number }[] {
  const sx = 194, sz = coastZ(194) - 1.5
  const out: { x: number; z: number }[] = []
  const dx = ISLE.x - sx, dz = ISLE.z - sz, len = Math.hypot(dx, dz)
  const n = Math.ceil(len / 1.9)
  for (let i = 1; i < n; i++) {
    const t = i / n
    // 살짝 굽은 줄 (곧게 놓이면 너무 눈에 띄어요)
    const bend = Math.sin(t * Math.PI) * 5
    out.push({ x: sx + dx * t + (-dz / len) * bend, z: sz + dz * t + (dx / len) * bend })
  }
  return out
}
PLACES.wreck.y = coastZ(PLACES.wreck.x) - 2.5

// 몬스터가 들어오지 못하는 곳 (도시와 마을)
export const SAFE_ZONES: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: WALL_R + 4 },
  { x: PLACES.orsol.x, z: PLACES.orsol.y, r: 26 },
  { x: PLACES.windmere.x, z: PLACES.windmere.y, r: 24 },
  { x: PLACES.gull.x, z: PLACES.gull.y, r: 18 },
  { x: PLACES.frost.x, z: PLACES.frost.y, r: 22 },
  { x: PLACES.border.x, z: PLACES.border.y, r: 30 },
  { x: PLACES.cheongha.x, z: PLACES.cheongha.y, r: 60 },
  { x: PLACES.egate.x, z: PLACES.egate.y, r: 14 },
]
export function safeZoneAt(x: number, z: number) {
  for (const s of SAFE_ZONES) if (Math.hypot(x - s.x, z - s.z) < s.r) return s
  return null
}

// 관리자 순간이동 목록에 쓰는 이름
export const PLACE_NAMES: Record<string, string> = {
  bgate: '서쪽 왕국 관문', watch: '기사단 초소', portal: '고대 유적', den: '철갑 짐승의 굴', border: '국경 마을 하젤', dragon: '용의 유적', grave: '옛 무덤',
  orsol: '오르솔', windmere: '바람언덕', gull: '갈매기 포구', frost: '서리재', egate: '동쪽 제국 관문', cheongha: '청하성', cpav: '청운 정자', bandit: '흑풍채',
  elf: '엘프 왕국', dwarf: '드워프 왕국', beast: '수인 왕국', mer: '인어 왕국',
}
