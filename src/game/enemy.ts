import * as THREE from 'three'
import { toon, addOutline } from '../engine/renderer'
import { ENEMIES, type EnemyDef, type EnemyKind } from '../data'
import type { World } from '../world/world'
import type { Effects } from './fx'

export interface EnemyHost {
  world: World
  fx: Effects
  playerPos: THREE.Vector3
  playerAlive(): boolean
  hurtPlayer(dmg: number, from: THREE.Vector3): void
  onKill(e: Enemy): void
  shake(amount: number): void
}

type Shape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'sector'; x: number; z: number; r: number; yaw: number; arc: number }
  | { kind: 'rect'; x: number; z: number; yaw: number; len: number; w: number }

interface Attack { name: string; windup: number; shapes: Shape[]; dmg: number; decals: THREE.Mesh[]; t: number }

function part(geo: THREE.BufferGeometry, color: number, outline = 0.05, emissive = 0) {
  const m = new THREE.Mesh(geo, toon(color, emissive ? { emissive } : {}))
  m.castShadow = true
  if (outline) addOutline(m, outline)
  return m
}

function buildModel(kind: EnemyKind) {
  const g = new THREE.Group()
  const legs: THREE.Object3D[] = []
  if (kind === 'wolf' || kind === 'boss') {
    const boss = kind === 'boss'
    const fur = boss ? 0x4b4f58 : 0x7d7a74
    const body = part(new THREE.CapsuleGeometry(0.32, 0.8, 4, 10), fur)
    body.rotation.x = Math.PI / 2
    body.position.y = 0.75
    const head = new THREE.Group()
    head.position.set(0, 0.95, 0.65)
    const skull = part(new THREE.BoxGeometry(0.42, 0.36, 0.4), fur)
    const snout = part(new THREE.BoxGeometry(0.24, 0.2, 0.3), boss ? 0x2e3138 : 0x9a968e)
    snout.position.set(0, -0.06, 0.3)
    head.add(skull, snout)
    for (const sx of [-1, 1]) {
      const ear = part(new THREE.ConeGeometry(0.08, 0.2, 4), fur)
      ear.position.set(sx * 0.13, 0.25, -0.05)
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: boss ? 0xff4a2a : 0xd9a0ff }))
      eye.position.set(sx * 0.12, 0.05, 0.21)
      head.add(ear, eye)
    }
    g.add(body, head)
    for (const [x, z] of [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]]) {
      const leg = new THREE.Group()
      leg.position.set(x, 0.6, z)
      const l = part(new THREE.CylinderGeometry(0.07, 0.06, 0.6, 6), fur)
      l.position.y = -0.3
      leg.add(l)
      g.add(leg)
      legs.push(leg)
    }
    const tail = part(new THREE.ConeGeometry(0.1, 0.5, 6), fur)
    tail.position.set(0, 0.85, -0.7)
    tail.rotation.x = -2.2
    g.add(tail)
    if (boss) {
      // 철갑 판
      for (let i = 0; i < 4; i++) {
        const plate = part(new THREE.BoxGeometry(0.75, 0.12, 0.38), 0x8c939e, 0.04)
        plate.position.set(0, 1.08 - Math.abs(i - 1.5) * 0.04, 0.35 - i * 0.28)
        plate.rotation.x = 0.15
        g.add(plate)
      }
      for (const sx of [-1, 1]) {
        const horn = part(new THREE.ConeGeometry(0.06, 0.4, 6), 0xe0d6c0)
        horn.position.set(sx * 0.15, 0.25, 0.05)
        horn.rotation.set(-0.8, 0, -sx * 0.4)
        head.add(horn)
      }
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshToonMaterial({ color: 0xc07aff, emissive: 0x7a2fd0 }))
      crystal.position.set(0, 1.35, -0.1)
      crystal.scale.y = 1.8
      g.add(crystal)
    }
  } else {
    // 변이체: 결정이 돋아난 덩어리
    const body = part(new THREE.IcosahedronGeometry(0.6, 1), 0x5b3d7a)
    body.position.y = 1.1
    body.scale.set(1, 1.2, 0.9)
    g.add(body)
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshToonMaterial({ color: 0xd08aff, emissive: 0x8a3fe0 }))
      const a = (i / 6) * Math.PI * 2
      sp.position.set(Math.cos(a) * 0.45, 1.5 + (i % 2) * 0.15, Math.sin(a) * 0.35 - 0.1)
      sp.scale.y = 2.2
      sp.rotation.z = Math.cos(a) * 0.6
      g.add(sp)
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }))
    eye.position.set(0, 1.3, 0.52)
    g.add(eye)
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group()
      arm.position.set(sx * 0.55, 1.3, 0.1)
      const a = part(new THREE.CapsuleGeometry(0.1, 0.6, 4, 6), 0x4a2f66)
      a.position.y = -0.35
      const claw = part(new THREE.ConeGeometry(0.12, 0.35, 5), 0xe0c0ff)
      claw.position.y = -0.8
      claw.rotation.x = Math.PI
      arm.add(a, claw)
      g.add(arm)
      legs.push(arm)
    }
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group()
      leg.position.set(sx * 0.25, 0.6, 0)
      const l = part(new THREE.CylinderGeometry(0.12, 0.09, 0.6, 6), 0x3e2856)
      l.position.y = -0.3
      leg.add(l)
      g.add(leg)
      legs.push(leg)
    }
  }
  return { g, legs }
}

const telegraphMat = () => new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })

export class Enemy {
  def: EnemyDef
  root = new THREE.Group()
  private model: THREE.Group
  private legs: THREE.Object3D[]
  hp: number
  maxHp: number
  pos: THREE.Vector3
  home: THREE.Vector3
  yaw = 0
  state: 'idle' | 'chase' | 'windup' | 'recover' | 'charge' | 'dead' | 'roar' = 'idle'
  private timer = 0
  private wanderTarget = new THREE.Vector3()
  private attack: Attack | null = null
  private phase = 0
  private flash = 0
  private bar: THREE.Group
  private barFill: THREE.Mesh
  slow = 0
  dead = false
  removeT = 0
  phase2 = false
  private chargeDir = new THREE.Vector3()
  private chargeHit = false
  private mats: THREE.MeshToonMaterial[] = []
  knock = new THREE.Vector3()
  id: number
  static nextId = 1

  constructor(kind: EnemyKind, pos: THREE.Vector3, private host: EnemyHost, level = 1) {
    this.id = Enemy.nextId++
    this.def = ENEMIES[kind]
    this.maxHp = this.hp = Math.round(this.def.hp * (1 + (level - 1) * 0.15))
    this.pos = pos.clone()
    this.home = pos.clone()
    const { g, legs } = buildModel(kind)
    this.model = g
    this.legs = legs
    g.scale.setScalar(this.def.scale)
    this.root.add(g)
    g.traverse((o) => { const m = (o as THREE.Mesh).material; if (m instanceof THREE.MeshToonMaterial && m.emissive.getHex() === 0) this.mats.push(m) })
    // 머리 위 체력바
    this.bar = new THREE.Group()
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.12), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthTest: false }))
    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xe2483b, depthTest: false }))
    this.barFill.position.z = 0.001
    bg.renderOrder = this.barFill.renderOrder = 10
    this.bar.add(bg, this.barFill)
    this.bar.position.y = 1.9 * this.def.scale
    this.bar.visible = false
    if (kind !== 'boss') this.root.add(this.bar)
    this.root.position.copy(this.pos)
    host.world.group.parent?.add(this.root)
    this.wanderTarget.copy(this.home)
  }

  get radius() { return 0.6 * this.def.scale }
  get alive() { return !this.dead }

  takeDamage(dmg: number, from: THREE.Vector3, knock = 1) {
    if (this.dead) return
    this.hp -= dmg
    this.flash = 0.12
    this.bar.visible = true
    if (this.def.kind !== 'boss') {
      const d = this.pos.clone().sub(from).setY(0).normalize().multiplyScalar(4 * knock)
      this.knock.add(d)
    }
    if (this.state === 'idle') this.state = 'chase'
    if (this.hp <= 0) this.die()
    else if (this.def.kind === 'boss' && !this.phase2 && this.hp < this.maxHp / 2) {
      this.phase2 = true
      this.clearAttack()
      this.state = 'roar'
      this.timer = 1.6
      this.host.fx.ring(this.pos, 0xff5a3a, 14, 0.8)
      this.host.shake(0.6)
    }
  }

  private die() {
    this.dead = true
    this.state = 'dead'
    this.clearAttack()
    this.removeT = 1.2
    this.bar.visible = false
    this.host.fx.burst(this.pos.clone().setY(this.pos.y + 1), this.def.kind === 'wolf' ? 0xd9a0ff : 0xc07aff, 1.6 * this.def.scale)
    this.host.onKill(this)
  }

  private clearAttack() {
    if (this.attack) for (const d of this.attack.decals) { d.removeFromParent(); d.geometry.dispose() }
    this.attack = null
  }

  private startAttack(name: string, windup: number, dmg: number, shapes: Shape[]) {
    const decals: THREE.Mesh[] = []
    for (const s of shapes) {
      let geo: THREE.BufferGeometry
      if (s.kind === 'circle') geo = new THREE.CircleGeometry(s.r, 32)
      else if (s.kind === 'sector') geo = new THREE.CircleGeometry(s.r, 24, s.yaw - Math.PI / 2 - s.arc / 2, s.arc)
      else { geo = new THREE.PlaneGeometry(s.w, s.len); geo.translate(0, s.len / 2, 0) }
      const m = new THREE.Mesh(geo, telegraphMat())
      m.rotation.order = 'YXZ'
      if (s.kind === 'rect') m.rotation.set(-Math.PI / 2, s.yaw + Math.PI, 0)
      else m.rotation.set(-Math.PI / 2, 0, 0)
      m.position.set(s.x, this.host.world.groundAt(s.x, s.z) + 0.08, s.z)
      m.renderOrder = 2
      this.host.world.group.parent?.add(m)
      decals.push(m)
    }
    this.attack = { name, windup, shapes, dmg, decals, t: 0 }
    this.state = 'windup'
  }

  private inShape(s: Shape, p: THREE.Vector3) {
    const dx = p.x - s.x, dz = p.z - s.z
    if (s.kind === 'circle') return dx * dx + dz * dz < s.r * s.r
    if (s.kind === 'sector') {
      if (dx * dx + dz * dz > s.r * s.r) return false
      const a = Math.atan2(dx, dz)
      let diff = a - s.yaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      return Math.abs(diff) < s.arc / 2
    }
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw)
    const along = dx * fx + dz * fz
    const side = Math.abs(dx * fz - dz * fx)
    return along > 0 && along < s.len && side < s.w / 2
  }

  private chooseAttack(dist: number) {
    const p = this.host.playerPos
    const yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z)
    this.yaw = yaw
    const k = this.def.kind
    const atk = this.def.atk
    if (k === 'wolf') return this.startAttack('bite', 0.55, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.4 }])
    if (k === 'mutant') return this.startAttack('smash', 0.8, atk, [{ kind: 'circle', x: this.pos.x + Math.sin(yaw) * 1.6, z: this.pos.z + Math.cos(yaw) * 1.6, r: 2.4 }])
    // 보스
    const speedUp = this.phase2 ? 0.8 : 1
    const r = Math.random()
    if (this.phase2 && r < 0.3) {
      const shapes: Shape[] = []
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 7
        shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 3 })
      }
      return this.startAttack('rocks', 1.3 * speedUp, atk * 1.2, shapes)
    }
    if (dist > 9 || r < 0.25) return this.startAttack('charge', 1.0 * speedUp, atk * 1.3, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 24, w: 4.5 }])
    if (r < 0.6) return this.startAttack('swipe', 0.8 * speedUp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 7.5, yaw, arc: 1.9 }])
    return this.startAttack('slam', 1.15 * speedUp, atk * 1.4, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 8.5 }])
  }

  private resolveAttack() {
    const a = this.attack!
    const p = this.host.playerPos
    if (a.name === 'charge') {
      this.state = 'charge'
      this.timer = 0.5
      this.chargeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      this.chargeHit = false
      this.clearAttack()
      return
    }
    let hit = false
    for (const s of a.shapes) if (this.inShape(s, p)) hit = true
    if (hit && this.host.playerAlive()) this.host.hurtPlayer(a.dmg, this.pos)
    const big = this.def.kind === 'boss'
    for (const s of a.shapes) {
      const c = new THREE.Vector3(s.x, this.host.world.groundAt(s.x, s.z), s.z)
      if (s.kind === 'circle') { this.host.fx.ring(c, big ? 0xffa060 : 0xd9a0ff, s.r * 1.1); if (big) this.host.fx.burst(c.setY(c.y + 0.5), 0xb09070, 1.5) }
      else this.host.fx.slash(c.setY(c.y + 1), this.yaw, 0xff8a6a, s.kind === 'sector' ? s.r : 3)
    }
    if (big) this.host.shake(a.name === 'slam' || a.name === 'rocks' ? 0.5 : 0.25)
    this.clearAttack()
    this.state = 'recover'
    this.timer = big ? (this.phase2 ? 0.7 : 1.1) : 0.8
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    this.phase += dt
    if (this.flash > 0) {
      this.flash -= dt
      const on = this.flash > 0 ? 1 : 0
      for (const m of this.mats) m.emissive.setRGB(on, on * 0.9, on * 0.9)
    }
    if (this.dead) {
      this.removeT -= dt
      this.model.scale.setScalar(this.def.scale * Math.max(0.01, this.removeT / 1.2))
      this.model.rotation.z = (1 - this.removeT / 1.2) * 1.2
      return
    }
    const host = this.host
    const p = host.playerPos
    const toP = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z)
    const dist = toP.length()
    const sameZone = host.world.inDungeon(p.x) === host.world.inDungeon(this.pos.x)
    const aggro = this.def.kind === 'boss' ? 40 : 15
    let moveSpeed = 0
    const slowMul = this.slow > 0 ? 0.5 : 1
    this.slow = Math.max(0, this.slow - dt)

    switch (this.state) {
      case 'idle': {
        this.timer -= dt
        if (this.timer <= 0) {
          this.timer = 2 + Math.random() * 3
          this.wanderTarget.set(this.home.x + (Math.random() - 0.5) * 12, 0, this.home.z + (Math.random() - 0.5) * 12)
        }
        const d = this.wanderTarget.clone().sub(this.pos).setY(0)
        if (d.length() > 0.5 && this.def.kind !== 'boss') {
          d.normalize()
          this.pos.addScaledVector(d, this.def.speed * 0.3 * dt)
          this.yaw = Math.atan2(d.x, d.z)
          moveSpeed = this.def.speed * 0.3
        }
        if (sameZone && host.playerAlive() && dist < aggro) this.state = 'chase'
        break
      }
      case 'chase': {
        const fromHome = this.pos.distanceTo(this.home)
        if (!host.playerAlive() || !sameZone || (fromHome > 40 && this.def.kind !== 'boss')) {
          this.state = 'idle'
          this.hp = this.maxHp
          this.wanderTarget.copy(this.home)
          break
        }
        if (dist < this.def.range + (this.def.kind === 'boss' ? 2.5 : 0.5) || (this.def.kind === 'boss' && dist > 12 && Math.random() < dt * 0.8)) {
          this.chooseAttack(dist)
          break
        }
        toP.normalize()
        this.yaw = Math.atan2(toP.x, toP.z)
        this.pos.addScaledVector(toP, this.def.speed * slowMul * dt)
        moveSpeed = this.def.speed
        break
      }
      case 'windup': {
        const a = this.attack!
        a.t += dt
        const k = Math.min(1, a.t / a.windup)
        for (const d of a.decals) (d.material as THREE.MeshBasicMaterial).opacity = 0.15 + k * 0.35
        this.model.position.z = -k * 0.3
        if (k >= 1) { this.model.position.z = 0; this.resolveAttack() }
        break
      }
      case 'charge': {
        this.timer -= dt
        this.pos.addScaledVector(this.chargeDir, 46 * dt)
        moveSpeed = 20
        if (!this.chargeHit && this.pos.distanceTo(p) < 3.5 && host.playerAlive()) {
          this.chargeHit = true
          host.hurtPlayer(this.def.atk * 1.3, this.pos)
        }
        if (this.timer <= 0) { this.state = 'recover'; this.timer = 1; host.shake(0.3) }
        break
      }
      case 'recover':
        this.timer -= dt
        if (this.timer <= 0) this.state = 'chase'
        break
      case 'roar':
        this.timer -= dt
        this.model.position.y = Math.sin(this.timer * 30) * 0.05
        if (this.timer <= 0) { this.model.position.y = 0; this.state = 'chase' }
        break
    }
    // 밀려남
    if (this.knock.lengthSq() > 0.01) {
      this.pos.addScaledVector(this.knock, dt)
      this.knock.multiplyScalar(Math.max(0, 1 - dt * 8))
    }
    host.world.resolve(this.pos, this.radius)
    this.pos.y = host.world.groundAt(this.pos.x, this.pos.z)
    this.root.position.copy(this.pos)
    const cur = this.root.rotation.y
    let diff = this.yaw - cur
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    this.root.rotation.y = cur + diff * Math.min(1, dt * 10)
    // 다리 움직임
    const sw = moveSpeed > 0 ? Math.sin(t * (6 + moveSpeed)) * 0.6 : 0
    this.legs.forEach((l, i) => (l.rotation.x = (i % 2 === 0 ? sw : -sw)))
    if (this.bar.visible) {
      this.bar.lookAt(camera.position)
      const k = Math.max(0, this.hp / this.maxHp)
      this.barFill.scale.x = k
      this.barFill.position.x = -(1 - k) * 0.58
    }
  }

  dispose() {
    this.clearAttack()
    this.root.removeFromParent()
  }
}

interface Spawn { kind: EnemyKind; pos: THREE.Vector3; enemy: Enemy | null; timer: number; respawn: boolean; level: number }

export class EnemyManager {
  enemies: Enemy[] = []
  private spawns: Spawn[] = []

  constructor(private host: EnemyHost) {}

  addSpawn(kind: EnemyKind, x: number, z: number, respawn = true, level = 1) {
    const s: Spawn = { kind, pos: new THREE.Vector3(x, 0, z), enemy: null, timer: 0, respawn, level }
    this.spawns.push(s)
    return s
  }

  removeSpawnsOf(kind: EnemyKind) {
    for (const s of this.spawns) if (s.kind === kind) { s.enemy?.dispose(); s.enemy = null }
    this.spawns = this.spawns.filter((s) => s.kind !== kind)
    this.enemies = this.enemies.filter((e) => e.def.kind !== kind)
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    for (const s of this.spawns) {
      if (!s.enemy) {
        s.timer -= dt
        if (s.timer <= 0) {
          s.pos.y = this.host.world.groundAt(s.pos.x, s.pos.z)
          s.enemy = new Enemy(s.kind, s.pos, this.host, s.level)
          this.enemies.push(s.enemy)
        }
      } else if (s.enemy.dead && s.enemy.removeT <= 0) {
        s.enemy.dispose()
        this.enemies.splice(this.enemies.indexOf(s.enemy), 1)
        s.enemy = null
        s.timer = s.respawn ? 18 : Infinity
      }
    }
    for (const e of this.enemies) e.update(dt, t, camera)
  }

  boss() { return this.enemies.find((e) => e.def.kind === 'boss' && !e.dead) ?? null }

  nearest(p: THREE.Vector3, maxDist: number) {
    let best: Enemy | null = null, bd = maxDist
    for (const e of this.enemies) {
      if (e.dead) continue
      const d = e.pos.distanceTo(p)
      if (d < bd) { bd = d; best = e }
    }
    return best
  }
}
