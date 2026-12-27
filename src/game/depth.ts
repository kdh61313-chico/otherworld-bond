import * as THREE from 'three'
import { randomSetPiece } from '../content'
import type { SaveData } from '../save'
import type { EnemyKind, Rarity } from '../data'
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

  talk(name: string) {
    const s = this.h.save, best = s.depthBest ?? 0
    const rows: Row[] = [{ label: '1층부터 내려가기', sub: '처음부터 차근차근', run: () => this.h.fade(() => this.start(1)) }]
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
    if (Math.hypot(p.x - c.exit.x, p.z - c.exit.z) < 3.4) return { text: '균열에서 나가기', run: () => this.h.fade(() => this.leave()) }
    if (Math.hypot(p.x - c.chest.x, p.z - c.chest.z) < 3.4) {
      if (!this.cleared) return { text: `문이 닫혀 있어요 (남은 적 ${this.left}마리)`, run: () => {} }
      return { text: `더 깊이 내려가기 (${this.floor + 1}층)`, run: () => this.h.fade(() => this.enter(this.floor + 1)) }
    }
    return null
  }

  leave(msg = '') {
    if (!this.active) return
    const f = this.floor
    this.clearFloor()
    this.floor = 0; this.c = null
    const p = this.h.player()
    p.pos.copy(this.ret)
    this.h.zone()
    this.h.banner('균열을 나왔어요', `${msg ? msg + ' · ' : ''}${f}층까지 · 최고 기록 ${this.h.save.depthBest ?? 0}층`)
  }

  update(dt: number, t: number) {
    if (!this.active) return
    if (this.gate?.visible) { const core = this.gate.getObjectByName('core'); if (core) core.rotation.z = t * 0.8; this.gate.rotation.y += 0 * dt }
    // 순간이동 같은 걸로 균열 밖에 나가 버렸으면 정리해요
    const p = this.h.player()
    if (!p.dead && !this.h.inDungeon(p.pos.x)) { this.clearFloor(); this.floor = 0; this.c = null }
  }
}
