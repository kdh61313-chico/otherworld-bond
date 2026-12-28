import { earthy } from '../engine/atmos'
import { PERF } from '../engine/perf'
import * as THREE from 'three'

import { fbm, noise, hash, smooth, clamp01 } from './noise'
import { WORLD, CORE, BLEND, coreDist, coastMacro, macroHeight, roadDist, desertK, snowK, swampK, wasteK, eastK, marchK, mountainAmt, CTOWNS, lakeAt, LANDMARKS, riverAt, jungleK, savannaK, mushroomK, volcanoK, birchK, plateauK, flowerK } from './continent'
export { fbm }

// 지도 위의 주요 장소
export const PLACES = {
  city: new THREE.Vector2(0, 0),
  bgate: new THREE.Vector2(-1250, -17), // 서쪽 왕국 국경 관문
  watch: new THREE.Vector2(-1305, -28), // 왕국 기사단 초소 (레오나, 국경 안쪽)
  wolves: new THREE.Vector2(-175, 30), // 늑대 언덕
  portal: new THREE.Vector2(-1415, -75), // 고대 유적
  den: new THREE.Vector2(-345, 175), // 바위 굴
  border: new THREE.Vector2(-1250, -215), // 국경 마을 (2장)
  dragon: new THREE.Vector2(-1460, -225), // 용 유적 (2장)
  grave: new THREE.Vector2(-1368, -212), // 옛 전장 묘지 (2장)
  yeti: new THREE.Vector2(-1362, -268), // 북쪽 구릉 (2장)
  forest: new THREE.Vector2(10, -190), // 북쪽 고요한 숲
  altar: new THREE.Vector2(-10, -224), // 4장: 숲속 가면 결사의 제단
  wreck: new THREE.Vector2(-262, 0), // 서쪽 끝 해변의 오래된 난파선 (z는 해안선에 맞춰요)
  hut: new THREE.Vector2(-112, 56), // 어부 고든의 오두막 (3장)
  camp: new THREE.Vector2(-140, 72), // 밀수꾼 해변 야영지 (3장)
  cove: new THREE.Vector2(-180, 106), // 검은 돛 은신처 (3장)
  dungeon: new THREE.Vector2(60000, 0), // 던전은 지도 밖 먼 곳에 따로 있어요
  // ── 맵 곳곳의 작은 마을 ──
  orsol: new THREE.Vector2(-78, -128), // 밀밭 마을 오르솔
  windmere: new THREE.Vector2(150, -122), // 바람언덕 마을
  gull: new THREE.Vector2(215, 126), // 갈매기 포구 (어촌)
  frost: new THREE.Vector2(-100, -292), // 산골 마을 서리재
  egate: new THREE.Vector2(300, -14), // 동쪽 제국 국경 관문 (5장)
  cheongha: new THREE.Vector2(432, -24), // 동쪽 국경 도시 청하성 (5장)
  cpav: new THREE.Vector2(396, -104), // 5장: 청운자의 정자
  bandit: new THREE.Vector2(492, -116), // 5장: 흑풍채 산채
  // ── 6장: 두 나라 사이 완충 지대 ──
  fort: new THREE.Vector2(-680, -160), // 회색바위 요새 (왕국과 제국이 함께 지키는 곳)
  rift1: new THREE.Vector2(-610, -110), // 첫째 문: 요새 동쪽 언덕
  rift2: new THREE.Vector2(-765, -130), // 둘째 문: 서쪽 늪가
  rift3: new THREE.Vector2(-650, -248), // 셋째 문: 요새 북쪽 바위 언덕
  hideout: new THREE.Vector2(-738, -206), // 가면 결사의 빈 야영지
  // ── 7장: 대륙 한가운데의 큰 유적 ──
  gate7: new THREE.Vector2(0, -520), // 닫히지 않는 문 (교역 도시 북쪽 고원)
  seal1: new THREE.Vector2(-62, -500), // 서쪽 봉인 기둥
  seal2: new THREE.Vector2(58, -492), // 동쪽 봉인 기둥
  seal3: new THREE.Vector2(4, -592), // 북쪽 봉인 기둥
  camp7: new THREE.Vector2(2, -440), // 유적 남쪽 야영지 (두 나라 연합)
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
export const KINGDOM_X = -1250
// 2장: 들판의 선돌 세 개
export const RUNE_STONES = [new THREE.Vector2(-1305, -250), new THREE.Vector2(-1332, -176), new THREE.Vector2(-1418, -264)]
/** 걸어 다닐 수 있는 대륙 전체 */
export const BOUNDS = WORLD
export { CORE }
/** 지도 밖 특별한 곳: 던전(x > 30000)과 내 집 안(x < -30000) */
export const OFFMAP = 30000

// 해안선: 이 z보다 남쪽은 바다. 도시 앞은 반듯한 부두, 양옆으로 갈수록 남쪽으로 물러나요
function coastCore(x: number) {
  const a = Math.abs(x)
  if (a <= 82) return QUAY_Z
  return QUAY_Z + (a - 82) * 0.62 + Math.sin(x * 0.07) * 4 * Math.min(1, (a - 82) / 20)
}
export function coastZ(x: number) {
  if (x >= CORE.minX && x <= CORE.maxX) return coastCore(x)
  const t = smooth(clamp01((x < CORE.minX ? CORE.minX - x : x - CORE.maxX) / 400))
  return coastCore(x) * (1 - t) + coastMacro(x) * t
}
/** 바다 쪽으로 얼마나 들어갔는지 (+면 바다) */
export const seaD = (x: number, z: number) => z - coastZ(x)

// 길(흙길) 경로
const V = (x: number, z: number) => new THREE.Vector2(x, z)
export const PATHS: THREE.Vector2[][] = [
  // 서문 → 서쪽 들판 갈림길 (큰길은 대륙 큰길로 이어져요)
  [V(-104, 0), V(-160, -12), V(-230, -20)],
  // 갈림길에서 남서쪽 늑대 언덕을 지나 바위 굴로
  [V(-160, -12), V(-180, 25), V(-230, 80), V(-290, 130), V(-345, 175)],
  // 왕국 관문 → 기사단 초소 → 고대 유적
  [V(-1250, -17), V(-1305, -28), V(-1315, -30), V(-1365, -55), V(-1415, -75)],
  // 기사단 초소에서 북쪽 국경 마을로, 다시 서쪽 용 유적으로
  [V(-1305, -28), V(-1290, -90), V(-1265, -150), V(-1250, -215), V(-1330, -230), V(-1400, -222), V(-1460, -225)],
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
  [V(-230, -20), V(-262, -120), V(-300, -232), V(-322, -318)]
]

function distToSeg(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) {
  const ab = b.clone().sub(a)
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))
  return p.distanceTo(a.clone().add(ab.multiplyScalar(t)))
}
export function pathDist(x: number, z: number) {
  const rd = roadDist(x, z)
  if (coreDist(x, z) > 60 && !(x < -1200 && x > -1520 && z > -300 && z < 20)) return rd
  let d2 = rd * rd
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

const FLAT_TOWNS: [keyof typeof PLACES, number][] = [['orsol', 24], ['windmere', 22], ['gull', 16], ['frost', 20], ['egate', 14], ['cheongha', 62], ['bandit', 22], ['border', 30], ['portal', 14], ['bgate', 12], ['watch', 16], ['altar', 10], ['fort', 34], ['rift1', 10], ['rift2', 10], ['rift3', 10], ['hideout', 9], ['gate7', 40], ['seal1', 9], ['seal2', 9], ['seal3', 9], ['camp7', 16]]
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

// 왕국 국경 일대의 손으로 만든 장소는 둘레 땅 높이에 맞춰 평평하게 다듬어요
const WEST_FLAT: [number, number, number, number][] = [] // x, z, r, level
function westFlat(h: number, x: number, z: number) {
  if (x > -1180 || x < -1540 || z > 20 || z < -300) return h
  if (!WEST_FLAT.length) for (const [p, r, o] of [[PLACES.portal, 14, 1.5], [PLACES.watch, 16, 0.6], [PLACES.bgate, 12, 0.5], [PLACES.border, 30, 1], [PLACES.dragon, 28, 3], [PLACES.grave, 16, 1.2]] as [THREE.Vector2, number, number][])
    WEST_FLAT.push([p.x, p.y, r, macroHeight(p.x, p.y, coastZ(p.x)) + o - 0.5])
  for (const f of WEST_FLAT) h = flatten(h, x, z, f[0], f[1], f[2], f[3])
  return h
}
export function heightAt(x: number, z: number): number {
  if (x > OFFMAP || x < -OFFMAP) return 0 // 던전, 내 집 안
  const cd = coreDist(x, z)
  if (cd <= 0) return coreHeight(x, z)
  const cz = coastZ(x)
  if (cd >= BLEND) return westFlat(macroHeight(x, z, cz), x, z)
  const w = smooth(cd / BLEND)
  return coreHeight(x, z) * (1 - w) + macroHeight(x, z, cz) * w
}

function coreHeight(x: number, z: number): number {
  let h = (fbm(x * 0.012, z * 0.012) - 0.45) * 26 + (fbm(x * 0.05 + 7, z * 0.05) - 0.5) * 3
  h = flatten(h, x, z, 0, 0, CITY_R + 6, 0)
  h = flatten(h, x, z, PLACES.den.x, PLACES.den.y, 10, 2)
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

// ───── 땅 색 ─────
const C = (h: number) => new THREE.Color(h)
const GRASS_A = C(0x6fae4c), GRASS_B = C(0x9cc25a), DIRT = C(0xc8a874), STONE = C(0xb9b3a6), ROCK = C(0x8a8578), ROCK2 = C(0x6e6a62)
const SAND = C(0xe2cf9c), WET = C(0x8a7a58), FOREST = C(0x4f7d3a), EAST_A = C(0x9db65a), EAST_B = C(0xbfbf6a), MARCH = C(0x3f6534), LAKE_G = C(0x62a85e)
const DUNE_A = C(0xe6c88e), DUNE_B = C(0xd4a466), SNOW_A = C(0xdfe6ee), SNOW_B = C(0xbcc8d6), SWAMP_A = C(0x5c6c3a), SWAMP_B = C(0x46522e), MUD = C(0x3c3826)
const JUNGLE_A = C(0x2c6626), JUNGLE_B = C(0x3f7a2c), SAV_A = C(0xc4b062), SAV_B = C(0xa6964e), MYC_A = C(0x7a5c78), MYC_B = C(0x5a4658)
const ASH_A = C(0x37332f), ASH_B = C(0x5a524a), EMBER = C(0x7a3a22), BIRCH_G = C(0x94c45e), PLAT_A = C(0x9e9686), PLAT_B = C(0x7f7a6c), MEADOW = C(0x8ccc5c)
const WASTE_A = C(0x6c5a74), WASTE_B = C(0x8e6a8e), PAVE = C(0xb2a690), SNOWROAD = C(0xbcc4cc), DESROAD = C(0xc89a5a)
const tmpA = new THREE.Color(), tmpB = new THREE.Color(), tmpM = new THREE.Color()

function coreColor(x: number, z: number, h: number, c: THREE.Color) {
  c.copy(GRASS_A).lerp(GRASS_B, fbm(x * 0.04, z * 0.04))
  if (h > 16) c.lerp(ROCK, Math.min(1, (h - 16) / 10))
  const pd = pathDist(x, z)
  if (pd < 3.2) c.lerp(DIRT, 1 - pd / 3.2 * 0.6)
  const sd = seaD(x, z)
  if (sd > -16) c.lerp(SAND, Math.min(1, (sd + 16) / 9))
  if (sd > 0) c.copy(SAND).lerp(WET, Math.min(1, sd / 6))
  if (Math.hypot(x, z) < CITY_R + 2 && z < QUAY_Z) c.copy(STONE).lerp(DIRT, fbm(x * 0.3, z * 0.3) * 0.3)
}

/** 대륙 땅 색: 나라마다 땅빛이 달라요. slope는 0(평평) ~ 1(절벽) */
function macroColor(x: number, z: number, h: number, slope: number, c: THREE.Color) {
  const f1 = fbm(x * 0.03, z * 0.03), f2 = fbm(x * 0.006 + 4, z * 0.006)
  c.copy(GRASS_A).lerp(GRASS_B, f1 * 0.8 + f2 * 0.3)
  const ek = eastK(x, z); if (ek > 0) c.lerp(tmpA.copy(EAST_A).lerp(EAST_B, f1), ek * 0.75)
  const mk = marchK(x, z); if (mk > 0) c.lerp(MARCH, mk * 0.7)
  const lk = smooth(clamp01(1 - Math.hypot(x + 1700, z + 2700) / 1300)); if (lk > 0) c.lerp(LAKE_G, lk * 0.5)
  c.lerp(FOREST, clamp01((fbm(x * 0.0016 + 21, z * 0.0016 - 3) - 0.45) * 3) * 0.45)
  const dk = desertK(x, z); if (dk > 0) c.lerp(tmpA.copy(DUNE_A).lerp(DUNE_B, f1 * 1.2 - 0.1), dk)
  const sk = swampK(x, z); if (sk > 0) { tmpA.copy(SWAMP_A).lerp(SWAMP_B, f1); if (h < 1.0) tmpA.lerp(MUD, 0.7); c.lerp(tmpA, sk) }
  const wk = wasteK(x, z); if (wk > 0) c.lerp(tmpA.copy(WASTE_A).lerp(WASTE_B, f1 * 1.3 - 0.2), wk)
  const jk = jungleK(x, z); if (jk > 0) c.lerp(tmpA.copy(JUNGLE_A).lerp(JUNGLE_B, f1), jk * 0.85)
  const vk2 = savannaK(x, z); if (vk2 > 0) c.lerp(tmpA.copy(SAV_A).lerp(SAV_B, f1 * 1.2 - 0.1).lerp(GRASS_B, clamp01(f2 - 0.55) * 0.8), vk2 * 0.9)
  const mu = mushroomK(x, z); if (mu > 0) c.lerp(tmpA.copy(MYC_A).lerp(MYC_B, f1).lerp(MARCH, clamp01(0.5 - f2) * 0.8), mu * 0.85)
  const bk = birchK(x, z); if (bk > 0) c.lerp(BIRCH_G, bk * 0.55)
  const pk = plateauK(x, z); if (pk > 0) c.lerp(tmpA.copy(PLAT_A).lerp(PLAT_B, f1 * 1.3 - 0.15).lerp(GRASS_B, clamp01(0.45 - f2) * 0.7), pk * 0.85)
  const fk = flowerK(x, z); if (fk > 0) c.lerp(MEADOW, fk * 0.6)
  const vo = volcanoK(x, z); if (vo > 0) { tmpA.copy(ASH_A).lerp(ASH_B, f1 * 1.3 - 0.2); const cr = fbm(x * 0.05 + 3, z * 0.05); if (cr > 0.62) tmpA.lerp(EMBER, clamp01((cr - 0.62) * 8) * 0.8); c.lerp(tmpA, vo) }
  const nk = snowK(x, z)
  // 산비탈은 바위, 높은 곳은 눈
  const m = mountainAmt(x, z)
  const rocky = clamp01((slope - 0.42) * 3.2) * (m > 10 || h > 30 ? 1 : 0.6)
  if (rocky > 0) c.lerp(tmpA.copy(ROCK).lerp(ROCK2, f1).lerp(ASH_A, vo * 0.85), rocky)
  if (nk > 0) c.lerp(tmpA.copy(SNOW_A).lerp(SNOW_B, f1 * 0.8 + rocky * 0.4), nk * (1 - rocky * 0.55))
  const cap = clamp01((h - 135 + f2 * 40) / 25) * (1 - rocky * 0.5) * (1 - vo)
  if (cap > 0) c.lerp(SNOW_A, cap)
  // 길
  const rd = roadDist(x, z)
  if (rd < 4) { tmpB.copy(DIRT).lerp(DESROAD, dk).lerp(SNOWROAD, nk); c.lerp(tmpB, (1 - rd / 4 * 0.65)) }
  // 바닷가 모래, 호숫가
  const sd = z - coastZ(x)
  if (sd > -45) c.lerp(SAND, clamp01((sd + 45) / 28))
  if (sd > 0 || h < 0.3) c.copy(SAND).lerp(WET, clamp01(-h / 3))
  const rv = riverAt(x, z, 50)
  if (rv && rv.d < rv.w / 2 + 7) c.lerp(sk > 0.3 ? MUD : tmpA.copy(SAND).lerp(WET, 0.35), smooth(clamp01((rv.w / 2 + 7 - rv.d) / 6)) * 0.8)
  const lake = lakeAt(x, z, 1.12)
  if (lake && h < lake.y + 1.2) c.lerp(sk > 0.3 ? MUD : SAND, 0.75)
  // 도시 안 땅
  for (const t of CTOWNS) {
    if (Math.abs(x - t.x) > t.r + 4 || Math.abs(z - t.z) > t.r + 4) continue
    const d = Math.hypot(x - t.x, z - t.z)
    if (d < t.r + 4) { const k = ((t.kind === 'capital' ? 0.2 : 0.12) + 0.6 * (1 - smooth(clamp01((d - 12) / 26)))) * (1 - smooth(clamp01((d - t.r + 10) / 14))); c.lerp(tmpA.copy(PAVE).lerp(nk > 0.5 ? SNOWROAD : dk > 0.5 ? DESROAD : PAVE, 0.5), k) }
  }
  for (const l of LANDMARKS) if (Math.abs(x - l.x) < 26 && Math.abs(z - l.z) < 26) { const d = Math.hypot(x - l.x, z - l.z); if (d < 24) c.lerp(STONE, 0.35 * (1 - d / 24)) }
}

/** 땅 색 (가운데 땅과 대륙이 부드럽게 섞여요) */
export function groundColor(x: number, z: number, h: number, slope: number, c: THREE.Color) {
  const cd = coreDist(x, z)
  if (cd <= 0) coreColor(x, z, h, c)
  else if (cd >= BLEND) macroColor(x, z, h, slope, c)
  else {
    coreColor(x, z, h, c)
    macroColor(x, z, h, slope, tmpM)
    const k = smooth(cd / BLEND)
    const r = tmpM.r, g = tmpM.g, b = tmpM.b
    c.setRGB(c.r + (r - c.r) * k, c.g + (g - c.g) * k, c.b + (b - c.b) * k)
  }
  return c.setRGB(Math.min(1, c.r * 1.12), Math.min(1, c.g * 1.12), Math.min(1, c.b * 1.12))
}

let detailTex: THREE.Texture | null = null
let groundMat: THREE.Material | null = null
/** 모든 땅 조각이 함께 쓰는 재질 */
export function terrainMaterial() {
  if (groundMat) return groundMat
  detailTex ??= groundDetail()
  // 높음 품질은 거칠기(반들·거칠)가 보이는 물리 재질로 그려요
  groundMat = PERF.hq ? new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTex, roughness: 0.94, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex })
  earthy(groundMat)
  return groundMat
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
  orsol: '오르솔', windmere: '바람언덕', gull: '갈매기 포구', frost: '서리재', egate: '동쪽 제국 관문', cheongha: '청하성', cpav: '청운 정자', bandit: '흑풍채', fort: '회색바위 요새', gate7: '태초의 문', camp7: '연합 야영지',
  elf: '엘프 왕국', dwarf: '드워프 왕국', beast: '수인 왕국', mer: '인어 왕국',
}
