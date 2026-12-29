// 넓은 대륙을 조각(256m)으로 나눠, 가까운 곳만 그때그때 만들고 먼 곳은 치워요
// 땅 조각 → 나무·풀·바위 → 몬스터 순서로 채우고, 도시와 마을은 가까이 가면 지어요
import { disposeUnshared } from '../engine/dispose'
import * as THREE from 'three'
import { heightAt, groundColor, terrainMaterial, coastZ, WATER_Y } from './terrain'
import { CAVES } from './caves'
import { PLACES, pathDist, RUNE_STONES } from './terrain'
// 왕국 국경 일대의 손으로 만든 장소 (나무와 몬스터를 두지 않아요)
// 이야기 장소 둘레는 나무·바위를 심지 않아요 (광장, 요새 마당, 문 자리)
const STORY_CLEAR: [{ x: number; y: number }, number][] = [[PLACES.fort, 34], [PLACES.rift1, 12], [PLACES.rift2, 12], [PLACES.rift3, 12], [PLACES.hideout, 9], [PLACES.gate7, 50], [PLACES.seal1, 11], [PLACES.seal2, 11], [PLACES.seal3, 11], [PLACES.camp7, 24], [PLACES.altar, 12], [PLACES.cpav, 10], [PLACES.bandit, 26]]
const HAND: [{ x: number; y: number }, number][] = [[PLACES.portal, 40], [PLACES.watch, 40], [PLACES.bgate, 26], [PLACES.border, 60], [PLACES.dragon, 50], [PLACES.grave, 30], ...RUNE_STONES.map((r) => [r, 8] as [{ x: number; y: number }, number])]
import { RIVERS, BRIDGES, riverAt, jungleK, savannaK, mushroomK, volcanoK, birchK, plateauK, flowerK, VOLCANO } from './continent'
import { CORE, WORLD, coreDist, CTOWNS, LAKES, LANDMARKS, lakeAt, lakeN, roadDist, townAt, desertK, snowK, swampK, wasteK, eastK, marchK, forestK, mountainAmt, levelAt, nationAt, type CTown, type Landmark } from './continent'
import { rng, fbm, smooth, clamp01 } from './noise'
import { Scatter, Batcher, buildHouse, buildTower, INTERIORS, WINDOW_PANES, type Chunk, type Box } from './kit'
import { watery, windy, interiors, windowPanes, LAMP_MAT, stony } from '../engine/atmos'
import { makeTent, makeCampfire } from './props'
import type { EnemyKind } from '../data'
import { PERF } from '../engine/perf'

export const CH = 256
type Collider = { x: number; z: number; r: number }

export interface StreamHost {
  group: THREE.Group
  chunks: Chunk[]
  addDynamic(key: string, cols: Collider[], boxes: Box[]): void
  removeDynamic(key: string): void
}
export interface SpawnHost {
  addSpawn(kind: EnemyKind, x: number, z: number, respawn: boolean, level: number, every: number, wild?: boolean): unknown
  removeSpawn(s: unknown): void
}
export interface TownBuilt { group: THREE.Group; cols: Collider[]; boxes: Box[]; dispose(): void; spots: TownSpots }
export interface TownSpots { waystone: THREE.Vector3; ferry?: THREE.Vector3; board?: THREE.Vector3; folk: FolkSpec[]; deck?: { x0: number; x1: number; z0: number; z1: number; y: number }; chest?: THREE.Vector3 }
export interface FolkSpec { name: string; role: string; body: 'm' | 'f'; x: number; z: number; yaw?: number; anim?: string; outfit?: string; style?: 'peasant' | 'ranger'; hat?: number; kid?: boolean; wander?: boolean }

interface TChunk {
  cx: number; cz: number; lod: 0 | 1
  mesh: THREE.Mesh | null
  scat: THREE.Group | null; scatChunks: Chunk[]; proc: THREE.Object3D[]
  hasCols: boolean
  spawns: unknown[]
  water: THREE.Mesh | null
  job: Generator<void, void> | null
  scatJob: Generator<void, void> | null
}

const key = (cx: number, cz: number) => cx * 1000 + cz

// ───── 직접 만든 식물·결정 (사막 선인장, 야자수, 대나무, 갈대, 보랏빛 결정) ─────
type Proc = { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[] }
const PROCS = new Map<string, Proc>()
function procKind(name: string): Proc {
  let p = PROCS.get(name)
  if (p) return p
  const std = (c: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })
  const merge = (list: THREE.BufferGeometry[]) => {
    const out = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n })
    let count = 0; for (const g of out) count += g.attributes.position.count
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2)
    let o = 0
    for (const g of out) { pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, o * 2); o += g.attributes.position.count }
    const r = new THREE.BufferGeometry()
    r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); r.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return r
  }
  const T = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)))
  if (name === 'cactus') {
    const body = [T(new THREE.CylinderGeometry(0.32, 0.38, 3.2, 10), 0, 1.6, 0), T(new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 3.2, 0)]
    for (const s of [-1, 1]) {
      const h = s > 0 ? 1.4 : 1.9
      body.push(T(new THREE.CylinderGeometry(0.2, 0.2, 0.8, 8), s * 0.55, h, 0, 0, 0, Math.PI / 2))
      body.push(T(new THREE.CylinderGeometry(0.2, 0.22, 1.1, 8), s * 0.92, h + 0.5, 0))
      body.push(T(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), s * 0.92, h + 1.05, 0))
    }
    p = { parts: [{ geo: merge(body), mat: std(0x5a8a3a) }] }
  } else if (name === 'palm') {
    const trunk: THREE.BufferGeometry[] = []
    for (let i = 0; i < 7; i++) trunk.push(T(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 1.05, 7), i * i * 0.025, 0.5 + i * 1.0, 0, 0, 0, -0.04 * i))
    const leaves: THREE.BufferGeometry[] = []
    for (let k = 0; k < 8; k++) {
      const g = new THREE.PlaneGeometry(0.9, 3.2, 1, 6)
      const pp = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pp.count; i++) { const v = pp.getY(i) + 1.6; pp.setXYZ(i, pp.getX(i) * (1 - v / 3.6), -v * v * 0.12, -v) }
      g.computeVertexNormals()
      leaves.push(T(g, 1.2, 7.1, 0, 0, (k / 8) * Math.PI * 2, 0))
    }
    const lm = std(0x4a8a3a, { side: THREE.DoubleSide }); windy(lm, 0.6)
    p = { parts: [{ geo: merge(trunk), mat: std(0x8a6a4a) }, { geo: merge(leaves), mat: lm }] }
  } else if (name === 'bamboo') {
    const st: THREE.BufferGeometry[] = [], lv: THREE.BufferGeometry[] = []
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4, r = 0.3 + (k % 3) * 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6 + (k % 4) * 1.6
      st.push(T(new THREE.CylinderGeometry(0.07, 0.09, h, 6), x, h / 2, z, 0.04 * Math.cos(a), 0, 0.04 * Math.sin(a)))
      for (let j = 1; j < h; j += 1.1) st.push(T(new THREE.TorusGeometry(0.085, 0.018, 4, 8), x, j, z, Math.PI / 2))
      for (let j = 0; j < 4; j++) { const g = new THREE.PlaneGeometry(0.16, 1.1); lv.push(T(g, x + Math.cos(j * 1.6) * 0.4, h - 0.6 - j * 0.7, z + Math.sin(j * 1.6) * 0.4, 0.6, j * 1.6, 0.9)) }
    }
    const lm = std(0x7aa84a, { side: THREE.DoubleSide }); windy(lm, 0.8)
    p = { parts: [{ geo: merge(st), mat: std(0x8aa85a) }, { geo: merge(lv), mat: lm }] }
  } else if (name === 'reeds') {
    const lv: THREE.BufferGeometry[] = []
    for (let k = 0; k < 9; k++) { const g = new THREE.PlaneGeometry(0.08, 1.8); lv.push(T(g, Math.cos(k * 2.1) * 0.4, 0.9, Math.sin(k * 2.1) * 0.4, 0.1, k * 0.7, 0.08 * Math.cos(k))) ; if (k % 3 === 0) lv.push(T(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 5), Math.cos(k * 2.1) * 0.4, 1.85, Math.sin(k * 2.1) * 0.4)) }
    const m = std(0x8a8a4a, { side: THREE.DoubleSide }); windy(m, 1)
    p = { parts: [{ geo: merge(lv), mat: m }] }
  } else if (name === 'crystal') {
    const c: THREE.BufferGeometry[] = []
    for (let k = 0; k < 5; k++) { const h = 1.6 + (k % 3) * 1.4; c.push(T(new THREE.OctahedronGeometry(0.5, 0), Math.cos(k * 1.3) * 0.7 * (k ? 1 : 0), h * 0.45, Math.sin(k * 1.3) * 0.7 * (k ? 1 : 0), 0.25 * Math.cos(k * 2), k, 0.25 * Math.sin(k * 2))); c[c.length - 1].scale(1, h, 1) }
    p = { parts: [{ geo: merge(c), mat: std(0x9a5ad8, { emissive: 0x6a2ab0, emissiveIntensity: 0.9, roughness: 0.3, flatShading: true }) }] }
  } else if (name === 'snowrock') {
    const g = new THREE.DodecahedronGeometry(1.2, 0); g.scale(1.3, 0.7, 1)
    const sm = std(0xe8eef4, { flatShading: true }); stony(sm, false)
    p = { parts: [{ geo: g, mat: sm }] }
  } else if (name === 'giantshroom' || name === 'shroomlet') {
    // 큰 버섯: 굵은 줄기, 넓은 갓, 갓 밑의 주름, 갓 위의 흰 점
    const big = name === 'giantshroom'
    const H = big ? 5.5 : 1.1, R = big ? 3.2 : 0.7
    const stem: THREE.BufferGeometry[] = [T(new THREE.CylinderGeometry(R * 0.16, R * 0.24, H, 10), 0, H / 2, 0, 0.05, 0, 0.04)]
    if (big) stem.push(T(new THREE.TorusGeometry(R * 0.2, R * 0.05, 5, 12), 0, H * 0.72, 0, Math.PI / 2))
    const cg = new THREE.SphereGeometry(R, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42); cg.scale(1, 0.55, 1)
    const under = T(new THREE.CircleGeometry(R * 0.93, 18), 0, H + R * 0.12, 0, Math.PI / 2)
    const dots: THREE.BufferGeometry[] = []
    for (let k = 0; k < (big ? 14 : 6); k++) { const a = k * 2.4, rr = R * (0.25 + (k % 4) * 0.17); const y = Math.sqrt(Math.max(0, 1 - (rr / R) ** 2)) * R * 0.55; dots.push(T(new THREE.SphereGeometry(R * 0.07, 6, 4), Math.cos(a) * rr, H + y - R * 0.02, Math.sin(a) * rr)) }
    const capC = big ? 0x9a4a8a : 0xb05a3a
    p = { parts: [
      { geo: merge(stem), mat: std(0xb8ab98) },
      { geo: T(cg, 0, H - R * 0.05, 0), mat: std(capC, { roughness: 0.6 }) },
      { geo: under, mat: std(0xd8b8d0, { side: THREE.DoubleSide, emissive: big ? 0x6a3aa0 : 0x000000, emissiveIntensity: 0.5 }) },
      { geo: merge(dots), mat: std(0xf4f0e8, { emissive: big ? 0xb090ff : 0x000000, emissiveIntensity: 0.6 }) },
    ] }
  } else if (name === 'acacia') {
    // 사바나 나무: 가늘게 갈라진 줄기 위로 납작하고 넓은 잎
    const tr: THREE.BufferGeometry[] = [T(new THREE.CylinderGeometry(0.2, 0.3, 3.2, 7), 0, 1.6, 0, 0, 0, 0.12)]
    const lf: THREE.BufferGeometry[] = []
    for (const [a, l] of [[0.5, 2.6], [2.6, 2.2], [4.4, 2.4]] as const) {
      const dx = Math.cos(a), dz = Math.sin(a)
      tr.push(T(new THREE.CylinderGeometry(0.1, 0.16, l, 6), 0.2 + dx * l * 0.35, 3.0 + l * 0.35, dz * l * 0.35, dz * 0.75, 0, -dx * 0.75))
      const g = new THREE.SphereGeometry(2.1, 10, 5); g.scale(1, 0.22, 1)
      lf.push(T(g, 0.2 + dx * l * 0.75, 3.2 + l * 0.72, dz * l * 0.75))
    }
    const g = new THREE.SphereGeometry(2.6, 12, 5); g.scale(1, 0.2, 1); lf.push(T(g, 0.3, 4.6, 0))
    const lm = std(0x7a8a3a, { flatShading: true }); windy(lm, 0.3)
    p = { parts: [{ geo: merge(tr), mat: std(0x5a4430) }, { geo: merge(lf), mat: lm }] }
  } else if (name === 'jungletree') {
    // 정글 나무: 곧게 솟은 줄기, 뿌리, 위쪽 큰 잎 덩어리, 늘어진 덩굴
    const tr: THREE.BufferGeometry[] = [T(new THREE.CylinderGeometry(0.32, 0.5, 11, 9), 0, 5.5, 0)]
    for (let k = 0; k < 5; k++) { const a = k * 1.26; tr.push(T(new THREE.ConeGeometry(0.35, 1.8, 5), Math.cos(a) * 0.55, 0.6, Math.sin(a) * 0.55, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6)) }
    const lf: THREE.BufferGeometry[] = []
    for (let k = 0; k < 7; k++) { const a = k * 0.9, rr = k ? 2.1 : 0; const g = new THREE.IcosahedronGeometry(k ? 1.8 : 2.4, 0); g.scale(1, 0.6, 1); lf.push(T(g, Math.cos(a) * rr, 11 + (k % 3) * 0.5, Math.sin(a) * rr)) }
    for (let k = 0; k < 9; k++) { const g = new THREE.PlaneGeometry(1.1, 2.4); lf.push(T(g, Math.cos(k * 0.7) * 2.6, 10, Math.sin(k * 0.7) * 2.6, -0.9, k * 0.7, 0)) }
    const vine: THREE.BufferGeometry[] = []
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3, l = 3 + (k % 3) * 1.6; vine.push(T(new THREE.CylinderGeometry(0.04, 0.04, l, 4), Math.cos(a) * 2.3, 10.5 - l / 2, Math.sin(a) * 2.3)) }
    const lm = std(0x2f7a2a, { flatShading: true, side: THREE.DoubleSide }); windy(lm, 0.4)
    p = { parts: [{ geo: merge(tr), mat: std(0x6a5a44) }, { geo: merge(lf), mat: lm }, { geo: merge(vine), mat: std(0x3e6a26) }] }
  } else if (name === 'fern_big') {
    const lv: THREE.BufferGeometry[] = []
    for (let k = 0; k < 8; k++) {
      const g = new THREE.PlaneGeometry(0.7, 2.6, 1, 5)
      const pp = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pp.count; i++) { const v = pp.getY(i) + 1.3; pp.setXYZ(i, pp.getX(i) * (1 - v / 2.9), v * 0.7 - v * v * 0.12, -v * 0.8) }
      g.computeVertexNormals(); lv.push(T(g, 0, 0.1, 0, 0, k * 0.785, 0))
    }
    const m = std(0x3a8a32, { side: THREE.DoubleSide }); windy(m, 0.7)
    p = { parts: [{ geo: merge(lv), mat: m }] }
  } else if (name === 'lavarock') {
    // 화산암: 검은 바위 틈으로 붉은 빛이 새어 나와요
    const g = new THREE.DodecahedronGeometry(1.2, 0); g.scale(1.3, 0.8, 1.1)
    const cr: THREE.BufferGeometry[] = []
    for (let k = 0; k < 4; k++) { const a = k * 1.6; cr.push(T(new THREE.BoxGeometry(0.06, 0.9, 1.3), Math.cos(a) * 0.95, 0.15, Math.sin(a) * 0.95, 0.2, a, 0.15)) }
    const lm = std(0x2a2624, { flatShading: true, roughness: 1 }); stony(lm, false)
    p = { parts: [{ geo: g, mat: lm }, { geo: merge(cr), mat: std(0xff6a1a, { emissive: 0xff4a0a, emissiveIntensity: 2.2 }) }] }
  } else if (name === 'charred') {
    const tr: THREE.BufferGeometry[] = [T(new THREE.CylinderGeometry(0.12, 0.3, 5, 6), 0, 2.5, 0, 0.05)]
    for (let k = 0; k < 3; k++) { const a = k * 2.1; tr.push(T(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5), Math.cos(a) * 0.5, 3.3 + k * 0.5, Math.sin(a) * 0.5, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9)) }
    p = { parts: [{ geo: merge(tr), mat: std(0x1e1a18, { roughness: 1 }) }] }
  } else if (name === 'termite') {
    const g: THREE.BufferGeometry[] = [T(new THREE.ConeGeometry(0.9, 2.8, 8), 0, 1.4, 0), T(new THREE.ConeGeometry(0.45, 1.6, 7), 0.5, 1.6, 0.2, 0, 0, -0.15)]
    p = { parts: [{ geo: merge(g), mat: std(0xb07a4a, { flatShading: true, roughness: 1 }) }] }
  } else {
    p = { parts: [] }
  }
  PROCS.set(name, p)
  return p
}

// 나라와 땅에 맞는 몬스터
export function foesAt(x: number, z: number, r: () => number): EnemyKind[] {
  const wk = wasteK(x, z), dk = desertK(x, z), sk = snowK(x, z), wk2 = swampK(x, z), ek = eastK(x, z), mk = marchK(x, z)
  const m = mountainAmt(x, z)
  const pick = (...opts: EnemyKind[][]) => opts[(r() * opts.length) | 0]
  if (volcanoK(x, z) > 0.5) return pick(['golem'], ['fiend', 'fiend', 'warlock'], ['drake'], ['skknight', 'skmage', 'skeleton'], ['greatknight', 'darkknight'], ['colossus'])
  if (jungleK(x, z) > 0.5) return pick(['assassin', 'assassin'], ['wolf', 'wolf', 'wolf'], ['sporeking', 'mutant'], ['raider', 'raider', 'crossbowman'], ['mushbrute', 'toadman'], ['bandit', 'crossbowman'], ['bat', 'bat', 'spikeblob'])
  if (mushroomK(x, z) > 0.5) return pick(['sporeking'], ['mushbrute', 'warlock'], ['wraith', 'wraith', 'cultist'], ['skullghost', 'phantom'], ['warlock', 'warlock', 'cultist'], ['spikeblob', 'spikeblob', 'bat'])
  if (savannaK(x, z) > 0.5) return pick(['bison', 'bison', 'bison'], ['wolf', 'wolf', 'wolf', 'wolf'], ['bandit', 'bandit', 'crossbowman'], ['raider', 'raider', 'raider'], ['fox', 'bison'], ['orcbrute', 'raider'])
  if (plateauK(x, z) > 0.5) return pick(['golem'], ['drake'], ['bandit', 'crossbowman', 'skknight'], ['yeti'], ['raider', 'raider', 'berserker'], ['greatknight'])
  if (wk > 0.4) return pick(['fiend', 'fiend'], ['mutant', 'mutant', 'mutant'], ['wraith', 'fiend'], ['colossus'], ['golem', 'mutant'], ['squid', 'fiend'], ['darkknight', 'darkknight', 'warlock'])
  if (dk > 0.5) return pick(['skeleton', 'skrogue', 'skknight'], ['skmage', 'skrogue', 'skrogue'], ['assassin', 'assassin'], ['golem'], ['bandit', 'bandit', 'crossbowman'], ['raider', 'raider'])
  if (sk > 0.5) return pick(['snowyeti'], ['snowyeti', 'wolf', 'wolf'], ['yeti'], ['wolf', 'wolf', 'wolf'], ['berserker', 'berserker'], ['berserker', 'crossbowman'], ['drake'])
  if (wk2 > 0.5) return pick(['skullghost', 'skullghost'], ['toadman', 'toadman', 'toadman'], ['phantom', 'phantom'], ['sporeking', 'warlock'], ['skmage', 'skeleton'], ['warlock', 'cultist'], ['bat', 'bat', 'toadman'])
  if (m > 60) return pick(['drake'], ['golem'], ['skeleton', 'skknight'], ['snowyeti'], ['berserker', 'raider'], ['greatknight'])
  if (ek > 0.5) return pick(['bandit', 'bandit', 'bandit'], ['assassin', 'duelist'], ['wolf', 'wolf'], ['fox', 'fox'], ['crossbowman', 'bandit'], ['skrogue', 'bandit'])
  if (mk > 0.4) return pick(['wraith', 'cultist'], ['wolf', 'wolf', 'wolf'], ['skeleton', 'skmage'], ['phantom', 'phantom'], ['darkknight', 'darkknight'], ['darkknight', 'warlock'], ['greatknight'])
  if (lakeAt(x, z, 1.8)) return pick(['smuggler', 'smuggler'], ['wolf', 'wolf'], ['bison', 'bison'], ['crossbowman', 'smuggler'])
  if (z > coastZ(x) - 160) return pick(['corsair', 'smuggler'], ['smuggler', 'smuggler'], ['corsair', 'crossbowman'], ['raider', 'corsair'])
  if (forestK(x, z) > 0.5) return pick(['wolf', 'wolf', 'wolf'], ['fox', 'fox', 'wolf'], ['bandit', 'bandit', 'crossbowman'], ['mushbrute'], ['raider', 'raider'], ['bandit', 'crossbowman', 'crossbowman'])
  return pick(['wolf', 'wolf', 'wolf'], ['fox', 'fox', 'fox'], ['bison', 'bison'], ['bandit', 'bandit', 'crossbowman'], ['cultist', 'wolf'], ['skrogue', 'skeleton'], ['raider', 'raider'], ['darkknight', 'wolf'], ['orcbrute', 'raider', 'raider'])
}

/** 천천히 도는 풍차 날개 */
const SPIN: { o: THREE.Object3D; root: THREE.Object3D; v: number; on?: boolean }[] = []
function tickSpin(dt: number) { for (let i = SPIN.length - 1; i >= 0; i--) { const s = SPIN[i]; if (!s.root.parent) { if (s.on) SPIN.splice(i, 1); continue } s.on = true; s.o.rotation.z += s.v * dt } }
const POI_BOX = new THREE.BoxGeometry(1, 1, 1), POI_CYL = new THREE.CylinderGeometry(0.5, 0.55, 1, 9)
const POI_MAT = {
  stone: new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 0.95 }),
  moss: new THREE.MeshStandardMaterial({ color: 0x6a7a5a, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 }),
  log: new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.95 }),
  hay: new THREE.MeshStandardMaterial({ color: 0xc8a858, roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.9 }),
  plaster: new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.95 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x8a4a32, roughness: 0.8, flatShading: true }),
  sail: new THREE.MeshStandardMaterial({ color: 0xece4d0, roughness: 0.9, side: THREE.DoubleSide }),
  grave: new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: 1 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0xa83a2a, roughness: 0.9, side: THREE.DoubleSide }),
  glow: new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x4ab8ff, emissiveIntensity: 1.4 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xd8bc8a, roughness: 1 }),
  bone: new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.8 }),
}

export class Streamer {
  private chunks = new Map<number, TChunk>()
  private queue: { c: TChunk; gen: Generator<void, void>; scat: boolean }[] = []
  private planT = 0
  private seg0: number; private seg0core: number
  private R0 = 250; private R1 = 720
  private scatterR = 300
  private lakeWater: THREE.Mesh[] = []
  private hi: boolean
  /** 지어진 도시와 마을 */
  towns = new Map<string, TownBuilt>()
  private townJobs = new Map<string, Generator<void, TownBuilt>>()
  private marks = new Map<string, TownBuilt>()
  private markJobs = new Map<string, Generator<void, TownBuilt>>()
  onTownBuilt: (t: CTown, b: TownBuilt) => void = () => {}
  onTownRemoved: (t: CTown) => void = () => {}
  onMarkBuilt: (id: string, b: TownBuilt) => void = () => {}
  onMarkRemoved: (id: string) => void = () => {}
  townBuilder: ((t: CTown) => Generator<void, TownBuilt>) | null = null
  markBuilder: ((l: Landmark) => Generator<void, TownBuilt>) | null = null
  spawns: SpawnHost | null = null
  private last = new THREE.Vector2(1e9, 1e9)

  constructor(private host: StreamHost, quality: 'low' | 'high') {
    this.hi = quality === 'high'
    this.seg0 = this.hi ? 96 : 64
    this.seg0core = this.hi ? 160 : 110
    if (!this.hi) { this.R0 = 200; this.R1 = 560; this.scatterR = 240 }
    if (PERF.potato) { this.R0 = 140; this.R1 = 380; this.scatterR = 140; this.seg0 = 40; this.seg0core = 72 }
    this.buildLakes()
  }

  // ───── 호수 물 (여섯 개라 미리 다 만들어 둬요) ─────
  private buildLakes() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x5a9ab8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 })
    watery(mat)
    for (const l of LAKES) {
      const shape = new THREE.Shape()
      const N = 72
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2
        // 구불구불한 물가를 따라 바깥쪽으로 조금 넉넉히
        let rr = l.r * 0.5
        for (let s = 0; s < 30; s++) { const x = l.x + Math.cos(a) * rr, z = l.z + Math.sin(a) * rr; if (lakeN(l, x, z) > 1.1) break; rr += l.r * 0.04 }
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr
        i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)
      }
      const geo = new THREE.ShapeGeometry(shape)
      geo.rotateX(-Math.PI / 2)
      const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 14, pos.getZ(i) / 14)
      const m = new THREE.Mesh(geo, mat)
      m.position.set(l.x, l.y, l.z)
      m.receiveShadow = true
      this.host.group.add(m)
      this.lakeWater.push(m)
    }
    // 강: 물줄기를 따라 띠 모양 물
    const rmat = mat.clone(); rmat.color.set(0x5aa0c0); rmat.side = THREE.DoubleSide
    watery(rmat)
    for (const r of RIVERS) {
      const pos: number[] = [], uvs: number[] = [], idx: number[] = []
      const n = r.pts.length
      let along = 0
      for (let i = 0; i < n - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1]
        const len = Math.hypot(bx - ax, bz - az), steps = Math.max(2, Math.ceil(len / 16))
        for (let k = i ? 1 : 0; k <= steps; k++) {
          const t = k / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t
          // 앞뒤 방향의 평균으로 옆쪽을 정해요
          const nx = -(bz - az) / len, nz = (bx - ax) / len
          const w = (r.w0 + (r.w1 - r.w0) * ((i + t) / (n - 1))) / 2 + 6
          const y = r.lv[i] + (r.lv[i + 1] - r.lv[i]) * t
          const base = pos.length / 3
          pos.push(x + nx * w, y, z + nz * w, x - nx * w, y, z - nz * w)
          uvs.push(0, along / 14, (w * 2) / 14, along / 14)
          if (base > 0) idx.push(base - 2, base - 1, base, base - 1, base + 1, base)
          along += len / steps
        }
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere()
      const m = new THREE.Mesh(geo, rmat)
      m.receiveShadow = true
      this.host.group.add(m)
      this.lakeWater.push(m)
    }
    // 다리: 돌 아치 다리 (길이 강을 건너는 곳마다)
    const stone = new THREE.MeshStandardMaterial({ color: 0xa89c88, roughness: 0.9 })
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.9 })
    for (const b of BRIDGES) {
      const g = new THREE.Group()
      const deck = new THREE.Mesh(new THREE.BoxGeometry(b.len, 0.6, 6.4), stone); deck.position.y = -0.25
      g.add(deck)
      for (const s2 of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(b.len, 0.9, 0.4), stone); rail.position.set(0, 0.45, s2 * 3.1); g.add(rail)
        for (let i = 0; i <= Math.floor(b.len / 6); i++) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), stone); post.position.set(-b.len / 2 + i * 6, 0.65, s2 * 3.1); g.add(post) }
      }
      // 옆벽과 아치 (물이 아치 밑으로 흘러요)
      const dark = new THREE.MeshBasicMaterial({ color: 0x0c1418 })
      for (const s2 of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(b.len, 5, 0.6), stone); wall.position.set(0, -2.8, s2 * 3.3); g.add(wall)
        const hole = new THREE.Mesh(new THREE.CircleGeometry(3.4, 18, 0, Math.PI), dark); hole.position.set(0, -5.3, s2 * 3.62); if (s2 < 0) hole.rotation.y = Math.PI; g.add(hole)
      }
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2, 0.3), wood); lamp.position.set(b.len / 2 - 0.5, 1.2, 3.1); g.add(lamp)
      g.position.set(b.x, b.y, b.z); g.rotation.y = -b.ang
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
      this.host.group.add(g)
      this.lakeWater.push(g as unknown as THREE.Mesh)
    }
  }

  private dist(c: { cx: number; cz: number }, x: number, z: number) {
    const x0 = c.cx * CH, z0 = c.cz * CH
    const dx = Math.max(x0 - x, 0, x - (x0 + CH)), dz = Math.max(z0 - z, 0, z - (z0 + CH))
    return Math.hypot(dx, dz)
  }

  /** 매 프레임: 필요한 조각을 정하고, 정해진 시간만큼만 만들어요 */
  update(x: number, z: number, dt: number, budgetMs = 5) {
    tickSpin(dt)
    if (x > 30000 || x < -30000) return
    this.planT -= dt
    if (Math.hypot(x - this.last.x, z - this.last.y) > 24 || this.planT <= 0) { this.planT = 0.8; this.last.set(x, z); this.plan(x, z) }
    const t0 = performance.now()
    while (this.queue.length && performance.now() - t0 < budgetMs) this.step(this.queue[0])
    // 도시와 이름난 곳
    for (const [id, job] of this.townJobs) {
      if (performance.now() - t0 > budgetMs + 4) break
      const r = job.next()
      if (r.done) { this.townJobs.delete(id); const t = CTOWNS.find((k) => k.id === id)!; this.towns.set(id, r.value); this.host.group.add(r.value.group); this.host.addDynamic('town:' + id, r.value.cols, r.value.boxes); this.onTownBuilt(t, r.value) }
    }
    for (const [id, job] of this.markJobs) {
      if (performance.now() - t0 > budgetMs + 4) break
      const r = job.next()
      if (r.done) { this.markJobs.delete(id); this.marks.set(id, r.value); this.host.group.add(r.value.group); this.host.addDynamic('mark:' + id, r.value.cols, r.value.boxes); this.onMarkBuilt(id, r.value) }
    }
  }

  /** 순간이동 직후: 발밑 땅을 바로 다 만들어요 */
  private step(j: { c: TChunk; gen: Generator<void, void>; scat: boolean }) {
    const r = j.gen.next()
    if (!r.done) return
    this.queue.splice(this.queue.indexOf(j), 1)
    if (j.scat) j.c.scatJob = null
    else j.c.job = null
  }

  ensure(x: number, z: number) {
    this.last.set(x, z)
    this.plan(x, z)
    for (let pass = 0; pass < 2; pass++) {
      for (const j of [...this.queue]) {
        if (this.dist(j.c, x, z) > (j.scat ? 60 : this.R0 + 40)) continue
        while (this.queue.includes(j)) this.step(j)
      }
      this.plan(x, z)
    }
    for (const [id, job] of this.townJobs) {
      const t = CTOWNS.find((k) => k.id === id)!
      if (Math.hypot(x - t.x, z - t.z) > t.r + 150) continue
      let r = job.next(); while (!r.done) r = job.next()
      this.townJobs.delete(id); this.towns.set(id, r.value); this.host.group.add(r.value.group); this.host.addDynamic('town:' + id, r.value.cols, r.value.boxes); this.onTownBuilt(t, r.value)
    }
  }

  private plan(x: number, z: number) {
    const R = this.R1 + 40
    const c0x = Math.floor((x - R) / CH), c1x = Math.floor((x + R) / CH), c0z = Math.floor((z - R) / CH), c1z = Math.floor((z + R) / CH)
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      if (cx * CH > WORLD.maxX + 200 || (cx + 1) * CH < WORLD.minX - 200 || cz * CH > WORLD.maxZ + 900 || (cz + 1) * CH < WORLD.minZ - 200) continue
      const d = this.dist({ cx, cz }, x, z)
      const want: 0 | 1 | -1 = d < this.R0 ? 0 : d < this.R1 ? 1 : -1
      if (want < 0) continue
      const k = key(cx, cz)
      let c = this.chunks.get(k) as TChunk
      if (!c) { c = { cx, cz, lod: want as 0 | 1, mesh: null, scat: null, scatChunks: [], proc: [], hasCols: false, spawns: [], water: null, job: null, scatJob: null }; this.chunks.set(k, c); this.schedule(c, want as 0 | 1) }
      else if (want === 0 && c.lod === 1 && !c.job) this.schedule(c, 0)
      if (d < this.scatterR && c.mesh && !c.scat && !c.scatJob) { c.scatJob = this.scatter(c); this.queue.push({ c, gen: c.scatJob, scat: true }) }
    }
    // 멀어진 조각은 치워요 (조금 여유를 두고)
    for (const [k, c] of this.chunks) {
      const d = this.dist(c, x, z)
      if (d > this.R1 + 160) { this.drop(c); this.chunks.delete(k); continue }
      if (c.lod === 0 && d > this.R0 + 160 && !c.job) this.schedule(c, 1)
      if (c.scat && d > this.scatterR + 140) this.dropScatter(c)
    }
    this.queue = this.queue.filter((j) => this.chunks.get(key(j.c.cx, j.c.cz)) === j.c)
    this.queue.sort((a, b) => this.dist(a.c, x, z) - this.dist(b.c, x, z) + (a.scat ? 60 : 0) - (b.scat ? 60 : 0))
    // 도시: 650m 안이면 짓고 1000m 밖이면 치워요
    for (const t of CTOWNS) {
      const d = Math.hypot(x - t.x, z - t.z) - t.r
      if (d < 650 && !this.towns.has(t.id) && !this.townJobs.has(t.id) && this.townBuilder) this.townJobs.set(t.id, this.townBuilder(t))
      if (d > 1000) {
        this.townJobs.delete(t.id)
        const b = this.towns.get(t.id)
        if (b) { const top = rootOf(b.group); b.group.removeFromParent(); b.dispose(); disposeUnshared(b.group, top); this.towns.delete(t.id); this.host.removeDynamic('town:' + t.id); this.onTownRemoved(t) }
      }
    }
    for (const l of LANDMARKS) {
      const d = Math.hypot(x - l.x, z - l.z)
      if (d < 500 && !this.marks.has(l.id) && !this.markJobs.has(l.id) && this.markBuilder) this.markJobs.set(l.id, this.markBuilder(l))
      if (d > 800) {
        this.markJobs.delete(l.id)
        const b = this.marks.get(l.id)
        if (b) { const top = rootOf(b.group); b.group.removeFromParent(); b.dispose(); disposeUnshared(b.group, top); this.marks.delete(l.id); this.host.removeDynamic('mark:' + l.id); this.onMarkRemoved(l.id) }
      }
    }
  }

  private schedule(c: TChunk, lod: 0 | 1) {
    const old = this.queue.find((j) => j.c === c && !j.scat)
    if (old) this.queue.splice(this.queue.indexOf(old), 1)
    c.job = this.buildJob(c, lod)
    this.queue.push({ c, gen: c.job, scat: false })
  }

  private drop(c: TChunk) {
    c.scatJob = null
    if (c.mesh) { c.mesh.removeFromParent(); c.mesh.geometry.dispose(); c.mesh = null }
    if (c.water) { c.water.removeFromParent(); c.water.geometry.dispose(); c.water = null }
    this.dropScatter(c)
    c.job = null
  }
  private dropScatter(c: TChunk) {
    if (c.scat) {
      c.scat.removeFromParent()
      c.scat.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else if ((o as THREE.Mesh).isMesh) { const ge = (o as THREE.Mesh).geometry; if (ge !== POI_BOX && ge !== POI_CYL) ge.dispose() } })
      c.scat = null
      for (const sc of c.scatChunks) { const i = this.host.chunks.indexOf(sc); if (i >= 0) this.host.chunks.splice(i, 1) }
      c.scatChunks = []
    }
    for (const p of c.proc) { p.removeFromParent(); (p as THREE.InstancedMesh).dispose?.() }
    c.proc = []
    if (c.hasCols) { this.host.removeDynamic('ch:' + key(c.cx, c.cz)); c.hasCols = false }
    if (this.spawns) for (const s of c.spawns) this.spawns.removeSpawn(s)
    c.spawns = []
  }

  private overlapsCore(c: TChunk) {
    const x0 = c.cx * CH, z0 = c.cz * CH
    return x0 < CORE.maxX + 60 && x0 + CH > CORE.minX - 60 && z0 < CORE.maxZ + 60 && z0 + CH > CORE.minZ - 60
  }

  // ───── 땅 조각 하나 만들기 (여러 프레임에 나눠서) ─────
  private *buildJob(c: TChunk, lod: 0 | 1): Generator<void, void> {
    const n = lod === 0 ? (this.overlapsCore(c) ? this.seg0core : this.seg0) : 20
    const x0 = c.cx * CH, z0 = c.cz * CH, step = CH / n
    const W = n + 3
    const H = new Float32Array(W * W)
    for (let j = 0; j < W; j++) {
      const z = z0 + (j - 1) * step
      for (let i = 0; i < W; i++) H[j * W + i] = heightAt(x0 + (i - 1) * step, z)
      if (j % 12 === 11) yield
    }
    const V = (n + 1) * (n + 1)
    const pos = new Float32Array((V + 4 * (n + 1)) * 3), nor = new Float32Array((V + 4 * (n + 1)) * 3), col = new Float32Array((V + 4 * (n + 1)) * 3), uv = new Float32Array((V + 4 * (n + 1)) * 2)
    const tc = new THREE.Color(), nv = new THREE.Vector3()
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const v = j * (n + 1) + i
        const x = x0 + i * step, z = z0 + j * step, h = H[(j + 1) * W + i + 1]
        nv.set(H[(j + 1) * W + i] - H[(j + 1) * W + i + 2], 2 * step, H[j * W + i + 1] - H[(j + 2) * W + i + 1]).normalize()
        pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = z
        nor[v * 3] = nv.x; nor[v * 3 + 1] = nv.y; nor[v * 3 + 2] = nv.z
        groundColor(x, z, h, 1 - nv.y * nv.y, tc)
        col[v * 3] = tc.r; col[v * 3 + 1] = tc.g; col[v * 3 + 2] = tc.b
        uv[v * 2] = x / 7; uv[v * 2 + 1] = z / 7
      }
      if (j % 10 === 9) yield
    }
    // 가장자리 치마 (옆 조각과 해상도가 달라도 틈이 안 보이게)
    const idx: number[] = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, d = a + (n + 1), e = d + 1
      idx.push(a, d, b, b, d, e)
    }
    const edges = [
      Array.from({ length: n + 1 }, (_, i) => i),
      Array.from({ length: n + 1 }, (_, i) => n * (n + 1) + i),
      Array.from({ length: n + 1 }, (_, j) => j * (n + 1)),
      Array.from({ length: n + 1 }, (_, j) => j * (n + 1) + n),
    ]
    let sv = V
    for (const e of edges) {
      const base = sv
      for (const v of e) {
        pos[sv * 3] = pos[v * 3]; pos[sv * 3 + 1] = pos[v * 3 + 1] - 6; pos[sv * 3 + 2] = pos[v * 3 + 2]
        nor.copyWithin(sv * 3, v * 3, v * 3 + 3); col.copyWithin(sv * 3, v * 3, v * 3 + 3); uv.copyWithin(sv * 2, v * 2, v * 2 + 2)
        sv++
      }
      for (let k = 0; k < e.length - 1; k++) { const a = e[k], b = e[k + 1], s0 = base + k, s1 = base + k + 1; idx.push(a, s0, b, b, s0, s1, a, b, s0, b, s1, s0) }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo, terrainMaterial())
    mesh.receiveShadow = true
    if (c.mesh) { c.mesh.removeFromParent(); c.mesh.geometry.dispose() }
    c.mesh = mesh
    c.lod = lod
    this.host.group.add(mesh)
    // 늪 물웅덩이
    if (!c.water && swampK(x0 + CH / 2, z0 + CH / 2) > 0.2) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(CH, CH), swampWater())
      w.rotation.x = -Math.PI / 2
      w.position.set(x0 + CH / 2, 0.95, z0 + CH / 2)
      this.host.group.add(w)
      c.water = w
    }
  }

  // ───── 나무, 풀, 바위 심기 ─────
  /** 들판의 새 볼거리: 농가, 무너진 망루, 풍차, 묘지, 상단 야영지, 사냥꾼 오두막, 길가 사당. 지었으면 true */
  private poi2(g: THREE.Group, cols: Collider[], boxes: Box[], getB: () => Batcher, x: number, z: number, h: number, r: () => number, foes: [number, number, EnemyKind[]][], k: { dk: number; sk: number; wk: number; sw: number; ek: number; west: boolean }) {
    const UP = new THREE.Vector3(0, 1, 0)
    const ry = r() * Math.PI * 2, cs = Math.cos(ry), sn = Math.sin(ry)
    const L = (dx: number, dz: number) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs] as const
    const Y = (px: number, pz: number) => heightAt(px, pz)
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rot = ry) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(px, py, pz); o.rotation.y = rot; o.castShadow = true; o.receiveShadow = true; g.add(o); return o }
    const bx = (dx: number, dz: number, w: number, hh: number, d: number, m: THREE.Material, lift = 0, rot = ry) => { const [px, pz] = L(dx, dz); return mesh(POI_BOX, m, px, Y(px, pz) + hh / 2 + lift, pz, w, hh, d, rot) }
    const flatOk = (rad: number) => { let lo = Infinity, hi = -Infinity; for (const [ox, oz] of [[rad, 0], [-rad, 0], [0, rad], [0, -rad], [0, 0]]) { const v = Y(x + ox, z + oz); lo = Math.min(lo, v); hi = Math.max(hi, v) } return hi - lo < 2.2 }
    const house = (dx: number, dz: number, w: 4 | 6 | 8, l: number, floors: 1 | 2, pal: { plaster?: number[]; roof?: number[] }, chimney = true, rot = 0) => {
      const [px, pz] = L(dx, dz), gy = Y(px, pz)
      const m = new THREE.Matrix4().compose(new THREE.Vector3(px, gy, pz), new THREE.Quaternion().setFromAxisAngle(UP, ry + rot), new THREE.Vector3(1, 1, 1))
      const b = buildHouse(getB(), m, { w, l, floors, brick: r() < 0.4, seed: Math.floor(r() * 99999) + 1, chimney, palette: pal })
      mesh(POI_BOX, POI_MAT.stone, px, gy - 0.25, pz, w + 0.5, 0.9, l + 0.5, ry + rot)
      boxes.push({ x: px, z: pz, hw: b.hw, hd: b.hd, rot: ry + rot })
    }
    const hay = (dx: number, dz: number) => { const [px, pz] = L(dx, dz); mesh(POI_CYL, POI_MAT.hay, px, Y(px, pz) + 0.6, pz, 1.3, 1.2, 1.3, 0); const c = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.6, 10), POI_MAT.hay); c.position.set(px, Y(px, pz) + 1.5, pz); g.add(c); cols.push({ x: px, z: pz, r: 0.8 }) }
    const lampAt = (dx: number, dz: number) => { const [px, pz] = L(dx, dz); bx(dx, dz, 0.12, 2.6, 0.12, POI_MAT.dark, -0.1); mesh(POI_BOX, LAMP_MAT, px, Y(px, pz) + 2.7, pz, 0.32, 0.4, 0.32) }
    const pal = k.sk > 0.5 ? { plaster: [0xd8ccb8, 0xc8b8a0], roof: [0xf2f6fa] } : { plaster: [0xffffff, 0xfff1d6, 0xf4e0e0], roof: [0xc0503a, 0x8a5a3a, 0xb06a3a, 0x4e7a52] }
    const q = r()
    if (k.west && q < 0.3) {
      if (!flatOk(14)) return false
      // 농가: 살림집과 헛간, 울타리 친 밭, 건초 더미, 우물, 등불
      house(-6, -5, 6, 8, r() < 0.5 ? 2 : 1, pal, true)
      house(7, -6, 8, 10, 1, { plaster: [0xb89a78, 0xa08060], roof: [0x6a4a32, 0x5a4a3a] }, false, Math.PI / 2)
      for (let i = -6; i <= 6; i++) for (let j = -3; j <= 3; j++) { const [px, pz] = L(i * 1.5, 12 + j * 1.4); if (Y(px, pz) > 0.8) mesh(POI_BOX, j % 2 ? POI_MAT.hay : POI_MAT.moss, px, Y(px, pz) + 0.2, pz, 1.2, 0.45, 0.9) }
      for (let i = -10; i <= 10; i += 2) for (const sd of [-1, 1]) bx(i, 12 + sd * 6, 0.12, 1.1, 0.12, POI_MAT.wood, -0.1)
      for (const sd of [-1, 1]) bx(0, 12 + sd * 6, 20, 0.08, 0.08, POI_MAT.wood, 0.75)
      hay(4, 3); hay(5.6, 4.2); hay(-1, 4)
      { const [px, pz] = L(-1, 1); mesh(new THREE.CylinderGeometry(1, 1.1, 0.8, 14, 1, true), POI_MAT.stone, px, Y(px, pz) + 0.4, pz, 1, 1, 1); for (const s2 of [-1, 1]) bx(-1 + s2 * 0.9, 1, 0.1, 2.2, 0.1, POI_MAT.wood); const rf = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.9, 4), POI_MAT.wood); rf.position.set(px, Y(px, pz) + 2.6, pz); rf.rotation.y = ry + Math.PI / 4; g.add(rf); cols.push({ x: px, z: pz, r: 1.3 }) }
      lampAt(-2.5, -0.5)
      return true
    }
    if (k.west && q < 0.45) {
      if (!flatOk(6)) return false
      // 풍차: 돌 몸통, 원뿔 지붕, 큰 날개 넷
      const [px, pz] = [x, z], gy = Y(x, z)
      mesh(new THREE.CylinderGeometry(2.2, 3.1, 9, 14), POI_MAT.plaster, px, gy + 4.3, pz, 1, 1, 1)
      mesh(new THREE.ConeGeometry(3, 3.2, 14), POI_MAT.roof, px, gy + 10.4, pz, 1, 1, 1)
      bx(0, 3.05, 1.3, 2.1, 0.12, POI_MAT.dark, 0)
      const hub = new THREE.Group(); const [hx, hz] = L(0, 3.4); hub.position.set(hx, gy + 8.6, hz); hub.rotation.y = ry; g.add(hub)
      const rot = new THREE.Group(); rot.rotation.z = r() * 2; hub.add(rot)
      for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.rotation.z = (i * Math.PI) / 2; rot.add(arm); const a = new THREE.Mesh(POI_BOX, POI_MAT.wood); a.scale.set(0.18, 7, 0.18); a.position.y = 3.5; arm.add(a); const sl = new THREE.Mesh(POI_BOX, POI_MAT.sail); sl.scale.set(1.5, 5.6, 0.04); sl.position.set(0.85, 4, 0); arm.add(sl) }
      SPIN.push({ o: rot, root: g, v: 0.35 + r() * 0.2 })
      cols.push({ x: px, z: pz, r: 3.2 })
      hay(5, 2); hay(-4, 4)
      for (let i = 0; i < 3; i++) { const [cx, cz] = L(3.5 + i * 0.6, -2.5); mesh(POI_BOX, POI_MAT.wood, cx, Y(cx, cz) + 0.35, cz, 0.7, 0.7, 0.7) }
      return true
    }
    if (q < 0.6) {
      if (!flatOk(5)) return false
      // 무너진 망루: 돌탑과 무너진 담, 모닥불 피운 산적 무리
      const [px, pz] = [x, z]
      buildTower(getB(), new THREE.Matrix4().compose(new THREE.Vector3(px, Y(px, pz), pz), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1.1, 1.1, 1.1)), 3 + (r() < 0.5 ? 1 : 0), k.sk > 0.5 ? { MI_RoundTiles: 0xe8eef4 } : k.ek > 0.5 ? { MI_RoundTiles: 0x2c363a } : undefined)
      boxes.push({ x: px, z: pz, hw: 2.4, hd: 2.4, rot: ry })
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + r(); bx(Math.cos(a) * 9, Math.sin(a) * 9, 3 + r() * 3, 0.8 + r() * 1.4, 0.9, POI_MAT.stone, -0.2, ry + a) }
      const [fx, fz] = L(5, 4); const fire = makeCampfire(1); fire.position.set(fx, Y(fx, fz), fz); g.add(fire); cols.push({ x: fx, z: fz, r: 0.8 })
      foes.push([x + 6, z + 6, k.dk > 0.5 ? ['assassin', 'crossbowman'] : k.sk > 0.5 ? ['berserker', 'berserker'] : k.wk > 0.5 ? ['darkknight', 'warlock'] : ['bandit', 'crossbowman', 'raider']])
      return true
    }
    if (q < 0.72 && k.dk < 0.5) {
      if (!flatOk(9)) return false
      // 옛 묘지: 낮은 돌담, 비석, 무덤 덮개, 작은 납골당, 밤에는 망령이
      for (let i = -8; i <= 8; i += 2) for (const sd of [-1, 1]) { if (sd === 1 && Math.abs(i) < 2) continue; bx(i, sd * 8, 2.05, 0.8, 0.5, POI_MAT.stone, -0.2) }
      for (let i = -6; i <= 6; i += 2) for (const sd of [-1, 1]) bx(sd * 8, i, 0.5, 0.8, 2.05, POI_MAT.stone, -0.2)
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 2; j++) { if (r() < 0.2) continue; const dx = i * 2.6 + (r() - 0.5) * 0.4, dz = j * 2.8; bx(dx, dz, 0.75, 1 + r() * 0.5, 0.18, POI_MAT.grave, -0.15, ry + (r() - 0.5) * 0.25); bx(dx, dz + 1, 0.9, 0.22, 1.7, POI_MAT.moss, -0.1) }
      bx(0, -5.8, 4, 3.2, 3, POI_MAT.stone, -0.2); bx(0, -4.25, 1.2, 2, 0.1, POI_MAT.dark, 0)
      { const [px, pz] = L(0, -5.8); const rf = new THREE.Mesh(new THREE.ConeGeometry(3, 1.6, 4), POI_MAT.stone); rf.position.set(px, Y(px, pz) + 3.7, pz); rf.rotation.y = ry + Math.PI / 4; g.add(rf); boxes.push({ x: px, z: pz, hw: 2, hd: 1.5, rot: ry }) }
      { const [px, pz] = L(6, 5); cols.push({ x: px, z: pz, r: 0.5 }) }
      foes.push([x, z + 3, k.sw > 0.5 || k.wk > 0.5 ? ['wraith', 'wraith'] : ['skeleton', 'skeleton', 'wraith']])
      return true
    }
    if (q < 0.84 && k.wk < 0.5) {
      if (!flatOk(8)) return false
      // 상단 야영지: 수레 둘, 짐 상자, 천막과 모닥불, 말뚝에 맨 깃발
      const b = getB()
      for (const [dx, dz, a] of [[-4, 0, 0.3], [4, 1, -0.4]] as const) { const [px, pz] = L(dx, dz); b.add('village.glb', 'Prop_Wagon', new THREE.Matrix4().compose(new THREE.Vector3(px, Y(px, pz), pz), new THREE.Quaternion().setFromAxisAngle(UP, ry + a), new THREE.Vector3(1, 1, 1))); cols.push({ x: px, z: pz, r: 1.8 }) }
      for (let i = 0; i < 5; i++) { const [px, pz] = L(-1 + (i % 3) * 1.05, 3 + ((i / 3) | 0) * 1.05); b.add('village.glb', 'Prop_Crate', new THREE.Matrix4().compose(new THREE.Vector3(px, Y(px, pz), pz), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1, 1, 1))) }
      { const [px, pz] = L(0, 3.5); cols.push({ x: px, z: pz, r: 1.6 }) }
      { const [px, pz] = L(0, -6); const tn = makeTent({ color: k.dk > 0.5 ? 0xd8b888 : 0x8a6a4a, w: 3.4, l: 4.4 }); tn.position.set(px, Y(px, pz), pz); tn.rotation.y = ry; g.add(tn); cols.push({ x: px, z: pz, r: 2.4 }) }
      { const [px, pz] = L(0, -1); const f = makeCampfire(1.1); f.position.set(px, Y(px, pz), pz); g.add(f); cols.push({ x: px, z: pz, r: 0.8 }) }
      { bx(6.5, -3, 0.1, 3.6, 0.1, POI_MAT.dark, -0.1); const [px, pz] = L(6.5, -3); mesh(POI_BOX, POI_MAT.cloth, px + cs * 0.6, Y(px, pz) + 3, pz - sn * 0.6, 1.2, 0.8, 0.03) }
      return true
    }
    if (q < 0.93 && (k.sk > 0.3 || k.west || k.sw > 0.5)) {
      if (!flatOk(6)) return false
      // 사냥꾼 오두막: 작은 집과 가죽 말리는 틀, 장작더미
      house(0, 0, 4, 6, 1, k.sw > 0.5 ? { plaster: [0x8a9a6a], roof: [0x4a5a3a] } : pal, true)
      for (const sd of [-1, 1]) bx(4 + sd * 0.9, 1, 0.1, 2, 0.1, POI_MAT.wood, -0.1)
      bx(4, 1, 1.9, 0.08, 0.08, POI_MAT.wood, 1.8); bx(4, 1, 1.3, 1.1, 0.04, POI_MAT.hay, 0.6)
      for (let i = 0; i < 6; i++) { const [px, pz] = L(-3.5, -1 + (i % 3) * 0.35); const o = mesh(POI_CYL, POI_MAT.log, px, Y(px, pz) + 0.2 + ((i / 3) | 0) * 0.38, pz, 0.38, 1.6, 0.38); o.rotation.set(0, ry, Math.PI / 2) }
      { const [px, pz] = L(-3.5, -0.6); cols.push({ x: px, z: pz, r: 1 }) }
      return true
    }
    if (!flatOk(3)) return false
    // 길가 사당: 지붕 얹은 작은 돌 제단과 촛불, 꽃
    bx(0, 0, 1.6, 1, 1.2, POI_MAT.stone, -0.1)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(sx * 0.9, sz * 0.7, 0.14, 2.4, 0.14, POI_MAT.wood, -0.1)
    { const [px, pz] = L(0, 0); const rf = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.9, 4), k.ek > 0.5 ? POI_MAT.dark : POI_MAT.roof); rf.position.set(px, Y(px, pz) + 2.7, pz); rf.rotation.y = ry + Math.PI / 4; g.add(rf); mesh(POI_BOX, LAMP_MAT, px, Y(px, pz) + 1.05, pz, 0.12, 0.2, 0.12); cols.push({ x: px, z: pz, r: 1.1 }) }
    return true
  }

  private *scatter(c: TChunk): Generator<void, void> {
    yield
    const x0 = c.cx * CH, z0 = c.cz * CH
    const r = rng(c.cx * 7919 + c.cz * 104729 + 17)
    const trees = new Scatter('nature.glb', CH), grass = new Scatter('nature.glb', CH / 2)
    const cols: Collider[] = []
    const procs = new Map<string, THREE.Matrix4[]>()
    const addProc = (name: string, m: THREE.Matrix4) => { let l = procs.get(name); if (!l) procs.set(name, (l = [])); l.push(m) }
    const UP = new THREE.Vector3(0, 1, 0)
    const M = (x: number, y: number, z: number, s: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, r() * Math.PI * 2), new THREE.Vector3(s, s, s))
    const blocked = (x: number, z: number, gap: number) => {
      if (coreDist(x, z) < 2) return true
      if (roadDist(x, z) < gap) return true
      if (townAt(x, z, 22)) return true
      for (const l of LANDMARKS) if (Math.abs(x - l.x) < 34 && Math.abs(z - l.z) < 34) return true
      for (const cv of CAVES) if (Math.abs(x - cv.x) < 16 && Math.abs(z - cv.z) < 16) return true
      if (x < -1180 && x > -1540 && z < 20 && z > -300 && (pathDist(x, z) < gap + 1 || HAND.some(([p, rr]) => Math.hypot(x - p.x, z - p.y) < rr))) return true
      for (const [p, rr] of STORY_CLEAR) if (Math.hypot(x - p.x, z - p.y) < rr + gap) return true
      if (lakeAt(x, z, 1.06)) return true
      const rv = riverAt(x, z, 40)
      if (rv && rv.d < rv.w / 2 + 3) return true
      return false
    }
    const near = this.hi ? 90 : 55
    const tries = this.hi ? 760 : 430
    for (let k = 0; k < tries; k++) {
      const x = x0 + r() * CH, z = z0 + r() * CH
      const h = heightAt(x, z)
      const fk = forestK(x, z)
      const dk = desertK(x, z), sk = snowK(x, z), wk = wasteK(x, z), sw = swampK(x, z), ek = eastK(x, z), mk = marchK(x, z)
      const m = mountainAmt(x, z)
      const isle = z > coastZ(x) + 100
      const grove = smooth(clamp01((fbm(x * 0.006 - 7, z * 0.006 + 3) - 0.5) * 5)) // 들판 곳곳의 작은 숲
      const jk = jungleK(x, z), svk = savannaK(x, z), muk = mushroomK(x, z), vok = volcanoK(x, z), bik = birchK(x, z), plk = plateauK(x, z)
      const clump = fbm(x * 0.035 + 3.1, z * 0.035 - 8.7) // 들판의 작은 숲덤불 (고르게 흩뿌린 느낌 대신 무리 지어)
      const dens = jk > 0.5 ? 0.95 : muk > 0.5 ? 0.75 : vok > 0.5 ? 0.12 : svk > 0.5 ? 0.07 + grove * 0.12 : plk > 0.5 ? 0.06 : bik > 0.5 ? 0.55 + fk * 0.3 : dk > 0.5 ? 0.16 + grove * 0.3 + (clump > 0.55 ? 0.3 : 0) : wk > 0.5 ? 0.16 : sk > 0.5 ? 0.3 + fk * 0.5 : sw > 0.5 ? 0.5 : isle ? 0.4 : 0.03 + fk * 0.9 + grove * 0.85 + (clump > 0.56 ? 0.85 : clump > 0.5 ? 0.25 : 0)
      if (r() > dens) continue
      if (h < 1.0 && sw < 0.5) continue
      if (h < 0.4) continue
      if (blocked(x, z, 7)) continue
      const slope = Math.abs(heightAt(x + 1.5, z) - h) + Math.abs(heightAt(x, z + 1.5) - h)
      if (slope > 2.2) continue
      const s = 0.85 + r() * 0.55
      let kind = ''
      if (vok > 0.5) { if (r() < 0.5) addProc('charred', M(x, h - 0.2, z, 0.8 + r() * 0.5)); else addProc('lavarock', M(x, h - 0.3, z, 0.6 + r() * 0.9)) }
      else if (jk > 0.5) { const p = r(); if (p < 0.45) addProc('jungletree', M(x, h - 0.2, z, 0.85 + r() * 0.5)); else if (p < 0.65) addProc('fern_big', M(x, h, z, 0.9 + r() * 0.6)); else if (p < 0.8) addProc('palm', M(x, h - 0.1, z, 0.8 + r() * 0.4)); else kind = r() < 0.4 ? 'Bush_Large' : `CommonTree_${1 + ((r() * 5) | 0)}` }
      else if (muk > 0.5) { const p = r(); if (p < 0.45) addProc('giantshroom', M(x, h - 0.2, z, 0.7 + r() * 0.9)); else if (p < 0.72) addProc('shroomlet', M(x, h - 0.05, z, 0.8 + r() * 1.4)); else kind = r() < 0.45 ? `TwistedTree_${1 + ((r() * 3) | 0)}` : `DeadTree_${1 + ((r() * 3) | 0)}` }
      else if (svk > 0.5) { if (r() < 0.7) addProc('acacia', M(x, h - 0.15, z, 0.8 + r() * 0.5)); else addProc('termite', M(x, h - 0.2, z, 0.7 + r() * 0.6)) }
      else if (plk > 0.5) { if (r() < 0.6) { const big = r() < 0.4; trees.add(big ? `Rock_Big_${1 + ((r() * 2) | 0)}` : `Rock_Medium_${1 + ((r() * 4) | 0)}`, M(x, h - 0.4, z, 0.9 + r() * 1.4), 420); cols.push({ x, z, r: big ? 2.4 : 1.4 }); continue } else kind = `Pine_${1 + ((r() * 5) | 0)}` }
      else if (bik > 0.5 && sk < 0.5 && m < 70) kind = r() < 0.82 ? `Birch_${1 + ((r() * 3) | 0)}` : `CommonTree_${1 + ((r() * 5) | 0)}`
      else if (wk > 0.5) { if (r() < 0.4) addProc('crystal', M(x, h - 0.3, z, 0.7 + r())); else kind = `DeadTree_${1 + ((r() * 3) | 0)}` }
      else if (dk > 0.5) { const wet = lakeAt(x, z, 1.6); if (wet || r() < 0.15) addProc('palm', M(x, h - 0.1, z, 0.9 + r() * 0.4)); else if (r() < 0.75) addProc('cactus', M(x, h - 0.1, z, 0.7 + r() * 0.6)); else kind = 'DeadTree_' + (1 + ((r() * 3) | 0)) }
      else if (isle) { if (r() < 0.6) addProc('palm', M(x, h - 0.1, z, 0.9 + r() * 0.4)); else kind = r() < 0.5 ? 'Bush_Large' : 'CommonTree_' + (1 + ((r() * 5) | 0)) }
      else if (sk > 0.5 || h > 75 || m > 70) kind = r() < 0.1 ? 'GiantPine_1' : `Pine_${1 + ((r() * 5) | 0)}`
      else if (sw > 0.5) kind = r() < 0.55 ? `TwistedTree_${1 + ((r() * 3) | 0)}` : r() < 0.6 ? `DeadTree_${1 + ((r() * 3) | 0)}` : 'Fern_1'
      else if (ek > 0.5) { if (r() < 0.45) addProc('bamboo', M(x, h - 0.1, z, 0.9 + r() * 0.4)); else kind = r() < 0.5 ? `Birch_${1 + ((r() * 3) | 0)}` : r() < 0.5 ? `TwistedTree_${1 + ((r() * 3) | 0)}` : `CommonTree_${1 + ((r() * 5) | 0)}` }
      else if (mk > 0.4) kind = r() < 0.2 ? 'GiantPine_1' : r() < 0.5 ? `TallThick_${1 + ((r() * 2) | 0)}` : `Pine_${1 + ((r() * 5) | 0)}`
      else kind = r() < 0.15 ? `Birch_${1 + ((r() * 3) | 0)}` : r() < 0.08 ? 'TallThick_1' : `CommonTree_${1 + ((r() * 5) | 0)}`
      if (kind) { trees.add(kind, M(x, h - 0.2, z, s), 420, near); if (!kind.startsWith('Fern')) cols.push({ x, z, r: 0.55 * s }) }
      else cols.push({ x, z, r: 0.5 })
      if (k % 60 === 59) yield
    }
    // 덤불과 바위
    for (let k = 0; k < (this.hi ? 380 : 190); k++) {
      const x = x0 + r() * CH, z = z0 + r() * CH
      const h = heightAt(x, z)
      if (h < 0.8 || blocked(x, z, 4)) continue
      const dk = desertK(x, z), sk = snowK(x, z), wk = wasteK(x, z), sw = swampK(x, z)
      if (volcanoK(x, z) > 0.5) { if (r() < 0.6) { const sc = 0.5 + r() * 1.1; addProc('lavarock', M(x, h - 0.3, z, sc)); cols.push({ x, z, r: 1.3 * sc }) } continue }
      const rock = r() < (dk > 0.5 || wk > 0.5 || sk > 0.5 ? 0.7 : 0.3)
      if (rock) {
        const big = r() < 0.25, s = 0.6 + r() * 0.9
        if (sk > 0.6 && r() < 0.5) addProc('snowrock', M(x, h - 0.3, z, s))
        else trees.add(big ? `Rock_Big_${1 + ((r() * 2) | 0)}` : `Rock_Medium_${1 + ((r() * 4) | 0)}`, M(x, h - 0.3, z, s), 420)
        cols.push({ x, z, r: (big ? 2.1 : 1.3) * s })
      } else if (dk < 0.5 && wk < 0.5 && sk < 0.6) {
        const p = r()
        const kind = sw > 0.5 ? (p < 0.4 ? 'Fern_2' : p < 0.7 ? 'Mushroom_Laetiporus' : 'Mushroom_RedCap') : p < 0.4 ? (r() < 0.3 ? 'Bush_Common_Flowers' : 'Bush_Common') : p < 0.6 ? `Fern_${1 + ((r() * 2) | 0)}` : p < 0.72 ? 'Bush_Large' : p < 0.8 ? 'Bush_Long_1' : p < 0.88 ? 'Mushroom_Common' : `Plant_${[1, 2, 7][(r() * 3) | 0]}`
        trees.add(kind, M(x, h, z, 0.8 + r() * 0.5), 150)
      }
    }
    yield
    // 풀과 꽃: 가까이에서만 보여요
    const gn = Math.round((this.hi ? 1500 : 520) * PERF.grass)
    for (let k = 0; k < gn; k++) {
      const x = x0 + r() * CH, z = z0 + r() * CH
      const dk = desertK(x, z), sk = snowK(x, z), wk = wasteK(x, z), sw = swampK(x, z)
      if (dk > 0.6 || sk > 0.7 || wk > 0.6) {
        const q = r(), h = heightAt(x, z)
        if (h > 1 && q < 0.006) grass.add(`Pebble_Round_${1 + ((r() * 3) | 0)}`, M(x, h, z, 0.8), 75)
        else if (h > 1 && q < (sk > 0.7 ? 0.03 : 0.07) && roadDist(x, z) > 3 && !townAt(x, z, 6)) grass.add(dk > 0.6 ? (r() < 0.6 ? 'Grass_Wispy_Short' : 'Grass_Wheat') : 'Grass_Wispy_Tall', M(x, h, z, 0.6 + r() * 0.5), 75)
        continue
      }
      const h = heightAt(x, z)
      if (h < (sw > 0.5 ? 0.5 : 1.1)) continue
      if (roadDist(x, z) < 3 || townAt(x, z, 6) || lakeAt(x, z, 1.02) || coreDist(x, z) < 2) continue
      const vok = volcanoK(x, z)
      if (vok > 0.5) { if (r() < 0.02) grass.add(`Pebble_Round_${1 + ((r() * 3) | 0)}`, M(x, h, z, 0.8), 75); continue }
      if (plateauK(x, z) > 0.5 && r() < 0.7) continue
      if (jungleK(x, z) > 0.5) { if (r() < 0.06) addProc('fern_big', M(x, h, z, 0.6 + r() * 0.5)); else grass.add(r() < 0.5 ? 'Grass_Common_Tall' : r() < 0.6 ? 'Fern_1' : 'Grass_Wide_Short', M(x, h, z, 0.9 + r() * 0.7), 75); continue }
      if (savannaK(x, z) > 0.5) { grass.add(r() < 0.45 ? 'Grass_Wheat' : r() < 0.7 ? 'Grass_Wispy_Tall' : 'Grass_Wispy_Short', M(x, h, z, 0.8 + r() * 0.7), 75); continue }
      if (mushroomK(x, z) > 0.5) { const q = r(); if (q < 0.05) addProc('shroomlet', M(x, h, z, 0.4 + r() * 0.6)); else grass.add(q < 0.25 ? 'Mushroom_Common' : q < 0.35 ? 'Mushroom_RedCap' : q < 0.6 ? 'Fern_2' : 'Grass_Common_Short', M(x, h, z, 0.7 + r() * 0.6), 90); continue }
      if (flowerK(x, z) > 0.4 && r() < 0.75) { grass.add(`Flower_${[1, 2, 3, 4, 7][(r() * 5) | 0]}_Group`, M(x, h, z, 0.8 + r() * 0.6), 110); continue }
      if (sw > 0.5) { if (r() < 0.12) addProc('reeds', M(x, h - 0.1, z, 0.8 + r() * 0.5)); else grass.add(r() < 0.5 ? 'Grass_Wispy_Tall' : 'Grass_Common_Tall', M(x, h, z, 0.8 + r() * 0.6), 75); continue }
      const meadow = fbm(x * 0.05 + 9, z * 0.05)
      const p = r()
      const kind = p < 0.4 ? 'Grass_Common_Short' : p < 0.6 ? 'Grass_Wide_Short' : p < 0.72 ? 'Grass_Common_Tall' : p < 0.78 ? 'Clover_1' : meadow > 0.55 ? `Flower_${[1, 2, 3, 4, 7][(r() * 5) | 0]}_Group` : p < 0.9 ? 'Grass_Wispy_Short' : nationAt(x, z).id === 'west' && r() < 0.5 ? 'Grass_Wheat' : `Pebble_Round_${1 + ((r() * 3) | 0)}`
      grass.add(kind, M(x, h, z, 0.7 + r() * 0.6), kind.startsWith('Flower') ? 110 : 75)
      if (k % 400 === 399) yield
    }
    const g = new THREE.Group()
    // 볼거리: 조각마다 한두 곳 (야영지, 폐허, 돌무더기, 밭, 나무꾼 쉼터, 사냥터, 돌탑)
    const extraFoes: [number, number, EnemyKind[]][] = []
    const poiN = PERF.potato ? 2 : this.hi ? 4 + (r() < 0.5 ? 1 : 0) : 3
    let bat: Batcher | null = null
    const i0 = INTERIORS.length, w0 = WINDOW_PANES.length
    const pboxes: Box[] = []
    for (let n = 0, k = 0; n < poiN && k < 40; k++) {
      const x = x0 + 30 + r() * (CH - 60), z = z0 + 30 + r() * (CH - 60)
      const h = heightAt(x, z)
      if (h < 1.2 || blocked(x, z, 12) || townAt(x, z, 60) || coreDist(x, z) < 30) continue
      const slope = Math.abs(heightAt(x + 4, z) - h) + Math.abs(heightAt(x, z + 4) - h)
      if (slope > 3) continue
      n++
      const dk = desertK(x, z), sk = snowK(x, z), wk = wasteK(x, z), sw = swampK(x, z)
      const p = r()
      const stoneM = POI_MAT.stone
      const put = (o: THREE.Object3D, px: number, pz: number, ry = r() * 6.28) => { o.position.set(px, heightAt(px, pz), pz); o.rotation.y = ry; g.add(o) }
      const box = (px: number, pz: number, w: number, hh: number, d: number, m: THREE.Material, ry = r() * 6.28, sink = 0.3) => { const o = new THREE.Mesh(POI_BOX, m); o.scale.set(w, hh, d); o.position.set(px, heightAt(px, pz) + hh / 2 - sink, pz); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; g.add(o) }
      const ek = eastK(x, z), west = dk < 0.5 && sk < 0.5 && wk < 0.5 && sw < 0.5 && ek < 0.5
      const pick = r()
      if (pick > 0.86) {
        const q = r()
        if (dk > 0.5 && q < 0.6) {
          // 사막 유적: 반쯤 묻힌 기둥, 쓰러진 석상 머리, 커다란 짐승 뼈
          for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + r() * 0.3, px = x + Math.cos(a) * 8, pz = z + Math.sin(a) * 8; const o = new THREE.Mesh(POI_CYL, POI_MAT.sand); o.scale.set(1.4, 1.5 + r() * 5, 1.4); o.position.set(px, heightAt(px, pz) + o.scale.y / 2 - 0.6, pz); o.rotation.z = (r() - 0.5) * 0.3; g.add(o); cols.push({ x: px, z: pz, r: 0.9 }) }
          { const hd = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), POI_MAT.sand); hd.scale.set(1, 1.2, 1); hd.position.set(x + 2, heightAt(x + 2, z - 1) + 0.6, z - 1); hd.rotation.z = 1.1; g.add(hd); cols.push({ x: x + 2, z: z - 1, r: 1.8 }) }
          for (let i = 0; i < 7; i++) { const o = new THREE.Mesh(POI_CYL, POI_MAT.bone); o.scale.set(0.25, 3.2, 0.25); o.position.set(x - 6 + i * 0.9, heightAt(x - 6 + i * 0.9, z + 5) + 1, z + 5); o.rotation.x = 0.9; o.rotation.z = 0.25 * (i - 3); g.add(o) }
          extraFoes.push([x, z, ['skeleton', 'skknight']])
        } else if (q < 0.4) {
          // 선돌 고리: 둥글게 선 돌기둥 아홉과 가운데 이끼 낀 제단 (밤에 빛나요)
          for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28, px = x + Math.cos(a) * 9, pz = z + Math.sin(a) * 9; box(px, pz, 1.1, 3 + r() * 2.2, 0.7, stoneM, -a, 0.4); cols.push({ x: px, z: pz, r: 0.9 }); if (i % 3 === 0) box(px, pz, 3.2, 0.6, 0.8, stoneM, -a + Math.PI / 2, -3.9) }
          box(x, z, 2.4, 0.9, 1.4, POI_MAT.moss, r(), 0.2); cols.push({ x, z, r: 1.4 })
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), POI_MAT.glow); gem.position.set(x, h + 1.4, z); g.add(gem); SPIN.push({ o: gem, root: g, v: 0.8 })
        } else if (q < 0.75) {
          // 괴물 소굴: 바위 그늘, 흩어진 뼈와 둥지, 우두머리가 이끄는 무리
          for (let i = 0; i < 6; i++) { const a = Math.PI + (i / 5) * Math.PI, px = x + Math.cos(a) * 7, pz = z + Math.sin(a) * 6, sc = 1.2 + r() * 1.2; trees.add(`Rock_Big_${1 + (i % 2)}`, M(px, heightAt(px, pz) - 0.6, pz, sc), 420); cols.push({ x: px, z: pz, r: 2.2 * sc }) }
          for (let i = 0; i < 10; i++) { const px = x + (r() - 0.5) * 10, pz = z + r() * 6; const o = new THREE.Mesh(POI_CYL, POI_MAT.bone); o.scale.set(0.18, 1 + r(), 0.18); o.position.set(px, heightAt(px, pz) + 0.1, pz); o.rotation.set(Math.PI / 2, r() * 6, 0); g.add(o) }
          { const nest = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.6, 6, 14), POI_MAT.hay); nest.rotation.x = Math.PI / 2; nest.position.set(x, h + 0.2, z + 1); g.add(nest) }
          const fs = foesAt(x, z, r); extraFoes.push([x, z + 2, fs.concat(fs)])
        } else {
          // 홀로 선 큰 나무와 그늘 아래 쉼터 (먼 데서도 길잡이가 돼요)
          const big = sk > 0.5 ? 'GiantPine_1' : sw > 0.5 ? 'TwistedTree_2' : dk > 0.5 ? 'DeadTree_2' : 'TallThick_1'
          trees.add(big, M(x, h - 0.3, z, 2.4 + r() * 0.8), 900); cols.push({ x, z, r: 2 })
          box(x + 4, z + 1, 2.4, 0.45, 0.6, POI_MAT.wood, r(), -0.1)
          for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = 3 + r() * 6; grass.add(`Flower_${[1, 2, 3, 4, 7][(r() * 5) | 0]}_Group`, M(x + Math.cos(a) * d, heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d), z + Math.sin(a) * d, 0.9), 140) }
        }
        continue
      }
      if (pick < 0.5 && this.poi2(g, cols, pboxes, () => (bat ??= new Batcher()), x, z, h, r, extraFoes, { dk, sk, wk, sw, ek, west })) continue
      if (p < 0.22) {
        // 버려진 야영지 (산적·사냥꾼 무리)
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(), tx = x + Math.cos(a) * 6, tz = z + Math.sin(a) * 6; put(makeTent({ color: sk > 0.5 ? 0x8a7a6a : dk > 0.5 ? 0xc8a070 : 0x6a5a3a, w: 2.8, l: 3.6 }), tx, tz, -a + Math.PI / 2); cols.push({ x: tx, z: tz, r: 2 }) }
        put(makeCampfire(1), x, z); cols.push({ x, z, r: 0.8 })
        for (let i = 0; i < 4; i++) trees.add('Rock_Medium_' + (1 + (i % 4)), M(x + Math.cos(i * 1.6) * 2.6, h - 0.2, z + Math.sin(i * 1.6) * 2.6, 0.35), 300)
        extraFoes.push([x + 8, z + 4, wk > 0.5 ? ['mutant', 'mutant'] : dk > 0.5 ? ['assassin', 'assassin'] : ['bandit', 'bandit', 'bandit']])
      } else if (p < 0.42) {
        // 옛 폐허: 부서진 기둥과 담
        for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, px = x + Math.cos(a) * 9, pz = z + Math.sin(a) * 9, tall = r() < 0.5; const o = new THREE.Mesh(POI_CYL, stoneM); o.scale.set(1.3, tall ? 4 + r() * 3 : 1 + r() * 1.5, 1.3); o.position.set(px, heightAt(px, pz) + o.scale.y / 2 - 0.2, pz); o.castShadow = true; o.receiveShadow = true; g.add(o); cols.push({ x: px, z: pz, r: 0.8 }) }
        box(x - 3, z + 2, 6, 2.2, 0.8, stoneM); box(x + 2, z - 4, 4, 1.4, 0.8, stoneM); cols.push({ x: x - 3, z: z + 2, r: 2.4 })
        box(x, z, 3, 0.5, 2, POI_MAT.moss, 0.3, 0.1)
        extraFoes.push([x, z, wk > 0.5 ? ['wraith', 'mutant'] : sw > 0.5 ? ['wraith', 'wraith'] : ['skeleton', 'skeleton', 'skknight']])
      } else if (p < 0.56) {
        // 돌무더기와 바위 지대
        for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 10, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, big = r() < 0.4, sc = 0.8 + r() * 1.3; if (sk > 0.6 && r() < 0.5) addProc('snowrock', M(px, heightAt(px, pz) - 0.3, pz, sc)); else trees.add(big ? `Rock_Big_${1 + ((r() * 2) | 0)}` : `Rock_Medium_${1 + ((r() * 4) | 0)}`, M(px, heightAt(px, pz) - 0.3, pz, sc), 420); cols.push({ x: px, z: pz, r: (big ? 2 : 1.2) * sc }) }
      } else if (p < 0.68 && dk < 0.5 && sk < 0.5 && wk < 0.5 && sw < 0.5) {
        // 밭과 울타리, 허수아비
        const ry = r() * 3.14, cs = Math.cos(ry), sn = Math.sin(ry)
        for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) { const px = x + i * 1.6 * cs - j * 1.4 * sn, pz = z + i * 1.6 * sn + j * 1.4 * cs; if (heightAt(px, pz) > 0.8) grass.add(r() < 0.8 ? 'Grass_Wheat' : 'Flower_3_Group', M(px, heightAt(px, pz), pz, 1 + r() * 0.3), 140) }
        for (let i = -6; i <= 6; i++) for (const sd of [-1, 1]) { const px = x + i * 1.6 * cs - sd * 7 * sn, pz = z + i * 1.6 * sn + sd * 7 * cs; box(px, pz, 0.12, 1.1, 0.12, POI_MAT.wood, 0, 0.1) }
        box(x + 2 * sn, z - 2 * cs, 0.15, 2.2, 0.15, POI_MAT.wood, 0, 0.1); box(x + 2 * sn, z - 2 * cs, 1.6, 0.14, 0.14, POI_MAT.wood, ry, -1.5)
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.4, 8), POI_MAT.hay); hat.position.set(x + 2 * sn, heightAt(x + 2 * sn, z - 2 * cs) + 2.3, z - 2 * cs); g.add(hat)
      } else if (p < 0.78) {
        // 나무꾼 쉼터: 쌓은 통나무와 그루터기
        for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(POI_CYL, POI_MAT.log); o.scale.set(0.5, 4, 0.5); o.rotation.z = Math.PI / 2; o.rotation.y = 0.3; o.position.set(x + (i % 3) * 0.1, heightAt(x, z) + 0.25 + Math.floor(i / 3) * 0.45, z + (i % 3) * 0.5 - 0.5); o.castShadow = true; g.add(o) }
        cols.push({ x, z, r: 2.2 })
        for (let i = 0; i < 5; i++) { const px = x + 5 + r() * 8, pz = z - 4 + r() * 8; const o = new THREE.Mesh(POI_CYL, POI_MAT.log); o.scale.set(0.7, 0.5, 0.7); o.position.set(px, heightAt(px, pz) + 0.2, pz); g.add(o) }
        put(makeTent({ color: 0x7a6a4a, w: 2.4, l: 3 }), x - 6, z + 3); cols.push({ x: x - 6, z: z + 3, r: 1.8 })
      } else if (p < 0.9) {
        // 사냥터: 몬스터가 많이 모이는 곳
        for (let i = 0; i < 3; i++) extraFoes.push([x + (r() - 0.5) * 30, z + (r() - 0.5) * 30, foesAt(x, z, r)])
        for (let i = 0; i < 5; i++) trees.add(`DeadTree_${1 + ((r() * 3) | 0)}`, M(x + (r() - 0.5) * 24, h - 0.2, z + (r() - 0.5) * 24, 0.9 + r() * 0.4), 420, near)
      } else {
        // 돌탑과 작은 사당
        for (let i = 0; i < 5; i++) box(x, z, 1.4 - i * 0.22, 0.4, 1.4 - i * 0.22, stoneM, r(), -i * 0.4)
        box(x + 4, z, 1.6, 1.4, 1.2, stoneM, 0.2, 0.1)
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), POI_MAT.glow); gem.position.set(x + 4, heightAt(x + 4, z) + 1.6, z); g.add(gem)
        cols.push({ x, z, r: 1 }, { x: x + 4, z, r: 1 })
      }
    }
    if (bat) {
      g.add((bat as Batcher).build())
      const ins = INTERIORS.splice(i0), wps = WINDOW_PANES.splice(w0)
      if (wps.length) g.add(windowPanes(wps))
      if (ins.length) g.add(interiors(ins))
    }
    const scs: Chunk[] = []
    g.add(trees.build(scs, (n) => !/Grass|Clover|Pebble|Flower|Plant|Fern|Mushroom/.test(n)))
    g.add(grass.build(scs, () => false))
    yield
    const tmp = new THREE.Matrix4()
    for (const [name, list] of procs) {
      for (const part of procKind(name).parts) {
        const im = new THREE.InstancedMesh(part.geo, part.mat, list.length)
        list.forEach((m, i) => im.setMatrixAt(i, tmp.copy(m)))
        im.castShadow = name !== 'reeds'; im.receiveShadow = true
        im.computeBoundingSphere()
        g.add(im)
      }
    }
    for (const s of scs) this.host.chunks.push(s)
    c.scatChunks = scs
    c.scat = g
    this.host.group.add(g)
    this.host.addDynamic('ch:' + key(c.cx, c.cz), cols, pboxes)
    c.hasCols = true
    // 몬스터 무리
    if (this.spawns) {
      const n = 2 + ((r() * 3) | 0)
      for (const [fx, fz, kinds] of extraFoes) { const lv = levelAt(fx, fz); for (const kind of kinds) { const a = r() * 6.28, d = 2 + r() * 4; c.spawns.push(this.spawns.addSpawn(kind, fx + Math.cos(a) * d, fz + Math.sin(a) * d, true, lv, 50 + r() * 30, true)) } }
      for (let k = 0; k < n; k++) {
        const x = x0 + 30 + r() * (CH - 60), z = z0 + 30 + r() * (CH - 60)
        const h = heightAt(x, z)
        if (h < 1 || roadDist(x, z) < 14 || townAt(x, z, 70) || coreDist(x, z) < 40 || lakeAt(x, z, 1.1) || HAND.some(([p, rr]) => Math.hypot(x - p.x, z - p.y) < rr + 40)) continue
        const lv = levelAt(x, z)
        for (const kind of foesAt(x, z, r)) {
          const a = r() * 6.28, d = 2 + r() * 5
          c.spawns.push(this.spawns.addSpawn(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, true, lv, 45 + r() * 30, true))
        }
      }
    }
  }

  /** 지도 밖 특별한 곳(던전, 집)에 들어가면 대륙 조각을 다 숨겨요 */
  setVisible(on: boolean) {
    for (const c of this.chunks.values()) { if (c.mesh) c.mesh.visible = on; if (c.scat) c.scat.visible = on; if (c.water) c.water.visible = on }
    for (const w of this.lakeWater) w.visible = on
  }

  stats() { let tris = 0; for (const c of this.chunks.values()) if (c.mesh) tris += (c.mesh.geometry.index?.count ?? 0) / 3; return { chunks: this.chunks.size, queue: this.queue.length, towns: this.towns.size, tris } }
}

let swampMat: THREE.MeshStandardMaterial | null = null
function swampWater() {
  if (swampMat) return swampMat
  swampMat = new THREE.MeshStandardMaterial({ color: 0x4a5a3a, roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.82 })
  watery(swampMat)
  return swampMat
}
export { smooth, clamp01, WATER_Y }

function rootOf(o: THREE.Object3D) { let t = o; while (t.parent) t = t.parent; return t }
