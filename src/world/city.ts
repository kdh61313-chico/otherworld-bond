import { LAMP_MAT, LAMPS, beamMaterial, watery, glowSign } from '../engine/atmos'
// 교역 도시: 반듯한 거리와 구역(시장, 여관, 길드 회관, 신전, 대장간, 공원, 마구간, 창고, 부두)을 지어요
import { onForget } from '../engine/dispose'
import * as THREE from 'three'
import { Batcher, buildHouse, buildTower, houseSizes, src, type Box } from './kit'
import { heightAt, CITY_R, WALL_R, QUAY_Z, WATER_Y, seaD, fbm } from './terrain'
import type { Collider } from './world'

const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)

// ───── 거리 배치 ─────
export const AVE = 7 // 큰길 반폭
export const PLAZA_R = 20
export const X_ST = [-72, -38, 38, 72] // 남북 거리
export const Z_ST_N = [-38, -72] // 동서 거리 (북쪽)
export const Z_ST_S = 32 // 동서 거리 (남쪽)
export const QUAY_ROAD = 56 // 부두 길 가운데
const COLS: [number, number][] = [[-104, -75.5], [-68.5, -41.5], [-34.5, -7], [7, 34.5], [41.5, 68.5], [75.5, 104]]
const ROWS_N: [number, number][] = [[-34.5, -7], [-68.5, -41.5], [-104, -75.5]]
const ROWS_S: [number, number][] = [[7, 28.5], [35.5, 52]]
export const PIERS = [-58, -22, 22, 58]
export const PIER_END = 96
export const DECK_Y = 0.35

// 중요한 자리들 (NPC와 퀘스트가 씀)
export const SPOTS = {
  bram: new THREE.Vector3(9, 0, 55.5), // 항구장 브람
  forge: new THREE.Vector3(-52, 0, -12),
  innDoor: new THREE.Vector3(26, 0, 9.2),
  templeDoor: new THREE.Vector3(-24, 0, -15.6),
  guildDoor: new THREE.Vector3(22, 0, -15.6),
  bazaar: new THREE.Vector3(-55, 0, 18),
  park: new THREE.Vector3(55, 0, -55),
  home: new THREE.Vector3(47, 0, 8.4), // 내 집 문
}
export const HOME_YAW = Math.PI
// 3장: 수상한 상자 세 개 (부두)
export const CRATE_SPOTS = [new THREE.Vector3(-47, 0, 53.4), new THREE.Vector3(14, 0, 53.2), new THREE.Vector3(66, 0, 53.4)]

export interface Deck { x0: number; x1: number; z0: number; z1: number; y: number }
export interface Bob { obj: THREE.Object3D; y: number; ph: number; amp: number; roll: number }
export interface CityOut {
  water: THREE.Mesh
  spin: THREE.Object3D
  bob: Bob[]
  beam: THREE.Object3D
  fires: THREE.PointLight[]
  decks: Deck[]
  crates: THREE.Mesh[]
  smoke: THREE.Mesh[]
}
interface Ctx {
  group: THREE.Group
  colliders: Collider[]
  boxes: Box[]
  deco: [string, number, number][]
  flags: THREE.Mesh[]
  tileMat: (name: string, tint: number, repeat: number) => THREE.MeshStandardMaterial
}

// ───── 길찾기 그물 (주민이 거리를 따라 걸어요) ─────
export interface Nav { nodes: THREE.Vector2[]; adj: number[][] }
let navCache: Nav | null = null
export function cityNav(): Nav {
  if (navCache) return navCache
  const nodes: THREE.Vector2[] = []
  const key = (x: number, z: number) => `${Math.round(x * 10)},${Math.round(z * 10)}`
  const idx = new Map<string, number>()
  const add = (x: number, z: number) => {
    const k = key(x, z)
    let i = idx.get(k)
    if (i === undefined) { i = nodes.length; nodes.push(new THREE.Vector2(x, z)); idx.set(k, i) }
    return i
  }
  const adj: number[][] = []
  const link = (a: number, b: number) => { (adj[a] ??= []).push(b); (adj[b] ??= []).push(a) }
  const R = CITY_R - 7
  const inR = (x: number, z: number) => Math.hypot(x, z) <= R
  // 선 하나: 고정 좌표와 범위. 교차점과 16m마다 점을 찍어 이어요
  type Line = { axis: 'x' | 'z'; c: number; from: number; to: number; extra?: number[] }
  const zLines: Line[] = [
    ...Z_ST_N.map((c) => ({ axis: 'z' as const, c, from: -R, to: R })),
    { axis: 'z', c: 0, from: -R, to: -PLAZA_R }, { axis: 'z', c: 0, from: PLAZA_R, to: R },
    { axis: 'z', c: Z_ST_S, from: -R, to: R },
    { axis: 'z', c: QUAY_ROAD, from: -78, to: 78, extra: [...PIERS, -40, 40, 0] },
  ]
  const xLines: Line[] = [
    ...X_ST.map((c) => ({ axis: 'x' as const, c, from: -R, to: QUAY_ROAD, extra: c === -72 || c === -38 ? [18] : [] })),
    { axis: 'x', c: 0, from: -R, to: -PLAZA_R }, { axis: 'x', c: 0, from: PLAZA_R, to: QUAY_ROAD },
  ]
  const all = [...zLines, ...xLines]
  for (const L of all) {
    const pts = new Set<number>()
    const other = L.axis === 'z' ? xLines : zLines
    for (const o of other) if (o.c >= L.from && o.c <= L.to && L.c >= o.from && L.c <= o.to) pts.add(o.c)
    for (let v = Math.ceil(L.from / 16) * 16; v <= L.to; v += 16) pts.add(v)
    pts.add(L.from); pts.add(L.to)
    for (const e of L.extra ?? []) pts.add(e)
    const list = [...pts].filter((v) => v >= L.from && v <= L.to).sort((a, b) => a - b)
      .map((v) => (L.axis === 'z' ? [v, L.c] : [L.c, v]) as [number, number])
      .filter(([x, z]) => inR(x, z))
      .map(([x, z]) => add(x, z))
    for (let i = 0; i < list.length - 1; i++) if (list[i] !== list[i + 1]) link(list[i], list[i + 1])
  }
  // 광장 둘레
  const ring: number[] = []
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; ring.push(add(Math.cos(a) * 12.5, Math.sin(a) * 12.5)) }
  for (let k = 0; k < 8; k++) link(ring[k], ring[(k + 1) % 8])
  link(ring[0], add(PLAZA_R, 0)); link(ring[2], add(0, PLAZA_R)); link(ring[4], add(-PLAZA_R, 0)); link(ring[6], add(0, -PLAZA_R))
  // 부두 끝, 공원
  for (const x of PIERS) link(add(x, QUAY_ROAD), add(x, 78))
  const p1 = add(55, -47.5), p2 = add(48, -55), p3 = add(55, -62.5)
  link(add(55, -38), p1); link(p1, p2); link(p2, p3); link(p3, add(55, -72))
  for (let i = 0; i < nodes.length; i++) adj[i] ??= []
  navCache = { nodes, adj }
  return navCache
}

// ───── 간판 ─────
const signs: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; text: string; sub?: string }[] = []
function drawSign(s: (typeof signs)[number]) {
  const x = s.cv.getContext('2d')!
  const W = s.cv.width, H = s.cv.height
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#6b4528'); g.addColorStop(1, '#4a2e18')
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(30,15,5,${0.08 + (i % 3) * 0.03})`; x.fillRect(0, (i * 37) % H, W, 2) }
  x.strokeStyle = '#d8b26a'; x.lineWidth = 8; x.strokeRect(10, 10, W - 20, H - 20)
  x.fillStyle = '#f4e2b0'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = `${s.sub ? 70 : 84}px 'Song Myung', 'Nanum Myeongjo', serif`
  x.fillText(s.text, W / 2, s.sub ? H * 0.42 : H / 2)
  if (s.sub) { x.font = `36px 'Nanum Myeongjo', serif`; x.fillStyle = '#e0c48a'; x.fillText(s.sub, W / 2, H * 0.76) }
  s.tex.needsUpdate = true
}
if (typeof document !== 'undefined') document.fonts?.ready.then(() => signs.forEach(drawSign))
onForget((x) => { const i = signs.findIndex((s) => s.tex === x); if (i >= 0) signs.splice(i, 1) })
export function signBoard(text: string, sub?: string, w = 2.6) {
  const cv = document.createElement('canvas')
  cv.width = 512; cv.height = sub ? 220 : 180
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = { cv, tex, text, sub }
  signs.push(s)
  drawSign(s)
  const h = (w * cv.height) / cv.width
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })
  glowSign(face)
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.9 })
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), [wood, wood, wood, wood, face, face])
  m.castShadow = true
  return m
}

// ───── 바닥 판 (마을 돌바닥 무늬를 반복) ─────
function tiledMat(name: string, tint: number, scale = 2) {
  const srcMat = (src('village.glb', name).getObjectByProperty('isMesh', true) as THREE.Mesh).material as THREE.MeshStandardMaterial
  const m = srcMat.clone()
  m.map = srcMat.map!.clone()
  m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping
  m.map.needsUpdate = true
  if (srcMat.normalMap) { m.normalMap = srcMat.normalMap.clone(); m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping; m.normalMap.needsUpdate = true }
  m.color.set(tint)
  m.userData.scale = scale
  return m
}
function planarUV(geo: THREE.BufferGeometry, s: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / s, pos.getY(i) / s)
}

export function buildTradeCity(ctx: Ctx): CityOut {
  LAMPS.length = 0
  const g = new THREE.Group()
  const b = new Batcher()
  const out: CityOut = { water: null!, spin: null!, bob: [], beam: null!, fires: [], decks: [], crates: [], smoke: [] }
  let seed = 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const M = (x: number, z: number, ry = 0, sc = 1, y?: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y ?? heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sc, sc, sc))
  const col = (x: number, z: number, r: number) => ctx.colliders.push({ x, z, r })
  const shade = (o: THREE.Object3D) => o.traverse((n) => { if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true } })

  // ── 바닥: 도시 전체는 반듯한 벽돌, 큰길과 광장은 울퉁불퉁한 돌길 ──
  {
    const geo = new THREE.CircleGeometry(CITY_R + 1.5, 96)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) if (-pos.getY(i) > QUAY_Z) pos.setY(i, -QUAY_Z)
    planarUV(geo, 2)
    const floor = new THREE.Mesh(geo, tiledMat('Floor_Brick', 0xe8e0d0))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.02
    floor.receiveShadow = true
    g.add(floor)
    const road = tiledMat('Floor_UnevenBrick', 0xf2ece0)
    const strip = (x0: number, x1: number, z0: number, z1: number, y = 0.035) => {
      const pg = new THREE.PlaneGeometry(x1 - x0, z1 - z0)
      pg.translate((x0 + x1) / 2, -(z0 + z1) / 2, 0)
      planarUV(pg, 2)
      const m = new THREE.Mesh(pg, road)
      m.rotation.x = -Math.PI / 2
      m.position.y = y
      m.receiveShadow = true
      g.add(m)
    }
    strip(-WALL_R, WALL_R, -AVE, AVE)
    strip(-AVE, AVE, -WALL_R, -AVE)
    strip(-AVE, AVE, AVE, QUAY_Z)
    strip(-82, 82, 52, QUAY_Z, 0.03)
    const pg = new THREE.CircleGeometry(PLAZA_R, 64)
    planarUV(pg, 2)
    const plaza = new THREE.Mesh(pg, road)
    plaza.rotation.x = -Math.PI / 2
    plaza.position.y = 0.045
    plaza.receiveShadow = true
    g.add(plaza)
    for (let a = 0; a < Math.PI * 2; a += 2 / 15) b.add('village.glb', 'Prop_ExteriorBorder_Straight1', M(Math.cos(a) * 15.6, Math.sin(a) * 15.6, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI))
  }

  // ── 분수 ──
  {
    const fstone = ctx.tileMat('Floor_UnevenBrick', 0xcfc6b4, 0.6)
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.4, 0.9, 40, 1, true), fstone)
    basin.position.y = 0.45
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.28, 10, 48), fstone)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.92
    const fwm = new THREE.MeshStandardMaterial({ color: 0x3f8fc0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x0c2a40 })
    watery(fwm)
    const water = new THREE.Mesh(new THREE.CircleGeometry(4.9, 40), fwm)
    water.rotation.x = -Math.PI / 2
    water.position.y = 0.78
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 2.6, 16), fstone)
    pedestal.position.y = 1.6
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), fstone)
    bowl.position.y = 3.1
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 12, 40), new THREE.MeshStandardMaterial({ color: 0xe8c45a, metalness: 0.85, roughness: 0.3 }))
    ring.position.y = 4.4
    for (const m of [basin, rim, pedestal, bowl, ring]) { m.castShadow = true; m.receiveShadow = true }
    g.add(basin, rim, water, pedestal, bowl, ring)
    out.water = water
    out.spin = ring
    col(0, 0, 5.6)
  }

  // ── 노점 ──
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.85 })
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4e3420, roughness: 0.9 })
  const goodsMats = new Map<number, THREE.MeshStandardMaterial>()
  const gm = (c: number) => { let m = goodsMats.get(c); if (!m) goodsMats.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }))); return m }
  const sphereG = new THREE.SphereGeometry(0.11, 10, 8), boxG = new THREE.BoxGeometry(0.22, 0.18, 0.22)
  const makeStall = (x: number, z: number, ry: number, clothColor: number, goods: number[], stripes = false) => {
    const cloth = new THREE.MeshStandardMaterial({ color: clothColor, roughness: 0.95, side: THREE.DoubleSide })
    const stall = new THREE.Group()
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.4), wood)
    table.position.y = 0.95
    const front = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.08), wood)
    front.position.set(0, 0.48, 0.68)
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4, 8, 1), cloth)
    awn.rotation.x = -Math.PI / 2 + 0.28
    awn.position.set(0, 2.55, 0.1)
    stall.add(table, front, awn)
    if (stripes) {
      const st = new THREE.MeshStandardMaterial({ color: 0xf1e8d4, roughness: 0.95, side: THREE.DoubleSide })
      for (const sx of [-1.2, 0, 1.2]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 2.42), st); s.rotation.copy(awn.rotation); s.position.set(sx, 2.56, 0.1); stall.add(s) }
    }
    for (const sx of [-1.8, 1.8]) for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, sz < 0 ? 2.9 : 2.3, 8), wood)
      pole.position.set(sx, (sz < 0 ? 2.9 : 2.3) / 2, sz * 1.05)
      stall.add(pole)
    }
    // 물건: 노점마다 파는 게 달라요 (과일 바구니, 옷감, 그릇, 향신료 자루, 생선, 빵, 꽃, 장신구)
    const kind = Math.abs(Math.round(x * 7 + z * 3)) % 8
    const basket = (bx: number, bz: number, c: number) => {
      const bk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.18, 10), gm(0x9a7040)); bk.position.set(bx, 1.1, bz); stall.add(bk)
      for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(sphereG, gm(i % 3 ? c : goods[(i + 1) % goods.length])); f.scale.setScalar(0.75); f.position.set(bx + Math.cos(i) * 0.12, 1.22 + (i > 3 ? 0.08 : 0), bz + Math.sin(i) * 0.12); stall.add(f) }
    }
    if (kind === 0 || kind === 5) for (let i = 0; i < 5; i++) basket(-1.3 + i * 0.65, 0.1 + (i % 2) * 0.3, goods[i % goods.length])
    else if (kind === 1) for (let i = 0; i < 6; i++) { for (let j = 0; j < 3; j++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.32), gm(goods[(i + j) % goods.length])); c.position.set(-1.35 + i * 0.54, 1.06 + j * 0.085, 0.15); stall.add(c) } const hang = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.1), new THREE.MeshStandardMaterial({ color: goods[i % goods.length], side: THREE.DoubleSide, roughness: 0.95 })); hang.position.set(-1.35 + i * 0.54, 1.75, -0.95); stall.add(hang) }
    else if (kind === 2) for (let i = 0; i < 8; i++) { const pot = new THREE.Mesh(new THREE.LatheGeometry([0, 0.12, 0.16, 0.12, 0.07, 0.09].map((r, k) => new THREE.Vector2(r || 0.001, k * 0.07)), 10), gm(i % 2 ? 0xb06a3a : 0xd8c8a8)); pot.position.set(-1.4 + (i % 4) * 0.8, 1.02, i < 4 ? 0 : 0.4); pot.scale.setScalar(1 + (i % 3) * 0.3); stall.add(pot) }
    else if (kind === 3) for (let i = 0; i < 5; i++) { const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.4, 10), gm(0xc8b088)); sack.position.set(-1.3 + i * 0.65, 1.2, 0.15); stall.add(sack); const sp = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 10), gm([0xd04020, 0xe0a020, 0x8a5a2a, 0x6a8a2a, 0xc87a3a][i])); sp.position.set(-1.3 + i * 0.65, 1.47, 0.15); stall.add(sp) }
    else if (kind === 4) { const ice = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 1.1), gm(0xd8e8f0)); ice.position.y = 1.06; stall.add(ice); for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), gm(i % 2 ? 0x7a8a9a : 0xa8b0b8)); f.scale.set(3.2, 1, 1.2); f.position.set(-1.2 + i * 0.4, 1.15, (i % 2) * 0.35); f.rotation.y = 0.3; stall.add(f) } }
    else if (kind === 6) for (let i = 0; i < 6; i++) { const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.3, 8), gm(0x6a7a8a)); vase.position.set(-1.3 + i * 0.52, 1.16, 0.15); stall.add(vase); for (let j = 0; j < 5; j++) { const fl = new THREE.Mesh(sphereG, gm(goods[(i + j) % goods.length])); fl.scale.setScalar(0.6); fl.position.set(-1.3 + i * 0.52 + Math.cos(j * 1.3) * 0.1, 1.42 + (j % 2) * 0.06, 0.15 + Math.sin(j * 1.3) * 0.1); stall.add(fl) } }
    else for (let i = 0; i < 10; i++) { const tr = new THREE.Mesh(i % 2 ? new THREE.TorusGeometry(0.07, 0.025, 6, 12) : new THREE.OctahedronGeometry(0.08), new THREE.MeshStandardMaterial({ color: goods[i % goods.length], metalness: 0.7, roughness: 0.3 })); tr.position.set(-1.4 + (i % 5) * 0.7, 1.1, i < 5 ? 0 : 0.35); stall.add(tr) }
    // 뒤쪽 선반과 바닥에 쌓인 짐
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.4), wood); shelf.position.set(0, 1.55, -0.85); stall.add(shelf)
    for (let i = 0; i < 5; i++) { const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 8), gm(goods[i % goods.length])); jar.position.set(-1.3 + i * 0.65, 1.72, -0.85); stall.add(jar) }
    for (const [sx, sz] of [[-2.2, -0.3], [2.2, 0.4]]) { const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), gm(0xb8a07a)); sack.scale.set(1, 1.25, 0.9); sack.position.set(sx, 0.38, sz); stall.add(sack) }
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8), wood); stool.position.set(0.8, 0.22, -1.6); stall.add(stool)
    shade(stall)
    stall.position.set(x, heightAt(x, z), z)
    stall.rotation.y = ry
    g.add(stall)
    col(x, z, 2)
  }
  const crate = (x: number, z: number, s = 1) => { b.add('village.glb', 'Prop_Crate', M(x, z, rand() * 6, s)); col(x, z, 0.7 * s) }
  const barrel = (x: number, z: number, s = 1.25) => { b.add('harbor.glb', 'Prop_Barrel', M(x, z, rand() * 6, s)); col(x, z, 0.45 * s) }
  const lamp = (x: number, z: number) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 8), new THREE.MeshStandardMaterial({ color: 0x2c2a28, roughness: 0.6, metalness: 0.4 }))
    post.position.set(x, heightAt(x, z) + 1.7, z)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.34), LAMP_MAT)
    LAMPS.push(new THREE.Vector3(x, heightAt(x, z) + 3.3, z))
    head.position.set(x, heightAt(x, z) + 3.55, z)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x2c2a28 }))
    cap.position.set(x, heightAt(x, z) + 3.92, z)
    cap.rotation.y = Math.PI / 4
    post.castShadow = true
    g.add(post, head, cap)
    col(x, z, 0.3)
  }
  // 나무 기둥 두 개와 가로대에 매단 간판 (공중에 떠 있지 않게)
  const hangSign = (text: string, x: number, z: number, ry: number, y = 3.6, sub?: string, posts = false) => {
    const gy = heightAt(x, z)
    if (!posts) { const s = signBoard(text, sub); s.position.set(x, gy + y, z); s.rotation.y = ry; g.add(s); return }
    const frame = new THREE.Group()
    const s = signBoard(text, sub)
    const w = 2.6, h = (s.geometry as THREE.BoxGeometry).parameters.height
    s.position.y = y
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, y + h / 2 + 0.5, 8), wood)
      post.position.set(sx * (w / 2 + 0.25), (y + h / 2 + 0.5) / 2, 0)
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.25, 8), new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: 1 }))
      foot.position.set(sx * (w / 2 + 0.25), 0.12, 0)
      frame.add(post, foot)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.16, 0.16), wood)
    beam.position.y = y + h / 2 + 0.35
    frame.add(beam)
    for (const sx of [-1, 1]) {
      const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.6 }))
      ch.position.set(sx * (w / 2 - 0.3), y + h / 2 + 0.17, 0)
      frame.add(ch)
    }
    frame.add(s)
    frame.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
    frame.position.set(x, gy, z)
    frame.rotation.y = ry
    g.add(frame)
    ctx.colliders.push({ x: x + Math.cos(ry) * (w / 2 + 0.25), z: z - Math.sin(ry) * (w / 2 + 0.25), r: 0.3 }, { x: x - Math.cos(ry) * (w / 2 + 0.25), z: z + Math.sin(ry) * (w / 2 + 0.25), r: 0.3 })
  }

  // ── 집 줄 세우기: 구역 안쪽에 두 줄(앞은 거리 쪽) ──
  const okCorners = (x: number, z: number, ry: number, w: number, l: number) => {
    const c = Math.cos(ry), sn = Math.sin(ry)
    for (const [lx, lz] of [[-w / 2, -l / 2], [w / 2, -l / 2], [-w / 2, l / 2], [w / 2, l / 2]]) {
      const wx = x + lx * c + lz * sn, wz = z - lx * sn + lz * c
      const r = Math.hypot(wx, wz)
      if (r > CITY_R - 4 || r < PLAZA_R + 3 || wz > 52.5) return false
    }
    return true
  }
  type Style = { brick: number; two: number; three?: number; widths?: (4 | 6 | 8)[] }
  const house = (x: number, z: number, ry: number, w: 4 | 6 | 8, l: number, st: Style, prop = true) => {
    if (!okCorners(x, z, ry, w + 0.6, l + 0.6)) return false
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), ONE)
    const fl = st.three && rand() < st.three ? 3 : w === 4 ? (rand() < 0.3 ? 2 : 1) : rand() < st.two ? 2 : 1
    const box = buildHouse(b, base, { w, l, floors: fl as 1 | 2 | 3, brick: rand() < st.brick, seed: Math.round(x * 7 + z * 13) + 999, chimney: rand() < 0.55 })
    ctx.boxes.push({ ...box, x, z, rot: ry })
    if (prop) {
      // 집 앞 소품: 꽃 화분, 상자, 술통, 담쟁이
      const fx = x + Math.sin(ry) * (l / 2 + 0.9), fz = z + Math.cos(ry) * (l / 2 + 0.9)
      const side = (w / 2 - 0.7) * (rand() < 0.5 ? 1 : -1)
      const px = fx + Math.cos(ry) * side, pz = fz - Math.sin(ry) * side
      const pick = rand()
      if (pick < 0.25) crate(px, pz, 0.9)
      else if (pick < 0.45) barrel(px, pz)
      else if (pick < 0.75) ctx.deco.push(['Bush_Common_Flowers', px, pz])
      else if (pick < 0.88) b.add('village.glb', 'Prop_Vine' + (['1', '2', '4'][(rand() * 3) | 0]), new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(-w / 4, 0, l / 2 + 0.15)))
    }
    return true
  }
  const fillRow = (x0: number, x1: number, zEdge: number, face: 1 | -1, maxL: number, st: Style) => {
    let x = x0 + 0.6
    while (x < x1 - 4.6) {
      const ws = (st.widths ?? [4, 6, 6, 8, 8]).filter((w) => x + w <= x1 - 0.6)
      if (!ws.length) break
      const w = ws[(rand() * ws.length) | 0]
      const ls = houseSizes(w).filter((v) => v <= maxL)
      if (!ls.length) { x += w; continue }
      const l = ls[(rand() * ls.length) | 0]
      const ry = face < 0 ? Math.PI : 0
      const set = 0.6 + rand() * 0.8
      const cz = face < 0 ? zEdge + set + l / 2 : zEdge - set - l / 2
      const placed = house(x + w / 2, cz, ry, w, l, st)
      if (!placed && rand() < 0.5) ctx.deco.push(['Bush_Large', x + w / 2, cz])
      x += w + 0.4 + (rand() < 0.25 ? 2.6 : rand() * 1.2)
      // 골목에 상자나 나무
      if (rand() < 0.18) { const ax = x - 1.2, az = face < 0 ? zEdge + 2.5 : zEdge - 2.5; if (okCorners(ax, az, 0, 1, 1)) barrel(ax, az) }
    }
  }
  const residential = (ci: number, row: [number, number], st: Style) => {
    const [x0, x1] = COLS[ci]
    const [z0, z1] = row
    const maxL = Math.floor(((z1 - z0) / 2 - 1.6) / 2) * 2
    fillRow(x0, x1, z0, -1, maxL, st)
    fillRow(x0, x1, z1, 1, maxL, st)
    // 뒤뜰: 나무 몇 그루
    const mz = (z0 + z1) / 2
    for (let k = 0; k < 3; k++) {
      const tx = x0 + 4 + rand() * (x1 - x0 - 8)
      if (Math.hypot(tx, mz) < CITY_R - 6 && Math.hypot(tx, mz) > PLAZA_R + 4 && rand() < 0.6) ctx.deco.push(['Bush_Common', tx, mz])
    }
  }
  const common: Style = { brick: 0.45, two: 0.65 }
  const rich: Style = { brick: 0.85, two: 0.9, three: 0.35, widths: [6, 8, 8] }
  const poor: Style = { brick: 0.15, two: 0.3, widths: [4, 4, 6] }

  // 북쪽 주택가
  residential(0, ROWS_N[0], common); residential(4, ROWS_N[0], common); residential(5, ROWS_N[0], common)
  residential(0, ROWS_N[1], poor); residential(1, ROWS_N[1], common); residential(2, ROWS_N[1], rich); residential(3, ROWS_N[1], rich); residential(5, ROWS_N[1], common)
  for (let ci = 0; ci < 6; ci++) residential(ci, ROWS_N[2], ci < 2 ? poor : common)
  // 남쪽: 가게 줄과 주택
  fillRow(51, COLS[4][1], ROWS_S[0][0], -1, 8, common)
  fillRow(COLS[4][0], COLS[4][1], ROWS_S[0][1], 1, 8, common)

  // ── 내 집 (동쪽 큰길가) ──
  house(SPOTS.home.x, SPOTS.home.z + 4.6, Math.PI, 6, 8, { brick: 1, two: 1 }, false)

  // ── 모험가 길드 회관 (광장 북동쪽) ──
  {
    const st: Style = { brick: 1, two: 1 }
    for (const x of [18, 26.2]) {
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, -24), new THREE.Quaternion(), ONE)
      buildHouse(b, base, { w: 8, l: 14, floors: 2, brick: true, seed: x * 3, chimney: x === 26 })
      ctx.boxes.push({ x, z: -24, hw: 4.3, hd: 7.3, rot: 0 })
    }
    void st
    buildTower(b, new THREE.Matrix4().makeTranslation(31, 0, -31), 4)
    ctx.boxes.push({ x: 31, z: -31, hw: 2.3, hd: 2.3, rot: 0 })
    hangSign('모험가 길드', 22, -16.6, 0, 4.1, '의뢰와 동료를 찾는 곳')
    for (const x of [14.6, 29.4]) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3.2, 2, 8), new THREE.MeshStandardMaterial({ color: 0x8a2a2a, roughness: 0.9, side: THREE.DoubleSide }))
      ban.position.set(x, 3.9, -16.8)
      g.add(ban)
    }
    for (const x of [16, 28]) lamp(x, -14.5)
  }

  // ── 신전 (광장 북서쪽): 종탑과 긴 예배당 ──
  {
    const base = new THREE.Matrix4().compose(new THREE.Vector3(-24, 0, -24.5), new THREE.Quaternion(), ONE)
    buildHouse(b, base, { w: 8, l: 14, floors: 2, brick: true, seed: 71, chimney: false })
    ctx.boxes.push({ x: -24, z: -24.5, hw: 4.3, hd: 7.3, rot: 0 })
    buildTower(b, new THREE.Matrix4().makeTranslation(-14, 0, -27), 5)
    ctx.boxes.push({ x: -14, z: -27, hw: 2.3, hd: 2.3, rot: 0 })
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.75, 1, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0xc8a04a, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }))
    bell.position.set(-14, 3.12 * 4 + 1.4, -27)
    g.add(bell)
    hangSign('빛의 신전', -24, -17.1, 0, 4.1)
    // 신전 앞 화단과 석상
    const statue = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 1.2, 8), ctx.tileMat('Floor_UnevenBrick', 0xc8c0b0, 0.4))
    statue.position.set(-30, 0.6, -12)
    const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.4, 4, 10), statue.material)
    fig.position.set(-30, 2.1, -12)
    shade(statue); shade(fig)
    g.add(statue, fig)
    col(-30, -12, 0.9)
    for (const [x, z] of [[-33, -11], [-27, -11], [-18, -12], [-12, -12]]) ctx.deco.push(['Bush_Common_Flowers', x, z])
  }

  // ── 장인 거리: 대장간 (북서쪽 첫 구역) ──
  {
    const [x0, x1] = COLS[1]
    // 대장간 건물과 바깥 화덕
    for (const [x, w, l] of [[-62, 6, 10], [-46, 6, 8]] as const) {
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, -23), new THREE.Quaternion(), ONE)
      buildHouse(b, base, { w, l, floors: 1, brick: true, seed: x * -5, chimney: true })
      ctx.boxes.push({ x, z: -23, hw: w / 2 + 0.3, hd: l / 2 + 0.3, rot: 0 })
    }
    const fx = SPOTS.forge.x, fz = SPOTS.forge.z
    const brick = ctx.tileMat('Floor_UnevenBrick', 0x9a8a80, 0.15)
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 1.8), brick)
    hearth.position.set(fx - 3, 0.55, fz - 1.5)
    const coal = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 1.2), new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff4a10, emissiveIntensity: 2.4 }))
    coal.position.set(fx - 3, 1.12, fz - 1.5)
    // 화덕 뒤 돌벽에 붙은 덮개와 굴뚝 (공중에 뜨지 않게 벽이 받쳐요)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 0.6), brick)
    backWall.position.set(fx - 3, 1.8, fz - 2.7)
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.35, 1.5, 4, 1, true), brick)
    hood.position.set(fx - 3, 2.35, fz - 1.75); hood.rotation.y = Math.PI / 4; hood.scale.z = 0.8
    ;(hood.material as THREE.Material).side = THREE.DoubleSide
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.4, 0.8), brick)
    chim.position.set(fx - 3, 4.6, fz - 2.2)
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 1.1), brick); chimCap.position.set(fx - 3, 6.35, fz - 2.2); shade(chimCap); g.add(chimCap)
    // 기둥 넷과 기와 차양: 대장장이가 비를 피하는 작업장
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.18, 5), new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.85 }))
    shedRoof.position.set(fx, 3.6, fz - 0.8); shedRoof.rotation.x = 0.16
    for (const [sx, sz] of [[-4, -3], [4, -3], [-4, 1.5], [4, 1.5]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, sz < 0 ? 4 : 3.3, 0.22), darkWood); p.position.set(fx + sx, (sz < 0 ? 4 : 3.3) / 2, fz + sz); shade(p); g.add(p) }
    for (const sz of [-3, 1.5]) { const beamX = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.2, 0.2), darkWood); beamX.position.set(fx, sz < 0 ? 3.95 : 3.25, fz + sz); shade(beamX); g.add(beamX) }
    shade(shedRoof); g.add(shedRoof)
    // 물통과 집게, 숫돌
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.55, 12), darkWood); tub.position.set(fx - 1.2, 0.28, fz + 0.9)
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshStandardMaterial({ color: 0x2a4a5a, roughness: 0.1, metalness: 0.3 })); water.rotation.x = -Math.PI / 2; water.position.set(fx - 1.2, 0.5, fz + 0.9)
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9 })); wheel.rotation.x = Math.PI / 2; wheel.position.set(fx + 2.2, 0.8, fz + 0.6)
    const wheelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.5), darkWood); wheelFrame.position.set(fx + 2.2, 0.3, fz + 0.6)
    for (const o of [tub, water, wheel, wheelFrame, backWall]) { shade(o); g.add(o) }
    // 모루
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.6, roughness: 0.45 })
    const anvBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.6, 10), darkWood)
    anvBase.position.set(fx, 0.3, fz)
    const anv = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.36), iron)
    anv.position.set(fx, 0.75, fz)
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.5, 8), iron)
    horn.rotation.z = Math.PI / 2
    horn.position.set(fx + 0.68, 0.78, fz)
    // 무기 걸이
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.2), darkWood)
    rack.position.set(fx + 3, 1.6, fz - 2.4)
    for (const sx of [-1.1, 1.1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.12), darkWood); leg.position.set(fx + 3 + sx, 0.9, fz - 2.4); g.add(leg) }
    for (const g2 of [hearth, coal, hood, chim, anvBase, anv, horn, rack]) { shade(g2); g.add(g2) }
    for (let k = 0; k < 4; k++) b.add('harbor.glb', k % 2 ? 'Weapon_Cutlass' : 'Weapon_Sword_2', new THREE.Matrix4().compose(new THREE.Vector3(fx + 2.1 + k * 0.6, 0.15, fz - 2.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, 0, 0)), new THREE.Vector3(1.3, 1.3, 1.3)))
    col(fx - 3, fz - 1.5, 1.6); col(fx, fz, 0.6); col(fx + 3, fz - 2.4, 1.2)
    const fire = new THREE.PointLight(0xff7a30, 6, 9)
    fire.position.set(fx - 3, 1.8, fz - 0.6)
    g.add(fire)
    out.fires.push(fire)
    barrel(fx + 1.6, fz + 1.2); barrel(fx - 5.4, fz + 0.4)
    crate(fx + 4.6, fz + 0.8)
    hangSign('대장간', fx + 0.5, fz - 6.8, 0, 3.4)
    // 공방들
    fillRow(x0, x1, -34.5, -1, 4, { brick: 0.6, two: 0.4 })
    lamp(-41, -10); lamp(-68, -10)
  }

  // ── 서문 시장: 노점 세 줄과 우물 ──
  {
    const cols = [0x2f6a9a, 0xc79a2c, 0x6a3c8a, 0x3c7a4a, 0xa8402f, 0xd0c8b0, 0x2a7a8a, 0xb85a2a]
    const goods = [[0xd9453b, 0xf0b23a, 0x8fbf3a], [0x8a6a3a, 0xc0c0d0, 0x5aa0d0], [0xe8d8b0, 0xb08050, 0x704030], [0x6a9a3a, 0xe0c040, 0xc04040]]
    let ci = 0
    for (const z of [11, 25]) for (let x = -64; x <= -46; x += 6) makeStall(x, z, z < 18 ? Math.PI : 0, cols[ci % cols.length], goods[ci++ % goods.length], ci % 3 === 0)
    // 우물 둘레 바닥 노점: 깔개 위에 늘어놓은 물건, 바구니, 자루 더미
    const rugCols = [0x8a2a2a, 0x2a4a7a, 0x6a5a2a, 0x3a6a3a]
    for (const [rx, rz, ry, rc] of [[-62, 18, 0.1, 0], [-48, 18, -0.15, 1], [-55, 13.6, Math.PI / 2, 2], [-55, 22.4, Math.PI / 2 + 0.1, 3]] as const) {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ color: rugCols[rc], roughness: 1 }))
      rug.rotation.set(-Math.PI / 2, 0, ry); rug.position.set(rx, 0.03, rz); rug.receiveShadow = true; g.add(rug)
      for (let i = 0; i < 6; i++) { const it = new THREE.Mesh(i % 2 ? boxG : sphereG, gm(goods[(rc + i) % goods.length][i % 3])); it.position.set(rx + Math.cos(ry) * (-0.9 + i * 0.36), 0.12, rz - Math.sin(ry) * (-0.9 + i * 0.36) + (i % 2) * 0.3); shade(it); g.add(it) }
    }
    for (let i = 0; i < 6; i++) { const sk = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), gm(0xb8a07a)); sk.scale.set(1, 1.2, 0.9); sk.position.set(-67.5 + (i % 3) * 0.7, 0.45 + (i > 2 ? 0.7 : 0), 21 + (i % 2) * 0.4); shade(sk); g.add(sk) }
    col(-66.8, 21.2, 1.3)
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.9, 16), new THREE.MeshStandardMaterial({ color: 0xa8a090, roughness: 0.9 }))
    well.position.set(-55, 0.45, 18)
    const roofW = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1, 4), darkWood)
    roofW.position.set(-55, 3, 18)
    roofW.rotation.y = Math.PI / 4
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.5, 0.15), darkWood); p.position.set(-55 + sx * 1.1, 1.25, 18); g.add(p) }
    shade(well); shade(roofW)
    g.add(well, roofW)
    col(-55, 18, 1.5)
    for (const [x, z] of [[-67, 16], [-43, 20], [-66, 30], [-44, 8]]) crate(x, z)
    b.add('village.glb', 'Prop_Wagon', M(-47, 29.3, 1.5)); col(-47, 29.2, 1.6)
    hangSign('서문 시장', -41.8, 11.5, Math.PI / 2, 2.6, '없는 게 없는 장터', true)
    lamp(-41, 8); lamp(-69, 8)
  }

  // ── 가게 줄 (광장 남서쪽): 집 앞에 노점 ──
  {
    for (const [x, w] of [[-30, 6], [-22, 6], [-14.5, 6]] as const) {
      if (house(x, 15, Math.PI, w, 8, { brick: 0.5, two: 1 }, false)) makeStall(x, 8.8 + 0.3, Math.PI, [0x9a3a3a, 0x3a5a9a, 0xc09a3a][(x * -1) % 3 | 0], [0xe0c040, 0x7a5030, 0xd04040])
    }
  }

  // ── 여관 '푸른 닻' (광장 남동쪽) ──
  {
    const base = new THREE.Matrix4().compose(new THREE.Vector3(26, 0, 15.5), new THREE.Quaternion().setFromAxisAngle(UP, Math.PI), ONE)
    buildHouse(b, base, { w: 8, l: 12, floors: 3, brick: false, seed: 333, chimney: true })
    ctx.boxes.push({ x: 26, z: 15.5, hw: 4.3, hd: 6.3, rot: Math.PI })
    hangSign('여관 · 푸른 닻', 26, 9.0, Math.PI, 4.0, '따뜻한 밥과 잠자리')
    // 바깥 탁자와 의자
    for (const [tx, tz] of [[14, 11], [18, 14], [32.5, 10.6]]) {
      if (Math.hypot(tx, tz) < PLAZA_R + 1 && tx < 15) continue
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 14), wood)
      top.position.set(tx, 0.85, tz)
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.85, 8), darkWood)
      leg.position.set(tx, 0.42, tz)
      g.add(top, leg)
      for (const a of [0, 2.1, 4.2]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 10), darkWood); st.position.set(tx + Math.cos(a) * 1.05, 0.22, tz + Math.sin(a) * 1.05); g.add(st) }
      shade(top)
      col(tx, tz, 1.3)
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), gm(0xd8c890))
      mug.position.set(tx + 0.2, 0.97, tz)
      g.add(mug)
    }
    barrel(31.5, 13.6); barrel(32.3, 14.8, 1.1)
    lamp(20.5, 9); lamp(32, 8.6)
    // 옆 건물 (마구간 겸 창고)
    house(17, 24, 0, 6, 8, { brick: 0.3, two: 0 })
  }

  // ── 동문 앞 경비대 막사와 훈련장 ──
  {
    buildTower(b, new THREE.Matrix4().makeTranslation(94, 0, 20), 3)
    ctx.boxes.push({ x: 94, z: 20, hw: 2.3, hd: 2.3, rot: 0 })
    house(82, 18, Math.PI, 8, 10, { brick: 1, two: 1 })
    for (const [x, z] of [[80, 26], [84, 27], [88, 25.5]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.9, 8), darkWood)
      post.position.set(x, 0.95, z)
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), darkWood)
      arm.position.set(x, 1.45, z)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), gm(0xd8c890))
      head.position.set(x, 2.05, z)
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.7, 10), gm(0xc8b890))
      body.position.set(x, 1.35, z)
      for (const m of [post, arm, head, body]) { m.castShadow = true; g.add(m) }
      col(x, z, 0.4)
    }
  }

  // ── 마구간 (서문 남쪽) ──
  {
    const sx = -86, sz = 16
    for (let k = 0; k < 6; k++) b.add('village.glb', 'Prop_WoodenFence_Single', M(sx - 7 + k * 2.4, sz + 8, 0))
    for (let k = 0; k < 3; k++) b.add('village.glb', 'Prop_WoodenFence_Single', M(sx + 7.6, sz + 1.6 + k * 2.4, Math.PI / 2))
    for (let x = sx - 7; x <= sx + 7; x += 2) col(x, sz + 8, 0.6)
    // 지붕 덮인 우리
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.25, 4.5), darkWood)
    roof.position.set(sx, 3.2, sz - 3)
    roof.rotation.x = 0.18
    shade(roof)
    g.add(roof)
    for (const px of [-4.8, 0, 4.8]) for (const pz of [-5, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), darkWood); p.position.set(sx + px, 1.6, sz + pz); g.add(p); col(sx + px, sz + pz, 0.3) }
    const hay = new THREE.MeshStandardMaterial({ color: 0xd8b860, roughness: 1 })
    for (const [hx, hz] of [[-3, -3], [-1.6, -3.4], [3, -2.6], [2, 4]]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 14), hay); h.rotation.z = Math.PI / 2; h.position.set(sx + hx, 0.6, sz + hz); h.castShadow = true; g.add(h); col(sx + hx, sz + hz, 0.7) }
    const trough = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.7), darkWood)
    trough.position.set(sx + 4, 0.25, sz + 5.6)
    g.add(trough)
    col(sx + 4, sz + 5.6, 0.9)
    b.add('village.glb', 'Prop_Wagon', M(sx - 4, sz + 4, 0.6)); col(sx - 4, sz + 4, 1.6)
    hangSign('마구간', sx + 6.6, sz - 5.8, Math.PI / 2, 3.0)
  }

  // ── 공원: 연못, 나무, 벤치 ──
  {
    const { x: px, z: pz } = SPOTS.park
    const pond = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), new THREE.MeshStandardMaterial({ color: 0x3a7a9a, roughness: 0.1, transparent: true, opacity: 0.9 }))
    pond.rotation.x = -Math.PI / 2
    pond.position.set(px, 0.08, pz)
    const edge = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.25, 8, 40), new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.9 }))
    edge.rotation.x = Math.PI / 2
    edge.position.set(px, 0.12, pz)
    g.add(pond, edge)
    col(px, pz, 4.4)
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshLambertMaterial({ color: 0x7aa850 }))
    grass.rotation.x = -Math.PI / 2
    grass.position.set(px, 0.04, pz)
    grass.receiveShadow = true
    g.add(grass)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, r = 10 + (k % 2) * 1.5
      const tx = px + Math.cos(a) * r, tz = pz + Math.sin(a) * r
      if (Math.abs(tx - px) < 2 || Math.abs(tz - pz) < 2) continue
      ctx.deco.push([k % 3 ? 'CommonTree_' + (1 + (k % 5)) : 'Birch_' + (1 + (k % 3)), tx, tz])
      col(tx, tz, 0.5)
    }
    for (let k = 0; k < 10; k++) ctx.deco.push([k % 2 ? 'Bush_Common_Flowers' : 'Bush_Large_Flowers', px + (rand() - 0.5) * 22, pz + (rand() < 0.5 ? -1 : 1) * (6 + rand() * 5)])
    for (const [bx, bz, ry] of [[px - 6, pz - 6, Math.PI / 4], [px + 6, pz + 6, -Math.PI * 0.75]]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.5), wood)
      seat.position.set(bx, 0.5, bz)
      seat.rotation.y = ry
      const back = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.08), wood)
      back.position.set(bx + Math.sin(ry) * -0.25, 0.8, bz + Math.cos(ry) * -0.25)
      back.rotation.y = ry
      g.add(seat, back)
      col(bx, bz, 0.8)
    }
    hangSign('물빛 공원', 55, -40.4, 0, 2.2, undefined, true)
  }

  // ── 창고 거리와 항구 관리소 ──
  {
    for (let ci = 1; ci <= 4; ci++) {
      const [x0, x1] = COLS[ci]
      let x = x0 + 0.8
      let n = 0
      while (x + 8 <= x1 - 0.5) {
        const cx = x + 4
        const cz = 52 - 0.8 - 6
        if (Math.abs(cx) < 18 && ci === 3 && n === 0) { x += 9; n++; continue } // 관리소 자리
        if (house(cx, cz, 0, 8, 12, { brick: 0.8, two: 0.5 }, false)) hangSign(ci === 2 && n === 0 ? '상인 길드 회관' : `창고 ${ci}${n + 1}`, cx, cz + 6.45, 0, ci === 2 && n === 0 ? 4.0 : 3.4, ci === 2 && n === 0 ? '교역품과 장사의 모든 것' : undefined)
        x += 9.5
        n++
      }
      // 창고 앞 짐
      for (let k = 0; k < 3; k++) { const x2 = x0 + 3 + rand() * (x1 - x0 - 6); if (rand() < 0.5) crate(x2, 53.2); else barrel(x2, 53.1) }
    }
    // 항구 관리소: 탑 달린 건물
    const base = new THREE.Matrix4().compose(new THREE.Vector3(13, 0, 44), new THREE.Quaternion(), ONE)
    buildHouse(b, base, { w: 8, l: 10, floors: 2, brick: true, seed: 515, chimney: true })
    ctx.boxes.push({ x: 13, z: 44, hw: 4.3, hd: 5.3, rot: 0 })
    hangSign('항구 관리소', 13, 49.2, 0, 3.6)
    // 어시장: 생선 노점
    for (const x of [-12, -19, -26]) makeStall(x, 46, 0, 0x2a6a8a, [0x9ab0c0, 0xc0c8d0, 0x6a8090], true)
    for (const [x, z] of [[-10, 49.5], [-16, 49.6], [-23, 49.4]]) b.add('harbor.glb', 'Prop_Bucket_Fishes', M(x, z, rand() * 6, 1.3))
    hangSign('어시장', -19, 42.4, 0, 3.4)
    // 남서쪽, 남동쪽 끝: 짐 쌓는 마당
    for (const [x0, x1] of [COLS[0], COLS[5]]) for (let k = 0; k < 7; k++) {
      const x = x0 + 3 + rand() * (x1 - x0 - 6), z = 38 + rand() * 12
      if (Math.hypot(x, z) > CITY_R - 5) continue
      if (rand() < 0.5) crate(x, z, 1.2); else barrel(x, z)
    }
  }

  // ── 부두: 돌 벽, 잔교, 배, 기중기 ──
  {
    const stone = ctx.tileMat('Floor_UnevenBrick', 0xb0a898, 0.12)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(166, 4.6, 1.4), stone)
    wall.position.set(0, -2.1, QUAY_Z - 0.1)
    const coping = new THREE.Mesh(new THREE.BoxGeometry(166, 0.3, 1.6), ctx.tileMat('Floor_UnevenBrick', 0xa8a090, 0.35))
    coping.position.set(0, 0.12, QUAY_Z - 0.2)
    wall.receiveShadow = coping.receiveShadow = true
    g.add(wall, coping)
    // 계선주
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.5, roughness: 0.5 })
    for (let x = -78; x <= 78; x += 9) {
      if (PIERS.some((p) => Math.abs(p - x) < 5)) continue
      const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.6, 10), iron)
      bo.position.set(x, 0.3, QUAY_Z - 0.7)
      bo.castShadow = true
      g.add(bo)
      col(x, QUAY_Z - 0.7, 0.3)
    }
    // 잔교: 나무 판 두 줄
    const S = 1.5, tileZ = 2.66 * S
    for (const px of PIERS) {
      for (let z = QUAY_Z + tileZ / 2 - 0.4; z < PIER_END; z += tileZ) for (const dx of [-1.62, 1.62]) {
        const broken = rand() < 0.06
        b.add('harbor.glb', broken ? 'Environment_Dock_Broken' : 'Environment_Dock', M(px + dx, z, 0, S, DECK_Y - 1.01 * S))
      }
      out.decks.push({ x0: px - 3.2, x1: px + 3.2, z0: QUAY_Z - 1, z1: PIER_END - 0.5, y: DECK_Y })
      for (let z = QUAY_Z + 8; z < PIER_END; z += 12) for (const dx of [-3.4, 3.4]) b.add('harbor.glb', 'Environment_Dock_Pole', M(px + dx, z, 0, 1.6, DECK_Y - 1.0))
      // 잔교 위 짐
      if (rand() < 0.7) b.add('harbor.glb', 'Prop_Barrel', M(px + 2.4, PIER_END - 4, 0.4, 1.2, DECK_Y))
      b.add('harbor.glb', 'Prop_Anchor', M(px - 2.2, QUAY_Z + 10, 0.8, 1.4, DECK_Y))
      b.add('harbor.glb', rand() < 0.5 ? 'Prop_Bucket_Fishes' : 'Prop_Bucket', M(px - 2.3, PIER_END - 6, 0.3, 1.2, DECK_Y))
    }
    // 큰 배 두 척 (잔교 사이에 정박)
    const ship = (name: string, x: number, z: number, ry: number, s: number, y: number, dark = false) => {
      const o = src('harbor.glb', name).clone(true)
      o.position.set(0, 0, 0)
      o.rotation.set(0, 0, 0)
      if (dark) o.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { const mt = (m.material as THREE.MeshStandardMaterial).clone(); mt.color.multiply(new THREE.Color(0x3a3842)); m.material = mt } })
      const w = new THREE.Group()
      w.add(o)
      o.scale.setScalar(s)
      w.position.set(x, y, z)
      w.rotation.y = ry
      shade(w)
      g.add(w)
      out.bob.push({ obj: w, y, ph: rand() * 6, amp: s > 1.5 ? 0.12 : 0.18, roll: s > 1.5 ? 0.015 : 0.04 })
      return w
    }
    ship('Ship_Large', -40, 78.2, Math.PI / 2, 1.8, WATER_Y - 0.25)
    ship('Ship_Large', 40, 79.2, -Math.PI / 2, 1.8, WATER_Y - 0.25)
    for (const [x, z, ry] of [[-15.5, 72, 0.05], [15.5, 86, -0.04], [-51, 90, 0.08], [65, 72, -0.1], [-65, 76, 0.12], [8, 104, 0.7], [-30, 120, -0.4]]) ship('Ship_Small', x, z, Math.PI / 2 + ry, 1.6, WATER_Y - 0.35)
    // 기중기 두 대
    for (const [cx, dir] of [[-40, 1], [40, -1]] as const) {
      const cg = new THREE.Group()
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), darkWood)
      post.position.y = 4.5
      const jib = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 11), darkWood)
      jib.position.set(0, 8.6, 4.2)
      jib.rotation.x = -0.18
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 4.6), darkWood)
      brace.position.set(0, 6.6, 1.6)
      brace.rotation.x = -0.75
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6, 5), new THREE.MeshStandardMaterial({ color: 0xc8b088 }))
      rope.position.set(0, 6.7, 9.2)
      const load = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 1.2), wood)
      load.position.set(0, 3.3, 9.2)
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 6, 16), darkWood)
      wheel.position.set(0.7, 1.4, 0)
      wheel.rotation.y = Math.PI / 2
      cg.add(post, jib, brace, rope, load, wheel)
      shade(cg)
      cg.position.set(cx + dir * 6, 0, QUAY_Z - 2.2)
      cg.rotation.y = dir * 0.35
      g.add(cg)
      col(cx + dir * 6, QUAY_Z - 2.2, 0.8)
    }
    // 대포 두 문 (항구 방어)
    b.add('harbor.glb', 'Prop_Cannon', M(-80, QUAY_Z - 1.8, -Math.PI / 2, 1.6, 0.75)); col(-80, QUAY_Z - 1.8, 1)
    b.add('harbor.glb', 'Prop_Cannon', M(80, QUAY_Z - 1.8, -Math.PI / 2, 1.6, 0.75)); col(80, QUAY_Z - 1.8, 1)
    for (let x = -70; x <= 70; x += 28) lamp(x + 5, 52.6)
    // 3장의 수상한 상자 (보랏빛이 새어 나와요)
    const glow = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, emissive: 0x6a2fb0, emissiveIntensity: 0.0, roughness: 0.8 })
    for (const c of CRATE_SPOTS) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), glow.clone())
      m.position.set(c.x, 0.55, c.z)
      m.rotation.y = rand()
      shade(m)
      g.add(m)
      out.crates.push(m)
      col(c.x, c.z, 0.9)
    }
  }

  // ── 등대: 동쪽 바위섬 ──
  {
    const lx = 98, lz = 122
    const lg = new THREE.Group()
    lg.position.set(lx, 0, lz)
    b.add('harbor.glb', 'Environment_Cliff2', M(lx, lz, 0.4, 2.2, -2.5))
    b.add('harbor.glb', 'Environment_Cliff4', M(lx + 6, lz + 4, 2.1, 1.8, -2.6))
    b.add('harbor.glb', 'Environment_Cliff3', M(lx - 7, lz + 2, 4.2, 1.7, -2.4))
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256
    const cx = cv.getContext('2d')!
    for (let i = 0; i < 8; i++) { cx.fillStyle = i % 2 ? '#b8342c' : '#f2ede2'; cx.fillRect(0, i * 32, 64, 32) }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 16, 20), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }))
    tower.position.y = 8 + 9
    const room = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.8, 16), new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffd060, emissiveIntensity: 1.6 }))
    room.position.y = 26
    const capm = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.2, 16), new THREE.MeshStandardMaterial({ color: 0x8a2a24, roughness: 0.6 }))
    capm.position.y = 28
    const beam = new THREE.Group()
    const bm = beamMaterial()
    for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(4, 60, 16, 1, true), bm); c.rotation.z = (s * Math.PI) / 2; c.position.x = s * 30; beam.add(c) }
    beam.position.y = 26
    lg.add(tower, room, capm, beam)
    shade(tower)
    const light = new THREE.PointLight(0xffd890, 12, 40)
    light.position.y = 26
    lg.add(light)
    g.add(lg)
    out.beam = beam
  }

  // ── 성벽, 성문, 바다 끝 탑 ──
  {
    const step = 2 / WALL_R
    let lastLand: [number, number][] = []
    let prevWater = false
    for (let a = 0; a < Math.PI * 2; a += step) {
      const deg = (a * 180) / Math.PI
      const x = Math.cos(a) * WALL_R, z = Math.sin(a) * WALL_R
      const water = seaD(x, z) > -2.5
      if (water !== prevWater && a > 0) lastLand.push([Math.cos(water ? a - step : a) * WALL_R, Math.sin(water ? a - step : a) * WALL_R])
      prevWater = water
      if (water) continue
      if (Math.abs(deg - 180) < 6 || deg < 6 || deg > 354 || Math.abs(deg - 270) < 6) continue
      const ry = Math.atan2(-x, -z) + Math.PI
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1.04, 1.6, 2.2))
      b.add('village.glb', 'Wall_UnevenBrick_Straight', m)
      b.add('village.glb', 'Wall_BottomCover', new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 3.12, -0.1)))
      col(x, z, 1.2)
    }
    // 바다와 만나는 성벽 끝 탑
    for (const [x, z] of lastLand) {
      const k = (WALL_R - 1.5) / WALL_R
      buildTower(b, new THREE.Matrix4().makeTranslation(x * k, 0, z * k), 3)
      ctx.boxes.push({ x: x * k, z: z * k, hw: 2.3, hd: 2.3, rot: 0 })
    }
    // 성문 셋: 서, 동, 북 (탑 둘, 위로 걸친 다리, 깃발, 간판)
    const brick = ctx.tileMat('Floor_UnevenBrick', 0xb8aea0, 0.1)
    const gates: [number, number, boolean, string][] = [[-1, 0, true, '서문'], [1, 0, true, '동문'], [0, -1, false, '북문']]
    // 성문 밖 돌길: 성벽에서 바깥으로 갈수록 돌이 듬성듬성해지며 흙길로 이어져요
    const apronAlpha = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128
      const x = c.getContext('2d')!
      const img = x.createImageData(64, 128)
      for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) {
        const v = j / 127, u = Math.abs(i / 63 - 0.5) * 2
        const n = fbm(i * 0.31, j * 0.23) * 0.9
        const a = Math.max(0, Math.min(1, (1 - v * 1.15) * 1.6 + (n - 0.45) * 1.3)) * Math.max(0, Math.min(1, (1 - u) * 2.4 + (n - 0.45)))
        const k = (j * 64 + i) * 4
        img.data[k] = img.data[k + 1] = img.data[k + 2] = a > 0.5 ? 255 : 0; img.data[k + 3] = 255
      }
      x.putImageData(img, 0, 0)
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace
      return t
    })()
    for (const [gx, gz, ew, name] of gates) {
      const cx = gx * (WALL_R + 0.5), cz = gz * (WALL_R + 0.5)
      {
        const W = 15, Lg = 18
        const road = tiledMat('Floor_UnevenBrick', 0xf2ece0); const am = road; am.map = road.map!.clone(); am.map.repeat.set(W / 2, Lg / 2); am.map.needsUpdate = true
        if (road.normalMap) { am.normalMap = road.normalMap.clone(); am.normalMap.repeat.set(W / 2, Lg / 2); am.normalMap.needsUpdate = true }
        am.alphaMap = apronAlpha; am.alphaTest = 0.5
        const seg = 12
        const pg = new THREE.PlaneGeometry(W, Lg, 6, seg)
        pg.rotateX(-Math.PI / 2)
        // 바깥쪽(-z 로컬)으로 뻗게: 로컬 z 0(성벽) → -Lg
        pg.translate(0, 0, -Lg / 2)
        const ry = ew ? (gx < 0 ? Math.PI / 2 : -Math.PI / 2) : 0
        const pp = pg.attributes.position as THREE.BufferAttribute
        const v3 = new THREE.Vector3()
        for (let i = 0; i < pp.count; i++) {
          v3.set(pp.getX(i), 0, pp.getZ(i)).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)
          const wx = gx * (WALL_R - 1) + v3.x, wz = gz * (WALL_R - 1) + v3.z
          pp.setY(i, heightAt(wx, wz) + 0.05)
        }
        // UV: v가 성벽 쪽 0 → 바깥 1
        const uvA = pg.attributes.uv as THREE.BufferAttribute
        for (let i = 0; i < uvA.count; i++) uvA.setY(i, -pp.getZ(i) / Lg)
        pg.computeVertexNormals()
        const m = new THREE.Mesh(pg, am)
        m.position.set(gx * (WALL_R - 1), 0, gz * (WALL_R - 1)); m.rotation.y = ry
        m.receiveShadow = true
        g.add(m)
      }
      for (const s of [-1, 1]) {
        const x = ew ? cx : s * 9, z = ew ? s * 9 : cz
        buildTower(b, new THREE.Matrix4().makeTranslation(x, 0, z), 3)
        ctx.boxes.push({ x, z, hw: 2.3, hd: 2.3, rot: 0 })
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3, 10, 2), new THREE.MeshStandardMaterial({ color: gx < 0 ? 0x2a5cb0 : gx > 0 ? 0xa8302f : 0x2f7a4a, roughness: 0.9, side: THREE.DoubleSide }))
        flag.geometry.translate(1.1, 0, 0)
        flag.position.set(x, 3.12 * 3 + 7.6, z)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }))
        pole.position.set(x, 3.12 * 3 + 6.8, z)
        flag.castShadow = true
        ctx.flags.push(flag)
        g.add(flag, pole)
      }
      const span = new THREE.Mesh(new THREE.BoxGeometry(ew ? 3 : 14, 1.6, ew ? 14 : 3), brick)
      span.position.set(cx, 8.6, cz)
      shade(span)
      g.add(span)
      const sg = signBoard(`교역 도시 · ${name}`, undefined, 4.2)
      sg.position.set(cx - gx * 1.6, 6.9, cz - gz * 1.6)
      sg.rotation.y = ew ? (gx < 0 ? -Math.PI / 2 : Math.PI / 2) : Math.PI
      g.add(sg)
    }
    // 서문 밖 수레
    b.add('village.glb', 'Prop_Wagon', M(-WALL_R - 7, 12, 0.2)); col(-WALL_R - 7, 10.8, 1.7)
  }

  // ── 광장 노점과 짐 (상인 자리) ──
  makeStall(10, -12, -0.6, 0xb8463a, [0xd9453b, 0xf0b23a, 0x8fbf3a])
  b.add('village.glb', 'Prop_Crate', M(12.3, -10.6, 0.3))
  b.add('village.glb', 'Prop_Crate', M(12.6, -11.9, 0.9, 0.8))
  b.add('village.glb', 'Prop_Wagon', M(14, -6, 2.2))
  ctx.colliders.push({ x: 12.4, z: -11.2, r: 1.1 }, { x: 14.2, z: -5.6, r: 1.6 }, { x: 12.6, z: -7.4, r: 1.2 })
  b.add('village.glb', 'Prop_Crate', M(5.4, 8.2, 0.5)); col(5.4, 8.2, 0.7)
  // 큰길 가로등과 가로수
  for (const x of [-90, -60, -30, 30, 60, 90]) for (const z of [-6.4, 6.4]) lamp(x, z)
  for (const z of [-90, -60, -30]) for (const x of [-6.4, 6.4]) lamp(x, z)
  for (const z of [30, 45]) for (const x of [-6.4, 6.4]) lamp(x, z)
  for (const [x, z] of [[-14, 14], [14, 14], [-14, -14], [-16, -2.5]]) { ctx.deco.push(['CommonTree_' + (1 + ((rand() * 5) | 0)), x, z]); col(x, z, 0.5) }

  // ── 빈 돌바닥 채우기: 나무 화단, 꽃 화분, 벤치, 우물 (주민 길은 비워 둬요) ──
  {
    const nav = cityNav()
    const segs: number[] = []
    nav.adj.forEach((ns, i) => ns.forEach((j) => { if (j > i) segs.push(nav.nodes[i].x, nav.nodes[i].y, nav.nodes[j].x, nav.nodes[j].y) }))
    const segD = (x: number, z: number) => {
      let best = Infinity
      for (let k = 0; k < segs.length; k += 4) {
        const ax = segs[k], az = segs[k + 1], bx = segs[k + 2], bz = segs[k + 3], dx = bx - ax, dz = bz - az
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
      }
      return best
    }
    const clear = (x: number, z: number, rr: number) =>
      ctx.colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + rr) &&
      ctx.boxes.every((bb) => { const c = Math.cos(bb.rot), s2 = Math.sin(bb.rot), lx = (x - bb.x) * c - (z - bb.z) * s2, lz = (x - bb.x) * s2 + (z - bb.z) * c; return Math.abs(lx) > bb.hw + rr || Math.abs(lz) > bb.hd + rr })
    const planterM = ctx.tileMat('Floor_UnevenBrick', 0xa89a88, 0.3)
    const soil = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 1 })
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })
    const pGeo = new THREE.BoxGeometry(2.6, 0.55, 2.6), sGeo = new THREE.BoxGeometry(2.3, 0.1, 2.3)
    const seatGeo = new THREE.BoxGeometry(1.7, 0.08, 0.5), backGeo = new THREE.BoxGeometry(1.7, 0.5, 0.07), legGeo = new THREE.BoxGeometry(0.1, 0.42, 0.45)
    const potGeo = new THREE.CylinderGeometry(0.45, 0.35, 0.6, 12)
    const grassM = new THREE.MeshStandardMaterial({ color: 0x5f8a3e, roughness: 1 })
    const grateM = new THREE.MeshStandardMaterial({ color: 0x3a3026, roughness: 1 })
    const kerbGeo = new THREE.TorusGeometry(0.95, 0.12, 6, 18), grateGeo = new THREE.CircleGeometry(0.9, 18)
    const tree = () => (rand() < 0.65 ? 'CommonTree_' + (1 + ((rand() * 5) | 0)) : 'Birch_' + (1 + ((rand() * 3) | 0)))
    const bench = (x: number, z: number, ry: number) => {
      const grp = new THREE.Group()
      const seat = new THREE.Mesh(seatGeo, wood); seat.position.y = 0.46
      const back = new THREE.Mesh(backGeo, wood); back.position.set(0, 0.75, -0.24)
      const l1 = new THREE.Mesh(legGeo, wood); l1.position.set(-0.7, 0.21, 0)
      const l2 = l1.clone(); l2.position.x = 0.7
      grp.add(seat, back, l1, l2); grp.position.set(x, 0, z); grp.rotation.y = ry
      g.add(grp); col(x, z, 0.9)
    }
    const okSpot = (x: number, z: number) => Math.hypot(x, z) > PLAZA_R + 4 && Math.hypot(x, z) < CITY_R - 6 && z < QUAY_Z - 6
    // 1) 가로수: 길을 따라 일정한 간격으로, 길 양쪽에 나란히 심어요 (나무 둘레엔 둥근 돌 테두리)
    for (let k = 0; k < segs.length; k += 4) {
      const ax = segs[k], az = segs[k + 1], bx = segs[k + 2], bz = segs[k + 3]
      const len = Math.hypot(bx - ax, bz - az); if (len < 14) continue
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux
      for (let t = 7; t < len - 7; t += 11) for (const sd of [-1, 1]) {
        const x = ax + ux * t + nx * sd * 4.8, z = az + uz * t + nz * sd * 4.8
        if (!okSpot(x, z) || segD(x, z) < 4.2 || !clear(x, z, 1.4)) continue
        const kb = new THREE.Mesh(kerbGeo, planterM); kb.rotation.x = -Math.PI / 2; kb.position.set(x, 0.08, z)
        const gr = new THREE.Mesh(grateGeo, grateM); gr.rotation.x = -Math.PI / 2; gr.position.set(x, 0.05, z)
        g.add(kb, gr)
        ctx.deco.push([tree(), x, z]); col(x, z, 1)
        // 나무 사이사이 길 쪽을 보는 벤치
        const bxp = x + ux * 4.5, bzp = z + uz * 4.5
        if (rand() < 0.35 && okSpot(bxp, bzp) && segD(bxp, bzp) > 3.6 && clear(bxp, bzp, 1.1)) bench(bxp, bzp, Math.atan2(-nx * sd, -nz * sd))
      }
    }
    // 2) 집 사이 넓은 빈터는 작은 공원으로: 잔디, 산울타리, 나무 몇 그루, 벤치, 꽃
    let parks = 0
    for (let k = 0; k < 2500 && parks < 30; k++) {
      const a = rand() * Math.PI * 2, d = PLAZA_R + 10 + Math.sqrt(rand()) * (CITY_R - PLAZA_R - 18)
      const x = Math.cos(a) * d, z = Math.sin(a) * d
      if (!okSpot(x, z) || segD(x, z) < 8.5 || !clear(x, z, 4.6)) continue
      const R = 4.2
      const lawn = new THREE.Mesh(new THREE.CircleGeometry(R, 28), grassM); lawn.rotation.x = -Math.PI / 2; lawn.position.set(x, 0.04, z); lawn.receiveShadow = true
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.14, 6, 40), planterM); rim.rotation.x = -Math.PI / 2; rim.position.set(x, 0.1, z)
      g.add(lawn, rim)
      const facing = Math.atan2(-x, -z)
      for (let i = 0; i < 14; i++) { const aa = facing + 0.6 + (i / 13) * (Math.PI * 2 - 1.2); ctx.deco.push([i % 4 === 0 ? 'Bush_Common_Flowers' : 'Bush_Common', x + Math.sin(aa) * (R - 0.5), z + Math.cos(aa) * (R - 0.5)]) }
      const nt = 1 + ((rand() * 2) | 0)
      for (let i = 0; i < nt; i++) { const aa = rand() * 6.28, rr = nt === 1 ? 0 : 1.6; ctx.deco.push([tree(), x + Math.cos(aa) * rr, z + Math.sin(aa) * rr]) }
      bench(x + Math.sin(facing) * (R - 1.6), z + Math.cos(facing) * (R - 1.6), facing + Math.PI)
      col(x, z, R - 0.6)
      parks++
    }
    // 3) 집 벽에 붙은 꽃 화분과 짐 더미 (길에서 조금 떨어진 곳)
    let n = 0
    for (let k = 0; k < 2000 && n < 50; k++) {
      const a = rand() * Math.PI * 2, d = PLAZA_R + 6 + Math.sqrt(rand()) * (CITY_R - PLAZA_R - 12)
      const x = Math.cos(a) * d, z = Math.sin(a) * d
      if (!okSpot(x, z) || segD(x, z) < 4.5 || !clear(x, z, 1.8)) continue
      if (ctx.boxes.every((bb) => Math.hypot(bb.x - x, bb.z - z) > Math.max(bb.hw, bb.hd) + 3)) continue
      if (rand() < 0.6) {
        for (let i = 0; i < 3; i++) { const px = x + (i - 1) * 1.1, pot = new THREE.Mesh(potGeo, planterM); pot.position.set(px, 0.3, z); g.add(pot); ctx.deco.push([i === 1 ? 'Bush_Common_Flowers' : 'Bush_Large_Flowers', px, z]) }
        col(x, z, 1.7)
      } else {
        for (let i = 0; i < 3; i++) b.add('village.glb', 'Prop_Crate', M(x + (i % 2) * 1.05, z, rand() * 0.3))
        b.add('harbor.glb', 'Prop_Barrel', M(x - 1.2, z + 0.8, rand() * 6))
        col(x, z, 1.5)
      }
      n++
    }
    void pGeo; void sGeo; void soil
  }

  g.add(b.build())
  ctx.group.add(g)
  return out
}
