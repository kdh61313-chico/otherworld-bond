import type { EnemyKind } from '../data'
import { townAt, levelAt, lakeAt } from '../world/continent'
import { heightAt, safeZoneAt } from '../world/terrain'
import { foesAt } from '../world/stream'

// 들판 사건: 가끔 플레이어 근처 들판에서 벌어지는 일. 찾아가서 해결하면 보상을 받아요.
// 1) 변이 균열: 작은 차원 틈에서 변이체가 세 차례 쏟아져요
// 2) 습격당한 상단: 길가에서 산적이 상인 수레를 털고 있어요
// 3) 떠도는 거물: 이름 붙은 아주 강한 몬스터가 들판을 헤매요 (월드 보스)

export interface EventHost {
  playerPos(): { x: number; z: number }
  inDungeon(): boolean
  busy(): boolean
  addSpawn(kind: EnemyKind, x: number, z: number, lv: number): unknown
  addNamed(kind: EnemyKind, x: number, z: number, lv: number, named: { id: string; name: string; hp: number; atk: number; grow?: number }): unknown
  removeSpawn(s: unknown): void
  banner(title: string, sub: string): void
  toast(m: string): void
  log(m: string): void
  giveGold(n: number): void
  gainXp(n: number): void
  give(id: string, n: number): void
  giveWeapon(r: '희귀' | '영웅' | '전설'): void
  mark(on: boolean): void
  onSolved?(): void
}

type Kind = 'rift' | 'caravan' | 'titan'
export interface FieldEventSave { kind: Kind; x: number; z: number; lv: number; name: string; t: number; tk?: EnemyKind }
interface Ev { kind: Kind; x: number; z: number; lv: number; name: string; t: number; wave: number; need: number; got: number; spawns: unknown[]; started: boolean; tk?: EnemyKind }

const TITANS: { kind: EnemyKind; name: string }[] = [
  { kind: 'golem', name: '떠도는 산맥 골렘' },
  { kind: 'drake', name: '하늘을 찢는 붉은 비룡' },
  { kind: 'yeti', name: '서리 언덕의 백귀' },
  { kind: 'greatknight', name: '이름 잃은 흑철 기사' },
  { kind: 'orcbrute', name: '먹깨비 대족장 우르가' },
  { kind: 'fiend', name: '불꽃 뿔의 마귀' },
]
const EVENT_LIFE = 12 * 60

export class WorldEvents {
  cur: Ev | null = null
  private next = 4 * 60
  private n = 0
  private forced?: Kind
  constructor(private h: EventHost) {}

  /** 지도에 보라 ◆ */
  marker() { return this.cur ? { x: this.cur.x, z: this.cur.z, c: '#c58cff' } : null }

  private spot(): { x: number; z: number } | null {
    const p = this.h.playerPos()
    for (let k = 0; k < 60; k++) {
      const a = Math.random() * Math.PI * 2, d = 180 + Math.random() * 320
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d
      const y = heightAt(x, z)
      if (y < 1.6 || y > 90) continue
      if (townAt(x, z, 80) || safeZoneAt(x, z) || lakeAt(x, z, 1.2)) continue
      const slope = Math.abs(heightAt(x + 5, z) - y) + Math.abs(heightAt(x, z + 5) - y)
      if (slope > 3) continue
      return { x, z }
    }
    return null
  }

  update(dt: number) {
    const h = this.h
    if (h.inDungeon()) return
    const e = this.cur
    if (e) {
      e.t -= dt
      const p = h.playerPos(), d = Math.hypot(p.x - e.x, p.z - e.z)
      if (!e.started && d < 70) { e.started = true; this.startWave(e) }
      if (e.t <= 0) { h.toast(`「${e.name}」이(가) 끝나 버렸어요`); this.clear() }
      return
    }
    if (h.busy()) return
    this.next -= dt
    if (this.next > 0) return
    this.next = 6 * 60 + Math.random() * 5 * 60
    const at = this.spot()
    if (!at) return
    const lv = Math.max(4, levelAt(at.x, at.z) + 2)
    const roll = Math.random()
    const kind: Kind = this.forced ?? (this.n % 4 === 3 || roll < 0.25 ? 'titan' : roll < 0.62 ? 'rift' : 'caravan')
    this.forced = undefined
    this.n++
    const titan = TITANS[(Math.random() * TITANS.length) | 0]
    const name = kind === 'rift' ? '변이 균열' : kind === 'caravan' ? '습격당한 상단' : titan.name
    this.cur = { kind, x: at.x, z: at.z, lv: kind === 'titan' ? lv + 4 : lv, name, t: EVENT_LIFE, wave: 0, need: 0, got: 0, spawns: [], started: false, tk: titan.kind }
    const dir = this.dirName(at.x, at.z)
    const sub = kind === 'rift' ? `${dir}쪽 들판에 차원의 틈이 벌어졌어요. 변이체가 쏟아지기 전에 막으세요`
      : kind === 'caravan' ? `${dir}쪽 길에서 상단이 산적에게 습격당하고 있어요. 구해 주세요`
      : `${dir}쪽 들판에 「${titan.name}」이(가) 나타났어요. 아주 강해요. 동료와 함께 가세요`
    h.banner(kind === 'titan' ? '떠도는 거물' : '들판 사건', sub)
    h.log(`[들판 사건] ${sub} (지도의 보라 ◆)`)
    h.mark(true)
    if (kind === 'titan') { this.cur.started = true; this.cur.need = 1; this.cur.spawns.push(h.addNamed(titan.kind, at.x, at.z, this.cur.lv, { id: 'ev_titan', name: titan.name, hp: 14, atk: 1.7, grow: 2.6 })) }
  }

  private dirName(x: number, z: number) {
    const p = this.h.playerPos(), a = Math.atan2(x - p.x, -(z - p.z))
    return ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]
  }

  private startWave(e: Ev) {
    const h = this.h
    e.wave++
    const r = Math.random
    let kinds: EnemyKind[]
    if (e.kind === 'rift') kinds = e.wave === 3 ? ['mutant', 'mutant', 'fiend', 'golem'] : ['mutant', 'mutant', 'mutant', ...(e.wave === 2 ? ['fiend'] as EnemyKind[] : [])]
    else kinds = e.wave === 1 ? foesAt(e.x, e.z, r).concat(['bandit', 'bandit', 'crossbowman']) : ['bandit', 'berserker', 'crossbowman', 'raider']
    kinds.forEach((k, i) => {
      const a = (i / kinds.length) * Math.PI * 2 + r(), d = 6 + r() * 6
      e.spawns.push(h.addSpawn(k, e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, e.lv))
    })
    e.need += kinds.length
    if (e.wave > 1) h.toast(`${e.name}: ${e.wave}번째 무리가 몰려와요!`)
  }

  /** 몬스터가 쓰러질 때 */
  onKill(spawnOf: (s: unknown) => boolean, bounty?: string) {
    const e = this.cur
    if (!e) return
    if (e.kind === 'titan') { if (bounty === 'ev_titan') this.finish(); return }
    if (!e.spawns.some(spawnOf)) return
    e.got++
    if (e.got < e.need) return
    const waves = e.kind === 'rift' ? 3 : 2
    if (e.wave < waves) this.startWave(e)
    else this.finish()
  }

  private finish() {
    const e = this.cur!, h = this.h
    const gold = e.kind === 'titan' ? 1500 + e.lv * 80 : 400 + e.lv * 30
    h.giveGold(gold); h.gainXp(gold * 4)
    if (e.kind === 'titan') { h.giveWeapon(Math.random() < 0.4 ? '전설' : '영웅'); h.give('mutant_shard', 6) }
    else if (e.kind === 'rift') { h.give('mutant_shard', 3); if (Math.random() < 0.5) h.giveWeapon('희귀') }
    else { h.give('potion', 5); if (Math.random() < 0.5) h.giveWeapon('희귀') }
    h.onSolved?.()
    h.banner('사건 해결', `「${e.name}」 · 금화 ${gold}`)
    h.log(`[들판 사건] 「${e.name}」을(를) 해결했어요`)
    this.clear(false)
  }

  private clear(remove = true) {
    const e = this.cur
    if (!e) return
    if (remove) for (const s of e.spawns) this.h.removeSpawn(s)
    this.cur = null
    this.h.mark(false)
  }

  /** 시험용: 바로 하나 일으켜요 */
  /** 저장용: 진행 중인 사건 (웨이브는 처음부터 다시) */
  /** 불러오기 직후 아직 되살리기 전인 사건 (그사이 저장해도 잃지 않게) */
  pending?: FieldEventSave
  snapshot(): FieldEventSave | undefined {
    const e = this.cur
    if (!e) return this.pending
    return e ? { kind: e.kind, x: e.x, z: e.z, lv: e.lv, name: e.name, t: Math.max(60, e.t), tk: e.tk } : undefined
  }
  restore(s = this.pending) {
    this.pending = undefined
    if (!s || this.cur) return
    this.cur = { kind: s.kind, x: s.x, z: s.z, lv: s.lv, name: s.name, t: s.t, wave: 0, need: 0, got: 0, spawns: [], started: false, tk: s.tk }
    this.h.mark(true)
    if (s.kind === 'titan' && s.tk) { this.cur.started = true; this.cur.need = 1; this.cur.spawns.push(this.h.addNamed(s.tk, s.x, s.z, s.lv, { id: 'ev_titan', name: s.name, hp: 14, atk: 1.7, grow: 2.6 })) }
  }
  force(kind?: Kind) { this.clear(); this.next = 0; this.forced = kind; this.update(0.01) }
}
