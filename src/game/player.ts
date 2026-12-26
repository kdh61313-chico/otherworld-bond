import { enhBonus, enhOf } from './extras'
import * as THREE from 'three'
import { WATER_Y } from '../world/terrain'
import { JOBS, RACES, XP_TABLE, MAX_LEVEL, RANGED_KINDS, type JobDef, type RaceDef, type SkillDef } from '../data'
import type { SaveData } from '../save'
import { ITEMS, ensureInventory, type ItemDef } from '../items'
import { extraMods, awkNeed } from '../content'
import { adv2Of, ultPower } from '../classes'
import { totalMods, STAT_PER_LEVEL, SKILL_PER_LEVEL, type TotalMods } from '../progress'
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
  isNight?(): boolean
  perfectDodge?(from: THREE.Vector3): void
  chain?(n: number, broke?: boolean): void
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
  color: number
}
type Shape = 'orb' | 'arrow' | 'bolt' | 'talisman' | 'wave' | 'fist'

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
  critRate = 0.15
  mods!: TotalMods
  ride: { speed: number; height: number } | null = null // 탈것을 탄 동안
  boat: THREE.Object3D | null = null // 직접 모는 조각배
  private boatV = 0
  emote: Anim | null = null // 감정 표현 (/앉기, /환호 …)
  emoteT = 0
  private skillWin = 0
  private overloadT = 0
  private counterCd = 0
  atkSpeed = 1
  dead = false
  private deadT = 0
  private dodgeT = 0
  private dodgeCd = 0
  private dodgeDir = new THREE.Vector3()
  private iframe = 0
  private perfectCd = 0
  private attackCd = 0
  private combo = 0
  // 연격: 끊기지 않고 때린 횟수 (맞으면 끊겨요). 많을수록 피해가 조금씩 올라요
  chainN = 0
  private chainT = 0
  // 완벽 회피 직후 첫 공격은 반드시 치명타 반격
  private riposteT = 0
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
  private shakeT = 0
  private camPos: THREE.Vector3 | null = null
  private camLook = new THREE.Vector3()
  private push = new THREE.Vector3() // 밀려나거나 앞으로 내딛는 속도 (순간이동 대신)
  private counterT = 0
  private zones: { pos: THREE.Vector3; t: number; r: number; kind: 'trap' | 'heal'; obj: THREE.Object3D; tick: number }[] = []
  moveSpeed = 0
  inCombatT = 0

  constructor(public save: SaveData, private host: PlayerHost) {
    ensureInventory(save)
    this.job = JOBS[save.job]
    this.race = RACES.find((r) => r.id === save.race) ?? RACES[0]
    this.avatar = new Avatar(save.look, save.race)
    this.avatar.setWeapon(this.weapon, this.lookOf(save.weapon))
    host.scene.add(this.avatar.root)
    this.pos = new THREE.Vector3(...save.pos)
    this.recalc(true)
  }

  get weapon() { return this.job.weapons[this.item?.slot ?? 0] }
  private lookOf(i: number) { return ITEMS[this.save.equip[i]]?.look ?? 0 }
  get item(): ItemDef | undefined { return ITEMS[this.save.equip[this.save.weapon]] }
  // 무기를 바꿔 끼면 모양과 능력치를 다시 맞춘다
  refreshWeapon() { this.avatar.setWeapon(this.weapon, this.lookOf(this.save.weapon)); this.recalc() }
  get level() { return this.save.level }
  get ranged() { return RANGED_KINDS.includes(this.weapon.kind) }

  recalc(fill = false) {
    const s = this.job.stats, b = this.race.bonus
    const lv = 1 + (this.save.level - 1) * 0.08
    const it = this.item
    const m = this.mods = totalMods(this.job.id, this.race.id, this.save.learned ?? [], this.save.stats ?? { str: 0, vit: 0, agi: 0, spi: 0 }, adv2Of(this.save.adv2) ? [{ ...adv2Of(this.save.adv2)!.mods, advCore: adv2Of(this.save.adv2)!.core }] : [])
    const x = extraMods(this.save)
    m.atk += x.atk; m.hp += x.hp; m.def += x.def; m.crit += x.crit; m.aspd += x.spd; m.regen += x.regen; m.mp += x.mp
    const hpFrac = this.maxHp > 1 ? this.hp / this.maxHp : 1
    this.maxHp = Math.round(s.hp * (1 + (b.hp ?? 0)) * lv * (1 + ((it?.hp ?? 0) + m.hp) / 100))
    this.maxMp = Math.round(s.mp * (1 + (b.mp ?? 0)) * (1 + m.mp / 100))
    const eb = enhBonus(enhOf(this.save, it?.id))
    this.atk = s.atk * (1 + (b.atk ?? 0)) * lv * (1 + ((it?.atk ?? 0) + m.atk + eb.atk) / 100)
    this.critRate = 0.15 + ((it?.crit ?? 0) + m.crit + eb.crit) / 100
    this.atkSpeed = 1 + ((it?.spd ?? 0) + m.aspd) / 100
    this.def = s.def * (1 + (b.def ?? 0)) * lv * (1 + m.def / 100)
    this.spd = s.spd * (1 + (b.spd ?? 0)) * (1 + m.move / 100)
    if (fill) { this.hp = this.maxHp; this.mp = this.maxMp }
    else this.hp = Math.min(this.maxHp, Math.max(1, hpFrac * this.maxHp))
  }

  gainXp(n: number) {
    if (this.save.level >= MAX_LEVEL) {
      // 각성: 최고 레벨 뒤 경험치
      const a = (this.save.awk ??= { lv: 0, xp: 0, pts: 0, a: { atk: 0, hp: 0, crit: 0, def: 0 } })
      a.xp += n
      while (a.xp >= awkNeed(a.lv)) {
        a.xp -= awkNeed(a.lv); a.lv++; a.pts++
        this.host.fx.pillar(this.pos, 0xb98cff, 7, 1.0, 0.4)
        this.host.toast(`각성 ${a.lv}단계! 능력치 창에서 각성 점수 1점을 쓸 수 있어요`)
      }
      return
    }
    this.save.xp += n
    while (this.save.level < MAX_LEVEL && this.save.xp >= XP_TABLE[this.save.level]) {
      this.save.level++
      this.save.statPts = (this.save.statPts ?? 0) + STAT_PER_LEVEL
      this.save.skillPts = (this.save.skillPts ?? 0) + SKILL_PER_LEVEL
      this.recalc(true)
      this.host.fx.pillar(this.pos, 0xffe08a, 6, 1.0, 0.35)
      this.host.toast(`레벨 업! Lv.${this.save.level} · 능력치 +${STAT_PER_LEVEL}, 스킬 포인트 +${SKILL_PER_LEVEL}`)
    }
  }

  // ───── 피해 주고 받기 ─────
  private dealDamage(e: Enemy, mult: number, knock = 1) {
    let dmg = this.atk * this.weapon.power * mult * (0.9 + Math.random() * 0.2)
    const riposte = this.riposteT > 0
    const crit = riposte || Math.random() < this.critRate
    if (crit) dmg *= 1.6
    if (riposte) { dmg *= 1.5; this.riposteT = Math.min(this.riposteT, 0.15); this.host.fx.number(e.pos.clone().setY(e.pos.y + 2.4 * e.def.scale), '반격!', 'crit'); this.host.hitStop(0.12) }
    this.chainN++; this.chainT = 3.2
    dmg *= 1 + Math.min(0.3, this.chainN * 0.01)
    this.host.chain?.(this.chainN)
    const m = this.mods
    if (this.skillWin > 0) dmg *= 1 + m.skillDmg / 100
    if (m.cores.has('execute') && e.hp < e.maxHp * 0.3) dmg *= 1.6
    const uq = this.item?.uniq
    if (uq === 'execute' && e.hp < e.maxHp * 0.3) dmg *= 1.25
    if (uq === 'giant' && (e.rank !== 'normal' || e.def.kind === 'boss')) dmg *= 1.2
    if (m.cores.has('bloodRage') && this.hp < this.maxHp / 2) dmg *= 1.25
    if (this.lastStandT > 0) dmg *= 1.5
    if (this.ultBoostT > 0) dmg *= ultPower(this.save.adv1, this.save.adv2)
    if (this.skillWin <= 0 && this.focusNext) { dmg *= 3; this.focusNext = false }
    if (this.elixirT > 0) dmg *= 1.3
    if (this.skillWin > 0 && this.absorbT > 0) { dmg *= 1.5; this.absorbT = 0 }
    if (this.skillWin > 0 && m.cores.has('runeWuxing')) dmg *= 1.2
    if (this.skillWin <= 0 && this.arcaneHits > 0) { dmg *= 1.4; this.arcaneHits-- }
    if (m.cores.has('starWuxing') && this.host.isNight?.()) dmg *= 1.2
    if (m.cores.has('starArrow')) dmg *= 1 + Math.min(0.4, e.pos.distanceTo(this.pos) / 40)
    dmg = Math.round(dmg)
    e.takeDamage(dmg, this.pos, crit ? Math.max(knock, knock * 1.4) : knock)
    if (e.dead && m.cores.has('holySword')) this.healBy(this.maxHp * 0.08, false)
    if (crit && m.cores.has('heavenBolt')) { this.host.fx.pillar(e.pos, 0xc8d8ff, 7, 0.35, 0.25); this.rawHit(e, 0.8, 0xc8d8ff, '벼락') }
    if (this.skillWin <= 0 && m.cores.has('redLotus')) for (const k of [1, 2, 3]) this.later(k, () => this.rawHit(e, 0.12, 0xff6a3a, '화상'))
    if (this.skillWin <= 0 && this.ranged && m.cores.has('manaArrow')) this.aoe(e.pos, 2.5, 0.4, 0xc89bff)
    if (this.skillWin > 0 && m.cores.has('elemSword')) { const c = [0xff7a3a, 0x8fd8ff, 0xc8d8ff][Math.floor(Math.random() * 3)]; this.rawHit(e, 0.3, c) }
    if (this.skillWin > 0 && m.cores.has('holyThunder')) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01)
    if (m.cores.has('lifesteal')) this.hp = Math.min(this.maxHp, this.hp + dmg * 0.06)
    if (uq === 'vamp') this.hp = Math.min(this.maxHp, this.hp + dmg * 0.04)
    if (uq === 'gale' && e.dead) { this.galeT = 4; this.host.fx.ring(this.pos, 0x9fe8c8, 2.2, 0.35) }
    if (uq === 'burn' && Math.random() < 0.25) for (const k of [1, 2, 3]) this.later(k, () => this.rawHit(e, 0.1, 0xff7a3a, '업화'))
    if (uq === 'chain' && crit) {
      let best: Enemy | null = null, bd = 8
      for (const o of this.host.enemies.enemies) { if (o === e || o.dead) continue; const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z); if (d < bd) { bd = d; best = o } }
      if (best) { this.host.fx.pillar(best.pos, 0xbfd8ff, 5, 0.3, 0.2); this.rawHit(best, 0.6, 0xbfd8ff, '연쇄') }
    }
    const at = e.pos.clone().setY(e.pos.y + 1.6 * e.def.scale)
    this.host.fx.number(at, String(dmg), crit ? 'crit' : 'dmg')
    // 맞은 자리: 적 몸에서 나를 향한 쪽에 불꽃
    const hitAt = e.pos.clone().setY(e.pos.y + 0.9 * e.def.scale)
    hitAt.add(tmp.copy(this.pos).sub(e.pos).setY(0).normalize().multiplyScalar(e.radius * 0.8))
    this.host.fx.spark(hitAt, crit ? 0xffd27a : this.job.line === '무협' ? 0xd8f0ff : 0xfff0c8, crit ? 14 : 8, crit ? 1.3 : 1)
    this.host.hitStop(crit ? 0.06 : 0.03)
    this.host.shake(crit ? 0.1 : 0.04)
    this.ult = Math.min(100, this.ult + dmg * 0.03 * (this.race.id === 'machina' ? 2 : 1) * (1 + m.ultGain / 100) * (m.cores.has('overload') ? 2 : 1))
    if (this.job.resource === '기') this.mp = Math.min(this.maxMp, this.mp + 2)
    this.inCombatT = 5
  }

  // ───── 전직 핵심 능력 상태 ─────
  private has(c: string) { return this.mods.cores.has(c) }
  private lastStandCd = 0; private lastStandT = 0
  private shieldT = 0; private shieldCd = 0
  private stillT = 0; private sinceAtk = 9
  private absorbT = 0; private arcaneHits = 0; private elixirT = 0
  private wolfT = 0; private heavenT = 0; private heavenTick = 0
  private lastSkill = -1; private lastSkillT = 0; private seq: number[] = []
  private basicHits = 0
  galeT = 0
  // 직접 피해(핵심 능력에서 쓰는 추가 피해, 다시 핵심 능력을 부르지 않아요)
  private rawHit(e: Enemy, mult: number, color: number, label?: string) {
    if (e.dead) return
    const dmg = Math.round(this.atk * mult * (0.9 + Math.random() * 0.2))
    e.takeDamage(dmg, this.pos, 0.3)
    this.host.fx.number(e.pos.clone().setY(e.pos.y + 1.9 * e.def.scale), label ? `${label} ${dmg}` : String(dmg), 'dmg')
    this.host.fx.spark(e.pos.clone().setY(e.pos.y + 1), color, 8, 1)
    if (e.dead && this.has('holySword')) this.healBy(this.maxHp * 0.08, false)
  }
  private aoe(c: THREE.Vector3, r: number, mult: number, color: number, label?: string) {
    this.host.fx.ring(c, color, r, 0.45)
    for (const e of this.host.enemies.enemies) if (!e.dead && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < r + e.radius) this.rawHit(e, mult, color, label)
  }
  // 회복: 넘친 만큼 '심판'이 주변을 쳐요
  healBy(n: number, show = true) {
    const over = this.hp + n - this.maxHp
    this.hp = Math.min(this.maxHp, this.hp + n)
    if (show) this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '+' + Math.round(n), 'heal')
    if (over > 0 && this.has('judgment')) {
      const m = Math.min(3, over / Math.max(1, this.atk))
      if (m > 0.2) { this.host.fx.pillar(this.pos, 0xfff0a0, 5, 0.5, 0.3); this.aoe(this.pos, 5, m, 0xfff0a0, '심판') }
    }
  }
  private nearestEnemy(r: number) {
    let best: Enemy | null = null, bd = r
    for (const e of this.host.enemies.enemies) { if (e.dead) continue; const d = e.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = e } }
    return best
  }
  private advUpdate(dt: number) {
    this.lastStandCd -= dt; this.lastStandT -= dt; this.shieldT -= dt; this.shieldCd -= dt
    this.absorbT -= dt; this.elixirT -= dt; this.ultBoostT -= dt; this.lastSkillT -= dt; this.sinceAtk += dt
    if (this.galeT > 0) this.galeT -= dt
    this.stillT = this.moveSpeed < 0.3 && this.lockT <= 0 ? this.stillT + dt : 0
    if (this.has('meditate') && this.stillT > 2 && this.stillT - dt <= 2) this.host.fx.ring(this.pos, 0xffe8a0, 1.6, 0.6)
    if (this.has('whiteLotus') && this.inCombatT > 0) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01 * dt)
    if (this.has('starWuxing') && !this.host.isNight?.() && this.inCombatT <= 0) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01 * dt)
    if (this.has('spiritWolf') && (this.wolfT -= dt) <= 0) {
      this.wolfT = 1.4
      const e = this.nearestEnemy(9)
      if (e) { this.host.fx.beam(this.chest(), e.pos.clone().setY(e.pos.y + 0.8), 0x9fd8ff, 0.05); this.rawHit(e, 0.5, 0x9fd8ff, '늑대') }
    }
    if (this.heavenT > 0) {
      this.heavenT -= dt
      if ((this.heavenTick -= dt) <= 0) {
        this.heavenTick = 1
        const e = this.nearestEnemy(14)
        if (e) { this.host.fx.pillar(e.pos, 0xd8e8ff, 6, 0.4, 0.3); this.rawHit(e, 1.2, 0xd8e8ff, '천사') }
      }
    }
  }

  god = false // 관리자: 무적
  healFull() { this.hp = this.maxHp; this.mp = this.maxMp }
  hurt(dmg: number, from: THREE.Vector3) {
    if (this.dead || this.god) return
    if (this.counterT > 0) { this.counterStrike(from); return }
    if (this.iframe > 0) {
      // 구르는 도중에 맞을 뻔하면 완벽 회피: 시간이 느려지고 반격 기회가 생겨요
      if (this.dodgeT > 0 && this.perfectCd <= 0) {
        this.perfectCd = 1.5
        this.ult = Math.min(100, this.ult + 12)
        this.mp = Math.min(this.maxMp, this.mp + 10)
        this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.2), '완벽 회피!', 'crit')
        this.host.fx.ring(this.pos, 0x7ad0ff, 3.5, 0.5)
        this.host.perfectDodge?.(from)
        this.riposteT = 1.6
        return
      }
      this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '회피!', 'info')
      if (this.mods.cores.has('dodgeCounter') && this.counterCd <= 0) { this.counterCd = 1.2; this.later(0.05, () => this.counterStrike(from)) }
      if (this.has('absorb')) { this.mp = Math.min(this.maxMp, this.mp + 15); this.absorbT = 5; this.host.fx.ring(this.pos, 0xb08aff, 1.8, 0.4) }
      return
    }
    let d = dmg * (100 / (100 + this.def * 4))
    if (this.guardT > 0) d *= 0.3
    if (this.buffT > 0) d *= 0.5
    if (this.has('oath')) { d *= 0.85; this.ult = Math.min(100, this.ult + d / this.maxHp * 60) }
    if (this.has('ironMonk')) { d *= 0.8; this.mp = Math.min(this.maxMp, this.mp + 3) }
    if (this.has('whiteLotus')) d *= 0.8
    if (this.has('runeArmor') && from.distanceTo(this.pos) > 4) d *= 0.7
    if (this.shieldT > 0) d *= 0.4
    d = Math.max(1, Math.round(d))
    this.hp -= d
    if (this.chainN >= 5) this.host.chain?.(0, true)
    this.chainN = 0
    if (this.has('dawnGuard') && this.hp > 0 && this.hp < this.maxHp / 2 && this.shieldCd <= 0) {
      this.shieldT = 5; this.shieldCd = 45
      this.host.fx.pillar(this.pos, 0xffe0a0, 4, 0.6, 0.3); this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.6), '여명의 방패', 'info')
    }
    if (this.hp <= 0 && this.has('lastStand') && this.lastStandCd <= 0) {
      this.hp = 1; this.lastStandCd = 60; this.lastStandT = 3
      this.host.fx.pillar(this.pos, 0xff5a3a, 6, 0.6, 0.35); this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.6), '불굴!', 'crit')
    }
    this.inCombatT = 5
    this.avatar.hitFlash()
    this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), String(d), 'hurt')
    this.host.shake(0.2)
    this.push.add(this.pos.clone().sub(from).setY(0).normalize().multiplyScalar(7))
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

  // 카메라가 보는 방향 앞쪽(좌우 50도 안)의 적만 겨눠요. 없으면 카메라 방향으로 써요 (엉뚱한 적에게 끌려가지 않게)
  private faceTarget(range: number) {
    const look = this.camYaw + Math.PI
    let best: ReturnType<typeof this.host.enemies.nearest> = null, bd = range
    for (const e of this.host.enemies.enemies) {
      if (e.dead) continue
      const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z)
      if (d > bd) continue
      let a = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - look
      a = Math.atan2(Math.sin(a), Math.cos(a))
      if (Math.abs(a) < 0.87) { bd = d; best = e }
    }
    this.yaw = best ? Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z) : look
    return best
  }

  private forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)) }

  // 공격·스킬 동작은 뛰어도 끊지 않아요
  private busyAnim() { const a = this.avatar.anim; return a === 'hit' || a.startsWith('attack') || a === 'cast' || a === 'slam' || a === 'spin' || a === 'channel' || a === 'dash' || a === 'block' || a === 'drink' }
  private chest() { return this.pos.clone().setY(this.pos.y + 1.2) }

  private later(t: number, fn: () => void) { this.delayed.push({ t, fn }) }

  // 동작을 정해진 시간 안에 끝나도록 빠르기를 맞춰 재생하고, 그동안은 다른 동작으로 덮지 않는다
  private animLock = 0
  private atkBuf = 0
  private act(a: Anim, fit?: number, hold?: number) {
    const d = this.avatar.clipDuration(a)
    const speed = fit ? Math.max(0.6, Math.min(3, d / fit)) : 1
    this.avatar.play(a, true, speed)
    this.animLock = hold ?? (d / speed) * 0.85
  }

  private projMesh(shape: Shape, color: number, size: number) {
    const g = new THREE.Group()
    const glowMat = (o = 0.35) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })
    if (shape === 'arrow' || shape === 'bolt') {
      const L = shape === 'bolt' ? 0.55 : 0.8
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, L, 5), new THREE.MeshStandardMaterial({ color: 0x8a6a48 }))
      shaft.rotation.x = Math.PI / 2
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 6), new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 0.5, roughness: 0.3 }))
      head.rotation.x = Math.PI / 2; head.position.z = L / 2 + 0.05
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.004, 0.14), new THREE.MeshStandardMaterial({ color: size > 0.5 ? color : 0xe8e2d6 }))
      fl.position.z = -L / 2 + 0.07
      const fl2 = fl.clone(); fl2.rotation.z = Math.PI / 2
      g.add(shaft, head, fl, fl2)
      const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.0, size * 0.18, 1.6, 6, 1, true), glowMat(0.45))
      streak.rotation.x = -Math.PI / 2; streak.position.z = -0.8
      g.add(streak)
      if (size > 0.5) g.scale.setScalar(1.6)
    } else if (shape === 'talisman') {
      const c = document.createElement('canvas'); c.width = 32; c.height = 96
      const x = c.getContext('2d')!
      x.fillStyle = '#ecd060'; x.fillRect(0, 0, 32, 96); x.fillStyle = '#a3180f'; x.font = 'bold 22px serif'; x.textAlign = 'center'
      x.fillText('勅', 16, 30); x.fillText('火', 16, 70)
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.44), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }))
      paper.name = 'spin'
      g.add(paper, new THREE.Mesh(new THREE.SphereGeometry(size * 1.2, 10, 8), glowMat(0.3)))
    } else if (shape === 'wave') {
      const m = new THREE.Mesh(new THREE.TorusGeometry(size * 2.2, size * 0.25, 6, 20, Math.PI * 0.9), glowMat(0.7))
      m.rotation.set(Math.PI / 2, 0, Math.PI * 0.05)
      m.scale.z = 0.4
      g.add(m)
    } else if (shape === 'fist') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), glowMat(0.55))
      m.scale.set(1, 0.85, 1.3)
      const core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.6, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff2c8 }))
      g.add(m, core)
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(size * (0.9 + i * 0.25), 0.04, 6, 24), glowMat(0.4)); r.position.z = -size * (0.6 + i * 0.6); g.add(r) }
    } else {
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color })))
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(size * 1.8, 1), glowMat()))
    }
    return g
  }

  private shoot(color: number, speed: number, mult: number, opts: Partial<Projectile> & { size?: number; range?: number; shape?: Shape; yawOff?: number; from?: THREE.Vector3; noTwin?: boolean } = {}) {
    const size = opts.size ?? 0.3
    const shape = opts.shape ?? 'orb'
    if (this.skillWin > 1.2 && this.mods.cores.has('twin') && !opts.noTwin) this.shoot(color, speed, mult * 0.6, { ...opts, noTwin: true, yawOff: (opts.yawOff ?? 0) + 0.16 })
    if (this.skillWin <= 0 && this.mods.cores.has('chain') && !opts.onHit) {
      opts = { ...opts, onHit: (e, p) => {
        this.dealDamage(e, mult, 0.4)
        const next = this.host.enemies.enemies.filter(o => !o.dead && o !== e && o.pos.distanceTo(e.pos) < 9).sort((a, b) => a.pos.distanceTo(e.pos) - b.pos.distanceTo(e.pos))[0]
        if (next) { this.host.fx.beam(p, next.pos.clone().setY(next.pos.y + 1), color, 0.06); this.dealDamage(next, mult * 0.6, 0.2) }
      } }
    }
    const mesh = this.projMesh(shape, color, size)
    const start = (opts.from ?? this.chest()).clone().addScaledVector(this.forward(), 0.8)
    mesh.position.copy(start)
    const target = this.host.enemies.nearest(this.pos, (opts.range ?? 20) + 2)
    let dir = target ? target.pos.clone().setY(target.pos.y + 1 * target.def.scale).sub(start).normalize() : this.forward()
    if (opts.yawOff) dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), opts.yawOff)
    mesh.lookAt(start.clone().add(dir))
    this.host.scene.add(mesh)
    this.projectiles.push({ mesh, vel: dir.multiplyScalar(speed), life: (opts.range ?? 20) / speed, mult, radius: size + 0.4, pierce: !!opts.pierce, hit: new Set(), onHit: opts.onHit, color })
  }

  private trail(side: 'R' | 'L' | 'both', color: number, dur: number) {
    const m = this.avatar.marks
    if (side !== 'L') this.host.fx.trail(m.R, color, dur)
    if (side !== 'R') this.host.fx.trail(m.L, color, dur)
  }

  private get swingColor() { return this.job.line === '무협' ? 0xa8dcff : 0xfff0d0 }

  // ───── 기본 공격 ─────
  private focusNext = false
  private ultBoostT = 0
  // 스킬을 쓸 때 전직 핵심 능력 (융합, 순환, 마력 칼날, 돌격 충격파, 룬)
  private advSkill(i: number) {
    if (this.has('fusion') && this.lastSkillT > 0 && this.lastSkill !== i) {
      const c = this.pos.clone().addScaledVector(this.forward(), 5)
      this.later(0.35, () => { this.host.fx.burst(c.clone().setY(c.y + 1), 0xffb0ff, 2.2, 0.6); this.host.shake(0.25); this.aoe(c, 4.5, 1.8, 0xffb0ff, '융합') })
      this.lastSkillT = 0
    } else this.lastSkillT = 3
    this.lastSkill = i
    if (this.has('cycle')) {
      this.seq.push(i); if (this.seq.length > 3) this.seq.shift()
      if (this.seq.join() === '0,1,2') { this.seq = []; this.later(0.1, () => { this.skillCd = [0, 0, 0] }); this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.6), '순환!', 'info'); this.host.fx.sigil(this.pos.clone(), 0x7fe0a0, 3, 1, 'bagua') }
    }
    if (this.has('arcaneBlade')) this.arcaneHits = 3
    if (this.has('runeWuxing')) this.later(0.4, () => this.aoe(this.pos.clone(), 3.5, 0.6, 0xd8b0ff, '룬'))
    if (this.has('ironGeneral')) this.later(0.35, () => { if (this.dash) this.aoe(this.pos.clone(), 4, 1, 0x8a6aff, '충격파') })
  }
  private basicAttack() {
    const w = this.weapon
    // 전직 핵심 능력: 기본 공격에 얹는 효과
    if (this.has('focusShot') && this.sinceAtk > 1.5) { this.focusNext = true; this.host.fx.ring(this.pos, 0x9fe8ff, 1.2, 0.3) }
    const med = this.has('meditate') && this.stillT > 2
    this.sinceAtk = 0; this.stillT = 0
    if (med) this.later(0.25, () => { this.host.fx.pillar(this.pos, 0xffe8a0, 4, 0.4, 0.3); this.aoe(this.pos, 5, 1.6, 0xffe8a0, '명상') })
    if (this.has('flyingDagger')) this.later(0.15, () => this.shoot(0xd0d8e0, 40, 0.4, { shape: 'bolt', range: 16, size: 0.15, noTwin: true }))
    if (this.has('qiMonk') && ++this.basicHits % 5 === 0) this.later(0.3, () => this.aoe(this.pos.clone().addScaledVector(this.forward(), 1.5), 3.5, 1.2, 0x9fe8c8, '내공'))
    if (this.ranged) {
      this.faceTarget(w.range + 2)
      this.attackCd = Math.max(w.speed / this.atkSpeed, 0.45)
      this.lockT = 0.3
      switch (w.kind) {
        case 'bow':
          this.act('cast', 0.5)
          this.later(0.22, () => this.shoot(0xfff2c8, 48, 1, { shape: 'arrow', range: w.range, size: 0.2 }))
          break
        case 'crossbow':
          this.act('cast', 0.55)
          this.later(0.12, () => { this.shoot(0xfff2c8, 58, 1, { shape: 'bolt', range: w.range, size: 0.2 }); this.push.addScaledVector(this.forward(), -2.5) })
          break
        case 'talisman':
          this.act('cast', 0.45)
          this.later(0.15, () => this.shoot(0xffa040, 30, 1, { shape: 'talisman', range: w.range, size: 0.22, onHit: (e, p) => { this.host.fx.burst(p, 0xff8a3a, 1, 0.3); this.dealDamage(e, 1, 0.4) } }))
          break
        case 'whisk':
          this.act('cast', 0.4)
          this.trail('R', 0xe8f4ff, 0.3)
          this.later(0.12, () => this.shoot(0xd8eeff, 26, 1, { shape: 'wave', pierce: true, range: w.range, size: 0.35 }))
          break
        default:
          this.act('cast', 0.55)
          this.shoot(w.kind === 'staff' ? 0xc89bff : 0xffd27a, 30, 1, { range: w.range, size: w.kind === 'staff' ? 0.3 : 0.2 })
      }
      return
    }
    this.faceTarget(6)
    const hits = w.kind === 'dual' || w.kind === 'fist' ? 4 : 3
    this.combo = this.comboT > 0 ? (this.combo + 1) % hits : 0
    this.comboT = 0.9 + w.speed * 2
    const last = this.combo === hits - 1
    const anim = this.combo === 0 ? 'attack1' : this.combo === 1 ? 'attack2' : this.combo === 2 && hits === 4 ? 'attack1' : 'attack3'
    const rate = this.atkSpeed * (this.mods.cores.has('bloodRage') && this.hp < this.maxHp / 2 ? 1.25 : 1)
    const dur = w.speed * (last ? 2.2 : 1.8) / rate
    this.act(anim, dur)
    // 휘두르는 동작이 거의 끝나야 다음 공격이 나가요 (동작이 끊기지 않게)
    this.attackCd = dur * 0.8
    this.lockT = dur * 0.6
    // 아주 작게 한 발 내딛기 (적에게 끌려가지 않게)
    if (this.moveSpeed < 0.5) this.push.addScaledVector(this.forward(), last ? 1.6 : 0.8)
    const side: 'R' | 'L' | 'both' = w.kind === 'dual' ? (last ? 'both' : this.combo % 2 ? 'L' : 'R') : w.kind === 'fist' ? (this.combo % 2 ? 'L' : 'R') : 'R'
    this.trail(side, this.swingColor, dur * 0.75)
    const hitAt = w.kind === 'heavy' || w.kind === 'pole' ? dur * 0.45 : dur * 0.35
    this.later(hitAt, () => {
      if (last && (w.kind === 'heavy' || w.kind === 'pole')) {
        const c = this.pos.clone().addScaledVector(this.forward(), 2)
        this.host.fx.ring(c, 0xffe2b0, 3.5, 0.35)
        this.host.shake(0.15)
      }
      const all = last && this.mods.cores.has('cleaveAll')
      if (all) this.host.fx.slash(this.chest(), this.yaw, this.swingColor, w.range * 1.3, Math.PI * 1.9)
      for (const e of this.enemiesInArc(w.range * (all ? 1.2 : 1), all ? Math.PI * 2 : last ? 2.6 : 2)) this.dealDamage(e, last ? 1.5 : 1, last ? 1.5 : 0.6)
      if (last && this.has('qiBlade')) this.shoot(0xbfe8ff, 30, 0.9, { shape: 'wave', pierce: true, range: 14, size: 0.4, noTwin: true })
      if (last && this.has('dragonFist')) this.shoot(0xffc060, 26, 1.2, { shape: 'fist', pierce: true, range: 12, size: 0.6, noTwin: true })
      if (last && this.has('runeFist')) this.aoe(this.pos.clone().addScaledVector(this.forward(), 2), 3, 1, 0xa0b8ff, '룬')
    })
  }

  // ───── 스킬 ─────
  private useSkill(i: number) {
    const s: SkillDef = i < 3 ? this.job.skills[i] : this.job.ultimate
    if (i < 3) {
      if (this.skillCd[i] > 0) return
      if (this.mp < s.cost) { this.host.toast(`${this.job.resource}이 부족해요`); return }
      this.mp -= s.cost
      this.skillCd[i] = this.overloadT > 0 ? 0 : s.cooldown * (1 - Math.min(40, this.mods.cdr) / 100) * (this.has('qiCast') ? 0.75 : 1)
      if (this.has('qiCast')) this.mp = Math.max(0, this.mp - 4)
      this.advSkill(i)
      if (this.mods.cores.has('echo') && Math.random() < 0.2) { this.skillCd[i] = 0; this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.4), '메아리!', 'info') }
    } else {
      if (this.ult < 100) return
      this.ult = 0
      this.ultBoostT = 3
      if (this.mods.cores.has('overload')) this.overloadT = 5
      if (this.has('heavenCall')) { this.heavenT = 10; this.heavenTick = 0.5; this.host.fx.pillar(this.pos, 0xd8e8ff, 10, 1, 0.5); this.host.toast('하늘의 사자가 내려왔어요') }
      if (this.has('dragonFist')) this.later(0.4, () => this.shoot(0xffc060, 22, 3, { shape: 'fist', pierce: true, range: 18, size: 1.1, noTwin: true }))
    }
    this.host.hint('skill', '궁극기는 공격으로 게이지를 채우면 쓸 수 있어요 (키보드 4 또는 Z)')
    this.skillWin = 1.8
    const fx = this.host.fx
    const fwd = () => this.forward()
    // 직업마다 다른 곁들임 효과: 마법사는 룬 마법진, 도사는 팔괘진, 검객·권사는 먹물, 전사는 흙먼지, 궁수는 바람결
    const feet = this.pos.clone()
    const ACC: Record<string, () => void> = {
      fireball: () => fx.sigil(feet, 0xff7a3a, 2.2, 0.7), icespear: () => fx.sigil(feet, 0x8fd8ff, 2.2, 0.7),
      chain: () => fx.sigil(feet, 0xb8c8ff, 2.4, 0.8), meteor: () => fx.sigil(feet, 0xff5a2a, 3.4, 1.4),
      firetalisman: () => fx.sigil(feet, 0xffb04a, 2.2, 0.8, 'bagua'), healcircle: () => fx.sigil(feet, 0x9affc0, 5, 4, 'bagua'),
      barrier: () => fx.sigil(feet, 0xffe2a0, 3, 1.2, 'bagua'), thunder: () => fx.sigil(feet, 0xc8d8ff, 3, 1.2, 'bagua'),
      iaido: () => fx.ink(this.chest(), 2.4, 0.8), swords: () => fx.ink(this.chest(), 3.5, 1), afterimage: () => fx.ink(this.chest(), 2, 0.7),
      hundredfist: () => fx.ink(this.chest(), 2.6, 0.9), stomp: () => fx.puff(feet, 0xb8a080, 10, 2.2, 1.2, 0.55), counter: () => fx.ink(this.chest(), 1.8, 0.6),
      charge: () => fx.puff(feet, 0xb8a080, 6, 1.2, 0.9, 0.5), cleave: () => fx.puff(feet, 0xb8a080, 5, 1.2, 0.8, 0.45), roar: () => fx.puff(feet, 0xc8b090, 10, 2.4, 1.2, 0.4),
      arrowrain: () => fx.sigil(feet, 0x9affb0, 2, 0.8), pierce: () => fx.embers(this.chest(), 0xbfffd0, 8, 0.4, 1.5, 0.6), trap: () => fx.puff(feet, 0x9a8a6a, 4, 1, 0.8, 0.4),
    }
    ACC[s.id]?.()
    switch (s.id) {
      case 'charge':
        this.faceTarget(9)
        this.act('dash', 0.55)
        this.dash = { dir: fwd(), t: 0.28, speed: 26, mult: 1.8, hit: new Set() }
        this.trail('R', 0xffd08a, 0.5)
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
        this.trail('R', 0xffd08a, 0.55)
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
        this.trail('R', 0x9fe0ff, 0.4)
        this.later(0.15, () => this.shoot(0x9fe0ff, 32, 1.6, { shape: 'wave', pierce: true, size: 0.5, range: 22 }))
        break
      case 'afterimage':
        this.iframe = 1.1
        this.lockT = 1
        this.act('spin', 1.1)
        this.trail('both', 0x9fd8ff, 1.05)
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
      // ── 궁수 ──
      case 'rapid':
        this.faceTarget(26)
        for (let k = 0; k < 3; k++) this.later(k * 0.14, () => { this.act('cast', 0.3); this.shoot(0xfff2c8, 52, 1.1, { shape: this.weapon.kind === 'crossbow' ? 'bolt' : 'arrow', range: 26, size: 0.2, yawOff: (k - 1) * 0.06 }) })
        this.lockT = 0.45
        break
      case 'trap': {
        this.act('interact', 0.5)
        const obj = new THREE.Group()
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }))
        ring.rotation.x = -Math.PI / 2
        obj.add(ring)
        for (let i = 0; i < 8; i++) {
          const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 5), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.5, roughness: 0.4 }))
          const a = (i / 8) * Math.PI * 2
          t.position.set(Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55)
          t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5)
          obj.add(t)
        }
        obj.position.copy(this.pos).setY(this.pos.y + 0.05)
        this.host.scene.add(obj)
        this.zones.push({ pos: this.pos.clone(), t: 15, r: 2.2, kind: 'trap', obj, tick: 0 })
        this.host.toast('덫을 놓았어요')
        break
      }
      case 'pierce':
        this.faceTarget(30)
        this.act('aim', 0.45)
        this.lockT = 0.7
        fx.ring(this.pos, 0xffe08a, 1.6, 0.45)
        this.later(0.45, () => {
          this.act('cast', 0.35)
          this.shoot(0xffd27a, 64, 3.2, { shape: this.weapon.kind === 'crossbow' ? 'bolt' : 'arrow', pierce: true, range: 32, size: 0.6 })
          this.push.addScaledVector(fwd(), -4)
          this.host.shake(0.12)
        })
        break
      case 'arrowrain': {
        const target = (this.faceTarget(22)?.pos ?? this.pos.clone().addScaledVector(fwd(), 10)).clone()
        target.y = this.host.world.groundAt(target.x, target.z)
        this.act('cast', 0.6)
        this.lockT = 0.5
        fx.ring(target, 0xffe08a, 7, 1.8)
        for (let k = 0; k < 36; k++) this.later(0.3 + k * 0.04, () => {
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 6.5
          const p = target.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
          p.y = this.host.world.groundAt(p.x, p.z)
          const arrow = this.projMesh('arrow', 0xfff2c8, 0.2)
          arrow.lookAt(arrow.position.clone().add(new THREE.Vector3(0.15, -1, 0)))
          fx.temp(arrow, 0.22, (kk) => arrow.position.copy(p).add(new THREE.Vector3(-1.5 * (1 - kk), 10 * (1 - kk) + 0.3, 0)))
          this.later(0.22, () => {
            fx.spark(p.clone().setY(p.y + 0.2), 0xfff2c8, 3, 0.6)
            for (const e of this.host.enemies.enemies) if (!e.dead && e.pos.distanceTo(p) < 1.6 + e.radius) this.dealDamage(e, 0.55, 0.1)
          })
        })
        break
      }
      // ── 도사 ──
      case 'firetalisman':
        this.faceTarget(20)
        this.act('throw', 0.55)
        this.lockT = 0.35
        this.later(0.25, () => {
          for (const off of [-0.22, 0, 0.22]) this.shoot(0xff8a3a, 28, 1.4, {
            shape: 'talisman', size: 0.25, range: 20, yawOff: off,
            onHit: (_e, p) => {
              fx.burst(p, 0xff7a2a, 2)
              for (const e of this.host.enemies.enemies) if (!e.dead && e.pos.distanceTo(p) < 2.6 + e.radius) this.dealDamage(e, 1.4, 1)
            }
          })
        })
        break
      case 'healcircle': {
        this.act('cast2', 0.8)
        this.lockT = 0.4
        const obj = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.MeshBasicMaterial({ map: sealTex(), color: 0x9affc0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }))
        obj.rotation.x = -Math.PI / 2
        obj.position.copy(this.pos).setY(this.pos.y + 0.06)
        this.host.scene.add(obj)
        this.zones.push({ pos: this.pos.clone(), t: 6, r: 4, kind: 'heal', obj, tick: 0 })
        fx.pillar(this.pos, 0x9affc0, 5, 0.8)
        break
      }
      case 'barrier': {
        this.act('cast', 0.5)
        this.guardT = 4
        const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 2), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, wireframe: true }))
        fx.temp(shell, 4, (k) => { shell.position.copy(this.pos).setY(this.pos.y + 1); shell.rotation.y += 0.02; (shell.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - k * k) })
        fx.ring(this.pos, 0xffe2a0, 5, 0.5)
        for (const e of this.enemiesInArc(5, Math.PI * 2)) this.dealDamage(e, 0.6, 3)
        this.host.toast('보호 결계: 4초 동안 피해 감소')
        break
      }
      case 'thunder': {
        this.act('cast2', 1)
        this.lockT = 0.6
        const list = this.host.enemies.enemies.filter(e => !e.dead && e.pos.distanceTo(this.pos) < 18)
        for (let k = 0; k < 8; k++) this.later(0.2 + k * 0.16, () => {
          const e = list.length ? list[k % list.length] : null
          const p = e && !e.dead ? e.pos.clone() : this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14))
          p.y = this.host.world.groundAt(p.x, p.z)
          this.bolt(p)
          this.host.shake(0.18)
          for (const en of this.host.enemies.enemies) if (!en.dead && en.pos.distanceTo(p) < 2.4 + en.radius) this.dealDamage(en, 2.4, 0.5)
        })
        break
      }
      // ── 권사 ──
      case 'combo':
        this.faceTarget(6)
        this.lockT = 0.9
        for (let k = 0; k < 5; k++) this.later(k * 0.15, () => {
          this.act(k === 4 ? 'attack3' : k % 2 ? 'attack2' : 'attack1', 0.22, 0.15)
          this.trail(k % 2 ? 'L' : 'R', 0xffc080, 0.2)
          this.push.addScaledVector(fwd(), 1)
          this.later(0.08, () => { for (const e of this.enemiesInArc(2.9, 2.2)) this.dealDamage(e, k === 4 ? 1.4 : 0.7, k === 4 ? 2 : 0.2) })
        })
        break
      case 'counter':
        this.counterT = 1.3
        this.act('counter', undefined, 1.3)
        fx.ring(this.pos, 0xffc080, 1.8, 0.4)
        this.host.toast('반격 자세')
        break
      case 'stomp':
        this.act('slam', 0.6)
        this.lockT = 0.5
        this.later(0.32, () => {
          fx.ring(this.pos, 0xffc080, 7, 0.5)
          fx.burst(this.pos.clone().setY(this.pos.y + 0.3), 0xc8a070, 1.5)
          this.host.shake(0.35)
          for (const e of this.enemiesInArc(5.5, Math.PI * 2)) { this.dealDamage(e, 1.6, 0.5); e.stun = 1.8 }
        })
        break
      case 'hundredfist':
        this.faceTarget(25)
        this.act('attack2', 0.5)
        this.lockT = 0.6
        this.later(0.2, () => {
          this.shoot(0xffc06a, 24, 5, { shape: 'fist', pierce: true, size: 1.3, range: 26 })
          this.push.addScaledVector(fwd(), -5)
          this.host.shake(0.3)
        })
        break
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

  // 하늘에서 떨어지는 벼락 (지그재그 선)
  private bolt(p: THREE.Vector3) {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(p.x + (i && i < 10 ? (Math.random() - 0.5) * 1.4 : 0), p.y + 18 - i * 1.8, p.z + (i && i < 10 ? (Math.random() - 0.5) * 1.4 : 0)))
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 40, 0.09, 5)
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xeaf4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.host.fx.temp(m, 0.25, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = k < 0.3 ? 1 : (1 - k) * (Math.random() > 0.3 ? 1 : 0.3) })
    this.host.fx.spark(p.clone().setY(p.y + 0.3), 0xd8ecff, 12, 1.3)
    this.host.fx.ring(p, 0xbfdcff, 3, 0.4)
  }

  // 반격 자세 중 맞으면: 막고 되받아친다
  private counterStrike(from: THREE.Vector3) {
    this.counterT = 0
    this.iframe = 0.6
    this.yaw = Math.atan2(from.x - this.pos.x, from.z - this.pos.z)
    this.act('attack3', 0.45)
    this.trail('R', 0xffc080, 0.4)
    this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.2), '반격!', 'info')
    this.host.fx.spark(this.chest().addScaledVector(this.forward(), 0.6), 0xffe0a0, 16, 1.5)
    this.host.hitStop(0.1)
    this.host.shake(0.25)
    this.later(0.12, () => { for (const e of this.enemiesInArc(3.5, 2.4)) this.dealDamage(e, 3.5, 2.5) })
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]
      z.t -= dt
      z.tick -= dt
      if (z.kind === 'heal') {
        z.obj.rotation.z += dt * 0.6
        ;((z.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, z.t)
        if (z.tick <= 0) {
          z.tick = 1
          if (this.pos.distanceTo(z.pos) < z.r && !this.dead) {
            const h = Math.round(this.maxHp * 0.05 * (1 + this.mods.heal / 100))
            this.hp = Math.min(this.maxHp, this.hp + h)
            this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '+' + h, 'heal')
          }
        }
      } else {
        for (const e of this.host.enemies.enemies) {
          if (e.dead || e.pos.distanceTo(z.pos) > z.r) continue
          this.host.fx.spark(z.pos.clone().setY(z.pos.y + 0.4), 0xffd27a, 10, 1)
          this.dealDamage(e, 2, 0)
          e.slow = 4; e.stun = 1.2
          z.t = 0
          break
        }
      }
      if (z.t <= 0) {
        z.obj.removeFromParent()
        z.obj.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() } })
        this.zones.splice(i, 1)
      }
    }
  }

  // 무기 칸 1 ↔ 2 (교체 대기시간 3초)
  static SWAP_CD = 3
  private swapWeapon() {
    const other = this.save.weapon === 0 ? 1 : 0
    if (!ITEMS[this.save.equip[other]]) { this.host.toast('두 번째 무기 칸이 비어 있어요. 가방에서 무기를 칸 2에 넣어 보세요'); return }
    if (this.swapCd > 0) { this.host.toast(`무기 교체는 ${this.swapCd.toFixed(1)}초 뒤에 할 수 있어요`); return }
    this.save.weapon = other
    this.refreshWeapon()
    this.swapCd = Player.SWAP_CD
    this.host.toast(`무기 교체: ${this.item!.name} (${this.weapon.name})`)
  }

  usePotion() {
    if (this.potionCd > 0 || this.dead) return
    if (this.save.potions <= 0) { this.host.toast('회복약이 없어요. 광장의 상인에게 받아 오세요'); return }
    if (this.hp >= this.maxHp) return
    this.save.potions--
    const heal = Math.round(this.maxHp * 0.4 * (1 + this.mods.heal / 100) * (this.has('elixir') ? 2 : 1))
    this.healBy(heal, false)
    if (this.has('elixir')) this.elixirT = 5
    this.potionCd = 4
    if (this.onGround && !this.dash) this.act('drink', 0.9)
    this.host.fx.number(this.pos.clone().setY(this.pos.y + 2), '+' + heal, 'heal')
    this.host.fx.ring(this.pos, 0x7aff9a, 2)
  }

  // ───── 매 프레임 ─────
  update(dt: number, camDt = dt) {
    const input = this.host.input
    const world = this.host.world
    const control = this.host.canControl() && !this.dead
    for (const k of [0, 1, 2]) this.skillCd[k] = Math.max(0, this.skillCd[k] - dt)
    this.attackCd -= dt; this.riposteT -= dt; if (this.chainT > 0 && (this.chainT -= dt) <= 0) { this.chainN = 0; this.host.chain?.(0) } this.atkBuf -= dt; this.comboT -= dt; this.lockT -= dt; this.dodgeCd -= dt; this.iframe -= dt; this.perfectCd -= dt
    this.potionCd = Math.max(0, this.potionCd - dt); this.swapCd -= dt
    this.guardT -= dt; this.buffT -= dt; this.inCombatT -= dt; this.counterT -= dt; this.skillWin -= dt; this.overloadT -= dt; this.counterCd -= dt
    if (this.overloadT > 0) this.skillCd = [0, 0, 0]
    const rg = 1 + this.mods.regen / 100
    this.mp = Math.min(this.maxMp, this.mp + dt * (this.job.resource === '기' ? 3 : 6) * rg)
    if (this.inCombatT <= 0 && !this.dead) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.02 * dt * rg)

    // 지연 효과
    for (let i = this.delayed.length - 1; i >= 0; i--) {
      const d = this.delayed[i]
      d.t -= dt
      if (d.t <= 0) { this.delayed.splice(i, 1); if (!this.dead) d.fn() }
    }

    this.updateZones(dt)
    this.advUpdate(dt)

    // 카메라 회전
    this.camYaw -= input.look.x
    this.camPitch = Math.max(-0.25, Math.min(1.2, this.camPitch + input.look.y))
    this.camDist = Math.max(3.5, Math.min((globalThis as { __camMax?: number }).__camMax ?? 14, this.camDist + input.zoom * 0.8))

    if (this.dead) {
      this.deadT -= dt
      this.avatar.update(dt)
      if (this.deadT <= 0) { this.deadT = Infinity; this.host.onRespawn() }
      this.updateProjectiles(dt)
      this.placeCamera(camDt)
      return
    }

    // 입력
    if (control) {
      if (input.consume('attack')) this.atkBuf = 0.45
      if (this.atkBuf > 0 && this.attackCd <= 0 && this.dodgeT <= 0 && !this.dash) { this.atkBuf = 0; this.basicAttack() }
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
        this.dodgeCd = 0.65 * (1 - Math.min(50, this.mods.dodgeCd) / 100)
        this.iframe = 0.32
        this.act('roll', 0.5)
        if (this.has('windHunter')) this.later(0.15, () => { for (const o of [-0.15, 0, 0.15]) this.shoot(0x9affc0, 46, 0.5, { shape: 'arrow', range: 22, size: 0.18, yawOff: o, noTwin: true }) })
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
    if (this.galeT > 0) speed *= 1.25
    if (this.lockT > 0) speed *= 0.3
    if (this.guardT > 0) speed *= 0.6
    this.gliding = !this.onGround && this.doubleUsed && this.vy < 0 && control && input.isHeld('jump')
    if (this.gliding) speed *= 1.25
    if (this.ride) speed *= this.ride.speed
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
    // 내딛기, 밀려남: 속도로 부드럽게
    if (this.push.lengthSq() > 0.0004) {
      this.pos.addScaledVector(this.push, dt)
      this.push.multiplyScalar(Math.exp(-dt * 10))
    }

    // 배: 물 위에서만 움직이고, 뭍에 닿으면 멈춰요
    if (this.boat) {
      const want = control ? this.moveDir(input.move.x, input.move.y) : new THREE.Vector3()
      if (want.lengthSq() > 0.001) {
        const target = Math.atan2(want.x, want.z)
        this.yaw += Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw)) * Math.min(1, dt * 2.2)
      }
      this.boatV += ((want.lengthSq() > 0.001 ? 13 : 0) - this.boatV) * Math.min(1, dt * 1.2)
      const nx = this.pos.x + Math.sin(this.yaw) * this.boatV * dt, nz = this.pos.z + Math.cos(this.yaw) * this.boatV * dt
      if (world.groundAt(nx, nz) < WATER_Y - 0.6) { this.pos.x = nx; this.pos.z = nz } else this.boatV *= 0.3
      const bob = Math.sin(performance.now() / 600) * 0.08
      this.pos.y = WATER_Y + 0.15 + bob
      this.vy = 0; this.onGround = true
      this.moveSpeed = 0
      this.boat.position.set(this.pos.x, WATER_Y + bob, this.pos.z)
      this.boat.rotation.set(Math.sin(performance.now() / 900) * 0.04, this.yaw, Math.sin(performance.now() / 700) * 0.05)
      this.avatar.play('sit')
      this.avatar.root.position.copy(this.pos)
      this.avatar.root.rotation.y = this.yaw
      this.avatar.update(dt)
      this.updateProjectiles(dt)
      return
    }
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
    if (this.ride) this.avatar.play('sit')
    else if (this.dodgeT > 0 || this.dash) { /* 구르기, 돌진 동작 유지 */ }
    else if (this.animLock > 0 && !(moving && this.lockT <= 0 && !this.busyAnim())) { /* 동작 끝날 때까지 유지 */ }
    else if (this.gliding) this.avatar.play('glide')
    else if (!this.onGround) { if (this.animLock <= 0) this.avatar.play('fall') }
    else if (this.emote && !moving && this.inCombatT <= 0 && (this.emoteT -= dt) > 0) this.avatar.play(this.emote)
    else if (moving) {
      this.emote = null
      const sprint = this.moveSpeed > 6
      this.avatar.play(sprint ? 'sprint' : 'run')
      this.avatar.setLoopSpeed(sprint ? this.moveSpeed / 7 : Math.max(0.6, this.moveSpeed / 4.2))
      this.animLock = 0
    } else { this.emote = null; this.avatar.play(this.inCombatT > 0 ? 'combat' : 'idle') }
    this.avatar.root.position.copy(this.pos)
    if (this.ride) this.avatar.root.position.y += this.ride.height
    this.avatar.root.rotation.y = this.yaw
    this.avatar.update(dt)

    this.updateProjectiles(dt)
    this.placeCamera(camDt)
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
      const spin = p.mesh.getObjectByName('spin'); if (spin) spin.rotation.y += dt * 18
      let gone = p.life <= 0 || p.mesh.position.y < this.host.world.groundAt(p.mesh.position.x, p.mesh.position.z)
      if (!gone) {
        for (const e of this.host.enemies.enemies) {
          if (e.dead || p.hit.has(e.id)) continue
          tmp.copy(e.pos).setY(e.pos.y + 1 * e.def.scale)
          if (tmp.distanceTo(p.mesh.position) < p.radius + e.radius * 1.2) {
            p.hit.add(e.id)
            if (p.onHit) p.onHit(e, p.mesh.position.clone())
            if (!p.onHit || p.pierce) this.dealDamage(e, p.mult, 0.5)
            this.host.fx.spark(p.mesh.position, p.color, 6, 0.8)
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

  addShake(a: number) { this.shakeAmt = Math.min(0.6, Math.max(this.shakeAmt, a)) }

  // 카메라: 따라가는 점을 부드럽게 옮기고, 흔들림은 그 위에 매끈한 파동으로만 더한다
  // (타격 정지와 상관없이 실제 시간으로 움직여서 툭툭 끊기지 않아요)
  placeCamera(dt: number) {
    const cam = this.host.camera
    const target = this.pos.clone().setY(this.pos.y + this.avatar.height * 0.85)
    if (!this.camPos) { this.camPos = cam.position.clone(); this.camLook.copy(target) }
    const look = this.camLook
    const kl = 1 - Math.exp(-dt * 16)
    look.lerp(target, kl)
    if (look.distanceTo(target) > 6) look.copy(target)
    const off = new THREE.Vector3(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch)
    ).multiplyScalar(this.camDist)
    const desired = look.clone().add(off)
    const world = this.host.world
    // 굴 벽 안으로 카메라가 들어가지 않게
    world.clampCam(desired)
    const g = world.groundAt(desired.x, desired.z) + 0.6
    if (desired.y < g) desired.y = g
    // 회전은 즉시, 거리 변화만 부드럽게 (마우스 회전이 늦게 따라오면 어지러워요)
    this.camPos.lerp(desired, 1 - Math.exp(-dt * 20))
    if (this.camPos.distanceTo(desired) > 20) this.camPos.copy(desired)
    cam.position.copy(this.camPos)
    if (this.shakeAmt > 0.001) {
      this.shakeT += dt
      const a = this.shakeAmt * this.shakeAmt * 2.2
      const t = this.shakeT
      cam.position.x += Math.sin(t * 41) * a * 0.6 + Math.sin(t * 23 + 1) * a * 0.4
      cam.position.y += Math.sin(t * 37 + 2) * a * 0.6 + Math.sin(t * 19 + 3) * a * 0.4
      this.shakeAmt *= Math.exp(-dt * 9)
    }
    cam.lookAt(look)
  }

  // 네트워크로 보낼 애니메이션 이름
  get animName() { return this.avatar.anim }
}

// 도사의 진: 팔괘 무늬가 그려진 원
let seal: THREE.Texture | null = null
function sealTex() {
  if (seal) return seal
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')!
  x.translate(128, 128)
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'
  x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 122, 0, Math.PI * 2); x.stroke()
  x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 100, 0, Math.PI * 2); x.stroke()
  x.beginPath(); x.arc(0, 0, 40, 0, Math.PI * 2); x.stroke()
  // 괘 여덟 개
  const gua = ['111', '011', '101', '001', '110', '010', '100', '000']
  gua.forEach((g, i) => {
    x.save(); x.rotate((i / 8) * Math.PI * 2)
    for (let k = 0; k < 3; k++) {
      const y = -88 + k * 12
      if (g[k] === '1') x.fillRect(-18, y, 36, 6)
      else { x.fillRect(-18, y, 15, 6); x.fillRect(3, y, 15, 6) }
    }
    x.restore()
  })
  // 태극
  x.beginPath(); x.arc(0, 0, 34, -Math.PI / 2, Math.PI / 2); x.arc(0, 17, 17, Math.PI / 2, -Math.PI / 2, true); x.arc(0, -17, 17, Math.PI / 2, -Math.PI / 2); x.fill()
  seal = new THREE.CanvasTexture(c)
  return seal
}
