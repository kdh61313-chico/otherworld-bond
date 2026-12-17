import * as THREE from 'three'
import { JOBS, RACES, XP_TABLE, MAX_LEVEL, type JobDef, type RaceDef, type SkillDef } from '../data'
import type { SaveData } from '../save'
import { Avatar, type Anim } from '../char/avatar'
import type { Input } from '../engine/input'
import type { World } from '../world/world'
import type { Effects } from './fx'
import type { Enemy, EnemyManager } from './enemy'

export interface PlayerHost {
  world: World
  fx: Effects
  enemies: EnemyManager
  input: Input
  camera: THREE.PerspectiveCamera
  scene: THREE.Scene
  hitStop(t: number): void
  shake(a: number): void
  toast(msg: string): void
  hint(id: string, msg: string): void
  onDeath(): void
  onRespawn(): void
  canControl(): boolean
}

interface Projectile {
  mesh: THREE.Object3D
  vel: THREE.Vector3
  life: number
  mult: number
  radius: number
  pierce: boolean
  hit: Set<number>
  onHit?: (e: Enemy, p: THREE.Vector3) => void
}

interface Delayed { t: number; fn: () => void }

const tmp = new THREE.Vector3()

export class Player {
  job: JobDef
  race: RaceDef
  avatar: Avatar
  pos: THREE.Vector3
  vy = 0
  yaw = -Math.PI / 2
  camYaw = Math.PI / 2
  camPitch = 0.32
  camDist = 7
  onGround = true
  doubleUsed = false
  gliding = false
  hp = 1
  mp = 1
  ult = 0
  maxHp = 1
  maxMp = 1
  atk = 1
  def = 1
  spd = 7
  dead = false
  private deadT = 0
  private dodgeT = 0
  private dodgeCd = 0
  private dodgeDir = new THREE.Vector3()
  private iframe = 0
  private attackCd = 0
  private combo = 0
  private comboT = 0
  private lockT = 0
  skillCd = [0, 0, 0]
  potionCd = 0
  private swapCd = 0
  guardT = 0
  buffT = 0
  private dash: { dir: THREE.Vector3; t: number; speed: number; mult: number; hit: Set<number> } | null = null
  private projectiles: Projectile[] = []
  private delayed: Delayed[] = []
  private shakeAmt = 0
  moveSpeed = 0
  inCombatT = 0

  constructor(public save: SaveData, private host: PlayerHost) {
    this.job = JOBS[save.job]
    this.race = RACES.find((r) => r.id === save.race) ?? RACES[0]
    this.avatar = new Avatar(save.look, save.race)
    this.avatar.setWeapon(this.weapon)
    host.scene.add(this.avatar.root)
    this.pos = new THREE.Vector3(...save.pos)
    this.recalc(true)
  }

  get weapon() { return this.job.weapons[this.save.weapon] }
  get level() { return this.save.level }
  get ranged() { return this.weapon.kind === 'staff' || this.weapon.kind === 'book' }

  recalc(fill = false) {
    const s = this.job.stats, b = this.race.bonus
    const lv = 1 + (this.save.level - 1) * 0.08
    this.maxHp = Math.round(s.hp * (1 + (b.hp ?? 0)) * lv)
    this.maxMp = Math.round(s.mp * (1 + (b.mp ?? 0)))
    this.atk = s.atk * (1 + (b.atk ?? 0)) * lv
    this.def = s.def * (1 + (b.def ?? 0)) * lv
    this.spd = s.spd * (1 + (b.spd ?? 0))
    if (fill) { this.hp = this.maxHp; this.mp = this.maxMp }
  }

  gainXp(n: number) {
    if (this.save.level >= MAX_LEVEL) return
    this.save.xp += n
    while (this.save.level < MAX_LEVEL && this.save.xp >= XP_TABLE[this.save.level]) {
      this.save.level++
      this.recalc(true)
      this.host.fx.pillar(this.pos, 0xffe08a, 10, 1.2)
      this.host.toast(`레벨 업! Lv.${this.save.level}`)
    }
  }

  // ───── 피해 주고 받기 ─────
  private dealDamage(e: Enemy, mult: number, knock = 1) {
    let dmg = this.atk * this.weapon.power * mult * (0.9 + Math.random() * 0.2)
    const crit = Math.random() < 0.15
    if (crit) dmg *= 1.6
    dmg = Math.round(dmg)
    e.takeDamage(dmg, this.pos, knock)
    const at = e.pos.clone().setY(e.pos.y + 1.6 * e.def.scale)
    this.host.fx.number(at, String(dmg), crit ? 'crit' : 'dmg')
    this.host.hitStop(crit ? 0.07 : 0.035)
    if (crit) this.host.shake(0.12)
    this.ult = Math.min(100, this.ult + dmg * 0.03 * (this.race.id === 'machina' ? 2 : 1))
    if (this.job.resource === '기') this.mp = Math.min(this.maxMp, this.mp + 2)
    this.inCombatT = 5
  }

  hurt(dmg: number, from: THREE.Vector3) {
    if (this.dead) return
    if (this.iframe > 0) {
      this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '회피!', 'info')
      return
    }
    let d = dmg * (100 / (100 + this.def * 4))
    if (this.guardT > 0) d *= 0.3
    if (this.buffT > 0) d *= 0.5
    d = Math.max(1, Math.round(d))
    this.hp -= d
    this.inCombatT = 5
    this.avatar.hitFlash()
    this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), String(d), 'hurt')
    this.host.shake(0.2)
    const push = this.pos.clone().sub(from).setY(0).normalize().multiplyScalar(1.2)
    this.pos.add(push)
    if (this.hp <= 0) {
      this.hp = 0
      this.dead = true
      this.deadT = 3.5
      this.avatar.play('dead', true)
      this.host.onDeath()
    } else if (this.lockT <= 0 && this.dodgeT <= 0) this.act('hit', 0.45)
  }

  respawn(at: THREE.Vector3) {
    this.dead = false
    this.pos.copy(at)
    this.hp = this.maxHp
    this.mp = this.maxMp
    this.avatar.play('idle', true)
    this.iframe = 2
  }

  // 정면 부채꼴 범위의 적 찾기
  private enemiesInArc(range: number, arc: number, center = this.pos) {
    const out: Enemy[] = []
    for (const e of this.host.enemies.enemies) {
      if (e.dead) continue
      tmp.copy(e.pos).sub(center).setY(0)
      const d = tmp.length() - e.radius
      if (d > range) continue
      if (Math.abs(e.pos.y - this.pos.y) > 4 + e.def.scale) continue
      const a = Math.atan2(tmp.x, tmp.z)
      const diff = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw))
      if (d < 0.6 || Math.abs(diff) < arc / 2) out.push(e)
    }
    return out
  }

  private faceTarget(range: number) {
    const e = this.host.enemies.nearest(this.pos, range)
    if (e) this.yaw = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)
    return e
  }

  private forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }

  private chest() { return this.pos.clone().setY(this.pos.y + 1.2) }

  private later(t: number, fn: () => void) { this.delayed.push({ t, fn }) }

  // 동작을 정해진 시간 안에 끝나도록 빠르기를 맞춰 재생하고, 그동안은 다른 동작으로 덮지 않는다
  private animLock = 0
  private act(a: Anim, fit?: number, hold?: number) {
    const d = this.avatar.clipDuration(a)
    const speed = fit ? Math.max(0.6, Math.min(3, d / fit)) : 1
    this.avatar.play(a, true, speed)
    this.animLock = hold ?? (d / speed) * 0.85
  }

  private shoot(color: number, speed: number, mult: number, opts: Partial<Projectile> & { size?: number; range?: number } = {}) {
    const size = opts.size ?? 0.3
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color }))
    const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 1.8, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))
    mesh.add(glow)
    const start = this.chest().addScaledVector(this.forward(), 0.8)
    mesh.position.copy(start)
    const target = this.host.enemies.nearest(this.pos, (opts.range ?? 20) + 2)
    const dir = target ? target.pos.clone().setY(target.pos.y + 1 * target.def.scale).sub(start).normalize() : this.forward()
    this.host.scene.add(mesh)
    this.projectiles.push({ mesh, vel: dir.multiplyScalar(speed), life: (opts.range ?? 20) / speed, mult, radius: size + 0.4, pierce: !!opts.pierce, hit: new Set(), onHit: opts.onHit })
  }

  // ───── 기본 공격 ─────
  private basicAttack() {
    const w = this.weapon
    if (this.ranged) {
      this.faceTarget(w.range + 2)
      this.act('cast', 0.55)
      this.shoot(w.kind === 'staff' ? 0xc89bff : 0xffd27a, 30, 1, { range: w.range, size: w.kind === 'staff' ? 0.3 : 0.2 })
      this.attackCd = w.speed
      this.lockT = 0.2
      return
    }
    this.faceTarget(6)
    this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0
    this.comboT = 0.9
    const last = this.combo === 2
    this.act(this.combo === 0 ? 'attack1' : this.combo === 1 ? 'attack2' : 'attack3', w.speed * (last ? 2.2 : 1.8))
    this.attackCd = w.speed * (last ? 1.3 : 1)
    this.lockT = 0.25
    this.pos.addScaledVector(this.forward(), 0.5)
    this.later(0.1, () => {
      const color = this.job.line === '무협' ? 0x9fd8ff : 0xffffff
      this.host.fx.slash(this.chest().addScaledVector(this.forward(), 0.5), this.yaw, color, w.range * (last ? 1.15 : 1), last ? Math.PI * 1.2 : Math.PI * 0.85, (this.combo - 1) * 0.35)
      for (const e of this.enemiesInArc(w.range, last ? 2.6 : 2)) this.dealDamage(e, last ? 1.5 : 1, last ? 1.5 : 0.6)
    })
  }

  // ───── 스킬 ─────
  private useSkill(i: number) {
    const s: SkillDef = i < 3 ? this.job.skills[i] : this.job.ultimate
    if (i < 3) {
      if (this.skillCd[i] > 0) return
      if (this.mp < s.cost) { this.host.toast(`${this.job.resource}이 부족해요`); return }
      this.mp -= s.cost
      this.skillCd[i] = s.cooldown
    } else {
      if (this.ult < 100) return
      this.ult = 0
    }
    this.host.hint('skill', '궁극기는 공격으로 게이지를 채우면 쓸 수 있어요 (키보드 4 또는 Z)')
    const fx = this.host.fx
    const fwd = () => this.forward()
    switch (s.id) {
      case 'charge':
        this.faceTarget(9)
        this.act('dash', 0.55)
        this.dash = { dir: fwd(), t: 0.28, speed: 26, mult: 1.8, hit: new Set() }
        this.iframe = 0.3
        break
      case 'guard':
        this.guardT = 3
        this.act('block', undefined, 0.8)
        fx.ring(this.pos, 0x8fc8ff, 2.5, 0.5)
        this.host.toast('방패 막기: 3초 동안 피해 감소')
        break
      case 'cleave':
        this.faceTarget(7)
        this.act('uppercut', 0.7)
        this.lockT = 0.5
        this.later(0.3, () => {
          const c = this.pos.clone().addScaledVector(fwd(), 3)
          fx.ring(c, 0xffb36b, 6)
          fx.burst(c.setY(c.y + 0.5), 0xc8a070, 1.5)
          this.host.shake(0.35)
          for (const e of this.enemiesInArc(6.5, 2.4)) this.dealDamage(e, 2.6, 2)
        })
        break
      case 'roar':
        this.act('slam', 0.8)
        this.lockT = 0.6
        this.buffT = 8
        fx.pillar(this.pos, 0xff7a4a, 9)
        this.later(0.25, () => {
          fx.ring(this.pos, 0xff7a4a, 9, 0.6)
          this.host.shake(0.5)
          for (const e of this.enemiesInArc(8.5, Math.PI * 2)) this.dealDamage(e, 4, 3)
        })
        break
      case 'iaido': {
        this.faceTarget(10)
        const start = this.chest()
        this.dash = { dir: fwd(), t: 0.14, speed: 60, mult: 2.2, hit: new Set() }
        this.iframe = 0.25
        this.act('dash', 0.4)
        this.later(0.15, () => fx.beam(start, this.chest(), 0xbfe8ff, 0.12))
        break
      }
      case 'wave':
        this.faceTarget(20)
        this.act('attack3', 0.5)
        this.later(0.08, () => this.shoot(0x9fe0ff, 32, 1.6, { pierce: true, size: 0.45, range: 22 }))
        break
      case 'afterimage':
        this.iframe = 1.1
        this.lockT = 1
        this.act('spin', 1.1)
        for (let k = 0; k < 5; k++) this.later(k * 0.2, () => {
          this.yaw += 1.3
          fx.slash(this.chest(), this.yaw, 0x9fd8ff, 4.5, Math.PI * 1.6, (k % 2) * 0.6)
          for (const e of this.enemiesInArc(4.5, Math.PI * 2)) this.dealDamage(e, 0.8, 0.3)
        })
        break
      case 'swords': {
        const target = (this.faceTarget(16)?.pos ?? this.pos.clone().addScaledVector(fwd(), 8)).clone()
        this.act('cast2', 0.9)
        this.lockT = 0.5
        fx.ring(target, 0x9fe0ff, 8, 1.6)
        for (let k = 0; k < 14; k++) this.later(0.2 + k * 0.09, () => {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 7
          const p = target.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
          p.y = this.host.world.groundAt(p.x, p.z)
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.05), new THREE.MeshBasicMaterial({ color: 0xdff4ff }))
          blade.position.copy(p).setY(p.y + 12)
          fx.temp(blade, 0.25, (kk) => blade.position.setY(p.y + 12 - kk * 11))
          this.later(0.25, () => {
            fx.burst(p.clone().setY(p.y + 0.5), 0x9fe0ff, 0.8, 0.3)
            for (const e of this.host.enemies.enemies) if (!e.dead && e.pos.distanceTo(p) < 2.2 + e.radius) this.dealDamage(e, 1.2, 0.2)
          })
        })
        break
      }
      case 'fireball':
        this.act('cast', 0.6)
        this.lockT = 0.25
        this.shoot(0xff7a2a, 26, 2, {
          size: 0.45, range: 24,
          onHit: (_e, p) => {
            fx.burst(p, 0xff7a2a, 2.5)
            for (const e of this.host.enemies.enemies) if (!e.dead && e.pos.distanceTo(p) < 3.2 + e.radius) this.dealDamage(e, 2, 1.2)
          }
        })
        break
      case 'icespear':
        this.act('cast', 0.6)
        this.lockT = 0.25
        this.shoot(0xaee8ff, 36, 1.8, { pierce: true, size: 0.3, range: 26, onHit: (e) => { e.slow = 3 } })
        break
      case 'chain': {
        this.act('cast2', 0.7)
        this.lockT = 0.3
        let from = this.chest()
        let cur = this.faceTarget(18)
        const done = new Set<number>()
        for (let k = 0; k < 5 && cur; k++) {
          const to = cur.pos.clone().setY(cur.pos.y + 1)
          fx.beam(from, to, 0xd8f0ff, 0.12)
          this.dealDamage(cur, 1.5, 0.2)
          done.add(cur.id)
          from = to
          let next: Enemy | null = null, bd = 9
          for (const e of this.host.enemies.enemies) {
            if (e.dead || done.has(e.id)) continue
            const d = e.pos.distanceTo(cur.pos)
            if (d < bd) { bd = d; next = e }
          }
          cur = next
        }
        if (done.size === 0) fx.beam(from, from.clone().addScaledVector(fwd(), 10), 0xd8f0ff, 0.12)
        break
      }
      case 'meteor': {
        const target = (this.faceTarget(22)?.pos ?? this.pos.clone().addScaledVector(fwd(), 10)).clone()
        target.y = this.host.world.groundAt(target.x, target.z)
        this.act('cast2', 1)
        this.lockT = 0.6
        fx.ring(target, 0xff5a2a, 7.5, 1.1)
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2, 0), new THREE.MeshBasicMaterial({ color: 0xff6a2a }))
        rock.position.copy(target).add(new THREE.Vector3(-10, 30, 0))
        fx.temp(rock, 1, (k) => rock.position.copy(target).add(new THREE.Vector3(-10 * (1 - k), 30 * (1 - k), 0)))
        this.later(1, () => {
          fx.burst(target.clone().setY(target.y + 1), 0xff6a2a, 6, 0.7)
          fx.ring(target, 0xffc06a, 9, 0.6)
          this.host.shake(0.7)
          for (const e of this.host.enemies.enemies) if (!e.dead && e.pos.distanceTo(target) < 7.5 + e.radius) this.dealDamage(e, 6, 2)
        })
        break
      }
    }
  }

  private swapWeapon() {
    if (this.swapCd > 0) return
    this.save.weapon = this.save.weapon === 0 ? 1 : 0
    this.avatar.setWeapon(this.weapon)
    this.swapCd = 0.8
    this.host.toast(`무기 교체: ${this.weapon.name}`)
  }

  usePotion() {
    if (this.potionCd > 0 || this.dead) return
    if (this.save.potions <= 0) { this.host.toast('회복약이 없어요. 광장의 상인에게 받아 오세요'); return }
    if (this.hp >= this.maxHp) return
    this.save.potions--
    const heal = Math.round(this.maxHp * 0.4)
    this.hp = Math.min(this.maxHp, this.hp + heal)
    this.potionCd = 4
    if (this.onGround && !this.dash) this.act('drink', 0.9)
    this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '+' + heal, 'heal')
    this.host.fx.ring(this.pos, 0x7aff9a, 2)
  }

  // ───── 매 프레임 ─────
  update(dt: number) {
    const input = this.host.input
    const world = this.host.world
    const control = this.host.canControl() && !this.dead
    for (const k of [0, 1, 2]) this.skillCd[k] = Math.max(0, this.skillCd[k] - dt)
    this.attackCd -= dt; this.comboT -= dt; this.lockT -= dt; this.dodgeCd -= dt; this.iframe -= dt
    this.potionCd = Math.max(0, this.potionCd - dt); this.swapCd -= dt
    this.guardT -= dt; this.buffT -= dt; this.inCombatT -= dt
    this.mp = Math.min(this.maxMp, this.mp + dt * (this.job.resource === '기' ? 3 : 6))
    if (this.inCombatT <= 0 && !this.dead) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.02 * dt)

    // 지연 효과
    for (let i = this.delayed.length - 1; i >= 0; i--) {
      const d = this.delayed[i]
      d.t -= dt
      if (d.t <= 0) { this.delayed.splice(i, 1); if (!this.dead) d.fn() }
    }

    // 카메라 회전
    this.camYaw -= input.look.x
    this.camPitch = Math.max(-0.25, Math.min(1.2, this.camPitch + input.look.y))
    this.camDist = Math.max(3.5, Math.min(14, this.camDist + input.zoom * 0.8))

    if (this.dead) {
      this.deadT -= dt
      this.avatar.update(dt)
      if (this.deadT <= 0) { this.deadT = Infinity; this.host.onRespawn() }
      this.updateProjectiles(dt)
      this.placeCamera(dt)
      return
    }

    // 입력
    if (control) {
      if (input.consume('attack') && this.attackCd <= 0 && this.dodgeT <= 0) this.basicAttack()
      if (input.consume('skill1')) this.useSkill(0)
      if (input.consume('skill2')) this.useSkill(1)
      if (input.consume('skill3')) this.useSkill(2)
      if (input.consume('ult')) this.useSkill(3)
      if (input.consume('swap')) this.swapWeapon()
      if (input.consume('potion')) this.usePotion()
      if (input.consume('dodge') && this.dodgeCd <= 0) {
        const mv = this.moveDir(input.move.x, input.move.y)
        this.dodgeDir.copy(mv.lengthSq() > 0.01 ? mv.normalize() : this.forward())
        this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z)
        this.dodgeT = 0.35
        this.dodgeCd = 0.65
        this.iframe = 0.32
        this.act('roll', 0.5)
        if (this.race.id === 'yokai') this.host.fx.burst(this.chest(), 0xff9ad0, 1, 0.5)
        this.host.hint('dodge', '회피하는 순간에는 공격을 받지 않아요')
      }
      if (input.consume('jump')) {
        if (this.onGround) { this.vy = 9; this.onGround = false; this.doubleUsed = false; this.act('jump', 0.35) }
        else if (!this.doubleUsed) {
          this.vy = 10
          this.doubleUsed = true
          this.act('djump', 0.55)
          this.host.fx.ring(this.pos, 0xbfefff, 2, 0.35)
          this.host.hint('glide', '경공: 공중에서 점프를 한 번 더! 점프를 계속 누르고 있으면 활공해요')
        }
      }
    }

    // 이동
    const move = control ? this.moveDir(input.move.x, input.move.y) : new THREE.Vector3()
    let speed = this.spd
    if (this.lockT > 0) speed *= 0.3
    if (this.guardT > 0) speed *= 0.6
    this.gliding = !this.onGround && this.doubleUsed && this.vy < 0 && control && input.isHeld('jump')
    if (this.gliding) speed *= 1.25
    if (this.dash) {
      this.dash.t -= dt
      this.pos.addScaledVector(this.dash.dir, this.dash.speed * dt)
      for (const e of this.host.enemies.enemies) {
        if (e.dead || this.dash.hit.has(e.id)) continue
        if (e.pos.distanceTo(this.pos) < 2.2 + e.radius) { this.dash.hit.add(e.id); this.dealDamage(e, this.dash.mult, 1.5) }
      }
      if (this.dash.t <= 0) {
        this.host.fx.slash(this.chest(), this.yaw, this.job.line === '무협' ? 0x9fd8ff : 0xffd08a, 3)
        this.dash = null
      }
    } else if (this.dodgeT > 0) {
      this.dodgeT -= dt
      this.pos.addScaledVector(this.dodgeDir, 15 * dt)
    } else if (move.lengthSq() > 0.001) {
      this.pos.addScaledVector(move, speed * dt)
      if (this.lockT <= 0) {
        const target = Math.atan2(move.x, move.z)
        const diff = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw))
        this.yaw += diff * Math.min(1, dt * 14)
      }
    }
    this.moveSpeed = move.length() * speed

    // 중력과 땅
    const gravity = this.gliding ? 10 : 26
    this.vy -= gravity * dt
    if (this.gliding) this.vy = Math.max(this.vy, this.race.id === 'elf' ? -1.2 : -2.2)
    this.pos.y += this.vy * dt
    world.resolve(this.pos, 0.45)
    const ground = world.groundAt(this.pos.x, this.pos.z)
    if (this.pos.y <= ground) {
      this.pos.y = ground
      if (!this.onGround && this.vy < -14) this.host.fx.ring(this.pos, 0xffffff, 1.6, 0.3)
      if (!this.onGround && this.vy < -6 && this.animLock <= 0) this.act('land', 0.35, 0.2)
      this.vy = 0
      this.onGround = true
      this.doubleUsed = false
    } else if (this.pos.y > ground + 0.3) this.onGround = false

    // 애니메이션
    this.animLock -= dt
    const moving = this.moveSpeed > 0.5
    if (this.dodgeT > 0 || this.dash) { /* 구르기, 돌진 동작 유지 */ }
    else if (this.animLock > 0 && !(moving && this.lockT <= 0 && this.avatar.anim !== 'hit')) { /* 동작 끝날 때까지 유지 */ }
    else if (this.gliding) this.avatar.play('glide')
    else if (!this.onGround) { if (this.animLock <= 0) this.avatar.play('fall') }
    else if (moving) {
      const sprint = this.moveSpeed > 6
      this.avatar.play(sprint ? 'sprint' : 'run')
      this.avatar.setLoopSpeed(sprint ? this.moveSpeed / 7 : Math.max(0.6, this.moveSpeed / 4.2))
      this.animLock = 0
    } else this.avatar.play(this.inCombatT > 0 ? 'combat' : 'idle')
    this.avatar.root.position.copy(this.pos)
    this.avatar.root.rotation.y = this.yaw
    this.avatar.update(dt)

    this.updateProjectiles(dt)
    this.placeCamera(dt)
  }

  private moveDir(mx: number, my: number) {
    const f = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw))
    const r = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw))
    return f.multiplyScalar(my).addScaledVector(r, mx)
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      p.life -= dt
      p.mesh.position.addScaledVector(p.vel, dt)
      let gone = p.life <= 0 || p.mesh.position.y < this.host.world.groundAt(p.mesh.position.x, p.mesh.position.z)
      if (!gone) {
        for (const e of this.host.enemies.enemies) {
          if (e.dead || p.hit.has(e.id)) continue
          tmp.copy(e.pos).setY(e.pos.y + 1 * e.def.scale)
          if (tmp.distanceTo(p.mesh.position) < p.radius + e.radius * 1.2) {
            p.hit.add(e.id)
            if (p.onHit) p.onHit(e, p.mesh.position.clone())
            if (!p.onHit || p.pierce) this.dealDamage(e, p.mult, 0.5)
            this.host.fx.burst(p.mesh.position, (p.mesh as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.getHex(), 0.6, 0.25)
            if (!p.pierce) { gone = true; break }
          }
        }
      }
      if (gone) {
        p.mesh.removeFromParent()
        p.mesh.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } })
        this.projectiles.splice(i, 1)
      }
    }
  }

  addShake(a: number) { this.shakeAmt = Math.max(this.shakeAmt, a) }

  placeCamera(dt: number) {
    const cam = this.host.camera
    const target = this.pos.clone().setY(this.pos.y + this.avatar.height * 0.85)
    const off = new THREE.Vector3(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch)
    ).multiplyScalar(this.camDist)
    const desired = target.clone().add(off)
    const world = this.host.world
    if (world.inDungeon(this.pos.x)) {
      // 굴 벽 안으로 카메라가 들어가지 않게
      const c = world.dungeonCenter
      const dx = desired.x - c.x, dz = desired.z - c.z, d = Math.hypot(dx, dz)
      const max = c.r - 5
      if (d > max) { desired.x = c.x + (dx / d) * max; desired.z = c.z + (dz / d) * max }
    }
    const g = world.groundAt(desired.x, desired.z) + 0.6
    if (desired.y < g) desired.y = g
    cam.position.lerp(desired, Math.min(1, dt * 14))
    if (cam.position.distanceTo(desired) > 20) cam.position.copy(desired)
    if (this.shakeAmt > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt
      cam.position.y += (Math.random() - 0.5) * this.shakeAmt
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5)
    }
    cam.lookAt(target)
  }

  // 네트워크로 보낼 애니메이션 이름
  get animName() { return this.avatar.anim }
}
