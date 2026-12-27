import * as THREE from 'three'
import { randomSetPiece } from '../content'
import type { SaveData } from '../save'
import { ENEMIES, BOSS_KINDS, type EnemyKind, type Rarity } from '../data'
import { CAVE_LOOK, makeDepthLayout, buildCaveInterior, type CaveLayout } from '../world/caves'

// 심연의 균열: 들어갈 때마다 모양이 바뀌는 굴을 한 층씩 내려가요
// 층의 적을 모두 쓰러뜨리면 가장 안쪽에 아래층으로 가는 문이 열려요. 다섯 층마다 우두머리

type Row = { label: string; sub?: string; run: () => void }
export interface DepthHost {
  readonly save: SaveData
  scene: THREE.Scene
  player(): { pos: THREE.Vector3; yaw: number; camYaw: number; dead: boolean }
  inDungeon(x: number): boolean
  addSpawn(kind: EnemyKind, x: number, z: number, lv: number): unknown
  addNamed(kind: EnemyKind, x: number, z: number, lv: number, n: { id: string; name: string; hp: number; atk: number; grow?: number }): unknown
  removeSpawn(s: unknown): void
  spawnOf(s: unknown): unknown // 그 자리의 지금 몬스터
  fade(fn: () => void): void
  banner(t: string, sub: string): void
  toast(m: string): void
  talk(lines: string[], done?: () => void): void
  choose(title: string, note: string, rows: Row[]): void
  giveGold(n: number): void
  gainXp(n: number): void
  give(id: string, n: number): void
  giveWeapon(r: Rarity): void
  caveLight(c: CaveLayout): void
  zone(): void
  persist(): void
  level(): number
  onFloor(): void
}

const TIERS = [{ name: '보통', hp: 1, atk: 1, lv: 0 }, { name: '어려움', hp: 1.7, atk: 1.35, lv: 4 }, { name: '악몽', hp: 2.6, atk: 1.7, lv: 8 }]
const weekKey = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const BOSS_NAMES = ['심연의 문지기', '무너진 층의 군주', '빛을 먹는 자', '균열의 심장', '끝없는 아래의 왕']

export class Depth {
  floor = 0
  c: CaveLayout | null = null
  private group: THREE.Group | null = null
  private spawns: unknown[] = []
  private left = 0
  cleared = false
  ret = new THREE.Vector3()
  private gate: THREE.Object3D | null = null
  constructor(private h: DepthHost) {}

  get active() { return this.floor > 0 }
  hall: { kind: EnemyKind; tier: number; t0: number } | null = null

  // ═════ 기억의 전당: 이미 쓰러뜨린 이야기 우두머리와 다시 싸워요 ═════
  private hallRec() {
    const s = this.h.save, k = weekKey()
    if (!s.hall || s.hall.week !== k) s.hall = { week: k, done: [], best: s.hall?.best ?? {} }
    return s.hall
  }
  hallTalk(name: string) {
    const s = this.h.save, rec = this.hallRec()
    const met = BOSS_KINDS.filter((k) => (s.kills?.[k] ?? 0) > 0)
    if (!met.length) return this.h.talk([`${name}: 기억의 전당에는 당신이 쓰러뜨린 우두머리들의 기억이 남아요. 아직 쓰러뜨린 우두머리가 없네요.`])
    this.h.choose('기억의 전당', `쓰러뜨린 우두머리의 기억과 다시 싸워요. 우두머리·난이도마다 한 주에 한 번 큰 보상을 받아요 (월요일에 다시). 이번 주 ${rec.done.length}번 받았어요.`, met.map((k) => ({
      label: ENEMIES[k].name,
      sub: TIERS.map((t, i) => `${t.name} ${rec.done.includes(k + ':' + i) ? '✔' : '○'}${rec.best[k + ':' + i] ? ` ${rec.best[k + ':' + i]}초` : ''}`).join(' · '),
      run: () => setTimeout(() => this.h.choose(ENEMIES[k].name, '난이도를 골라요. 어려울수록 보상이 커요.', TIERS.map((t, i) => ({
        label: `${t.name}${rec.done.includes(k + ':' + i) ? ' (이번 주 보상 받음)' : ''}`,
        sub: `체력 ×${t.hp} · 공격력 ×${t.atk}${i === 2 ? ' · 용비늘 조각을 얻을 수도 있어요' : ''}`,
        run: () => this.h.fade(() => this.startHall(k, i)),
      }))), 60),
    })))
  }
  startHall(kind: EnemyKind, tier: number) {
    this.ret.copy(this.h.player().pos)
    this.clearFloor()
    this.floor = 1; this.cleared = false
    const c = this.c = makeDepthLayout(2, (Date.now() & 0xffffff) + 31)
    c.def = { ...c.def, name: '기억의 전당', desc: '쓰러뜨린 우두머리의 기억이 머무는 곳' }
    this.group = buildCaveInterior(c, true)
    this.gate = this.group.getObjectByName('stairs') ?? null
    this.h.scene.add(this.group)
    const p = this.h.player()
    p.pos.copy(c.spawn); p.camYaw = 0; p.yaw = Math.PI
    const t = TIERS[tier], room = c.rooms[c.rooms.length - 1]
    const lv = Math.max(this.h.level(), 10) + t.lv
    this.spawns.push(this.h.addNamed(kind, room.x, room.z, lv, { id: 'hall_boss', name: `기억 속 ${ENEMIES[kind].name}`, hp: t.hp, atk: t.atk, grow: 1 }))
    this.left = 1
    this.hall = { kind, tier, t0: performance.now() }
    this.h.zone()
    this.h.caveLight(c)
    this.h.banner(`기억의 전당 · ${t.name}`, `가장 안쪽 방에 「${ENEMIES[kind].name}」의 기억이 기다려요`)
  }
  private hallWin() {
    const hl = this.hall!, key = hl.kind + ':' + hl.tier, rec = this.hallRec()
    const sec = Math.round((performance.now() - hl.t0) / 1000)
    const first = !rec.done.includes(key)
    const lv = this.h.level(), tier = hl.tier
    if (!rec.best[key] || sec < rec.best[key]) rec.best[key] = sec
    this.h.gainXp((1500 + lv * 120) * (tier + 1))
    if (first) {
      rec.done.push(key)
      this.h.giveGold((800 + lv * 40) * (tier + 1))
      this.h.giveWeapon(tier === 2 ? (Math.random() < 0.5 ? '전설' : '영웅') : tier === 1 ? (Math.random() < 0.15 ? '전설' : '영웅') : '희귀')
      this.h.give('whetstone', 2 + tier * 2); this.h.give('mutant_shard', 2 + tier * 2)
      if (tier === 2 && Math.random() < 0.35) this.h.give(randomSetPiece('dragon'), 1)
      else if (tier >= 1 && Math.random() < 0.4) this.h.give(randomSetPiece('abyss'), 1)
      this.h.banner('기억을 넘어섰어요', `${sec}초 · 이번 주 첫 보상을 받았어요. 처음 방의 빛 기둥으로 나가요`)
    } else {
      this.h.giveGold(200 + lv * 10)
      this.h.banner('기억을 넘어섰어요', `${sec}초 · 이번 주 보상은 이미 받았어요 (금화 조금)`)
    }
    this.h.persist()
  }

  talk(name: string) {
    const s = this.h.save, best = s.depthBest ?? 0
    const rows: Row[] = [{ label: '1층부터 내려가기', sub: '처음부터 차근차근', run: () => this.h.fade(() => this.start(1)) }]
    rows.push({ label: '기억의 전당', sub: '쓰러뜨린 이야기 우두머리와 다시 싸우기 · 주마다 보상', run: () => setTimeout(() => this.hallTalk(name), 60) })
    const ck = Math.floor(best / 5) * 5
    if (ck >= 5) rows.push({ label: `${ck + 1}층부터 내려가기`, sub: `기록한 ${ck}층 다음부터`, run: () => this.h.fade(() => this.start(ck + 1)) })
    this.h.talk([`${name}: 저 아래 균열은 들어갈 때마다 모양이 바뀌어요. 내려갈수록 더 강한 것들이 살고요.`, `${name}: 층의 적을 모두 쓰러뜨리면 아래로 가는 문이 열려요. 다섯 층마다 우두머리가 있어요. 지금까지 가장 깊이 간 기록은 ${best}층이에요.`], () =>
      this.h.choose('심연의 균열', '나오고 싶으면 처음 방의 빛 기둥으로 가면 돼요. 쓰러지면 균열 밖으로 밀려나요.', rows))
  }

  start(floor: number) {
    this.ret.copy(this.h.player().pos)
    this.enter(floor)
  }

  private clearFloor() {
    for (const s of this.spawns) this.h.removeSpawn(s)
    this.spawns = []
    if (this.group) {
      this.h.scene.remove(this.group)
      this.group.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.geometry?.dispose()
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mt of mats) { (mt as THREE.MeshStandardMaterial).map?.dispose(); mt.dispose() }
      })
      this.group = null
    }
    this.gate = null
  }

  private enter(floor: number) {
    this.clearFloor()
    this.floor = floor
    this.cleared = false
    const c = this.c = makeDepthLayout(floor, (Date.now() & 0xffffff) + floor * 7919)
    this.group = buildCaveInterior(c, true)
    this.gate = this.group.getObjectByName('stairs') ?? null
    this.h.scene.add(this.group)
    const p = this.h.player()
    p.pos.copy(c.spawn); p.camYaw = 0; p.yaw = Math.PI
    const L = CAVE_LOOK[c.def.theme]
    const lv = Math.max(8, this.h.level() - 2) + Math.floor(floor * 1.4)
    const n = c.rooms.length - 2, boss = floor % 5 === 0
    c.rooms.forEach((room, k) => {
      if (k === 0) return
      const group = L.foes[k % L.foes.length]
      const extra = Math.min(3, Math.floor(floor / 3))
      const kinds = [...group, ...group.slice(0, extra)]
      kinds.forEach((kind, j) => { const a = j * 2.3 + k; this.spawns.push(this.h.addSpawn(kind, room.x + Math.cos(a) * room.r * 0.45, room.z + Math.sin(a) * room.r * 0.45, lv)) })
      if (k === n) {
        if (boss) this.spawns.push(this.h.addNamed(L.boss, room.x, room.z, lv + 4, { id: 'depth_boss', name: BOSS_NAMES[(floor / 5 - 1) % BOSS_NAMES.length], hp: 5 + floor * 0.3, atk: 1.25, grow: 1.5 }))
        else this.spawns.push(this.h.addSpawn(L.boss, room.x, room.z, lv + 2))
      }
    })
    this.left = this.spawns.length
    this.h.zone()
    this.h.caveLight(c)
    this.h.banner(`심연의 균열 ${floor}층`, boss ? '이 층에는 우두머리가 있어요' : `적 ${this.left}마리 · 모두 쓰러뜨리면 아래로 가는 문이 열려요`)
  }

  /** 우리 층의 몬스터가 쓰러졌는지 */
  onKill(e: unknown) {
    if (!this.active || this.cleared) return
    if (!this.spawns.some((s) => this.h.spawnOf(s) === e)) return
    this.left--
    if (this.hall) { this.cleared = true; return this.hallWin() }
    if (this.left > 0) { if (this.left <= 2) this.h.toast(`남은 적 ${this.left}마리`); return }
    this.cleared = true
    if (this.gate) this.gate.visible = true
    const f = this.floor, s = this.h.save
    this.h.giveGold(80 + f * 40); this.h.gainXp(150 + f * 70)
    if (f % 5 === 0) {
      this.h.giveWeapon(f >= 15 ? (Math.random() < 0.4 ? '전설' : '영웅') : f >= 10 ? '영웅' : Math.random() < 0.3 ? '영웅' : '희귀')
      this.h.give('whetstone', 2); this.h.give('mutant_shard', 3)
      if (Math.random() < 0.5) this.h.give('tmap', 1)
      this.h.give(f >= 10 && Math.random() < 0.5 ? 'pet_egg_gold' : 'pet_egg', 1)
      if (f >= 15 && Math.random() < 0.2) this.h.give(randomSetPiece('dragon'), 1)
      else if (Math.random() < 0.45) this.h.give(randomSetPiece('abyss'), 1)
    } else if (Math.random() < 0.25) this.h.give('whetstone', 1)
    this.h.onFloor()
    if (f > (s.depthBest ?? 0)) { s.depthBest = f; this.h.toast(`새 기록! ${f}층`) }
    this.h.banner(`${f}층 정리`, '가장 안쪽의 보랏빛 문으로 더 내려갈 수 있어요')
    this.h.persist()
  }

  interact(p: THREE.Vector3): { text: string; run: () => void } | null {
    const c = this.c
    if (!this.active || !c) return null
    if (Math.hypot(p.x - c.exit.x, p.z - c.exit.z) < 3.4) return { text: this.hall ? '전당에서 나가기' : '균열에서 나가기', run: () => this.h.fade(() => this.leave()) }
    if (this.hall) return null
    if (Math.hypot(p.x - c.chest.x, p.z - c.chest.z) < 3.4) {
      if (!this.cleared) return { text: `문이 닫혀 있어요 (남은 적 ${this.left}마리)`, run: () => {} }
      return { text: `더 깊이 내려가기 (${this.floor + 1}층)`, run: () => this.h.fade(() => this.enter(this.floor + 1)) }
    }
    return null
  }

  leave(msg = '') {
    if (!this.active) return
    const f = this.floor, hall = this.hall
    this.clearFloor()
    this.floor = 0; this.c = null; this.hall = null
    const p = this.h.player()
    p.pos.copy(this.ret)
    this.h.zone()
    if (hall) return this.h.banner('기억의 전당을 나왔어요', msg || (this.cleared ? '다른 기억과도 싸워 보세요' : '다음에 다시 도전해요'))
    this.h.banner('균열을 나왔어요', `${msg ? msg + ' · ' : ''}${f}층까지 · 최고 기록 ${this.h.save.depthBest ?? 0}층`)
  }

  update(dt: number, t: number) {
    if (!this.active) return
    if (this.gate?.visible) { const core = this.gate.getObjectByName('core'); if (core) core.rotation.z = t * 0.8; this.gate.rotation.y += 0 * dt }
    // 순간이동 같은 걸로 균열 밖에 나가 버렸으면 정리해요
    const p = this.h.player()
    if (!p.dead && !this.h.inDungeon(p.pos.x)) { this.clearFloor(); this.floor = 0; this.c = null; this.hall = null }
  }
}
