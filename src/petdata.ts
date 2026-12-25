// 펫: 알에서 깨어나 주인공을 따라다니며 작은 능력치를 더해 줘요. 같은 펫이 또 나오면 레벨이 올라요 (최대 5).
import type { SaveData } from './save'

export type PetStat = 'atk' | 'hp' | 'def' | 'crit' | 'regen' | 'mp'
export interface PetDef { id: string; name: string; rarity: '일반' | '고급' | '희귀' | '전설'; desc: string; bonus: Partial<Record<PetStat, number>>; fly?: boolean }
export const PETS: PetDef[] = [
  { id: 'fox', name: '들여우', rarity: '일반', desc: '꼬리가 풍성한 붉은 여우. 사냥감 냄새를 잘 맡아요', bonus: { atk: 2 } },
  { id: 'cat', name: '얼룩 고양이', rarity: '일반', desc: '교역 도시 골목에서 흔히 보는 고양이. 날카로운 발톱', bonus: { crit: 1 } },
  { id: 'turtle', name: '이끼 거북', rarity: '일반', desc: '등딱지에 이끼가 자란 느긋한 거북', bonus: { def: 3 } },
  { id: 'slime', name: '말랑이', rarity: '고급', desc: '말랑말랑 통통 튀는 젤리. 만지면 기운이 나요', bonus: { hp: 4 } },
  { id: 'owl', name: '눈부엉이', rarity: '고급', desc: '밤하늘을 닮은 커다란 눈. 마력의 흐름을 봐요', bonus: { mp: 6, regen: 8 }, fly: true },
  { id: 'penguin', name: '설원 펭귄', rarity: '희귀', desc: '북방 설원에서 길을 잃은 아기 펭귄', bonus: { hp: 3, def: 3 } },
  { id: 'wisp', name: '도깨비불', rarity: '희귀', desc: '푸른 불꽃으로 된 작은 정령. 장난을 좋아해요', bonus: { atk: 2, crit: 1 }, fly: true },
  { id: 'dragon', name: '아기 용', rarity: '전설', desc: '고대 용의 마지막 알에서 깨어난 아기 용', bonus: { atk: 4, hp: 4, crit: 1.5 }, fly: true },
]
export const PET_MAX = 5
export const petDef = (id?: string) => PETS.find((p) => p.id === id)
/** 레벨에 따라 커지는 보너스 (1레벨 = 기본, 5레벨 = 기본 × 3) */
export function petBonus(s: SaveData): Partial<Record<PetStat, number>> {
  const id = s.pets?.active, d = petDef(id)
  if (!d) return {}
  const k = 1 + ((s.pets!.own[id!] ?? 1) - 1) * 0.5, out: Partial<Record<PetStat, number>> = {}
  for (const [st, v] of Object.entries(d.bonus) as [PetStat, number][]) out[st] = Math.round(v * k * 10) / 10
  return out
}
const W: Record<string, Record<PetDef['rarity'], number>> = {
  pet_egg: { 일반: 62, 고급: 27, 희귀: 9, 전설: 2 },
  pet_egg_gold: { 일반: 0, 고급: 38, 희귀: 46, 전설: 16 },
}
export function rollPet(egg: string): PetDef {
  const w = W[egg] ?? W.pet_egg
  let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0)
  let rar: PetDef['rarity'] = '일반'
  for (const [k, v] of Object.entries(w) as [PetDef['rarity'], number][]) { if ((r -= v) < 0) { rar = k; break } }
  const pool = PETS.filter((p) => p.rarity === rar)
  return pool[Math.floor(Math.random() * pool.length)]
}
export const STAT_NAME: Record<PetStat, string> = { atk: '공격력', hp: '최대 체력', def: '방어력', crit: '치명타', regen: '회복 속도', mp: '마력·기' }
