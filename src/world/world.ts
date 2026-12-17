import * as THREE from 'three'
import { Batcher, Scatter, buildHouse, buildTower, houseSizes, src, type Box, type Chunk } from './kit'
import { buildTerrain, heightAt, pathDist, PLACES, PATHS, CITY_R, BOUNDS, fbm } from './terrain'

const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)

export interface Collider { x: number; z: number; r: number }

export const DUNGEON = { x: PLACES.dungeon.x, z: PLACES.dungeon.y, r: 30 }
export const DUNGEON_EXIT = new THREE.Vector3(PLACES.dungeon.x - 16, 0, PLACES.dungeon.y + 16)
export const CITY_SPAWN = new THREE.Vector3(22, 0, 0)


export class World {
  group = new THREE.Group()
  colliders: Collider[] = []
  boxes: Box[] = []
  chunks: Chunk[] = []
  private deco: [string, number, number][] = []
  private spin: THREE.Object3D | null = null
  portal = new THREE.Group()
  portalCore: THREE.Mesh
  portalOpen = 0 // 0 닫힘 ~ 1 열림
  exitPortal: THREE.Group
  exitActive = false
  private water: THREE.Mesh
  private flags: THREE.Mesh[] = []

  private near: number
  constructor(quality: 'low' | 'high') {
    this.near = quality === 'high' ? 90 : 55
    this.group.add(buildTerrain(quality))
    this.water = this.buildCity()
    this.buildField(quality)
    this.portalCore = this.buildPortal()
    this.buildDen()
    this.exitPortal = this.buildDungeon()
  }

  // ───── 교역 도시 ─────
  private buildCity() {
    const g = new THREE.Group()
    const b = new Batcher()
    const M = (x: number, z: number, ry = 0, sc = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sc, sc, sc))

    // 도시 바닥은 반듯한 벽돌, 광장은 울퉁불퉁한 돌길 (2m마다 무늬가 한 번 반복돼요)
    const tiled = (name: string, r: number, y: number, tint: number) => {
      const srcMat = (src('village.glb', name).getObjectByProperty('isMesh', true) as THREE.Mesh).material as THREE.MeshStandardMaterial
      const m = srcMat.clone()
      m.map = srcMat.map!.clone()
      m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping
      m.map.needsUpdate = true
      if (srcMat.normalMap) { m.normalMap = srcMat.normalMap.clone(); m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping; m.normalMap.needsUpdate = true }
      m.color.set(tint)
      const geo = new THREE.CircleGeometry(r, 64)
      const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2, pos.getY(i) / 2)
      const disc = new THREE.Mesh(geo, m)
      disc.rotation.x = -Math.PI / 2
      disc.position.y = y
      disc.receiveShadow = true
      g.add(disc)
    }
    tiled('Floor_Brick', CITY_R + 1.5, 0.02, 0xe8e0d0)
    tiled('Floor_UnevenBrick', 15, 0.04, 0xffffff)
    for (let a = 0; a < Math.PI * 2; a += 2 / 15) b.add('village.glb', 'Prop_ExteriorBorder_Straight1', M(Math.cos(a) * 15.6, Math.sin(a) * 15.6, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI))

    // 분수
    const fstone = new THREE.MeshStandardMaterial({ color: 0xe2dccd, roughness: 0.75 })
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.4, 0.9, 40, 1, true), fstone)
    basin.position.y = 0.45
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.05, 0.28, 10, 48), fstone)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.92
    const water = new THREE.Mesh(new THREE.CircleGeometry(4.9, 40), new THREE.MeshStandardMaterial({ color: 0x3f8fc0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x0c2a40 }))
    water.rotation.x = -Math.PI / 2
    water.position.y = 0.78
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 2.6, 16), fstone)
    pedestal.position.y = 1.6
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), fstone)
    bowl.position.y = 3.1
    // 꼭대기: 두 세계를 잇는 인연을 뜻하는 금빛 고리
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 12, 40), new THREE.MeshStandardMaterial({ color: 0xe8c45a, metalness: 0.85, roughness: 0.3 }))
    ring.position.y = 4.4
    for (const m of [basin, rim, pedestal, bowl, ring]) { m.castShadow = true; m.receiveShadow = true }
    g.add(basin, rim, water, pedestal, bowl, ring)
    this.spin = ring
    this.colliders.push({ x: 0, z: 0, r: 5.6 })

    // 집: 광장을 둘러싸고, 서쪽과 동쪽 큰길은 비워 둬요
    let seed = 11
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const slots: [number, number][] = []
    for (let deg = 24; deg <= 156; deg += 22) slots.push([deg, 0])
    for (let deg = 204; deg <= 336; deg += 22) slots.push([deg, 0])
    for (const [deg] of slots) {
      const a = (deg * Math.PI) / 180
      const w = ([4, 6, 6, 8] as const)[(rand() * 4) | 0]
      const sizes = houseSizes(w).filter((l) => l <= 10)
      const l = sizes[(rand() * sizes.length) | 0]
      const r = 21 + l / 2 + rand() * 2
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      const ry = Math.atan2(-x, -z)
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), ONE)
      const floors = w === 4 ? 1 : (rand() < 0.75 ? 2 : 1)
      const box = buildHouse(b, base, { w, l, floors: floors as 1 | 2, brick: rand() < 0.6, seed: deg * 7 + 1, chimney: rand() < 0.6 })
      this.boxes.push({ ...box, x, z, rot: ry })
      // 집 앞 소품
      const fx = x - Math.sin(ry) * -(l / 2 + 1.2), fz = z - Math.cos(ry) * -(l / 2 + 1.2)
      const side = (w / 2 - 0.6) * (rand() < 0.5 ? 1 : -1)
      const px = fx + Math.cos(ry) * side, pz = fz - Math.sin(ry) * side
      const pick = rand()
      if (pick < 0.35) { b.add('village.glb', 'Prop_Crate', M(px, pz, rand() * 6)); this.colliders.push({ x: px, z: pz, r: 0.7 }) }
      else if (pick < 0.7) this.deco.push(['Bush_Common_Flowers', px, pz])
      else if (pick < 0.85) b.add('village.glb', 'Prop_Vine' + (['1', '2', '4'][(rand() * 3) | 0]), new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(-w / 4, 0, l / 2 + 0.15)))
    }

    // 상인 노점: 나무 기둥과 천 차양, 상자들
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.85 })
    const cloth = new THREE.MeshStandardMaterial({ color: 0xb8463a, roughness: 0.95, side: THREE.DoubleSide })
    const stall = new THREE.Group()
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.4), wood)
    table.position.y = 0.95
    const front = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.08), wood)
    front.position.set(0, 0.48, 0.68)
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4, 8, 1), cloth)
    awn.rotation.x = -Math.PI / 2 + 0.28
    awn.position.set(0, 2.55, 0.1)
    stall.add(table, front, awn)
    for (const sx of [-1.8, 1.8]) for (const sz of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, sz < 0 ? 2.9 : 2.3, 8), wood)
      pole.position.set(sx, (sz < 0 ? 2.9 : 2.3) / 2, sz * 1.05)
      stall.add(pole)
    }
    // 진열된 물건 (작은 상자와 둥근 과일)
    for (let k = 0; k < 7; k++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: [0xd9453b, 0xf0b23a, 0x8fbf3a][k % 3], roughness: 0.5 }))
      fruit.position.set(-1.3 + k * 0.42, 1.08, 0.1 + (k % 2) * 0.25)
      stall.add(fruit)
    }
    stall.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
    stall.position.set(10, 0, -12)
    stall.rotation.y = -0.6
    g.add(stall)
    b.add('village.glb', 'Prop_Crate', M(12.3, -10.6, 0.3))
    b.add('village.glb', 'Prop_Crate', M(12.6, -11.9, 0.9, 0.8))
    b.add('village.glb', 'Prop_Wagon', M(14, -6, 2.2))
    this.colliders.push({ x: 10, z: -12, r: 2 }, { x: 12.4, z: -11.2, r: 1.1 }, { x: 14.2, z: -5.6, r: 1.6 }, { x: 12.6, z: -7.4, r: 1.2 })
    // 길잡이 오르반 곁 벤치 대신 쌓인 짐
    b.add('village.glb', 'Prop_Crate', M(5.4, 8.2, 0.5))
    this.colliders.push({ x: 5.4, z: 8.2, r: 0.7 })

    // 성벽: 벽돌 벽 조각을 둥글게 이어요 (서쪽·동쪽 문은 열어 둬요)
    const WR = CITY_R + 3
    const step = 2 / WR
    for (let a = 0; a < Math.PI * 2; a += step) {
      const deg = (a * 180) / Math.PI
      if (Math.abs(deg - 180) < 10 || deg < 10 || deg > 350) continue
      const x = Math.cos(a) * WR, z = Math.sin(a) * WR
      const ry = Math.atan2(-x, -z) + Math.PI
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1.04, 1.25, 2.2))
      b.add('village.glb', 'Wall_UnevenBrick_Straight', m)
      b.add('village.glb', 'Wall_BottomCover', new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 3.12, -0.1)))
      this.colliders.push({ x, z, r: 1.2 })
    }
    // 성문 탑과 깃발
    for (const gx of [-1, 1]) for (const gz of [-1, 1]) {
      const x = gx * (WR + 0.5), z = gz * 8.5
      buildTower(b, new THREE.Matrix4().makeTranslation(x, 0, z), 3)
      this.boxes.push({ x, z, hw: 2.3, hd: 2.3, rot: 0 })
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3, 10, 2), new THREE.MeshStandardMaterial({ color: gx < 0 ? 0x2a5cb0 : 0xa8302f, roughness: 0.9, side: THREE.DoubleSide }))
      flag.geometry.translate(1.1, 0, 0)
      flag.position.set(x, 3.12 * 3 + 7.6, z)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }))
      pole.position.set(x, 3.12 * 3 + 6.8, z)
      flag.castShadow = true
      this.flags.push(flag)
      g.add(flag, pole)
    }
    // 성문 앞 횃대 대신 수레와 상자
    b.add('village.glb', 'Prop_Wagon', M(-WR - 7, 12, 0.2))
    this.colliders.push({ x: -WR - 7, z: 10.8, r: 1.7 })

    g.add(b.build())
    this.group.add(g)
    return water
  }

  // ───── 서쪽 들판 ─────
  private buildField(quality: 'low' | 'high') {
    const hi = quality === 'high'
    const sc = new Scatter('nature.glb')
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const mat = (x: number, z: number, s: number, sink = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI * 2), new THREE.Vector3(s, s, s))
    const free = (x: number, z: number, pathGap: number) =>
      Math.hypot(x, z) > CITY_R + 8 && pathDist(x, z) > pathGap &&
      Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) > 18 && Math.hypot(x - PLACES.den.x, z - PLACES.den.y) > 13
    const rx = () => BOUNDS.minX + 4 + rand() * (BOUNDS.maxX - BOUNDS.minX - 8)
    const rz = () => BOUNDS.minZ + 4 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 8)

    // 나무: 숲 지대에 모이고, 높은 언덕엔 소나무, 차원문 근처는 죽은 나무
    const trees = hi ? 300 : 170
    for (let n = 0, tries = 0; n < trees && tries < 9000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 7)) continue
      const forest = fbm(x * 0.02 + 3, z * 0.02)
      if (forest < 0.45 && rand() < 0.8) continue
      const h = heightAt(x, z)
      const nearPortal = Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) < 45
      const kind = nearPortal ? `DeadTree_${1 + ((rand() * 3) | 0)}` : h > 12 ? `Pine_${1 + ((rand() * 5) | 0)}` : rand() < 0.12 ? `Birch_${1 + ((rand() * 3) | 0)}` : `CommonTree_${1 + ((rand() * 5) | 0)}`
      const s = 0.9 + rand() * 0.5
      sc.add(kind, mat(x, z, s, 0.2), 420, this.near)
      this.colliders.push({ x, z, r: 0.55 * s })
      n++
    }
    // 덤불, 고사리, 버섯은 나무 곁에
    const under = hi ? 420 : 200
    for (let n = 0, tries = 0; n < under && tries < 8000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 3.5) || fbm(x * 0.02 + 3, z * 0.02) < 0.42) continue
      const p = rand()
      const kind = p < 0.35 ? (rand() < 0.3 ? 'Bush_Common_Flowers' : 'Bush_Common') : p < 0.6 ? `Fern_${1 + ((rand() * 2) | 0)}` : p < 0.7 ? 'Bush_Large' : p < 0.8 ? 'Mushroom_Common' : p < 0.85 ? 'Mushroom_RedCap' : `Plant_${[1, 2][(rand() * 2) | 0]}`
      sc.add(kind, mat(x, z, 0.8 + rand() * 0.5), 150)
      n++
    }
    // 바위
    for (let n = 0, tries = 0; n < (hi ? 110 : 70) && tries < 4000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 5)) continue
      const big = rand() < 0.25
      const s = 0.6 + rand() * 0.8
      sc.add(big ? `Rock_Big_${1 + ((rand() * 2) | 0)}` : `Rock_Medium_${1 + ((rand() * 4) | 0)}`, mat(x, z, s, 0.3), 420)
      this.colliders.push({ x, z, r: (big ? 2.1 : 1.3) * s })
      n++
    }
    // 들판 꽃과 풀: 가까이에서만 보여요
    const grass = hi ? 5200 : 2000
    for (let n = 0, tries = 0; n < grass && tries < grass * 3; tries++) {
      const x = rx(), z = rz()
      if (Math.hypot(x, z) < CITY_R + 4 || pathDist(x, z) < 2.6) continue
      if (Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) < 11) continue
      const meadow = fbm(x * 0.05 + 9, z * 0.05)
      const p = rand()
      const kind = p < 0.42 ? 'Grass_Common_Short' : p < 0.62 ? 'Grass_Wide_Short' : p < 0.74 ? 'Grass_Common_Tall' : p < 0.8 ? 'Clover_1' : meadow > 0.55 ? `Flower_${[1, 2, 3, 4, 7][(rand() * 5) | 0]}_Group` : p < 0.92 ? 'Grass_Wispy_Short' : 'Pebble_Round_' + (1 + ((rand() * 3) | 0))
      sc.add(kind, mat(x, z, 0.7 + rand() * 0.6), kind.startsWith('Flower') ? 110 : 75)
      n++
    }
    // 길 위 디딤돌
    for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], c = path[i + 1]
      const len = a.distanceTo(c)
      for (let t = 0; t < len; t += 3 + rand() * 3) {
        const k = t / len
        const x = a.x + (c.x - a.x) * k + (rand() - 0.5) * 3, z = a.y + (c.y - a.y) * k + (rand() - 0.5) * 3
        if (Math.hypot(x, z) < CITY_R + 4) continue
        sc.add(rand() < 0.5 ? 'RockPath_Round_Small_1' : 'RockPath_Square_Small_1', mat(x, z, 0.9 + rand() * 0.4, 0.04), 120)
      }
    }
    // 도시 안 나무와 꽃밭
    for (const [name, x, z] of this.deco) sc.add(name, mat(x, z, 0.9), 200)
    for (const [x, z] of [[-14, 14], [14, 14], [-14, -14], [16, 2.5], [-16, -2.5]]) { sc.add('CommonTree_' + (1 + ((rand() * 5) | 0)), mat(x, z, 0.75), 420); this.colliders.push({ x, z, r: 0.5 }) }

    this.group.add(sc.build(this.chunks, (n) => !/Grass|Clover|Pebble|Flower|Plant|Fern|RockPath|Mushroom/.test(n)))
  }

  // ───── 고대 유적과 차원문 ─────
  private buildPortal() {
    const { x, y: z } = PLACES.portal
    const g = this.portal
    g.position.set(x, heightAt(x, z), z)
    // 무너진 돌바닥
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 0.5, 40), this.tileMat('Floor_UnevenBrick', 0xb8b0a0, 0.5))
    floor.position.y = 0.05
    floor.receiveShadow = true
    g.add(floor)
    // 둘레의 부서진 벽: 높이가 들쭉날쭉하고 몇 개는 기울었어요
    const b = new Batcher()
    let seed = 5
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 16; k++) {
      if (k % 4 === 3) continue
      const a = (k / 16) * Math.PI * 2
      const hs = 0.35 + rand() * 0.9
      const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 8.4, -0.2, Math.sin(a) * 8.4), new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.15, -a + Math.PI / 2, (rand() - 0.5) * 0.2)), new THREE.Vector3(1.6, hs, 1.6))
      b.add('village.glb', 'Wall_UnevenBrick_Straight', m)
      const wx = Math.cos(a) * 8.4, wz = Math.sin(a) * 8.4
      const c = Math.cos(0.5), sn = Math.sin(0.5)
      this.colliders.push({ x: x + wx * c + wz * sn, z: z - wx * sn + wz * c, r: 1.4 })
    }
    for (let k = 0; k < 9; k++) {
      const a = rand() * Math.PI * 2, r = 4 + rand() * 6
      b.add('nature.glb', `Rock_Medium_${1 + ((rand() * 4) | 0)}`, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, -0.3, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(UP, rand() * 6), new THREE.Vector3().setScalar(0.3 + rand() * 0.3)))
    }
    g.add(b.build())
    // 문틀: 벽돌로 쌓은 아치
    const brick = this.tileMat('Floor_UnevenBrick', 0xa8a094, 0.6)
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.5, 10, 32, Math.PI), brick)
    arch.position.y = 3.5
    arch.castShadow = true
    const legL = new THREE.Mesh(new THREE.BoxGeometry(1, 3.5, 1), brick)
    legL.position.set(-3.2, 1.75, 0)
    legL.castShadow = true
    const legR = legL.clone()
    legR.position.x = 3.2
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(2.8, 32),
      new THREE.MeshBasicMaterial({ color: 0xb35cff, transparent: true, opacity: 0, side: THREE.DoubleSide })
    )
    core.position.y = 3.3
    g.add(arch, legL, legR, core)
    g.rotation.y = 0.5
    this.group.add(g)
    return core
  }

  // 벽돌 바닥 재질을 반복 무늬로 (repeat: 1m당 반복 횟수)
  private tileMat(name: string, tint: number, repeat: number) {
    const srcMat = (src('village.glb', name).getObjectByProperty('isMesh', true) as THREE.Mesh).material as THREE.MeshStandardMaterial
    const m = srcMat.clone()
    m.map = srcMat.map!.clone()
    m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping
    m.map.repeat.set(repeat * 8, repeat * 8)
    m.map.needsUpdate = true
    m.color.set(tint)
    return m
  }

  openPortal() { this.portalOpen = Math.max(this.portalOpen, 0.001) }

  // ───── 철갑 짐승의 굴 입구 ─────
  private buildDen() {
    const { x, y: z } = PLACES.den
    const g = new THREE.Group()
    g.position.set(x, heightAt(x, z), z)
    const b = new Batcher()
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * 0.12 + (k / 8) * Math.PI * 0.76
      const s = 0.9 + (k % 3) * 0.35
      b.add('nature.glb', `Rock_Big_${1 + (k % 2)}`, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 5.2, -0.6 + Math.sin(a) * 2.2, -2.4), new THREE.Quaternion().setFromAxisAngle(UP, k * 1.3), new THREE.Vector3(s, s, s)))
    }
    g.add(b.build())
    const hole = new THREE.Mesh(new THREE.CircleGeometry(3, 20), new THREE.MeshBasicMaterial({ color: 0x05050a }))
    hole.position.set(0, 2.2, -1.5)
    g.add(hole)
    g.rotation.y = 0.6
    this.group.add(g)
  }

  // ───── 던전(굴 안쪽) ─────
  private buildDungeon() {
    const g = new THREE.Group()
    g.position.set(DUNGEON.x, 0, DUNGEON.z)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(DUNGEON.r + 6, 40), this.tileMat('Floor_UnevenBrick', 0x6a5e58, 0.35))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    g.add(floor)
    const rb = new Batcher()
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2
      const s = 1.6 + (k % 4) * 0.4
      const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * (DUNGEON.r + 3.5), -1 + (k % 3) * 1.5, Math.sin(a) * (DUNGEON.r + 3.5)), new THREE.Quaternion().setFromAxisAngle(UP, k * 2.1), new THREE.Vector3(s, s * 1.4, s))
      rb.add('nature.glb', `Rock_Big_${1 + (k % 2)}`, m)
      if (k % 2 === 0) rb.add('nature.glb', `Rock_Medium_${1 + (k % 4)}`, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a + 0.1) * (DUNGEON.r + 0.5), -0.2, Math.sin(a + 0.1) * (DUNGEON.r + 0.5)), new THREE.Quaternion().setFromAxisAngle(UP, k), new THREE.Vector3(0.6, 0.6, 0.6)))
    }
    const rocks = rb.build()
    rocks.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.color) { const c = m.clone(); c.color.multiplyScalar(0.55); (o as THREE.Mesh).material = c } })
    g.add(rocks)
    // 빛나는 결정들
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.3
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), new THREE.MeshToonMaterial({ color: 0xb06cff, emissive: 0x6a2fb0 }))
      c.position.set(Math.cos(a) * (DUNGEON.r - 1), 1, Math.sin(a) * (DUNGEON.r - 1))
      c.scale.y = 2
      g.add(c)
      const light = new THREE.PointLight(0xb06cff, 6, 14)
      light.position.copy(c.position).setY(2)
      if (k % 2 === 0) g.add(light)
    }
    const roof = new THREE.Mesh(new THREE.CircleGeometry(DUNGEON.r + 8, 30), new THREE.MeshBasicMaterial({ color: 0x110e0c, side: THREE.BackSide }))
    roof.rotation.x = -Math.PI / 2
    roof.position.y = 22
    g.add(roof)
    // 나가는 문
    const exit = new THREE.Group()
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.25, 8, 24), new THREE.MeshBasicMaterial({ color: 0x9fe8ff }))
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide }))
    exit.add(ring, disc)
    exit.position.set(DUNGEON_EXIT.x - DUNGEON.x, 2.2, DUNGEON_EXIT.z - DUNGEON.z)
    exit.lookAt(0, 2.2, 0)
    exit.visible = false
    g.add(exit)
    this.group.add(g)
    return exit
  }

  setExit(on: boolean) { this.exitActive = on; this.exitPortal.visible = on }

  groundAt(x: number, z: number) { return heightAt(x, z) }

  inDungeon(x: number) { return x > 400 }

  dungeonCenter = DUNGEON

  // 충돌과 경계 처리
  resolve(pos: THREE.Vector3, radius = 0.5) {
    if (this.inDungeon(pos.x)) {
      const dx = pos.x - DUNGEON.x, dz = pos.z - DUNGEON.z
      const d = Math.hypot(dx, dz)
      if (d > DUNGEON.r) { pos.x = DUNGEON.x + (dx / d) * DUNGEON.r; pos.z = DUNGEON.z + (dz / d) * DUNGEON.r }
      return
    }
    for (const c of this.colliders) {
      const dx = pos.x - c.x, dz = pos.z - c.z
      const min = c.r + radius
      const d2 = dx * dx + dz * dz
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2)
        pos.x = c.x + (dx / d) * min
        pos.z = c.z + (dz / d) * min
      }
    }
    for (const b of this.boxes) {
      const c = Math.cos(b.rot), sn = Math.sin(b.rot)
      const dx = pos.x - b.x, dz = pos.z - b.z
      // 상자 기준 좌표로 돌려서 가장 가까운 점을 찾아요
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz))
      let ex = lx - qx, ez = lz - qz
      let d = Math.hypot(ex, ez)
      if (d >= radius) continue
      let nx: number, nz: number
      if (d < 1e-5) {
        // 상자 안쪽: 가장 가까운 면으로 밀어내요
        const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz)
        if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; ex = nx * (px + radius) } else { nx = 0; nz = Math.sign(lz) || 1; ez = nz * (pz + radius) }
        const nlx = lx + (nx ? ex : 0), nlz = lz + (nz ? ez : 0)
        pos.x = b.x + nlx * c + nlz * sn
        pos.z = b.z - nlx * sn + nlz * c
        continue
      }
      nx = ex / d; nz = ez / d
      const nlx = qx + nx * radius, nlz = qz + nz * radius
      pos.x = b.x + nlx * c + nlz * sn
      pos.z = b.z - nlx * sn + nlz * c
    }
    pos.x = Math.max(BOUNDS.minX + 6, Math.min(BOUNDS.maxX - 4, pos.x))
    pos.z = Math.max(BOUNDS.minZ + 6, Math.min(BOUNDS.maxZ - 6, pos.z))
  }

  // 멀리 있는 풀·꽃 칸은 숨겨요
  cull(cam: THREE.Vector3) {
    for (const c of this.chunks) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z) - 34
      if (c.low) {
        c.obj.visible = d < c.near
        c.low.visible = d >= c.near && d < c.far
      } else c.obj.visible = d < c.far
    }
  }

  update(dt: number, t: number, cam?: THREE.Vector3) {
    if (cam) this.cull(cam)
    ;(this.water.material as THREE.MeshStandardMaterial).emissive.setHSL(0.56, 0.6, 0.08 + Math.sin(t * 2) * 0.03)
    if (this.spin) this.spin.rotation.y += dt * 0.6
    for (const f of this.flags) {
      const p = f.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(t * 4 - x * 2 + f.position.z) * 0.12 * x / 2.2) }
      p.needsUpdate = true
    }
    if (this.portalOpen > 0) {
      this.portalOpen = Math.min(1, this.portalOpen + dt * 0.5)
      const mat = this.portalCore.material as THREE.MeshBasicMaterial
      mat.opacity = 0.75 * this.portalOpen
      mat.color.setHSL(0.78 + Math.sin(t * 3) * 0.04, 0.9, 0.6)
      this.portalCore.scale.setScalar(this.portalOpen * (1 + Math.sin(t * 5) * 0.04))
      this.portalCore.rotation.z += dt
    }
    if (this.exitActive) {
      this.exitPortal.children[0].rotation.z += dt * 2
      this.exitPortal.scale.setScalar(1 + Math.sin(t * 3) * 0.05)
    }
  }
}
