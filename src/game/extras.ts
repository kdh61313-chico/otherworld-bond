import type { SaveData } from '../save'
import { ITEMS, itemCount, removeItem } from '../items'
import type { Rarity } from '../data'
import { heightAt } from '../world/terrain'
import { townAt, lakeAt, levelAt } from '../world/continent'

// 무기 강화 · 일일 과제 · 보물 지도

type Row = { label: string; sub?: string; run: () => void }
export interface ExtrasHost {
  readonly save: SaveData
  toast(m: string): void
  banner(t: string, sub: string): void
  giveGold(n: number): void
  gainXp(n: number): void
  give(id: string, n: number): void
  giveWeapon(r: Rarity): void
  persist(): void
  talk(lines: string[], done?: () => void): void
  choose(title: string, note: string, rows: Row[]): void
  recalc(): void
  playerPos(): { x: number; z: number }
  spawnGuard(x: number, z: number, lv: number): void
  sparkle(x: number, z: number): void
}

/** 다른 모듈(채집·게시판·제작)에서 일일 과제를 올릴 때 */
export const dailyHook: { fn: ((k: 'gather' | 'board' | 'craft') => void) | null } = { fn: null }

// ───── 무기 강화: 대장장이에게 숫돌과 금화를 내고 +1 ~ +10 ─────
export const ENH_MAX = 10
const ENH_RATE = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2]
const RAR_COST: Record<string, number> = { 일반: 1, 고급: 1.3, 희귀: 1.8, 영웅: 2.6, 전설: 4 }
export const enhOf = (s: SaveData, id?: string) => (id ? s.enh?.[id] ?? 0 : 0)
/** 강화 수치에 따른 추가 능력치 (공격력 +% / 치명타 +%p) */
export const enhBonus = (n: number) => ({ atk: n * 5 + (n >= 7 ? (n - 6) * 4 : 0), crit: n >= 5 ? (n - 4) * 0.8 : 0 })
export const enhName = (s: SaveData, id: string) => { const n = enhOf(s, id); return `${n ? `+${n} ` : ''}${ITEMS[id]?.name ?? id}` }
function enhCost(id: string, n: number) {
  const r = RAR_COST[ITEMS[id]?.rarity ?? '일반'] ?? 1
  return { gold: Math.round(80 * (n + 1) * (n + 1) * r), whet: 1 + Math.floor(n / 2), shard: n >= 5 ? n - 3 : 0 }
}

// ───── 일일 과제 ─────
type DKind = 'kill' | 'elite' | 'gather' | 'trade' | 'event' | 'arena' | 'board' | 'craft' | 'bounty' | 'treasure' | 'depth'
const DPOOL: { kind: DKind; need: number; text: string }[] = [
  { kind: 'kill', need: 40, text: '몬스터 40마리 쓰러뜨리기' },
  { kind: 'kill', need: 25, text: '몬스터 25마리 쓰러뜨리기' },
  { kind: 'elite', need: 2, text: '정예·희귀 몬스터 2마리 쓰러뜨리기' },
  { kind: 'gather', need: 8, text: '약초·광석·물고기 8번 얻기' },
  { kind: 'trade', need: 1, text: '상인 길드 교역 한 번 하기' },
  { kind: 'event', need: 1, text: '들판 사건 하나 해결하기' },
  { kind: 'arena', need: 3, text: '투기장에서 3판 넘기기' },
  { kind: 'board', need: 2, text: '의뢰 게시판 의뢰 2개 끝내기' },
  { kind: 'craft', need: 2, text: '제작이나 요리 2번 하기' },
  { kind: 'treasure', need: 1, text: '보물 지도의 보물 하나 파내기' },
  { kind: 'depth', need: 3, text: '심연의 균열 3개 층 정리하기' },
]
const WPOOL: { kind: DKind; need: number; text: string }[] = [
  { kind: 'kill', need: 300, text: '몬스터 300마리 쓰러뜨리기' },
  { kind: 'elite', need: 12, text: '정예·희귀 몬스터 12마리 쓰러뜨리기' },
  { kind: 'gather', need: 60, text: '약초·광석·물고기 60번 얻기' },
  { kind: 'trade', need: 5, text: '상인 길드 교역 5번 하기' },
  { kind: 'event', need: 5, text: '들판 사건 5개 해결하기' },
  { kind: 'arena', need: 10, text: '투기장에서 한 번에 10판 넘기기' },
  { kind: 'board', need: 10, text: '의뢰 게시판 의뢰 10개 끝내기' },
  { kind: 'craft', need: 12, text: '제작이나 요리 12번 하기' },
  { kind: 'treasure', need: 3, text: '보물 지도의 보물 3개 파내기' },
  { kind: 'depth', need: 15, text: '심연의 균열 15개 층 정리하기' },
]
// 이번 주 월요일 날짜가 주간 과제의 열쇠예요
const weekKey = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
function seeded(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296 }

export class Extras {
  private sparkT = 0
  constructor(private h: ExtrasHost) {}
  private get s() { return this.h.save }

  // ═════ 강화 ═════
  smithMenu(name: string) {
    const s = this.s
    const ids = [...new Set([...s.equip.filter(Boolean), ...Object.keys(s.inv).filter((id) => ITEMS[id]?.type === 'weapon')])].filter((id) => ITEMS[id])
    if (!ids.length) return this.h.talk([`${name}: 강화할 무기가 없구먼.`])
    this.h.choose(`${name} · 무기 강화`, `숫돌 ${itemCount(s, 'whetstone')}개 · 변이 조각 ${itemCount(s, 'mutant_shard')}개 · 금화 ${s.gold}. +6부터는 실패하면 한 단계 내려가요. 무기가 부서지지는 않아요.`, ids.map((id) => {
      const n = enhOf(s, id)
      if (n >= ENH_MAX) return { label: `${enhName(s, id)} (최대)`, sub: '더 강화할 수 없어요', run: () => this.h.toast('이미 최대 강화예요') }
      const c = enhCost(id, n), b = enhBonus(n + 1)
      return { label: `${enhName(s, id)} → +${n + 1}`, sub: `성공 ${Math.round(ENH_RATE[n] * 100)}% · 금화 ${c.gold} · 숫돌 ${c.whet}${c.shard ? ` · 변이 조각 ${c.shard}` : ''} · 공격력 +${b.atk}%${b.crit ? ` · 치명타 +${b.crit.toFixed(1)}%p` : ''}`, run: () => this.enhance(id, name) }
    }))
  }
  private enhance(id: string, name: string) {
    const s = this.s, n = enhOf(s, id), c = enhCost(id, n)
    if (s.gold < c.gold) return this.h.toast('금화가 모자라요')
    if (itemCount(s, 'whetstone') < c.whet) return this.h.toast(`숫돌이 ${c.whet}개 필요해요 (생활 → 제작에서 광석 3개로 만들 수 있어요)`)
    if (c.shard && itemCount(s, 'mutant_shard') < c.shard) return this.h.toast(`변이 조각이 ${c.shard}개 필요해요`)
    s.gold -= c.gold; removeItem(s, 'whetstone', c.whet); if (c.shard) removeItem(s, 'mutant_shard', c.shard)
    const en = (s.enh ??= {})
    if (Math.random() < ENH_RATE[n]) {
      en[id] = n + 1
      this.h.banner('강화 성공!', `${enhName(s, id)}`)
    } else if (n >= 6) {
      en[id] = n - 1
      this.h.banner('강화 실패', `${enhName(s, id)} (한 단계 내려갔어요)`)
    } else this.h.banner('강화 실패', `${enhName(s, id)} 그대로예요`)
    this.h.recalc(); this.h.persist()
    setTimeout(() => this.smithMenu(name), 900)
  }

  // ═════ 일일 과제 ═════
  private daily() {
    const s = this.s, k = dayKey()
    if (s.daily?.day !== k) {
      const r = seeded(k + s.name)
      const pool = DPOOL.slice()
      const picks: typeof DPOOL = []
      while (picks.length < 3) { const i = (r() * pool.length) | 0; const p = pool.splice(i, 1)[0]; if (!picks.some((q) => q.kind === p.kind)) picks.push(p) }
      // 출석: 어제도 왔으면 연속 일수가 늘어요
      const y = new Date(Date.now() - 86400000), yk = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`
      const streak = s.daily?.day === yk ? (s.daily.streak ?? 0) + 1 : 1
      s.daily = { day: k, tasks: picks.map((p) => ({ kind: p.kind, need: p.need, text: p.text, got: 0, done: false })), bonus: false, streak, login: false }
    }
    return s.daily!
  }
  /** 하루 처음 들어오면 출석 보상 */
  login() {
    const d = this.daily()
    if (d.login) return
    d.login = true
    const g = 150 * Math.min(7, d.streak)
    this.h.giveGold(g)
    if (d.streak % 7 === 0) { this.h.give('whetstone', 3); this.h.give('tmap', 1) }
    this.h.toast(`출석 ${d.streak}일째! 금화 ${g}${d.streak % 7 === 0 ? ' · 숫돌 3개 · 보물 지도' : ''}`)
    this.h.persist()
  }
  // ═════ 주간 과제 ═════
  private weekly() {
    const s = this.s, k = weekKey()
    if (s.weekly?.week !== k) {
      const r = seeded('w' + k + s.name), pool = WPOOL.slice(), picks: typeof WPOOL = []
      while (picks.length < 4) picks.push(pool.splice((r() * pool.length) | 0, 1)[0])
      s.weekly = { week: k, tasks: picks.map((p) => ({ kind: p.kind, need: p.need, text: p.text, got: 0, done: false })), bonus: false }
    }
    return s.weekly!
  }
  private weeklyProgress(kind: DKind, n: number): boolean {
    const w = this.weekly()
    let changed = false
    for (const t of w.tasks) {
      if (t.done || t.kind !== kind) continue
      t.got = kind === 'arena' ? Math.max(t.got, n) : t.got + n
      changed = true
      if (t.got >= t.need) {
        t.done = true
        const lv = this.s.level
        this.h.giveGold(1500 + lv * 80); this.h.gainXp(2500 + lv * 300); this.h.give('whetstone', 2)
        this.h.banner('주간 과제 완료', `${t.text} · 금화 ${1500 + lv * 80} · 숫돌 2개`)
      }
    }
    if (changed && !w.bonus && w.tasks.every((t) => t.done)) {
      w.bonus = true
      this.h.give('pet_egg_gold', 1); this.h.give('mutant_shard', 8); this.h.give('tmap', 2)
      this.h.giveWeapon(Math.random() < 0.3 ? '전설' : '영웅')
      this.h.banner('이번 주 과제 모두 완료', '빛나는 알 · 변이 조각 8개 · 보물 지도 2장 · 무기 하나')
    }
    return changed
  }
  progress(kind: DKind, n = 1) {
    const d = this.daily()
    let changed = this.weeklyProgress(kind, n)
    for (const t of d.tasks) {
      if (t.done || t.kind !== kind) continue
      t.got = kind === 'arena' ? Math.max(t.got, n) : t.got + n
      changed = true
      if (t.got >= t.need) {
        t.done = true
        const lv = this.s.level
        this.h.giveGold(250 + lv * 25); this.h.gainXp(400 + lv * 60)
        this.h.toast(`일일 과제 완료: ${t.text}`)
      }
    }
    if (changed && !d.bonus && d.tasks.every((t) => t.done)) {
      d.bonus = true
      this.h.give('whetstone', 3); this.h.give('tmap', 1); this.h.giveWeapon(Math.random() < 0.2 ? '영웅' : '희귀')
      this.h.banner('오늘의 과제 모두 완료', '숫돌 3개 · 보물 지도 · 무기 하나')
    }
    if (changed) this.h.persist()
  }
  dailyHtml(esc: (s: string) => string) {
    const d = this.daily()
    return `<div class="dailypage"><h4>오늘의 과제 <small class="note">매일 0시에 바뀌어요 · 셋 다 끝내면 숫돌 3개, 보물 지도, 무기 하나</small></h4>
      ${d.tasks.map((t) => `<div class="srow"><span>${t.done ? '✔ ' : ''}<b>${esc(t.text)}</b></span><span class="note">${Math.min(t.got, t.need)} / ${t.need}</span><div class="pbar" style="width:140px"><i style="width:${Math.min(100, (t.got / t.need) * 100)}%"></i></div></div>`).join('')}
      ${(() => { const w = this.weekly(); const left = 7 - ((new Date().getDay() + 6) % 7); return `<h4>이번 주 과제 <small class="note">월요일에 바뀌어요 (${left}일 남음) · 하나마다 금화와 숫돌 2개 · 넷 다 끝내면 빛나는 알, 변이 조각 8개, 보물 지도 2장, 무기 하나</small></h4>
      ${w.tasks.map((t) => `<div class="srow"><span>${t.done ? '✔ ' : ''}<b>${esc(t.text)}</b></span><span class="note">${Math.min(t.got, t.need)} / ${t.need}</span><div class="pbar" style="width:140px"><i style="width:${Math.min(100, (t.got / t.need) * 100)}%"></i></div></div>`).join('')}${w.bonus ? '<p class="note">✔ 이번 주 보상을 받았어요</p>' : ''}` })()}
      <h4>출석</h4><p class="note">연속 ${d.streak}일째. 하루 처음 들어오면 금화를 받아요 (최대 7일치). 7일마다 숫돌 3개와 보물 지도도 받아요.</p>
      <h4>보물 지도 <small class="note">가진 것 ${itemCount(this.s, 'tmap')}장</small></h4>
      ${this.s.treasure ? `<p>찾는 중: <b>${esc(this.s.treasure.hint)}</b> <small class="note">지도의 금빛 원 안 어딘가. 가까이 가면 땅이 반짝여요</small></p>` : itemCount(this.s, 'tmap') ? `<div class="row"><button class="btn" data-act="tmap">보물 지도 펼치기</button></div>` : '<p class="note">보물 지도는 몬스터, 일일 과제, 출석 보상으로 얻어요.</p>'}
      <h4>무기 강화</h4><p class="note">마을 대장장이에게 말을 걸면 숫돌과 금화로 무기를 +10까지 강화해요. 강화 수치마다 공격력이 오르고 +5부터는 치명타도 올라요.</p></div>`
  }

  // ═════ 보물 지도 ═════
  readMap() {
    const s = this.s
    if (s.treasure) return this.h.toast('이미 찾는 보물이 있어요')
    if (itemCount(s, 'tmap') < 1) return this.h.toast('보물 지도가 없어요')
    const p = this.h.playerPos()
    for (let k = 0; k < 240; k++) {
      const a = Math.random() * Math.PI * 2, d = 350 + Math.random() * 900
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = heightAt(x, z)
      if (y < 1.5 || y > 80 || townAt(x, z, 40) || lakeAt(x, z, 1.2)) continue
      const slope = Math.abs(heightAt(x + 3, z) - y) + Math.abs(heightAt(x, z + 3) - y)
      if (slope > 2.5) continue
      removeItem(s, 'tmap', 1)
      const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']
      const ang = Math.atan2(x - p.x, -(z - p.z)), dir = dirs[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]
      const off = Math.random() * 55, oa = Math.random() * Math.PI * 2
      s.treasure = { x, z, cx: x + Math.cos(oa) * off, cz: z + Math.sin(oa) * off, hint: `여기서 ${dir}쪽으로 약 ${Math.round(d / 100) * 100}m, 표시한 원 안` }
      this.h.banner('보물 지도', s.treasure.hint)
      this.h.persist()
      return
    }
    this.h.toast('지도가 너무 낡아 읽을 수 없어요. 다른 곳에서 다시 펼쳐 보세요')
  }
  marker() { const t = this.s.treasure; return t ? { x: t.cx, z: t.cz, c: '#ffcf4a', ring: 60 } : null }
  update(dt: number) {
    const t = this.s.treasure
    if (!t) return
    const p = this.h.playerPos(), d = Math.hypot(p.x - t.x, p.z - t.z)
    if (d < 30) { this.sparkT -= dt; if (this.sparkT <= 0) { this.sparkT = 1.6; this.h.sparkle(t.x, t.z) } }
  }
  dig(): { text: string; run: () => void } | null {
    const t = this.s.treasure
    if (!t) return null
    const p = this.h.playerPos()
    if (Math.hypot(p.x - t.x, p.z - t.z) > 4) return null
    return { text: '보물 파내기', run: () => {
      const s = this.s, lv = Math.max(5, levelAt(t.x, t.z))
      s.treasure = undefined
      const g = 400 + lv * 40
      this.h.giveGold(g); this.h.give('whetstone', 2)
      const r = Math.random()
      if (r < 0.1) this.h.giveWeapon('전설'); else if (r < 0.45) this.h.giveWeapon('영웅'); else this.h.giveWeapon('희귀')
      if (Math.random() < 0.35) { this.h.spawnGuard(t.x, t.z, lv + 2); this.h.toast('보물을 지키던 것들이 깨어났어요!') }
      this.h.banner('보물을 찾았어요!', `금화 ${g} · 숫돌 2개 · 무기`)
      this.progress('treasure')
      this.h.persist()
    } }
  }
}
