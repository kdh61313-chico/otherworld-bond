// 맵 곳곳의 작은 마을과 숨겨진 왕국 네 곳 (엘프·드워프·수인·인어)
import * as THREE from 'three'
import { watery } from '../engine/atmos'
import { Batcher, Scatter, buildHouse, buildTower, src, WINDOW_PANES, type Box } from './kit'
import { windowPanes } from '../engine/atmos'
import { heightAt, coastZ, pathDist, PLACES, REALM_R, REALM_GATE, WATER_Y } from './terrain'
import { signBoard } from './city'

const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)
export type RealmId = 'elf' | 'dwarf' | 'beast' | 'mer'
interface Collider { x: number; z: number; r: number }

export interface RealmHost {
  group: THREE.Group
  colliders: Collider[]
  boxes: Box[]
  isles: { x: number; z: number; r: number; y: number }[]
  tileMat(name: string, tint: number, repeat: number): THREE.MeshStandardMaterial
  chunks: import('./kit').Chunk[]
}

export interface RealmGate { id: RealmId; cols: Collider[]; active: boolean; inside: THREE.Group; door: THREE.Object3D[]; isles?: { x: number; z: number; r: number; y: number }[] }
export interface RealmOut { gates: RealmGate[]; spinners: THREE.Object3D[]; glows: THREE.MeshStandardMaterial[]; mist: THREE.Mesh | null; tick(dt: number, t: number): void }

let seed = 913
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const at = (x: number, z: number, ry = 0, s = 1, dy = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + dy, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s))
const shade = (o: THREE.Object3D) => { o.traverse((n) => { if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true } }); return o }
const std = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o })

/** 원 둘레에 충돌 기둥을 세워요. gap 방향(라디안)은 비워 두고 따로 돌려줘요 */
function ring(cx: number, cz: number, r: number, gapA: number, gapW: number, out: Collider[], gateOut: Collider[]) {
  const n = Math.ceil((Math.PI * 2 * r) / 2.6)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    let d = a - gapA; d = Math.atan2(Math.sin(d), Math.cos(d))
    const c = { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, r: 1.9 }
    if (Math.abs(d) < gapW) gateOut.push(c); else out.push(c)
  }
}

function house(h: RealmHost, b: Batcher, x: number, z: number, ry: number, w: 4 | 6 | 8, l: number, floors: 1 | 2 | 3 = 1, brick = false, chimney = true, dy = 0) {
  const base = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + dy, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), ONE)
  const box = buildHouse(b, base, { w, l, floors, brick, seed: Math.floor(rand() * 9999), chimney })
  h.boxes.push({ ...box, x, z, rot: ry })
}
/** 가운데를 바라보며 둥글게 늘어선 집들 */
function houseRing(h: RealmHost, b: Batcher, cx: number, cz: number, n: number, r0: number, r1: number, skip: (a: number) => boolean, o: { brick?: number; two?: number } = {}) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand() * 0.2
    if (skip(a)) continue
    const r = r0 + rand() * (r1 - r0)
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
    const w = ([4, 6, 6] as const)[(rand() * 3) | 0]
    house(h, b, x, z, Math.atan2(cx - x, cz - z), w, w === 4 ? 6 : rand() < 0.5 ? 6 : 8, rand() < (o.two ?? 0.3) ? 2 : 1, rand() < (o.brick ?? 0.3), rand() < 0.7)
  }
}

function well(g: THREE.Group, h: RealmHost, x: number, z: number) {
  const stone = h.tileMat('Floor_UnevenBrick', 0xa8a090, 0.12)
  const w = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 1, 16, 1, true), stone)
  w.position.set(x, heightAt(x, z) + 0.5, z)
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.2, 16), std(0x3a6a8a, { roughness: 0.2 }))
  water.rotation.x = -Math.PI / 2; water.position.set(x, heightAt(x, z) + 0.7, z)
  const wood = std(0x5a3a22)
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 0.16), wood); p.position.set(x + s * 1.2, heightAt(x, z) + 1.2, z); g.add(p) }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1, 4), std(0x8a3a2a)); roof.rotation.y = Math.PI / 4; roof.position.set(x, heightAt(x, z) + 2.8, z)
  g.add(shade(w), water, shade(roof))
  h.colliders.push({ x, z, r: 1.6 })
}

/** 마을 이름 팻말 */
function nameSign(g: THREE.Group, x: number, z: number, ry: number, text: string, sub?: string) {
  const s = signBoard(text, sub, 2.6)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.6, 7), std(0x4e3220))
  post.position.set(x, heightAt(x, z) + 1.3, z)
  s.position.set(x, heightAt(x, z) + 2.4, z); s.rotation.y = ry
  g.add(shade(post), s)
}

// ───── 풍차: 탑 + 도는 날개 ─────
function windmill(g: THREE.Group, h: RealmHost, x: number, z: number, ry: number, spinners: THREE.Object3D[]) {
  const y = heightAt(x, z)
  const stone = h.tileMat('Floor_UnevenBrick', 0xd8cfc0, 0.2)
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.2, 10, 12), stone)
  tower.position.set(x, y + 5, z)
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3, 12), std(0x7a3a28))
  cap.position.set(x, y + 11.4, z)
  const hub = new THREE.Group()
  hub.position.set(x + Math.sin(ry) * 2.6, y + 9.6, z + Math.cos(ry) * 2.6)
  hub.rotation.y = ry
  const wood = std(0x6a4a2c), cloth = std(0xefe6d2, { side: THREE.DoubleSide })
  const blades = new THREE.Group()
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group(); arm.rotation.z = (k / 4) * Math.PI * 2
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 8, 0.22), wood); bar.position.y = 4
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 6.2), cloth); sail.position.set(0.85, 4.6, 0.05)
    arm.add(bar, sail); blades.add(arm)
  }
  blades.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.8, 10).rotateX(Math.PI / 2), wood))
  hub.add(blades)
  spinners.push(blades)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.2), std(0x4a2e1a)); door.position.set(x + Math.sin(ry) * 3.05, y + 1.1, z + Math.cos(ry) * 3.05); door.rotation.y = ry
  g.add(shade(tower), shade(cap), shade(hub), door)
  h.colliders.push({ x, z, r: 3.2 })
}

// ───── 건초 더미, 허수아비, 밀밭 ─────
function farmBits(g: THREE.Group, h: RealmHost, sc: Scatter, cx: number, cz: number, fields: [number, number, number, number][]) {
  const hay = std(0xd8b85a)
  for (const [x0, z0, x1, z1] of fields) {
    for (let x = x0; x < x1; x += 0.8) for (let z = z0; z < z1; z += 0.8) sc.add('Grass_Wheat', at(x + (rand() - 0.5) * 0.4, z + (rand() - 0.5) * 0.4, rand() * 6, 1.1 + rand() * 0.4, -0.1), 140)
    // 둘레 울타리
    const wood = std(0x6a4a2c)
    for (let x = x0; x <= x1; x += 2.2) for (const z of [z0 - 1, z1 + 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1, 0.14), wood); p.position.set(x, heightAt(x, z) + 0.5, z); g.add(p) }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
    const crow = new THREE.Group()
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), wood); pole.position.y = 1.2
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.1), wood); arm.position.y = 1.8
    const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.3), std(0x7a5a8a)); shirt.position.y = 1.6
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), std(0xe2c88a)); head.position.y = 2.25
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.4, 10), std(0xc8a050)); hat.position.y = 2.55
    crow.add(pole, arm, shirt, head, hat); crow.position.set(mx, heightAt(mx, mz), mz); crow.rotation.y = rand() * 6
    g.add(shade(crow))
  }
  for (let k = 0; k < 7; k++) {
    const a = rand() * 6.28, r = 10 + rand() * 10, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.2, 12).rotateZ(Math.PI / 2), hay)
    b.position.set(x, heightAt(x, z) + 0.65, z); b.rotation.y = rand() * 6
    g.add(shade(b)); h.colliders.push({ x, z, r: 0.9 })
  }
}

// ───── 산호 ─────
function coral(color: number, s: number) {
  const g = new THREE.Group()
  const m = std(color, { roughness: 0.6, emissive: color, emissiveIntensity: 0.12 })
  const branch = (parent: THREE.Object3D, len: number, depth: number) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * len, 0.1 * len, len, 6), m)
    c.position.y = len / 2
    const pivot = new THREE.Group(); pivot.add(c); parent.add(pivot)
    if (depth > 0) for (let k = 0; k < 2 + ((rand() * 2) | 0); k++) {
      const sub = new THREE.Group(); sub.position.y = len * (0.6 + rand() * 0.4)
      sub.rotation.set((rand() - 0.5) * 1.4, rand() * 6, (rand() - 0.5) * 1.4)
      pivot.add(sub); branch(sub, len * 0.65, depth - 1)
    }
  }
  branch(g, 1.2, 3)
  g.scale.setScalar(s)
  return g
}

// ───── 반구 조개 지붕 집 ─────
function shellHouse(r: number) {
  const g = new THREE.Group()
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0xe0d0c8, { roughness: 0.6, metalness: 0.05 }))
  g.add(dome)
  const rib = std(0xe2b8a8, { roughness: 0.4 })
  for (let k = 0; k < 8; k++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.07, 6, 20, Math.PI), rib)
    t.rotation.set(0, (k / 8) * Math.PI, 0)
    g.add(t)
  }
  const door = new THREE.Mesh(new THREE.CircleGeometry(r * 0.32, 16, 0, Math.PI), std(0x1a2a3a))
  door.position.set(0, 0.02, r * 0.99)
  g.add(door)
  return g
}

// ───── 천막 (수인) ─────
function yurt(r: number, color: number) {
  const g = new THREE.Group()
  const hide = std(color, { roughness: 0.95 })
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 2.2, 14, 1, true), hide); wall.position.y = 1.1
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.15, 2.2, 14), hide); roof.position.y = 3.3
  const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.08, 5, 24), std(0x8a2a1a)); band.rotation.x = Math.PI / 2; band.position.y = 1.6
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.8), std(0x2a1a12, { side: THREE.DoubleSide })); door.position.set(0, 0.9, r * 1.04)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 5), std(0x5a3a22)); pole.position.y = 4.8
  g.add(wall, roof, band, door, pole)
  return shade(g)
}
function totem(hgt: number) {
  const g = new THREE.Group()
  const cols = [0xa83a2a, 0x2a6a8a, 0xd8a840, 0x3a7a4a]
  for (let i = 0; i < hgt; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.9), std(cols[i % 4]))
    b.position.y = 0.5 + i
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.05), std(0x1a1210)); eye.position.set(0, 0.62 + i, 0.46)
    g.add(b, eye)
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 0.5), std(0xe8d8b8)); wing.position.y = hgt - 0.2
  g.add(wing)
  return shade(g)
}

export function buildRealms(h: RealmHost): RealmOut {
  const g = new THREE.Group()
  const b = new Batcher()
  const sc = new Scatter('nature.glb')
  const spinners: THREE.Object3D[] = []
  const glows: THREE.MeshStandardMaterial[] = []
  const gates: RealmGate[] = []
  const tickers: ((dt: number, t: number) => void)[] = []

  // ───────── 밀밭 마을 오르솔 ─────────
  {
    const { x: cx, y: cz } = PLACES.orsol
    houseRing(h, b, cx, cz, 9, 13, 17, (a) => Math.abs(Math.atan2(Math.sin(a - 0.12), Math.cos(a - 0.12))) < 0.35 || Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.3, { two: 0.2 })
    // 큰 곳간
    house(h, b, cx + 2, cz - 22, 0, 8, 12, 1, false, false)
    well(g, h, cx, cz)
    farmBits(g, h, sc, cx, cz, [[cx - 42, cz - 14, cx - 24, cz + 10], [cx + 22, cz + 6, cx + 40, cz + 22], [cx - 20, cz + 22, cx + 4, cz + 36]])
    b.add('village.glb', 'Prop_Wagon', at(cx + 7, cz + 4, 0.6, 1)); h.colliders.push({ x: cx + 7, z: cz + 4, r: 1.6 })
    nameSign(g, cx + 22, cz - 3, Math.PI / 2, '밀밭 마을 오르솔', '황금 들녘')
  }
  // ───────── 바람언덕 마을 윈드미어 ─────────
  {
    const { x: cx, y: cz } = PLACES.windmere
    houseRing(h, b, cx, cz, 8, 11, 15, (a) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.35 || Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.35, { brick: 0.5 })
    windmill(g, h, cx - 20, cz - 8, 0.4, spinners)
    windmill(g, h, cx + 21, cz - 2, -0.5, spinners)
    windmill(g, h, cx + 4, cz - 26, 0, spinners)
    well(g, h, cx, cz)
    farmBits(g, h, sc, cx, cz, [[cx - 40, cz + 10, cx - 22, cz + 26]])
    nameSign(g, cx + 3, cz + 20, 0, '바람언덕 마을', '풍차가 도는 언덕')
  }
  // ───────── 갈매기 포구 (어촌) ─────────
  {
    const { x: cx, y: cz } = PLACES.gull
    for (const [dx, dz, ry] of [[-12, -6, 0.3], [-4, -12, 0], [7, -11, -0.2], [14, -4, -0.5], [-14, 5, 1.2]] as const) house(h, b, cx + dx, cz + dz, ry + Math.PI, 4, 6, 1, false, true)
    // 잔교와 배
    const cz2 = coastZ(cx)
    for (let k = 0; k < 4; k++) {
      const o = src('harbor.glb', 'Environment_Dock').clone(true)
      o.position.set(cx + 2, WATER_Y + 0.5, cz2 - 2 + k * 4.2); o.rotation.y = Math.PI / 2; o.scale.setScalar(1.4)
      g.add(shade(o))
      h.isles.push({ x: cx + 2, z: cz2 - 2 + k * 4.2, r: 2.4, y: WATER_Y + 0.95 })
    }
    for (const [dx, dz, ry] of [[-5, 6, 0.4], [9, 9, -0.6]] as const) {
      const o = src('harbor.glb', 'Ship_Small').clone(true); o.position.set(cx + dx, WATER_Y - 0.1, cz2 + dz); o.rotation.y = ry; o.scale.setScalar(1.3); g.add(shade(o))
    }
    // 그물 말리는 틀과 생선
    const rack = std(0x5a4028)
    for (const dx of [-3, 3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), rack); p.position.set(cx + dx, heightAt(cx + dx, cz - 1) + 1.1, cz - 1); g.add(p) }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.6, 12, 4), new THREE.MeshStandardMaterial({ color: 0x8a7a5a, wireframe: true }))
    net.position.set(cx, heightAt(cx, cz - 1) + 1.3, cz - 1); g.add(net)
    for (let k = 0; k < 6; k++) b.add('harbor.glb', k % 2 ? 'Prop_Fish_Mackerel' : 'Prop_Fish_Tuna', at(cx - 7 + k * 0.6, cz + 2, Math.PI / 2, 0.8, 0.4))
    b.add('harbor.glb', 'Prop_Bucket_Fishes', at(cx - 2, cz + 3, 0.3, 1.2)); b.add('harbor.glb', 'Prop_Barrel', at(cx + 4, cz + 2, 0, 1.2)); b.add('harbor.glb', 'Prop_Anchor', at(cx - 9, cz + 1, 0.8, 1))
    h.colliders.push({ x: cx - 2, z: cz + 3, r: 0.8 }, { x: cx + 4, z: cz + 2, r: 0.8 })
    nameSign(g, cx - 6, cz - 20, 0, '갈매기 포구', '작은 어촌')
  }
  // ───────── 산골 마을 서리재 ─────────
  {
    const { x: cx, y: cz } = PLACES.frost
    houseRing(h, b, cx, cz, 7, 11, 14, (a) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.4 || Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.4, { brick: 0.8, two: 0.5 })
    buildTower(b, at(cx + 14, cz + 10), 2); h.boxes.push({ x: cx + 14, z: cz + 10, hw: 2.3, hd: 2.3, rot: 0 })
    for (let k = 0; k < 40; k++) { const a = rand() * 6.28, r = 20 + rand() * 18, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (Math.abs(x - cx + 6) < 6 || pathDist(x, z) < 6) continue; sc.add(`Pine_${1 + ((rand() * 5) | 0)}`, at(x, z, rand() * 6, 1 + rand() * 0.5, -0.2), 420); h.colliders.push({ x, z, r: 0.7 }) }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 7), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6010, emissiveIntensity: 2.2 }))
    fire.position.set(cx, heightAt(cx, cz) + 0.5, cz); g.add(fire); h.colliders.push({ x: cx, z: cz, r: 0.9 })
    tickers.push((_, t) => { fire.scale.set(1 + Math.sin(t * 9) * 0.08, 1 + Math.sin(t * 13) * 0.15, 1) })
    nameSign(g, cx + 5, cz + 16, 0, '산골 마을 서리재', '북쪽 산맥 아래')
  }

  // ═════════ 숨겨진 왕국 ═════════
  // ── 드워프 왕국 카락 둠바르: 산속 분지, 돌문 ──
  {
    const { x: cx, y: cz } = PLACES.dwarf
    const R = REALM_R.dwarf
    const gate = REALM_GATE.dwarf
    const inside = new THREE.Group()
    const ib = new Batcher()
    const gateCols: Collider[] = []
    ring(cx, cz, R + 2.5, Math.PI / 2, 0.09, h.colliders, gateCols)
    // 분지 둘레 절벽
    const cliffs = new Batcher()
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.16) continue
      const x = cx + Math.cos(a) * (R + 5), z = cz + Math.sin(a) * (R + 5)
      cliffs.add('harbor.glb', `Environment_Cliff${1 + (k % 4)}`, new THREE.Matrix4().compose(new THREE.Vector3(x, 8, z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(cx - x, cz - z) + Math.PI), new THREE.Vector3(3.2, 4.2, 3.2)))
    }
    const cm = cliffs.build()
    cm.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.color) { const c = m.clone(); c.color.multiply(new THREE.Color(0x9a948c)); (o as THREE.Mesh).material = c } })
    g.add(cm)
    // 돌 바닥
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 48), h.tileMat('Floor_UnevenBrick', 0x8a847a, 2.2))
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 10.05, cz); floor.receiveShadow = true
    inside.add(floor)
    // 돌집들과 큰 회당 (창문도 왕국 안쪽 그룹에 넣어요: 열리기 전엔 안 보이게)
    const pane0 = WINDOW_PANES.length
    houseRing(h, ib, cx, cz, 10, 24, 30, (a) => Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.35, { brick: 1, two: 0.6 })
    house(h, ib, cx, cz - 22, 0, 8, 14, 3, true, true)
    buildTower(ib, at(cx - 8, cz - 26), 4); buildTower(ib, at(cx + 8, cz - 26), 4)
    h.boxes.push({ x: cx - 8, z: cz - 26, hw: 2.3, hd: 2.3, rot: 0 }, { x: cx + 8, z: cz - 26, hw: 2.3, hd: 2.3, rot: 0 })
    // 산왕의 석상
    const stone = h.tileMat('Floor_UnevenBrick', 0x9a948a, 0.3)
    const statue = new THREE.Group()
    const ped = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4), stone); ped.position.y = 1
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 4, 8), stone); body.position.y = 4
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), stone); head.position.y = 6.6
    const beard = new THREE.Mesh(new THREE.ConeGeometry(1, 2.4, 8), stone); beard.position.set(0, 5.4, 0.5); beard.rotation.x = Math.PI
    const axe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), stone); axe.position.set(1.8, 4.5, 0.4)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 1.8), stone); blade.position.set(1.8, 7.2, 0.4)
    statue.add(ped, body, head, beard, axe, blade); statue.position.set(cx, 10, cz + 2)
    inside.add(shade(statue)); h.colliders.push({ x: cx, z: cz + 2, r: 2.8 })
    // 용암 수로와 대장간 불
    const lava = new THREE.MeshStandardMaterial({ color: 0xff6a20, emissive: 0xff4a10, emissiveIntensity: 1.6, roughness: 0.6 })
    glows.push(lava)
    for (const s of [-1, 1]) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 30), lava); ch.position.set(cx + s * 13, 10.12, cz + 6); inside.add(ch)
      const edge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 30.6), stone); edge.position.set(cx + s * 13, 9.95, cz + 6); inside.add(edge)
      for (let z = -9; z <= 21; z += 2.6) h.colliders.push({ x: cx + s * 13, z: cz + z, r: 1.1 })
    }
    for (const [dx, dz] of [[-20, 8], [20, 12]]) {
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.6), std(0x3a3a40, { metalness: 0.7, roughness: 0.4 })); anvil.position.set(cx + dx, 10.4, cz + dz)
      const forge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2), stone); forge.position.set(cx + dx + 2.4, 10.8, cz + dz)
      const coal = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.4), lava); coal.position.set(cx + dx + 2.4, 11.65, cz + dz)
      inside.add(shade(anvil), shade(forge), coal); h.colliders.push({ x: cx + dx + 1.2, z: cz + dz, r: 2 })
    }
    // 빛나는 수정
    const crys = new THREE.MeshStandardMaterial({ color: 0x8ad8ff, emissive: 0x3a9adf, emissiveIntensity: 1.2, roughness: 0.2 })
    glows.push(crys)
    for (let k = 0; k < 16; k++) {
      const a = rand() * 6.28, r = R - 3 - rand() * 4, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
      if (Math.abs(x - gate.x) < 6 && z > cz) continue
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.6 + rand() * 0.5, 0), crys); c.scale.y = 2.4; c.position.set(x, 11, z); c.rotation.set(rand() * 0.5, rand() * 6, rand() * 0.5)
      inside.add(c)
    }
    // 광차 선로
    const rail = std(0x4a4a50, { metalness: 0.6 })
    for (const s of [-0.5, 0.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 26), rail); r.position.set(cx - 30 + s, 10.1, cz - 4); r.rotation.y = 0.3; inside.add(r) }
    inside.add(shade(ib.build()))
    const panes = WINDOW_PANES.splice(pane0)
    if (panes.length) inside.add(windowPanes(panes))
    // 산문: 거대한 돌문 두 짝과 룬
    const doorM = h.tileMat('Floor_UnevenBrick', 0x6a645c, 0.2)
    const runeM = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, emissive: 0x6ab8ff, emissiveIntensity: 0.4 })
    glows.push(runeM)
    const door: THREE.Object3D[] = []
    const gy = heightAt(gate.x, gate.y + 4)
    for (const s of [-1, 1]) {
      const d = new THREE.Group()
      const slab = new THREE.Mesh(new THREE.BoxGeometry(5, 12, 1.2), doorM); slab.position.set(s * 2.5, 6, 0)
      const rune = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 6, 6), runeM); rune.position.set(s * 2.5, 7, 0.65)
      d.add(slab, rune); d.position.set(gate.x, gy, gate.y); g.add(shade(d)); door.push(d)
    }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 3), doorM); arch.position.set(gate.x, gy + 13.5, gate.y)
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, 14, 3), doorM); p.position.set(gate.x + s * 6.2, gy + 7, gate.y); g.add(shade(p)); h.colliders.push({ x: gate.x + s * 6.2, z: gate.y, r: 1.6 }) }
    g.add(shade(arch))
    gateCols.push({ x: gate.x - 2.6, z: gate.y, r: 2.2 }, { x: gate.x, z: gate.y, r: 2.2 }, { x: gate.x + 2.6, z: gate.y, r: 2.2 })
    g.add(inside)
    const sign = signBoard('카락 둠바르', '산 아래 드워프의 왕국', 3); sign.position.set(gate.x + 4, 12.8, gate.y - 8); sign.rotation.y = Math.PI; inside.add(sign)
    gates.push({ id: 'dwarf', cols: gateCols, active: true, inside, door })
  }

  // ── 수인 부족국 아르간: 붉은 협곡, 바위 무더기 ──
  {
    const { x: cx, y: cz } = PLACES.beast
    const R = REALM_R.beast
    const gate = REALM_GATE.beast
    const inside = new THREE.Group()
    const gateCols: Collider[] = []
    ring(cx, cz, R + 2.5, Math.PI / 2, 0.09, h.colliders, gateCols)
    const cliffs = new Batcher()
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.16) continue
      const x = cx + Math.cos(a) * (R + 5), z = cz + Math.sin(a) * (R + 5)
      cliffs.add('harbor.glb', `Environment_Cliff${1 + ((k + 2) % 4)}`, new THREE.Matrix4().compose(new THREE.Vector3(x, 4, z), new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(cx - x, cz - z) + Math.PI), new THREE.Vector3(3, 3.8, 3)))
    }
    const cm = cliffs.build()
    cm.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.color) { const c = m.clone(); c.color.multiply(new THREE.Color(0xd8805a)); (o as THREE.Mesh).material = c } })
    g.add(cm)
    const dirt = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 40), std(0xb8784a, { roughness: 1 }))
    dirt.rotation.x = -Math.PI / 2; dirt.position.set(cx, 6.04, cz); dirt.receiveShadow = true; inside.add(dirt)
    const hides = [0xa8845a, 0x8a6a48, 0xc8a070, 0x7a5a3a]
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + 0.2
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.4) continue
      const r = 22 + rand() * 9, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
      const y = yurt(3 + rand() * 1.2, hides[k % 4]); y.position.set(x, 6, z); y.rotation.y = Math.atan2(cx - x, cz - z)
      inside.add(y); h.colliders.push({ x, z, r: 3.6 })
    }
    // 족장의 큰 천막
    const big = yurt(6, 0x9a6a40); big.position.set(cx, 6, cz - 18); inside.add(big); h.colliders.push({ x: cx, z: cz - 18, r: 6.6 })
    for (const [dx, dz] of [[-6, -6], [6, -6], [-12, 8], [12, 8]]) { const t = totem(5); t.position.set(cx + dx, 6, cz + dz); inside.add(t); h.colliders.push({ x: cx + dx, z: cz + dz, r: 0.9 }) }
    // 큰 모닥불
    const fireM = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6010, emissiveIntensity: 2.2 })
    const fire = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.6, 8), fireM); fire.position.set(cx, 7.2, cz + 2); inside.add(fire)
    const stones = std(0x6a5a50)
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4), stones); s.position.set(cx + Math.cos(a) * 1.8, 6.2, cz + 2 + Math.sin(a) * 1.8); inside.add(s) }
    h.colliders.push({ x: cx, z: cz + 2, r: 2.2 })
    tickers.push((_, t) => { fire.scale.set(1 + Math.sin(t * 8) * 0.07, 1 + Math.sin(t * 11) * 0.14, 1) })
    // 뼈 아치 (입구)
    const bone = std(0xeadfca)
    for (const s of [-1, 1]) { const tusk = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 8, 16, Math.PI * 0.55), bone); tusk.position.set(gate.x + s * 2.5, 6, gate.y - 8); tusk.rotation.set(0, Math.PI / 2, s > 0 ? 0 : Math.PI - Math.PI * 0.55); inside.add(shade(tusk)) }
    // 고기 말리는 틀
    const rack = std(0x5a3a22)
    for (let k = 0; k < 3; k++) { const x = cx - 26 + k * 4, z = cz - 4; const bar = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 0.1), rack); bar.position.set(x, 8, z); for (const dx of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), rack); p.position.set(x + dx, 7, z); inside.add(p) } inside.add(bar) }
    for (let k = 0; k < 20; k++) { const a = rand() * 6.28, r = 8 + rand() * 30, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; sc.add(rand() < 0.5 ? 'Bush_Common' : 'Grass_Wispy_Tall', at(x, z, rand() * 6, 1), 160) }
    // 협곡 입구를 막은 바위 무더기
    const door: THREE.Object3D[] = []
    const pile = new Batcher()
    for (let k = 0; k < 7; k++) pile.add('nature.glb', `Rock_Big_${1 + (k % 2)}`, new THREE.Matrix4().compose(new THREE.Vector3(gate.x - 6 + k * 2, heightAt(gate.x, gate.y) - 0.5 + (k % 3) * 1.4, gate.y + (k % 2) * 1.5), new THREE.Quaternion().setFromAxisAngle(UP, k * 1.7), new THREE.Vector3(1.6, 1.8, 1.6)))
    const pm = shade(pile.build()); g.add(pm); door.push(pm)
    gateCols.push({ x: gate.x - 3, z: gate.y, r: 2.4 }, { x: gate.x, z: gate.y, r: 2.4 }, { x: gate.x + 3, z: gate.y, r: 2.4 })
    const sign = signBoard('아르간', '붉은 협곡의 수인 부족국', 3); sign.position.set(gate.x + 5, 8.4, gate.y - 10); sign.rotation.y = Math.PI; inside.add(sign)
    g.add(inside)
    gates.push({ id: 'beast', cols: gateCols, active: true, inside, door })
  }

  // ── 엘프 왕국 실바레아: 안개 너머 숲속 도시 ──
  let mist: THREE.Mesh | null = null
  {
    const { x: cx, y: cz } = PLACES.elf
    const R = REALM_R.elf
    const inside = new THREE.Group()
    const gateCols: Collider[] = []
    ring(cx, cz, R + 1, Math.PI / 2, 0.08, h.colliders, gateCols)
    // 안개 장벽 바깥은 아주 오래된 거목 숲
    for (let k = 0; k < 160; k++) {
      const a = rand() * 6.28, r = R + 4 + rand() * 40, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
      if (Math.abs(x - REALM_GATE.elf.x) < 6 && z > cz) continue
      const p = rand()
      const kind = p < 0.35 ? 'GiantPine_1' : p < 0.7 ? `TallThick_${1 + ((rand() * 2) | 0)}` : `TwistedTree_${1 + ((rand() * 3) | 0)}`
      const s = 1.4 + rand() * 0.9
      sc.add(kind, at(x, z, rand() * 6, s, -0.3), 420); h.colliders.push({ x, z, r: 0.7 * s })
      if (rand() < 0.5) sc.add(rand() < 0.5 ? 'Fern_1' : 'Mushroom_Laetiporus', at(x + 1.4, z + 0.8, rand() * 6, 1), 140)
    }
    // 안개 벽 (보이는 건 안개뿐)
    const mc = document.createElement('canvas'); mc.width = 256; mc.height = 64
    const mx = mc.getContext('2d')!
    for (let k = 0; k < 120; k++) { const gr = mx.createRadialGradient(rand() * 256, 20 + rand() * 30, 0, rand() * 256, 30, 18 + rand() * 20); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); mx.fillStyle = gr; mx.fillRect(0, 0, 256, 64) }
    const mt = new THREE.CanvasTexture(mc); mt.wrapS = THREE.RepeatWrapping; mt.repeat.x = 6
    mist = new THREE.Mesh(new THREE.CylinderGeometry(R + 1, R + 1, 16, 64, 1, true), new THREE.MeshBasicMaterial({ map: mt, color: 0xe8f0ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }))
    mist.position.set(cx, heightAt(cx, cz) + 7, cz)
    g.add(mist)
    // 안: 거대한 왕의 나무와 나무 위 집들
    const bark = std(0x6a5040, { roughness: 0.95 }), leaf = std(0x4a8a5a, { roughness: 0.8 })
    const y0 = 3
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(3, 5, 34, 14), bark); trunk.position.set(cx, y0 + 17, cz - 6)
    inside.add(shade(trunk)); h.colliders.push({ x: cx, z: cz - 6, r: 5.2 })
    for (let k = 0; k < 9; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(7 + rand() * 4, 1), leaf); c.position.set(cx + (rand() - 0.5) * 16, y0 + 32 + rand() * 8, cz - 6 + (rand() - 0.5) * 16); inside.add(shade(c)) }
    for (let k = 0; k < 6; k++) { const root = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, 9, 6), bark); const a = (k / 6) * 6.28; root.position.set(cx + Math.cos(a) * 5, y0 + 1.5, cz - 6 + Math.sin(a) * 5); root.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); inside.add(shade(root)) }
    const wood = std(0xc8b08a, { roughness: 0.7 }), roofM = std(0x3a7a6a, { roughness: 0.6 })
    const lamp = new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x6ad8ff, emissiveIntensity: 1.6 })
    glows.push(lamp)
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.3
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.35) continue
      const r = 26 + rand() * 10, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
      const th = 7 + rand() * 4
      const t = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, th + 14, 10), bark); t.position.set(x, y0 + (th + 14) / 2, z)
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.4, 20), wood); plat.position.set(x, y0 + th, z)
      const hut = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 2.6, 12), std(0xe8dcc0)); hut.position.set(x, y0 + th + 1.5, z)
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.6, 12), roofM); roof.position.set(x, y0 + th + 4.1, z)
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(5, 1), leaf); crown.position.set(x, y0 + th + 11, z)
      inside.add(shade(t), shade(plat), shade(hut), shade(roof), shade(crown)); h.colliders.push({ x, z, r: 2 })
      // 나선 계단 대신 매달린 등불
      for (let j = 0; j < 4; j++) { const ang = j * 1.57 + rand(); const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), lamp); l.position.set(x + Math.cos(ang) * 4, y0 + th - 0.8, z + Math.sin(ang) * 4); inside.add(l) }
    }
    // 달빛 샘
    const pool = new THREE.Mesh(new THREE.CircleGeometry(6, 32), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }))
    watery(pool.material as THREE.MeshStandardMaterial)
    pool.rotation.x = -Math.PI / 2; pool.position.set(cx, y0 + 0.08, cz + 14); inside.add(pool)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.35, 8, 40), std(0xe8e4d8)); rim.rotation.x = Math.PI / 2; rim.position.set(cx, y0 + 0.2, cz + 14); inside.add(rim)
    for (let k = 0; k < 14; k++) h.colliders.push({ x: cx + Math.cos(k / 14 * 6.28) * 5, z: cz + 14 + Math.sin(k / 14 * 6.28) * 5, r: 1.4 })
    // 반딧불이
    const flies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 5, 4), new THREE.MeshBasicMaterial({ color: 0xd8ffb0 }), 140)
    const fdata: number[][] = []
    const mm = new THREE.Matrix4()
    for (let k = 0; k < 140; k++) { fdata.push([cx + (rand() - 0.5) * 80, y0 + 1 + rand() * 6, cz + (rand() - 0.5) * 80, rand() * 6]); mm.setPosition(fdata[k][0], fdata[k][1], fdata[k][2]); flies.setMatrixAt(k, mm) }
    inside.add(flies)
    tickers.push((_, t) => {
      if (!inside.visible) return
      for (let k = 0; k < fdata.length; k++) { const d = fdata[k]; mm.setPosition(d[0] + Math.sin(t * 0.5 + d[3]) * 1.5, d[1] + Math.sin(t * 0.9 + d[3] * 2) * 0.6, d[2] + Math.cos(t * 0.4 + d[3]) * 1.5); flies.setMatrixAt(k, mm) }
      flies.instanceMatrix.needsUpdate = true
    })
    for (let k = 0; k < 220; k++) { const a = rand() * 6.28, r = Math.sqrt(rand()) * (R - 2), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; sc.add(rand() < 0.5 ? `Flower_${[1, 3, 4][(rand() * 3) | 0]}_Group` : 'Clover_2', at(x, z, rand() * 6, 1), 110) }
    // 안개 문 (빛나는 두 그루 나무 사이)
    const gate = REALM_GATE.elf
    const door: THREE.Object3D[] = []
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(9, 12), new THREE.MeshBasicMaterial({ map: mt, color: 0xd8e8ff, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }))
    veil.position.set(gate.x, heightAt(gate.x, gate.y) + 6, gate.y + 0.6); g.add(veil); door.push(veil)
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.6, 22, 10), std(0xd8d0c0, { roughness: 0.6 })); t.position.set(gate.x + s * 5.5, heightAt(gate.x, gate.y) + 11, gate.y); g.add(shade(t)); h.colliders.push({ x: gate.x + s * 5.5, z: gate.y, r: 1.7 }) }
    gateCols.push({ x: gate.x - 2.6, z: gate.y, r: 2.2 }, { x: gate.x, z: gate.y, r: 2.2 }, { x: gate.x + 2.6, z: gate.y, r: 2.2 })
    const sign = signBoard('실바레아', '안개 너머 엘프의 왕국', 3); sign.position.set(gate.x + 5, y0 + 2.4, gate.y - 8); sign.rotation.y = Math.PI; inside.add(sign)
    g.add(inside)
    gates.push({ id: 'elf', cols: gateCols, active: true, inside, door })
  }

  // ── 인어 왕국 코랄리스: 바위섬에 둘러싸인 석호 ──
  {
    const { x: cx, y: cz } = PLACES.mer
    const R = REALM_R.mer
    const inside = new THREE.Group()
    // 둘레 바위섬 (밖에서도 보여요)
    const rocks = new Batcher()
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.22) continue
      const x = cx + Math.cos(a) * (R + 2), z = cz + Math.sin(a) * (R + 2)
      rocks.add('harbor.glb', k % 3 ? 'Environment_Rock_1' : 'Environment_Rock_3', new THREE.Matrix4().compose(new THREE.Vector3(x, WATER_Y - 1, z), new THREE.Quaternion().setFromAxisAngle(UP, k * 2.3), new THREE.Vector3(3.2, 4 + (k % 3), 3.2)))
    }
    g.add(shade(rocks.build()))
    // 석호 물빛 (얕고 맑아요)
    const lag = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshStandardMaterial({ color: 0x3ab8b8, roughness: 0.42, transparent: true, opacity: 0.6 }))
    watery(lag.material as THREE.MeshStandardMaterial)
    lag.rotation.x = -Math.PI / 2; lag.position.set(cx, WATER_Y + 0.03, cz); inside.add(lag)
    // 진주빛 궁전: 가운데 큰 섬과 둘레 작은 섬
    const pad = (x: number, z: number, r: number) => {
      const top = WATER_Y + 0.55
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 1.4, 28), std(0xd8c8b8, { roughness: 0.75 }))
      m.position.set(x, top - 0.7, z); inside.add(shade(m))
      h.isles.push({ x, z, r, y: top })
    }
    pad(cx, cz + 2, 9)
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + 0.8; pad(cx + Math.cos(a) * 15, cz + 2 + Math.sin(a) * 15, 4) }
    // 섬 사이 다리 (작은 디딤판)
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + 0.8; for (let t = 10; t < 13; t += 1.4) pad(cx + Math.cos(a) * t, cz + 2 + Math.sin(a) * t, 0.9) }
    const pal = shellHouse(6); pal.position.set(cx, WATER_Y + 0.55, cz - 1); pal.rotation.y = Math.PI; inside.add(shade(pal))
    // 궁전은 북쪽을 보고 열려 있어요 → 플레이어가 들어오는 쪽
    pal.rotation.y = Math.PI
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.8, 7, 10), std(0xf8f0ff, { emissive: 0x8a6adf, emissiveIntensity: 0.3 })); spire.position.set(cx, WATER_Y + 9, cz - 1); inside.add(spire)
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + 0.8; const sh = shellHouse(2.6); sh.position.set(cx + Math.cos(a) * 15, WATER_Y + 0.55, cz + 2 + Math.sin(a) * 15); sh.rotation.y = Math.atan2(cx - sh.position.x, cz - sh.position.z); inside.add(shade(sh)) }
    for (let k = 0; k < 26; k++) { const a = rand() * 6.28, r = 4 + rand() * (R - 6), c = coral([0xff7a8a, 0xffa050, 0xb06aff, 0x5ad8c8][k % 4], 0.9 + rand() * 0.9); c.position.set(cx + Math.cos(a) * r, WATER_Y - 0.6, cz + Math.sin(a) * r); c.rotation.y = rand() * 6; inside.add(c) }
    const pearl = new THREE.MeshStandardMaterial({ color: 0xfff8f0, emissive: 0xd8c8ff, emissiveIntensity: 0.3, roughness: 0.3 })
    glows.push(pearl)
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28; const p = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), pearl); p.position.set(cx + Math.cos(a) * 8, WATER_Y + 1.6, cz + 2 + Math.sin(a) * 8); inside.add(p) }
    // 해안에서 석호까지 떠오르는 산호 길 (열리기 전엔 없어요)
    const path: RealmGate['isles'] = []
    const gate = REALM_GATE.mer
    const pathM = std(0xff9a8a, { roughness: 0.6, emissive: 0xff5a6a, emissiveIntensity: 0.25 })
    const pathG = new THREE.Group()
    const sz = coastZ(gate.x) - 1.2
    for (let z = sz, i = 0; z < cz - 8.5; z += 1.8, i++) {
      const x = gate.x + Math.sin(i * 0.8) * 0.8
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.8, 10), pathM)
      m.position.set(x, WATER_Y + 0.05, z); pathG.add(shade(m))
      path.push({ x, z, r: 1.05, y: WATER_Y + 0.45 })
    }
    pathG.position.y = -1.4
    g.add(pathG)
    const sign = signBoard('코랄리스', '바다 노래의 인어 왕국', 2.6); sign.position.set(cx + 3, WATER_Y + 2.2, cz - 7); sign.rotation.y = Math.PI; inside.add(sign)
    g.add(inside)
    gates.push({ id: 'mer', cols: [], active: true, inside, door: [pathG], isles: path })
  }

  g.add(shade(b.build()))
  g.add(sc.build(h.chunks, (n) => !/Grass|Clover|Flower|Fern|Mushroom|Bush/.test(n)))
  h.group.add(g)
  return {
    gates, spinners, glows, mist,
    tick(dt, t) {
      for (const s of spinners) s.rotation.z += dt * 0.5
      for (const f of tickers) f(dt, t)
      if (mist) (mist.material as THREE.MeshBasicMaterial).map!.offset.x = t * 0.01
    },
  }
}
