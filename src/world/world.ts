import * as THREE from 'three'
import { toon, addOutline } from '../engine/renderer'
import { buildTerrain, heightAt, pathDist, PLACES, CITY_R, BOUNDS, fbm } from './terrain'

export interface Collider { x: number; z: number; r: number }

export const DUNGEON = { x: PLACES.dungeon.x, z: PLACES.dungeon.y, r: 30 }
export const DUNGEON_EXIT = new THREE.Vector3(PLACES.dungeon.x - 16, 0, PLACES.dungeon.y + 16)
export const CITY_SPAWN = new THREE.Vector3(22, 0, 0)

function mesh(geo: THREE.BufferGeometry, color: number, outline = 0.03, opts = {}) {
  const m = new THREE.Mesh(geo, toon(color, opts))
  m.castShadow = true
  m.receiveShadow = true
  if (outline) addOutline(m, outline)
  return m
}

export class World {
  group = new THREE.Group()
  colliders: Collider[] = []
  portal = new THREE.Group()
  portalCore: THREE.Mesh
  portalOpen = 0 // 0 닫힘 ~ 1 열림
  exitPortal: THREE.Group
  exitActive = false
  private water: THREE.Mesh
  private flags: THREE.Mesh[] = []

  constructor(quality: 'low' | 'high') {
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
    // 분수
    const basin = mesh(new THREE.CylinderGeometry(5, 5.5, 1, 24), 0xd8d0c0)
    basin.position.y = 0.5
    const water = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.2, 24), new THREE.MeshToonMaterial({ color: 0x5ab4e6, emissive: 0x16466a }))
    water.position.y = 0.95
    const pillar = mesh(new THREE.CylinderGeometry(0.6, 0.9, 3, 10), 0xe8e0d0)
    pillar.position.y = 2
    const top = mesh(new THREE.SphereGeometry(0.9, 12, 10), 0xf2c14e)
    top.position.y = 3.8
    g.add(basin, water, pillar, top)
    this.colliders.push({ x: 0, z: 0, r: 5.6 })

    // 건물: 광장을 둘러싸고, 서쪽과 동쪽은 길로 비워 둬요
    const roofColors = [0xc0533b, 0x3b6fc0, 0x4f9a52, 0x8c5bb5, 0xd08a2e]
    const wallColors = [0xf3e6cc, 0xe9dcc2, 0xf5efe2, 0xdcc9a8]
    let i = 0
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) {
      const deg = (a * 180) / Math.PI
      if (Math.abs(deg - 180) < 25 || deg < 15 || deg > 345) { i++; continue }
      const r = 22 + (i % 2) * 5
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      const w = 6 + (i % 3), h = 5 + ((i * 7) % 4), d = 6
      const house = new THREE.Group()
      const body = mesh(new THREE.BoxGeometry(w, h, d), wallColors[i % wallColors.length])
      body.position.y = h / 2
      const roof = mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.8, 3.5, 4), roofColors[i % roofColors.length])
      roof.position.y = h + 1.7
      roof.rotation.y = Math.PI / 4
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.2), toon(0x6b4423))
      door.position.set(0, 1.1, d / 2 + 0.05)
      const win = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.15), new THREE.MeshToonMaterial({ color: 0xffe9a8, emissive: 0x6a5320 }))
      win.position.set(w / 4, h * 0.65, d / 2 + 0.05)
      house.add(body, roof, door, win)
      house.position.set(x, 0, z)
      house.lookAt(0, 0, 0)
      g.add(house)
      this.colliders.push({ x, z, r: Math.max(w, d) * 0.62 })
      i++
    }
    // 상인 노점
    const stall = new THREE.Group()
    const table = mesh(new THREE.BoxGeometry(3.5, 1, 1.6), 0x8b5a2b)
    table.position.y = 0.5
    const awning = mesh(new THREE.BoxGeometry(4, 0.2, 2.4), 0xe05b5b)
    awning.position.y = 2.8
    for (const sx of [-1.7, 1.7]) {
      const pole = mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6), 0x5b3a1e, 0)
      pole.position.set(sx, 1.4, -0.9)
      stall.add(pole)
    }
    stall.add(table, awning)
    stall.position.set(10, 0, -12)
    stall.rotation.y = -0.6
    g.add(stall)
    this.colliders.push({ x: 10, z: -12, r: 2 })

    // 성벽 (서쪽·동쪽 문은 열려 있어요)
    for (let a = 0; a < Math.PI * 2; a += 0.12) {
      const deg = (a * 180) / Math.PI
      if (Math.abs(deg - 180) < 9 || deg < 9 || deg > 351) continue
      const x = Math.cos(a) * (CITY_R + 3), z = Math.sin(a) * (CITY_R + 3)
      const seg = mesh(new THREE.BoxGeometry(2.4, 4, 1.4), 0xb3aa98, 0.02)
      seg.position.set(x, 2, z)
      seg.lookAt(0, 2, 0)
      g.add(seg)
      this.colliders.push({ x, z, r: 1.3 })
    }
    // 문 탑과 깃발
    for (const gx of [-1, 1]) for (const gz of [-1, 1]) {
      const x = gx * (CITY_R + 3), z = gz * 6
      const tower = mesh(new THREE.CylinderGeometry(1.6, 1.8, 8, 8), 0xa89f8c)
      tower.position.set(x, 4, z)
      const cap = mesh(new THREE.ConeGeometry(2.2, 2.6, 8), 0x3b4f80)
      cap.position.set(x, 9.3, z)
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1, 6, 1), toon(gx < 0 ? 0x2f6fd1 : 0xc23b3b, { side: THREE.DoubleSide }))
      flag.position.set(x + 0.9, 11.2, z)
      const pole = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 4), 0x333333, 0)
      pole.position.set(x, 11, z)
      this.flags.push(flag)
      g.add(tower, cap, flag, pole)
      this.colliders.push({ x, z, r: 2 })
    }
    this.group.add(g)
    return water
  }

  // ───── 서쪽 들판 ─────
  private buildField(quality: 'low' | 'high') {
    const count = quality === 'high' ? 420 : 240
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 2.4, 6)
    const leafGeo = new THREE.IcosahedronGeometry(1.8, 0)
    const trunks = new THREE.InstancedMesh(trunkGeo, toon(0x7a5232), count)
    const leaves = new THREE.InstancedMesh(leafGeo, toon(0x4f9a3f), count)
    const rockGeo = new THREE.DodecahedronGeometry(1, 0)
    const rocks = new THREE.InstancedMesh(rockGeo, toon(0x9a958a), 90)
    trunks.castShadow = leaves.castShadow = rocks.castShadow = true
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
    const color = new THREE.Color()
    let n = 0, tries = 0, rn = 0
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    while (n < count && tries < 6000) {
      tries++
      const x = BOUNDS.minX + 8 + rand() * (BOUNDS.maxX - BOUNDS.minX - 16)
      const z = BOUNDS.minZ + 8 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 16)
      if (Math.hypot(x, z) < CITY_R + 10) continue
      if (pathDist(x, z) < 7) continue
      if (Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) < 20) continue
      if (Math.hypot(x - PLACES.den.x, z - PLACES.den.y) < 14) continue
      if (fbm(x * 0.02 + 3, z * 0.02) < 0.45 && rand() < 0.7) continue // 숲과 빈 들판
      const y = heightAt(x, z)
      const sc = 0.8 + rand() * 0.7
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6)
      m.compose(p.set(x, y + 1.2 * sc, z), q, s.set(sc, sc, sc))
      trunks.setMatrixAt(n, m)
      m.compose(p.set(x, y + 3.4 * sc, z), q, s.set(sc, sc * 1.15, sc))
      leaves.setMatrixAt(n, m)
      leaves.setColorAt(n, color.setHSL(0.27 + rand() * 0.07, 0.5, 0.36 + rand() * 0.12))
      this.colliders.push({ x, z, r: 0.7 * sc })
      n++
      if (rn < 90 && rand() < 0.3) {
        const rx = x + (rand() - 0.5) * 10, rz = z + (rand() - 0.5) * 10
        if (pathDist(rx, rz) > 5) {
          const rs = 0.6 + rand() * 1.4
          m.compose(p.set(rx, heightAt(rx, rz) + rs * 0.3, rz), q, s.set(rs, rs * 0.7, rs))
          rocks.setMatrixAt(rn++, m)
          if (rs > 1.1) this.colliders.push({ x: rx, z: rz, r: rs * 0.8 })
        }
      }
    }
    trunks.count = leaves.count = n
    rocks.count = rn
    this.group.add(trunks, leaves, rocks)

    // 풀 무더기
    const grassN = quality === 'high' ? 2500 : 900
    const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.15, 0.7, 3), toon(0x7fbf55), grassN)
    for (let k = 0; k < grassN; k++) {
      const x = BOUNDS.minX + rand() * (BOUNDS.maxX - BOUNDS.minX)
      const z = BOUNDS.minZ + rand() * (BOUNDS.maxZ - BOUNDS.minZ)
      if (Math.hypot(x, z) < CITY_R + 4 || pathDist(x, z) < 3) { m.makeScale(0, 0, 0); grass.setMatrixAt(k, m); continue }
      m.compose(p.set(x, heightAt(x, z) + 0.3, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6), s.setScalar(0.7 + rand()))
      grass.setMatrixAt(k, m)
    }
    this.group.add(grass)
  }

  // ───── 고대 유적과 차원문 ─────
  private buildPortal() {
    const { x, y: z } = PLACES.portal
    const g = this.portal
    g.position.set(x, heightAt(x, z), z)
    const floor = mesh(new THREE.CylinderGeometry(9, 10, 0.6, 12), 0xa49e90, 0.01)
    floor.position.y = 0.1
    g.add(floor)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      const h = k % 3 === 0 ? 2.5 : 5
      const col = mesh(new THREE.CylinderGeometry(0.6, 0.7, h, 8), 0xbcb5a5)
      col.position.set(Math.cos(a) * 8, h / 2, Math.sin(a) * 8)
      col.rotation.z = k % 3 === 0 ? 0.2 : 0
      g.add(col)
      this.colliders.push({ x: x + Math.cos(a) * 8, z: z + Math.sin(a) * 8, r: 0.8 })
    }
    // 문틀
    const arch = mesh(new THREE.TorusGeometry(3.2, 0.45, 8, 24, Math.PI), 0x8d8676)
    arch.position.y = 3.5
    const legL = mesh(new THREE.BoxGeometry(0.9, 3.5, 0.9), 0x8d8676)
    legL.position.set(-3.2, 1.75, 0)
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

  openPortal() { this.portalOpen = Math.max(this.portalOpen, 0.001) }

  // ───── 철갑 짐승의 굴 입구 ─────
  private buildDen() {
    const { x, y: z } = PLACES.den
    const g = new THREE.Group()
    g.position.set(x, heightAt(x, z), z)
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * 0.15 + (k / 8) * Math.PI * 0.7
      const r = mesh(new THREE.DodecahedronGeometry(2 + (k % 3), 0), 0x6f6a60)
      r.position.set(Math.cos(a) * 5, 1 + Math.sin(a) * 3, -2)
      g.add(r)
    }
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
    const floor = new THREE.Mesh(new THREE.CircleGeometry(DUNGEON.r + 6, 40), toon(0x4a443e))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    g.add(floor)
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2
      const r = mesh(new THREE.DodecahedronGeometry(3 + (k % 4), 0), 0x3c3832, 0.02)
      r.position.set(Math.cos(a) * (DUNGEON.r + 3), 2 + (k % 3) * 2, Math.sin(a) * (DUNGEON.r + 3))
      g.add(r)
    }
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
    pos.x = Math.max(BOUNDS.minX + 6, Math.min(BOUNDS.maxX - 4, pos.x))
    pos.z = Math.max(BOUNDS.minZ + 6, Math.min(BOUNDS.maxZ - 6, pos.z))
  }

  update(dt: number, t: number) {
    ;(this.water.material as THREE.MeshToonMaterial).emissive.setHSL(0.56, 0.6, 0.18 + Math.sin(t * 2) * 0.04)
    for (const f of this.flags) f.rotation.y = Math.sin(t * 2 + f.position.z) * 0.3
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
