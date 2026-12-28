// 나라 평판: 그 나라에서 사냥하고 사건을 해결하고 부탁을 들어줄수록 올라요
import { NATIONS } from '../world/continent'
import type { SaveData } from '../save'
import type { Rarity } from '../data'

export interface RepHost {
  readonly save: SaveData
  giveGold(n: number): void
  give(id: string, n: number): void
  giveWeapon(r: Rarity): void
  banner(t: string, sub: string): void
  toast(m: string): void
  persist(): void
}
export const REP_TIERS = [
  { at: 0, name: '낯선 이' },
  { at: 300, name: '아는 사이', reward: '금화 500 · 숫돌 2' },
  { at: 1200, name: '친근한 이웃', reward: '영웅 무기 · 금화 1500' },
  { at: 3000, name: '존경받는 이', reward: '빛나는 알 · 변이 조각 5 · 금화 3000 · 그 나라 사냥 경험치 +10%' },
  { at: 6000, name: '나라의 영웅', reward: '전설 무기 · 금화 6000' },
]
export const repTier = (n: number) => { let t = 0; REP_TIERS.forEach((r, i) => { if (n >= r.at) t = i }); return t }
export const repTiers = (s: SaveData) => NATIONS.map((n) => repTier(s.rep?.[n.id] ?? 0))

export class Rep {
  constructor(private h: RepHost) {}
  tier(id: string) { return repTier(this.h.save.rep?.[id] ?? 0) }
  add(id: string, n: number) {
    const s = this.h.save, nat = NATIONS.find((x) => x.id === id)
    if (!nat || n <= 0) return
    s.rep ??= {}
    const before = repTier(s.rep[id] ?? 0)
    s.rep[id] = (s.rep[id] ?? 0) + n
    const after = repTier(s.rep[id])
    for (let t = before + 1; t <= after; t++) this.reward(nat.short, t)
    if (after > before) this.h.persist()
  }
  private reward(name: string, t: number) {
    const h = this.h
    if (t === 1) { h.giveGold(500); h.give('whetstone', 2) }
    if (t === 2) { h.giveWeapon('영웅'); h.giveGold(1500) }
    if (t === 3) { h.give('pet_egg_gold', 1); h.give('mutant_shard', 5); h.giveGold(3000) }
    if (t === 4) { h.giveWeapon('전설'); h.giveGold(6000) }
    h.banner(`${name} 평판 · ${REP_TIERS[t].name}`, `보상: ${REP_TIERS[t].reward}`)
  }
  html(esc: (s: string) => string) {
    const s = this.h.save
    const rows = NATIONS.map((n) => {
      const v = s.rep?.[n.id] ?? 0, t = repTier(v), nx = REP_TIERS[t + 1]
      const pct = nx ? ((v - REP_TIERS[t].at) / (nx.at - REP_TIERS[t].at)) * 100 : 100
      return `<div class="srow"><span><b style="color:${n.color}">■</b> <b>${esc(n.name)}</b> <small class="note">${REP_TIERS[t].name}</small><br><small class="note">${nx ? `다음 「${nx.name}」: ${esc(nx.reward ?? '')}` : '가장 높은 평판이에요'}</small></span>
        <span class="note">${nx ? `${v} / ${nx.at}` : v}</span><div class="pbar" style="width:140px"><i style="width:${Math.min(100, pct)}%"></i></div></div>`
    })
    return `<div class="dailypage reppage"><h4>나라 평판 <small class="note">그 나라 땅에서 몬스터를 쓰러뜨리고(정예·희귀는 더 많이), 들판 사건을 해결하고, 서브 퀘스트를 끝내면 올라요</small></h4>${rows.join('')}</div>`
  }
}
