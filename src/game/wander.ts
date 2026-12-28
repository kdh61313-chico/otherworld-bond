// 떠돌이 상인 마르코: 세 시간마다 다른 마을 어귀로 옮겨 가며 귀한 물건을 팔아요
import { CTOWNS, NATIONS } from '../world/continent'
import { WATER_Y } from '../world/terrain'
import { GEAR_SETS, randomSetPiece } from '../content'
import type { SaveData } from '../save'
import type { Rarity } from '../data'

type Row = { label: string; sub?: string; run: () => void }
export interface WanderHost {
  readonly save: SaveData
  groundAt(x: number, z: number): number
  choose(title: string, note: string, rows: Row[]): void
  talk(lines: string[], done?: () => void): void
  give(id: string, n: number): void
  giveWeapon(r: Rarity): void
  toast(m: string): void
  log(m: string): void
  rep(nation: string, n: number): void
  persist(): void
}
export const WANDER_SLOT = 3 * 3600 * 1000
interface Ware { name: string; price: number; buy: (h: WanderHost) => void }
const SETS = Object.keys(GEAR_SETS)
const POOL: Ware[] = [
  { name: '빛나는 알', price: 6000, buy: (h) => h.give('pet_egg_gold', 1) },
  { name: '짐승 알 2개', price: 2400, buy: (h) => h.give('pet_egg', 2) },
  { name: '숫돌 6개', price: 1500, buy: (h) => h.give('whetstone', 6) },
  { name: '변이 조각 6개', price: 2400, buy: (h) => h.give('mutant_shard', 6) },
  { name: '보물 지도 3장', price: 2000, buy: (h) => h.give('tmap', 3) },
  { name: '영웅 무기 (내 직업)', price: 7000, buy: (h) => h.giveWeapon('영웅') },
  { name: '전설 무기 (내 직업)', price: 26000, buy: (h) => h.giveWeapon('전설') },
  ...SETS.map((k) => ({ name: `「${GEAR_SETS[k].name}」 세트 조각 (무작위)`, price: k === 'dragon' ? 14000 : k === 'abyss' ? 9000 : 6000, buy: (h: WanderHost) => h.give(randomSetPiece(k), 1) })),
]
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const SPOTS = CTOWNS.filter((t) => !t.isle && t.kind !== 'capital' && t.kind !== 'hut')

export class Wander {
  slot = -1
  town = SPOTS[0]
  pos = { x: 0, z: 0 }
  wares: Ware[] = []
  constructor(private h: WanderHost) {}

  /** 지금 시간대의 자리와 물건. 바뀌었으면 true */
  refresh(now = Date.now()): boolean {
    const slot = Math.floor(now / WANDER_SLOT)
    if (slot === this.slot) return false
    this.slot = slot
    const r = rng(slot * 7919 + 13)
    this.town = SPOTS[Math.floor(r() * SPOTS.length)]
    const t = this.town, base = Math.atan2(-t.z, -t.x)
    this.pos = { x: t.x + Math.cos(base) * (t.r + 12), z: t.z + Math.sin(base) * (t.r + 12) }
    for (let k = 0; k < 16; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45
      const x = t.x + Math.cos(a) * (t.r + 12), z = t.z + Math.sin(a) * (t.r + 12)
      if (this.h.groundAt(x, z) > WATER_Y + 0.6) { this.pos = { x, z }; break }
    }
    const pool = POOL.slice(), out: Ware[] = []
    while (out.length < 4) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0])
    this.wares = out.sort((a, b) => a.price - b.price)
    return true
  }
  private rec() {
    const s = this.h.save
    if (!s.wander || s.wander.slot !== this.slot) s.wander = { slot: this.slot, bought: [], met: false, found: s.wander?.found ?? 0 }
    return s.wander
  }
  where() { const n = NATIONS.find((x) => x.id === this.town.nation); return `${n ? n.short + ' ' : ''}${this.town.name}` }
  left() { const ms = (this.slot + 1) * WANDER_SLOT - Date.now(), m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분` }

  talk() {
    const w = this.rec(), h = this.h
    const first = !w.met
    if (first) { w.met = true; w.found = (w.found ?? 0) + 1; h.rep(this.town.nation, 30); h.persist() }
    const open = () => h.choose('떠돌이 상인 마르코', `${this.where()} 어귀 · ${this.left()} 뒤에 다른 마을로 떠나요 · 금화 ${h.save.gold}`, this.wares.map((it, i) => ({
      label: `${w.bought.includes(i) ? '✔ ' : ''}${it.name}`,
      sub: w.bought.includes(i) ? '이번에는 다 팔렸어요' : `금화 ${it.price}`,
      run: () => {
        if (w.bought.includes(i)) return h.toast('이번에는 다 팔렸어요')
        if (h.save.gold < it.price) return h.toast('금화가 모자라요')
        h.save.gold -= it.price; w.bought.push(i); it.buy(h); h.persist()
        h.toast(`「${it.name}」을(를) 샀어요`)
        setTimeout(open, 80)
      },
    })))
    if (first) h.talk([`마르코: 오, 손님! 용케 찾아왔네. 나는 세 시간마다 다른 마을로 떠돌아다니지.`, `마르코: 이번엔 ${this.where()}야. 다른 데선 못 구하는 물건들이니 천천히 보라고. (이 나라 평판 +30)`], open)
    else open()
  }
}
