import * as THREE from 'three'
import { Batcher, Scatter, buildHouse, buildTower, houseSizes, src, type Box, type Chunk } from './kit'
import { buildTerrain, heightAt, pathDist, PLACES, PATHS, CITY_R, WALL_R, BOUNDS, fbm, RUNE_STONES, seaD, coastZ, WATER_Y, ISLE, isleStones } from './terrain'
import { buildTradeCity, type Deck, type Bob } from './city'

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
  decks: Deck[] = []
  private bob: Bob[] = []
  private beam: THREE.Object3D | null = null
  private fires: THREE.PointLight[] = []
  crates: THREE.Mesh[] = []
  private sea!: THREE.Mesh
  runes: { pos: THREE.Vector2; mat: THREE.MeshStandardMaterial; beam: THREE.Mesh; on: boolean }[] = []
  seal!: THREE.Mesh
  sealOn = false

  private near: number
  constructor(quality: 'low' | 'high') {
    this.near = quality === 'high' ? 90 : 55
    this.group.add(buildTerrain(quality))
    this.water = this.buildCity()
    this.buildSea()
    this.buildField(quality)
    this.portalCore = this.buildPortal()
    this.buildDen()
    this.buildOutposts()
    this.buildCoast()
    this.buildSecrets()
    this.exitPortal = this.buildDungeon()
    this.buildChapter2()
  }

  // ───── 교역 도시 (city.ts) ─────
  private buildCity() {
    const c = buildTradeCity({ group: this.group, colliders: this.colliders, boxes: this.boxes, deco: this.deco, flags: this.flags, tileMat: (n, t, r) => this.tileMat(n, t, r) })
    this.spin = c.spin
    this.bob = c.bob
    this.beam = c.beam
    this.fires = c.fires
    this.decks = c.decks
    this.crates = c.crates
    return c.water
  }

  // ───── 바다: 해안선을 따라 자른 넓은 물판 ─────
  private buildSea() {
    const shape = new THREE.Shape()
    const x0 = -480, x1 = 760
    shape.moveTo(x0, -(coastZ(x0) - 2))
    for (let x = x0 + 4; x <= x1; x += 4) shape.lineTo(x, -(coastZ(x) - 2))
    shape.lineTo(x1, -1400); shape.lineTo(x0, -1400); shape.closePath()
    const geo = new THREE.ShapeGeometry(shape)
    geo.rotateX(-Math.PI / 2)
    const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 14, pos.getZ(i) / 14)
    // 잔물결 무늬
    const n = 256
    const cv = document.createElement('canvas'); cv.width = cv.height = n
    const x = cv.getContext('2d')!
    x.fillStyle = '#2f6f92'; x.fillRect(0, 0, n, n)
    let sd = 9
    const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 140; k++) {
      const px = r() * n, py = r() * n, w = 8 + r() * 26
      x.strokeStyle = `rgba(210,236,250,${0.08 + r() * 0.16})`; x.lineWidth = 1 + r() * 1.5
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + w / 2, py - 2 - r() * 2, px + w, py); x.stroke()
      for (const ox of [-n, n]) { x.beginPath(); x.moveTo(px + ox, py); x.quadraticCurveTo(px + ox + w / 2, py - 3, px + ox + w, py); x.stroke() }
    }
    const tex = new THREE.CanvasTexture(cv)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xb8dcf0, roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.93 })
    this.sea = new THREE.Mesh(geo, mat)
    this.sea.position.y = WATER_Y
    this.sea.receiveShadow = true
    this.group.add(this.sea)
  }

  /** 잔교 위인가 */
  deckAt(x: number, z: number, pad = 0): Deck | null {
    for (const d of this.decks) if (x > d.x0 - pad && x < d.x1 + pad && z > d.z0 - pad && z < d.z1 + pad) return d
    return null
  }

  /** 3장: 수상한 상자 빛내기 */
  setCrate(i: number, state: 0 | 1 | 2) {
    const m = this.crates[i]?.material as THREE.MeshStandardMaterial | undefined
    if (!m) return
    m.emissiveIntensity = state === 1 ? 1 : 0
    m.userData.on = state === 1
    m.color.set(state === 2 ? 0x3a2a20 : 0x5a3a2a)
  }

  // ───── 서쪽 들판 ─────
  private buildField(quality: 'low' | 'high') {
    const hi = quality === 'high'
    const sc = new Scatter('nature.glb')
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const mat = (x: number, z: number, s: number, sink = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI * 2), new THREE.Vector3(s, s, s))
    const free = (x: number, z: number, pathGap: number) =>
      Math.hypot(x, z) > WALL_R + 6 && pathDist(x, z) > pathGap && seaD(x, z) < -7 &&
      Math.hypot(x - PLACES.camp.x, z - PLACES.camp.y) > 16 && Math.hypot(x - PLACES.cove.x, z - PLACES.cove.y) > 36 && Math.hypot(x - PLACES.hut.x, z - PLACES.hut.y) > 10 && Math.hypot(x - PLACES.bgate.x, z - PLACES.bgate.y) > 14 &&
      Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) > 18 && Math.hypot(x - PLACES.den.x, z - PLACES.den.y) > 13 &&
      Math.hypot(x - PLACES.watch.x, z - PLACES.watch.y) > 24 && Math.hypot(x - PLACES.border.x, z - PLACES.border.y) > 34 && Math.hypot(x - PLACES.dragon.x, z - PLACES.dragon.y) > 30 && Math.hypot(x - PLACES.grave.x, z - PLACES.grave.y) > 18 && RUNE_STONES.every((r) => Math.hypot(x - r.x, z - r.y) > 5) &&
      Math.hypot(x - PLACES.altar.x, z - PLACES.altar.y) > 13 && Math.hypot(x - PLACES.wreck.x, z - PLACES.wreck.y) > 12
    const rx = () => BOUNDS.minX + 4 + rand() * (BOUNDS.maxX - BOUNDS.minX - 8)
    const rz = () => BOUNDS.minZ + 4 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 8)

    // 나무: 숲 지대에 모이고, 높은 언덕엔 소나무, 차원문 근처는 죽은 나무
    const trees = hi ? 900 : 450
    for (let n = 0, tries = 0; n < trees && tries < 30000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 7)) continue
      const forest = fbm(x * 0.02 + 3, z * 0.02)
      const inWood = Math.hypot(x - PLACES.forest.x, z - PLACES.forest.y) < 70
      if (forest < 0.45 && !inWood && rand() < 0.8) continue
      const h = heightAt(x, z)
      const nearPortal = Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) < 45
      const kind = nearPortal ? `DeadTree_${1 + ((rand() * 3) | 0)}` : h > 12 ? `Pine_${1 + ((rand() * 5) | 0)}` : rand() < 0.12 ? `Birch_${1 + ((rand() * 3) | 0)}` : `CommonTree_${1 + ((rand() * 5) | 0)}`
      const s = 0.9 + rand() * 0.5
      sc.add(kind, mat(x, z, s, 0.2), 420, this.near)
      this.colliders.push({ x, z, r: 0.55 * s })
      n++
    }
    // 북쪽 고요한 숲: 키 큰 나무가 빽빽해요
    for (let n = 0, tries = 0; n < (hi ? 340 : 170) && tries < 6000; tries++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 68
      const x = PLACES.forest.x + Math.cos(a) * r, z = PLACES.forest.y + Math.sin(a) * r
      if (!free(x, z, 5) || z < BOUNDS.minZ + 8) continue
      const p = rand()
      const kind = p < 0.12 ? 'GiantPine_1' : p < 0.3 ? `TallThick_${1 + ((rand() * 2) | 0)}` : p < 0.45 ? `Birch_${1 + ((rand() * 3) | 0)}` : p < 0.55 ? `TwistedTree_${1 + ((rand() * 3) | 0)}` : `CommonTree_${1 + ((rand() * 5) | 0)}`
      const s = 1 + rand() * 0.6
      sc.add(kind, mat(x, z, s, 0.2), 420, this.near)
      this.colliders.push({ x, z, r: 0.6 * s })
      if (rand() < 0.5) sc.add(rand() < 0.5 ? 'Fern_1' : 'Mushroom_Laetiporus', mat(x + 1.2, z + 0.8, 0.9), 150)
      n++
    }
    // 덤불, 고사리, 버섯은 나무 곁에
    const under = hi ? 1200 : 500
    for (let n = 0, tries = 0; n < under && tries < 26000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 3.5) || fbm(x * 0.02 + 3, z * 0.02) < 0.42) continue
      const p = rand()
      const kind = p < 0.35 ? (rand() < 0.3 ? 'Bush_Common_Flowers' : 'Bush_Common') : p < 0.6 ? `Fern_${1 + ((rand() * 2) | 0)}` : p < 0.7 ? 'Bush_Large' : p < 0.8 ? 'Mushroom_Common' : p < 0.85 ? 'Mushroom_RedCap' : `Plant_${[1, 2][(rand() * 2) | 0]}`
      sc.add(kind, mat(x, z, 0.8 + rand() * 0.5), 150)
      n++
    }
    // 바위
    for (let n = 0, tries = 0; n < (hi ? 300 : 170) && tries < 12000; tries++) {
      const x = rx(), z = rz()
      if (!free(x, z, 5)) continue
      const big = rand() < 0.25
      const s = 0.6 + rand() * 0.8
      sc.add(big ? `Rock_Big_${1 + ((rand() * 2) | 0)}` : `Rock_Medium_${1 + ((rand() * 4) | 0)}`, mat(x, z, s, 0.3), 420)
      this.colliders.push({ x, z, r: (big ? 2.1 : 1.3) * s })
      n++
    }
    // 들판 꽃과 풀: 가까이에서만 보여요
    const grass = hi ? 13000 : 4500
    for (let n = 0, tries = 0; n < grass && tries < grass * 3; tries++) {
      const x = rx(), z = rz()
      if (Math.hypot(x, z) < WALL_R + 2 || seaD(x, z) > -3 || pathDist(x, z) < 2.6 || Math.hypot(x - PLACES.border.x, z - PLACES.border.y) < 24) continue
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
        if (Math.hypot(x, z) < WALL_R + 3) continue
        sc.add(rand() < 0.5 ? 'RockPath_Round_Small_1' : 'RockPath_Square_Small_1', mat(x, z, 0.9 + rand() * 0.4, 0.04), 120)
      }
    }
    // 도시 안 나무와 꽃밭
    for (const [name, x, z] of this.deco) sc.add(name, mat(x, z, /Tree|Birch/.test(name) ? 0.8 : 0.9), /Tree|Birch/.test(name) ? 420 : 200)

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


  // ───── 2장: 옛 전장 묘지, 선돌, 북쪽 구릉, 용의 무덤 ─────
  private buildChapter2() {
    const stone = this.tileMat('Floor_UnevenBrick', 0xa49d90, 0.25)
    const darkStone = this.tileMat('Floor_UnevenBrick', 0x77726a, 0.3)
    const bone = new THREE.MeshStandardMaterial({ color: 0xe4dac4, roughness: 0.8 })
    const wood = new THREE.MeshStandardMaterial({ color: 0x4e3a28, roughness: 0.95 })
    let seed = 77
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const put = (m: THREE.Object3D, x: number, z: number, dy = 0) => { m.position.set(x, heightAt(x, z) + dy, z); m.traverse((o) => { (o as THREE.Mesh).castShadow = true; (o as THREE.Mesh).receiveShadow = true }); this.group.add(m); return m }

    // 옛 전장 묘지: 기울어진 비석과 나무 십자가가 줄지어 있어요
    const { x: gx, y: gz } = PLACES.grave
    const slab = new THREE.BoxGeometry(0.9, 1.2, 0.22)
    const cap = new THREE.CylinderGeometry(0.45, 0.45, 0.22, 12, 1, false, 0, Math.PI)
    for (let row = -2; row <= 2; row++) for (let col = -3; col <= 3; col++) {
      if (rand() < 0.2) continue
      const x = gx + col * 3.2 + (rand() - 0.5) * 0.8, z = gz + row * 3.4 + (rand() - 0.5) * 0.8
      const g = new THREE.Group()
      if (rand() < 0.65) {
        const a = new THREE.Mesh(slab, rand() < 0.5 ? stone : darkStone); a.position.y = 0.5
        const c = new THREE.Mesh(cap, a.material); c.rotation.set(Math.PI / 2, 0, Math.PI / 2); c.position.y = 1.1
        g.add(a, c)
      } else {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), wood); v.position.y = 0.6
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.14), wood); h.position.y = 1.0
        g.add(v, h)
      }
      g.rotation.set((rand() - 0.5) * 0.35, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.3)
      put(g, x, z, -0.15)
      this.colliders.push({ x, z, r: 0.5 })
    }
    // 부서진 울타리
    for (let k = 0; k < 22; k++) {
      if (k % 5 === 2) continue
      const a = (k / 22) * Math.PI * 2, x = gx + Math.cos(a) * 14, z = gz + Math.sin(a) * 11
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1 + rand() * 0.4, 0.18), wood)
      post.rotation.z = (rand() - 0.5) * 0.4
      put(post, x, z, 0.4)
    }

    // 선돌 세 개: 깨우면 룬이 금빛으로 빛나고 하늘로 빛줄기가 솟아요
    const runeTex = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256
      const x = c.getContext('2d')!
      x.fillStyle = '#000'; x.fillRect(0, 0, 128, 256)
      x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round'
      const lines = [[64, 30, 64, 120], [34, 60, 64, 90], [94, 60, 64, 90], [40, 150, 88, 150], [64, 150, 64, 226], [40, 196, 88, 226], [88, 196, 40, 226]]
      for (const [a, b, cc, d] of lines) { x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke() }
      x.beginPath(); x.arc(64, 30, 10, 0, Math.PI * 2); x.stroke()
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
    })()
    for (const r of RUNE_STONES) {
      const g = new THREE.Group()
      const geo = new THREE.CylinderGeometry(0.75, 1.05, 4.4, 6, 3)
      const p = geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.9 + rand() * 0.2), p.getY(i), p.getZ(i) * 0.7 * (0.9 + rand() * 0.2))
      geo.computeVertexNormals()
      const m = new THREE.Mesh(geo, stone); m.position.y = 2.0
      const mat = new THREE.MeshStandardMaterial({ color: 0x55504a, emissive: 0xffb84a, emissiveMap: runeTex, emissiveIntensity: 0, transparent: true, alphaMap: runeTex, alphaTest: 0.3 })
      const glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), mat)
      glyph.position.set(0, 2.2, 0.66)
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
      beam.position.y = 30; beam.visible = false
      g.add(m, glyph, beam)
      for (let k = 0; k < 5; k++) { const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + rand() * 0.3), darkStone); const a = rand() * 6.28; pebble.position.set(Math.cos(a) * 1.8, 0.1, Math.sin(a) * 1.8); g.add(pebble) }
      g.rotation.y = rand() * 6.28
      put(g, r.x, r.y, -0.2)
      this.colliders.push({ x: r.x, z: r.y, r: 1.2 })
      this.runes.push({ pos: r, mat, beam, on: false })
    }

    // 북쪽 구릉: 설산에서 밀려 내려온 눈이 군데군데 쌓여 있어요
    const snow = new THREE.MeshStandardMaterial({ color: 0xf4f6fb, roughness: 0.9 })
    const { x: yx, y: yz } = PLACES.yeti
    for (let k = 0; k < 26; k++) {
      const a = rand() * 6.28, d = rand() * 34
      const x = yx + Math.cos(a) * d, z = yz + Math.sin(a) * d * 0.6
      const patch = new THREE.Mesh(new THREE.CircleGeometry(2 + rand() * 4, 14), snow)
      patch.rotation.x = -Math.PI / 2
      put(patch, x, z, 0.06 + rand() * 0.02)
      if (rand() < 0.35) { const mound = new THREE.Mesh(new THREE.SphereGeometry(1 + rand(), 10, 6, 0, 6.28, 0, Math.PI / 2), snow); mound.scale.y = 0.4; put(mound, x + 1, z, -0.1) }
    }

    // 용의 무덤: 돌 바닥, 부서진 기둥 원, 거대한 용 뼈, 봉인 제단
    const { x: dx, y: dz } = PLACES.dragon
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 0.5, 48), this.tileMat('Floor_UnevenBrick', 0x9a9488, 0.4))
    put(floor, dx, dz, -0.15)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + 0.13
      const h = k % 3 === 1 ? 1.2 + rand() * 1.5 : 4.5 + rand() * 3
      const col = new THREE.Group()
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, h, 10), stone); shaft.position.y = h / 2
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.6, 2.3), darkStone); base.position.y = 0.3
      col.add(shaft, base)
      if (h > 4) { const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 2.1), darkStone); top.position.y = h + 0.25; col.add(top) }
      col.rotation.z = k % 3 === 1 ? 0 : (rand() - 0.5) * 0.08
      const x = dx + Math.cos(a) * 20, z = dz + Math.sin(a) * 20
      put(col, x, z, -0.1)
      this.colliders.push({ x, z, r: 1.3 })
    }
    // 용 뼈: 서쪽에 누운 거대한 해골과 등뼈, 갈비뼈
    const sk = new THREE.Group()
    const skull = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), bone); skull.scale.set(1.3, 0.8, 0.95); skull.position.set(0, 2.2, 0)
    const snout = new THREE.Mesh(new THREE.ConeGeometry(1.9, 6, 12), bone); snout.rotation.z = Math.PI / 2; snout.position.set(4.6, 1.7, 0); snout.scale.set(1, 1, 0.75)
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(1.3, 5.4, 10), bone); jaw.rotation.z = Math.PI / 2 + 0.25; jaw.position.set(4.2, 0.45, 0); jaw.scale.set(1, 1, 0.7)
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color: 0x15110e })); eyeL.position.set(1.8, 2.8, 1.75)
    const eyeR = eyeL.clone(); eyeR.position.z = -1.75
    sk.add(skull, snout, jaw, eyeL, eyeR)
    for (const sgn of [1, -1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.55, 5, 8), bone); horn.position.set(-2.4, 4.4, sgn * 1.6); horn.rotation.set(sgn * 0.5, 0, 0.9); sk.add(horn) }
    for (let i = 0; i < 16; i++) {
      const t = i / 15
      const vx = -4 - i * 2.1, vz = Math.sin(t * 3) * 3
      const v = new THREE.Mesh(new THREE.SphereGeometry(0.85 - t * 0.4, 8, 6), bone); v.position.set(vx, 1 + Math.sin(t * Math.PI) * 1.4, vz); sk.add(v)
      if (i > 1 && i < 11) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(3.6 - t * 1.5, 0.22, 6, 14, Math.PI * 0.95), bone)
        rib.position.set(vx, 0.4, vz); rib.rotation.y = Math.PI / 2 + Math.cos(t * 3) * 0.3; sk.add(rib)
      }
    }
    sk.rotation.y = -0.15
    put(sk, dx - 34, dz + 4, -0.4)
    this.colliders.push({ x: dx - 34, z: dz + 4, r: 4 }, { x: dx - 29, z: dz + 3, r: 2.4 })
    for (let i = 2; i < 11; i++) this.colliders.push({ x: dx - 34 - 4 - i * 2.1, z: dz + 4 + Math.sin((i / 15) * 3) * 3, r: 3.2 - i * 0.12 })
    // 봉인 제단
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.8, 8), darkStone)
    put(altar, dx - 10, dz, 0.2)
    this.colliders.push({ x: dx - 10, z: dz, r: 3.3 })
    this.seal = new THREE.Mesh(new THREE.RingGeometry(10, 11.2, 64), new THREE.MeshBasicMaterial({ color: 0xffcf70, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    this.seal.rotation.x = -Math.PI / 2
    put(this.seal, dx, dz, 0.18)
    this.seal.castShadow = false
  }

  /** 선돌 깨우기 (불을 켜요) */
  setRune(i: number, on: boolean) {
    const r = this.runes[i]
    if (!r) return
    r.on = on
    r.mat.emissiveIntensity = on ? 2.4 : 0
    r.beam.visible = on
  }
  setSeal(on: boolean) { this.sealOn = on }

  openPortal() { this.portalOpen = Math.max(this.portalOpen, 0.001) }

  // ───── 철갑 짐승의 굴 입구 ─────
  // ───── 서쪽 초소, 국경 마을 ─────
  private buildOutposts() {
    const g = new THREE.Group()
    const b = new Batcher()
    const at = (x: number, z: number, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, ry), ONE)
    // 서쪽 왕국 국경 관문: 길을 가로지르는 돌벽과 탑 둘, 파란 왕국 깃발
    {
      const { x: gx, y: gz } = PLACES.bgate
      for (let dz = -34; dz <= 34; dz += 2) {
        if (Math.abs(dz) < 7) continue
        const x = gx + dz * 0.12, z = gz + dz
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.2, z), new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2 - 0.12), new THREE.Vector3(1.04, 1.3, 1.6))
        b.add('village.glb', 'Wall_UnevenBrick_Straight', m)
        b.add('village.glb', 'Wall_BottomCover', new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 3.12, -0.1)))
        this.colliders.push({ x, z, r: 1.2 })
      }
      for (const s of [-1, 1]) {
        const x = gx + s * 7 * 0.12, z = gz + s * 7.5
        buildTower(b, at(x, z), 3)
        this.boxes.push({ x, z, hw: 2.3, hd: 2.3, rot: 0 })
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.4, 2, 8), new THREE.MeshStandardMaterial({ color: 0x2a5cb0, roughness: 0.9, side: THREE.DoubleSide }))
        ban.position.set(x + 2.4, heightAt(x, z) + 6, z)
        ban.rotation.y = Math.PI / 2
        g.add(ban)
        const crest = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshStandardMaterial({ color: 0xd8dde8, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide }))
        crest.position.set(x + 2.42, heightAt(x, z) + 6.5, z)
        crest.rotation.y = Math.PI / 2
        g.add(crest)
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 16), this.tileMat('Floor_UnevenBrick', 0xb8aea0, 0.1))
      beam.position.set(gx, heightAt(gx, gz) + 8.4, gz)
      beam.castShadow = true
      g.add(beam)
    }
    // 왕국 기사단 초소: 나무 울타리 안에 망루, 천막 넷, 깃발, 모닥불
    const { x: wx, y: wz } = PLACES.watch
    buildTower(b, at(wx - 9, wz - 8), 3)
    this.boxes.push({ x: wx - 9, z: wz - 8, hw: 2.3, hd: 2.3, rot: 0 })
    const tentMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.95, side: THREE.DoubleSide })
    const tentBlue = new THREE.MeshStandardMaterial({ color: 0x3a62a8, roughness: 0.95, side: THREE.DoubleSide })
    for (const [tx, tz, ry, blue] of [[wx + 8, wz - 9, 0.3, 1], [wx + 13, wz + 1, -0.4, 0], [wx - 2, wz + 10, 0.8, 0], [wx + 9, wz + 10, 0.1, 1]] as const) {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.4, 4, 1, true), blue ? tentBlue : tentMat)
      tent.position.set(tx, heightAt(tx, tz) + 1.7, tz)
      tent.rotation.y = ry + Math.PI / 4
      tent.castShadow = true
      g.add(tent)
      this.colliders.push({ x: tx, z: tz, r: 2.3 })
    }
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2
      if (Math.abs(Math.cos(a)) > 0.94) continue // 동서로 길이 지나가요
      const x = wx + Math.cos(a) * 17, z = wz + Math.sin(a) * 17
      b.add('village.glb', 'Prop_WoodenFence_Single', at(x, z, -a))
      this.colliders.push({ x, z, r: 0.7 })
    }
    for (const [fx2, fz2] of [[wx - 2, wz - 4], [wx + 4, wz + 4]]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4, 2, 8), new THREE.MeshStandardMaterial({ color: 0x2a5cb0, roughness: 0.9, side: THREE.DoubleSide }))
      banner.position.set(fx2, heightAt(fx2, fz2) + 3.2, fz2)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0x4a3a2a }))
      pole.position.set(fx2 - 0.6, heightAt(fx2, fz2) + 2.3, fz2)
      g.add(banner, pole)
      this.flags.push(banner)
    }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 7), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6010, emissiveIntensity: 2 }))
    fire.position.set(wx + 3, heightAt(wx + 3, wz - 2) + 0.45, wz - 2)
    g.add(fire)
    const fl = new THREE.PointLight(0xff8a40, 4, 10)
    fl.position.copy(fire.position).setY(fire.position.y + 1)
    g.add(fl)
    this.fires.push(fl)
    this.colliders.push({ x: wx + 3, z: wz - 2, r: 0.8 })
    b.add('village.glb', 'Prop_Crate', at(wx - 6, wz + 4, 0.4))
    b.add('village.glb', 'Prop_Wagon', at(wx + 14, wz - 11, 1.2))
    this.colliders.push({ x: wx - 6, z: wz + 4, r: 0.8 }, { x: wx + 14, z: wz - 11, r: 1.7 })
    // 국경 마을 하젤: 작은 집들이 우물을 둘러싸요 (2장)
    const { x: bx, y: bz } = PLACES.border
    let seed = 5
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.2
      if (Math.sin(a) > 0.93) continue // 남쪽 입구 비우기
      const r = 17 + rand() * 4
      const x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r
      const ry = Math.atan2(bx - x, bz - z)
      const w = ([4, 6, 6] as const)[(rand() * 3) | 0]
      const l = houseSizes(w).filter((v) => v <= 8)[0] ?? 6
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, ry), ONE)
      const box = buildHouse(b, base, { w, l, floors: rand() < 0.3 ? 2 : 1, brick: rand() < 0.3, seed: 300 + k * 11, chimney: rand() < 0.7 })
      this.boxes.push({ ...box, x, z, rot: ry })
    }
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 1, 16), new THREE.MeshStandardMaterial({ color: 0xa8a090, roughness: 0.9 }))
    well.position.set(bx, heightAt(bx, bz) + 0.5, bz)
    well.castShadow = true
    g.add(well)
    this.colliders.push({ x: bx, z: bz, r: 1.6 })
    buildTower(b, at(bx + 26, bz - 4), 2)
    this.boxes.push({ x: bx + 26, z: bz - 4, hw: 2.3, hd: 2.3, rot: 0 })
    g.add(b.build())
    this.group.add(g)
  }

  // ───── 3장: 서쪽 해안 (어부 오두막, 밀수꾼 야영지, 검은 돛 은신처) ─────
  private buildCoast() {
    const g = new THREE.Group()
    const b = new Batcher()
    let seed = 41
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const at = (x: number, z: number, ry = 0, s = 1, dy = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + dy, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s))
    const shade = (o: THREE.Object3D) => o.traverse((n) => { if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true } })
    const boat = (name: string, x: number, z: number, ry: number, s: number, y: number, dark = false) => {
      const o = src('harbor.glb', name).clone(true)
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(s)
      if (dark) o.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { const mt = (m.material as THREE.MeshStandardMaterial).clone(); mt.color.multiply(new THREE.Color(0x34323c)); m.material = mt } })
      const w = new THREE.Group(); w.add(o); w.position.set(x, y, z); w.rotation.y = ry
      shade(w); g.add(w)
      return w
    }
    // 어부 고든의 오두막
    {
      const { x, y: z } = PLACES.hut
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, Math.PI * 0.9), ONE)
      const box = buildHouse(b, base, { w: 4, l: 6, floors: 1, brick: false, seed: 77, chimney: true })
      this.boxes.push({ ...box, x, z, rot: Math.PI * 0.9 })
      const rack = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 })
      for (const dx of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2, 0.12), rack); p.position.set(x + 5 + dx, heightAt(x + 5, z + 3) + 1, z + 3); g.add(p) }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3, 0.08, 0.08), rack); bar.position.set(x + 5, heightAt(x + 5, z + 3) + 1.9, z + 3); g.add(bar)
      for (let k = 0; k < 5; k++) b.add('harbor.glb', k % 2 ? 'Prop_Fish_Mackerel' : 'Prop_Fish_Tuna', new THREE.Matrix4().compose(new THREE.Vector3(x + 3.9 + k * 0.55, heightAt(x + 5, z + 3) + 1.4, z + 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, Math.PI / 2)), new THREE.Vector3(0.8, 0.8, 0.8)))
      this.colliders.push({ x: x + 5, z: z + 3, r: 1.6 })
      b.add('harbor.glb', 'Prop_Bucket_Fishes', at(x - 3, z + 3.5, 0.4, 1.2)); b.add('harbor.glb', 'Prop_Barrel', at(x - 3.6, z + 1.8, 0, 1.25)); this.colliders.push({ x: x - 3.4, z: z + 2.6, r: 1 })
      boat('Ship_Small', x + 6, coastZ(x + 6) - 1.5, 0.3, 1.4, heightAt(x + 6, coastZ(x + 6) - 1.5) - 0.2)
      this.colliders.push({ x: x + 6, z: coastZ(x + 6) - 1.5, r: 2.6 })
    }
    // 밀수꾼 야영지: 검은 천막, 모닥불, 보랏빛이 새는 상자
    {
      const { x, y: z } = PLACES.camp
      const tm = new THREE.MeshStandardMaterial({ color: 0x2e2a30, roughness: 0.95, side: THREE.DoubleSide })
      for (const [dx, dz, ry] of [[-7, -5, 0.4], [6, -7, -0.3], [-9, 6, 1.1]]) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3, 4, 1, true), tm)
        t.position.set(x + dx, heightAt(x + dx, z + dz) + 1.5, z + dz); t.rotation.y = ry + Math.PI / 4; t.castShadow = true
        g.add(t); this.colliders.push({ x: x + dx, z: z + dz, r: 2.2 })
      }
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 7), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6010, emissiveIntensity: 2 }))
      fire.position.set(x, heightAt(x, z) + 0.45, z); g.add(fire)
      const fl = new THREE.PointLight(0xff8a40, 4, 10); fl.position.set(x, heightAt(x, z) + 1.4, z); g.add(fl); this.fires.push(fl)
      this.colliders.push({ x, z, r: 0.8 })
      const glow = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, emissive: 0x7a2fd0, emissiveIntensity: 0.8, roughness: 0.8 })
      for (const [dx, dz] of [[4, 4], [5.4, 3], [3, 6]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(1, 0.9, 1), glow); c.position.set(x + dx, heightAt(x + dx, z + dz) + 0.45, z + dz); c.rotation.y = rand(); shade(c); g.add(c); this.colliders.push({ x: x + dx, z: z + dz, r: 0.7 }) }
      b.add('harbor.glb', 'Prop_Barrel', at(x - 3, z + 8, 0, 1.25)); b.add('harbor.glb', 'Prop_Chest_Closed', at(x + 8, z + 1, 2, 1.2))
      this.colliders.push({ x: x - 3, z: z + 8, r: 0.6 }, { x: x + 8, z: z + 1, r: 0.9 })
      boat('Ship_Small', x - 2, coastZ(x - 2) - 1, Math.PI / 2 + 0.3, 1.5, heightAt(x - 2, coastZ(x - 2) - 1) - 0.25, true)
    }
    // 검은 돛 은신처: 절벽으로 둘러싸인 작은 만과 검은 배
    {
      const { x, y: z } = PLACES.cove
      // 북쪽 반원을 절벽으로 막고, 북동쪽(야영지 쪽)에 들어가는 틈을 남겨요
      for (let k = 0; k < 9; k++) {
        const a = Math.PI * 1.0 + (k / 10) * Math.PI * 0.9 // 북쪽 반원 (남쪽은 바다)
        const r = 31 + rand() * 3
        const cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r
        b.add('harbor.glb', `Environment_Cliff${1 + (k % 4)}`, at(cx, cz, rand() * 6, 2.4 + rand() * 0.8, -1.2))
        this.colliders.push({ x: cx, z: cz, r: 6 })
      }
      for (const s of [-1]) {
        const cx = x + s * 35, cz = z + 6
        b.add('harbor.glb', 'Environment_Cliff2', at(cx, cz, rand() * 6, 2.6, -1.2))
        this.colliders.push({ x: cx, z: cz, r: 6 })
      }
      boat('Ship_Large', x - 4, coastZ(x - 4) + 13, Math.PI * 0.45, 1.8, WATER_Y - 0.3, true)
      b.add('harbor.glb', 'Prop_Chest_Gold', at(x + 8, z - 10, 2.6, 1.3)); b.add('harbor.glb', 'Prop_Coins', at(x + 6.5, z - 9, 0, 1.4))
      b.add('harbor.glb', 'Prop_Barrel', at(x - 9, z - 11, 0, 1.3)); b.add('harbor.glb', 'Prop_Barrel', at(x - 10, z - 9.6, 0, 1.2)); b.add('harbor.glb', 'Prop_Cannon', at(x - 6, z - 13, 0.8, 1.5, 0.4))
      this.colliders.push({ x: x + 8, z: z - 10, r: 1.2 }, { x: x - 9.5, z: z - 10.3, r: 1.3 }, { x: x - 6, z: z - 13, r: 1.2 })
      const flagM = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6, 10, 2), new THREE.MeshStandardMaterial({ color: 0x18161c, roughness: 0.9, side: THREE.DoubleSide }))
      flagM.geometry.translate(1.2, 0, 0)
      flagM.position.set(x + 12, heightAt(x + 12, z - 6) + 5.6, z - 6)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a1a }))
      pole.position.set(x + 12, heightAt(x + 12, z - 6) + 3, z - 6)
      g.add(flagM, pole); this.flags.push(flagM)
    }
    g.add(b.build())
    this.group.add(g)
  }

  // ───── 4장 제단, 서쪽 끝 난파선, 바다 위 숨은 섬 ─────
  altarLight!: THREE.PointLight
  private altarGlow: THREE.MeshStandardMaterial[] = []
  private buildSecrets() {
    const g = new THREE.Group()
    const shade = (o: THREE.Object3D) => o.traverse((n) => { if ((n as THREE.Mesh).isMesh) { n.castShadow = true; n.receiveShadow = true } })
    // 고요한 숲의 제단: 둥근 돌바닥, 선돌 여섯, 가면이 새겨진 검은 비석
    {
      const { x, y: z } = PLACES.altar
      const y = heightAt(x, z)
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 0.5, 40), new THREE.MeshStandardMaterial({ color: 0x6a6a62, roughness: 0.95 }))
      floor.position.set(x, y + 0.05, z); floor.receiveShadow = true; g.add(floor)
      const moss = new THREE.Mesh(new THREE.RingGeometry(5.4, 7.1, 40), new THREE.MeshStandardMaterial({ color: 0x4f6a3a, roughness: 1 }))
      moss.rotation.x = -Math.PI / 2; moss.position.set(x, y + 0.31, z); g.add(moss)
      const stoneM = new THREE.MeshStandardMaterial({ color: 0x4a4852, roughness: 0.9 })
      const glyph = new THREE.MeshStandardMaterial({ color: 0x2a2030, emissive: 0x8a4aff, emissiveIntensity: 0, roughness: 0.6 })
      this.altarGlow.push(glyph)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.3
        const sx = x + Math.cos(a) * 6.2, sz = z + Math.sin(a) * 6.2
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6 + (k % 3) * 0.5, 0.6), stoneM)
        st.position.set(sx, y + 1.3, sz); st.rotation.set((k % 2 ? 0.06 : -0.05), -a, (k % 3 - 1) * 0.05); shade(st); g.add(st)
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.05), glyph)
        gl.position.set(sx - Math.cos(a) * 0.32, y + 1.9, sz - Math.sin(a) * 0.32); gl.rotation.y = -a + Math.PI / 2; g.add(gl)
        this.colliders.push({ x: sx, z: sz, r: 0.7 })
      }
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 3.6, 5), new THREE.MeshStandardMaterial({ color: 0x1c1a22, roughness: 0.5, metalness: 0.2 }))
      ob.position.set(x, y + 2.05, z); shade(ob); g.add(ob)
      // 하얀 가면 (캔버스로 그려요)
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160
      const c = cv.getContext('2d')!
      c.fillStyle = '#e8e4dc'; c.beginPath(); c.ellipse(64, 80, 50, 70, 0, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#1a1420'; c.beginPath(); c.ellipse(42, 66, 13, 7, 0.3, 0, Math.PI * 2); c.ellipse(86, 66, 13, 7, -0.3, 0, Math.PI * 2); c.fill()
      c.strokeStyle = '#7a3ad0'; c.lineWidth = 4; c.beginPath(); c.moveTo(64, 18); c.lineTo(64, 50); c.moveTo(46, 118); c.quadraticCurveTo(64, 126, 82, 118); c.stroke()
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
      const mask = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.05), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5 }))
      for (const ry of [0, Math.PI]) { const mm = mask.clone(); mm.position.set(x + Math.sin(ry) * 0.72, y + 2.6, z + Math.cos(ry) * 0.72); mm.rotation.y = ry; g.add(mm) }
      this.colliders.push({ x, z, r: 1.1 })
      const bowlM = new THREE.MeshStandardMaterial({ color: 0x3a3440, roughness: 0.7 })
      for (const k of [0, 1]) {
        const bx = x + (k ? 3 : -3), bz = z + 2.6
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.9, 10), bowlM); bowl.position.set(bx, y + 0.75, bz); g.add(bowl)
        const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 7), glyph); fire.position.set(bx, y + 1.5, bz); g.add(fire)
        this.colliders.push({ x: bx, z: bz, r: 0.6 })
      }
      this.altarLight = new THREE.PointLight(0xa060ff, 0, 22)
      this.altarLight.position.set(x, y + 3.5, z); g.add(this.altarLight)
    }
    // 서쪽 끝 해변: 반쯤 묻힌 오래된 배
    {
      const { x, y: z } = PLACES.wreck
      const o = src('harbor.glb', 'Ship_Small').clone(true)
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1.6)
      o.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { const mt = (m.material as THREE.MeshStandardMaterial).clone(); mt.color.multiply(new THREE.Color(0x8a8078)); m.material = mt } })
      const w = new THREE.Group(); w.add(o); w.position.set(x, heightAt(x, z) - 0.9, z); w.rotation.set(0.12, 2.2, 0.55)
      shade(w); g.add(w)
      this.colliders.push({ x, z, r: 2.8 })
    }
    // 바다 위 작은 섬: 물 밑 징검돌을 밟아야 닿아요
    {
      const top = WATER_Y + 0.62
      const sand = new THREE.MeshStandardMaterial({ color: 0xe0cfa0, roughness: 1 })
      const isle = new THREE.Mesh(new THREE.CylinderGeometry(ISLE.r, ISLE.r + 2.4, 2.4, 28), sand)
      isle.position.set(ISLE.x, top - 1.2, ISLE.z); isle.receiveShadow = true; g.add(isle)
      this.isles.push({ x: ISLE.x, z: ISLE.z, r: ISLE.r, y: top })
      const tree = src('nature.glb', 'CommonTree_3').clone(true)
      tree.position.set(ISLE.x - 1.5, top, ISLE.z - 1); tree.scale.setScalar(0.7); shade(tree); g.add(tree)
      this.colliders.push({ x: ISLE.x - 1.5, z: ISLE.z - 1, r: 0.5 })
      const chest = src('harbor.glb', 'Prop_Chest_Gold').clone(true)
      chest.position.set(ISLE.x + 2, top, ISLE.z + 1.5); chest.rotation.y = -0.6; chest.scale.setScalar(1.1); shade(chest); g.add(chest)
      this.colliders.push({ x: ISLE.x + 2, z: ISLE.z + 1.5, r: 0.8 })
      const stoneM = new THREE.MeshStandardMaterial({ color: 0x4a5a5e, roughness: 0.6 })
      for (const st of isleStones()) {
        const y = WATER_Y + 0.1
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), stoneM)
        m.scale.set(1, 0.28, 1); m.position.set(st.x, y - 0.12, st.z); m.rotation.y = st.x * 7.3; m.receiveShadow = true; g.add(m)
        this.isles.push({ x: st.x, z: st.z, r: 1.25, y })
      }
    }
    this.group.add(g)
  }

  /** 4장: 제단의 보랏빛 */
  setAltar(on: boolean) {
    this.altarLight.intensity = on ? 9 : 0
    for (const m of this.altarGlow) m.emissiveIntensity = on ? 2 : 0
  }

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

  // 내 집(x<-600)은 평평한 방바닥
  groundAt(x: number, z: number) {
    if (x < -600) return 0
    const h = heightAt(x, z)
    if (z > 55) { const d = this.deckAt(x, z); if (d) return Math.max(h, d.y) }
    if (x > 150 && z > 110) { const i = this.isleAt(x, z); if (i) return Math.max(h, i.y) }
    return h
  }

  /** 바다 위 숨은 섬과 징검돌 */
  isles: { x: number; z: number; r: number; y: number }[] = []
  isleAt(x: number, z: number, pad = 0) {
    for (const i of this.isles) if (Math.hypot(x - i.x, z - i.z) < i.r + pad) return i
    return null
  }

  inDungeon(x: number) { return x > 600 }

  dungeonCenter = DUNGEON

  // 충돌과 경계 처리
  resolve(pos: THREE.Vector3, radius = 0.5) {
    if (pos.x < -600) return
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
    // 바다: 잔교 위가 아니면 물가에서 멈춰요 (모래사장은 발목까지 들어갈 수 있어요)
    const allow = Math.abs(pos.x) < 84 && pos.z < 120 ? -0.4 : 1.6
    if (seaD(pos.x, pos.z) > allow && !this.deckAt(pos.x, pos.z, -radius * 0.5) && !this.isleAt(pos.x, pos.z, -radius * 0.3)) {
      // 징검돌이나 섬에서 한 발 헛디디면 가장 가까운 돌 가장자리로 돌아와요
      const near = this.isleAt(pos.x, pos.z, 2.2)
      if (near) {
        const dx = pos.x - near.x, dz = pos.z - near.z, d = Math.hypot(dx, dz) || 1, k = Math.max(0.1, near.r - radius * 0.3 - 0.05)
        pos.x = near.x + (dx / d) * k; pos.z = near.z + (dz / d) * k
        return
      }
      const d = this.deckAt(pos.x, pos.z, 1.6)
      if (d) { pos.x = Math.max(d.x0 + radius, Math.min(d.x1 - radius, pos.x)); pos.z = Math.min(d.z1 - radius, pos.z) }
      else pos.z = coastZ(pos.x) + allow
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
    for (const b of this.bob) { b.obj.position.y = b.y + Math.sin(t * 1.1 + b.ph) * b.amp; b.obj.rotation.z = Math.sin(t * 0.9 + b.ph * 1.7) * b.roll; b.obj.rotation.x = Math.sin(t * 0.7 + b.ph) * b.roll * 0.6 }
    if (this.beam) this.beam.rotation.y += dt * 0.5
    for (const f of this.fires) f.intensity = 5 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.3) * 0.7
    for (const c of this.crates) { const m = c.material as THREE.MeshStandardMaterial; if (m.userData.on) m.emissiveIntensity = 0.7 + Math.sin(t * 4) * 0.45 }
    if (this.sea) { const mp = (this.sea.material as THREE.MeshStandardMaterial).map!; mp.offset.x = t * 0.004; mp.offset.y = Math.sin(t * 0.25) * 0.02 }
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
    for (const r of this.runes) if (r.on) { (r.beam.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 2 + r.pos.x) * 0.08; r.beam.rotation.y += dt * 0.4 }
    if (this.seal) {
      const m = this.seal.material as THREE.MeshBasicMaterial
      m.opacity += ((this.sealOn ? 0.65 + Math.sin(t * 3) * 0.15 : 0) - m.opacity) * Math.min(1, dt * 2)
      this.seal.rotation.z += dt * 0.2
    }
    if (this.exitActive) {
      this.exitPortal.children[0].rotation.z += dt * 2
      this.exitPortal.scale.setScalar(1 + Math.sin(t * 3) * 0.05)
    }
  }
}
